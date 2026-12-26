begin;

create table public.office_document_monitoring (
  document_id uuid primary key references public.documents(id),
  progress text not null check(progress in ('open','in_progress','completed')),
  next_review date,
  notes text not null default '' check(length(notes)<=5000),
  revision integer not null default 1,
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.office_document_monitoring enable row level security;
revoke all on public.office_document_monitoring from public,anon,authenticated;
grant select on public.office_document_monitoring to authenticated;
create policy scoped_monitoring on public.office_document_monitoring for select to authenticated
using (office_private.can_read_document(document_id));
create trigger release_monitoring_guard before insert or update or delete on public.office_document_monitoring
for each row execute function office_private.check_release_write();

create function public.office_monitoring_save(p_document uuid,p_revision integer,p_progress text,p_next_review date,p_notes text)
returns public.office_document_monitoring language plpgsql security definer set search_path='' as $$
declare doc public.documents; item public.office_document_monitoring;
  actor text:=office_private.actor_role();
begin
  if actor is null or not office_private.can_read_document(p_document) then raise exception 'Akses monitoring ditolak'; end if;
  if not exists(select 1 from office_private.release_state where singleton and writes_enabled) then
    raise exception 'Sistem sedang dalam freeze. Perubahan sementara ditutup.';
  end if;
  select * into doc from public.documents where id=p_document for update;
  if not found or doc.category_id not in ('contract','proposal') then raise exception 'Register tidak mendukung monitoring'; end if;
  if doc.status='archived' then raise exception 'Dokumen diarsipkan'; end if;
  if actor not in ('administrator','secretariat','leadership') and
    (actor<>'staff' or (doc.created_by<>auth.uid() and doc.assigned_to is distinct from auth.uid()))
  then raise exception 'Akses monitoring ditolak'; end if;

  select * into item from public.office_document_monitoring where document_id=p_document;
  if item.revision is distinct from p_revision then raise exception 'Monitoring berubah. Muat ulang dan coba lagi.'; end if;
  insert into public.office_document_monitoring as m(document_id,progress,next_review,notes,updated_by)
  values(p_document,p_progress,p_next_review,btrim(coalesce(p_notes,'')),auth.uid())
  on conflict(document_id) do update set progress=excluded.progress,next_review=excluded.next_review,
    notes=excluded.notes,updated_by=excluded.updated_by,updated_at=now(),revision=m.revision+1
  returning * into item;
  insert into public.audit_events(document_id,actor_id,event) values(p_document,auth.uid(),'monitoring.updated');
  return item;
end $$;

revoke all on function public.office_monitoring_save(uuid,integer,text,date,text) from public,anon,authenticated;
grant execute on function public.office_monitoring_save(uuid,integer,text,date,text) to authenticated;

create or replace function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','office_private.disposition_links','public.audit_events','public.office_tasks','public.office_agenda','public.office_meeting_minutes','public.office_contacts','public.office_document_monitoring','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders','office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state'];
$$;

create or replace function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  if t in ('office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state','office_private.disposition_links','public.office_tasks','public.office_agenda','public.office_meeting_minutes','public.office_contacts','public.office_document_monitoring') and not (saved.snapshot ? t) then continue; end if;
  name:='restore_'||replace(gen_random_uuid()::text,'-','');
  execute format('create temporary table %I (like %s including defaults including constraints including indexes) on commit drop',name,t::regclass);
  execute format('insert into pg_temp.%I select * from jsonb_populate_recordset(null::%s,$1)',name,t::regclass) using saved.snapshot->t;
  execute format('select coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)),''[]''::jsonb) from pg_temp.%I r',name) into restored;
  if restored is distinct from saved.snapshot->t then raise exception 'Restore tidak cocok untuk %',t; end if;
  execute format('drop table pg_temp.%I',name);
 end loop;
 update office_private.metadata_backups set verified_at=now() where id=p_id;
 insert into public.audit_events(actor_id,event) values(auth.uid(),'backup.restore_verified');
 return saved.counts;
end $$;
commit;
