begin;

create table public.office_tte_demo (
  id uuid primary key,
  document_id uuid not null references public.documents(id),
  document_revision integer not null,
  document_number text not null check(document_number like 'DEMO-%'),
  requested_by uuid not null references public.profiles(id),
  signer_id uuid not null references public.profiles(id),
  status text not null default 'pending' check(status in ('pending','approved_demo','rejected','cancelled')),
  decision_note text not null default '' check(length(decision_note)<=1000),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check((status='pending')=(decided_at is null))
);
create unique index office_tte_demo_one_pending on public.office_tte_demo(document_id) where status='pending';
create index office_tte_demo_signer on public.office_tte_demo(signer_id,created_at);
alter table public.office_tte_demo enable row level security;
revoke all on public.office_tte_demo from public,anon,authenticated;
grant select on public.office_tte_demo to authenticated;
create policy scoped_tte_demo on public.office_tte_demo for select to authenticated using (
  office_private.can_read_document(document_id) and
  ((select office_private.actor_role())='administrator' or (select auth.uid()) in (requested_by,signer_id))
);

create function office_private.require_tte_demo()
returns void language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from office_private.release_state where singleton and environment='staging' and writes_enabled)
  then raise exception 'Simulasi TTE hanya tersedia di staging aktif'; end if;
end $$;
revoke all on function office_private.require_tte_demo() from public,anon,authenticated;

create function public.office_tte_demo_signers()
returns table(id uuid,display_name text)
language sql stable security definer set search_path='' as $$
  select p.id,p.display_name from public.profiles p join public.divisions d on d.id=p.division_id
  where p.active and d.active and p.role_id in ('administrator','leadership')
    and office_private.actor_role() in ('administrator','secretariat')
    and exists(select 1 from office_private.release_state where singleton and environment='staging' and writes_enabled)
  order by p.display_name,p.id;
$$;

create function public.office_tte_demo_request(p_id uuid,p_document uuid,p_signer uuid)
returns public.office_tte_demo language plpgsql security definer set search_path='' as $$
declare doc public.documents; item public.office_tte_demo;
begin
  perform office_private.require_tte_demo();
  if coalesce(office_private.actor_role(),'') not in ('administrator','secretariat') or not office_private.can_read_document(p_document)
  then raise exception 'Akses permintaan TTE ditolak'; end if;
  select * into doc from public.documents where id=p_document for update;
  if not found or doc.status<>'approved' or coalesce(doc.number,'') not like 'DEMO-%'
  then raise exception 'Pilih dokumen DEMO yang telah disetujui'; end if;
  if not exists(select 1 from public.office_tte_demo_signers() where id=p_signer) then raise exception 'Penandatangan tidak aktif'; end if;
  select * into item from public.office_tte_demo where id=p_id;
  if found then
    if item.document_id=p_document and item.signer_id=p_signer and item.requested_by=auth.uid() then return item; end if;
    raise exception 'ID permintaan sudah digunakan';
  end if;
  insert into public.office_tte_demo(id,document_id,document_revision,document_number,requested_by,signer_id)
  values(p_id,p_document,doc.revision,doc.number,auth.uid(),p_signer) returning * into item;
  insert into public.document_access(document_id,profile_id,granted_by) values(p_document,p_signer,auth.uid()) on conflict do nothing;
  insert into public.audit_events(document_id,actor_id,event) values(p_document,auth.uid(),'tte_demo.requested');
  return item;
end $$;

create function public.office_tte_demo_decide(p_id uuid,p_action text,p_note text)
returns public.office_tte_demo language plpgsql security definer set search_path='' as $$
declare doc public.documents; item public.office_tte_demo; actor text:=office_private.actor_role();
  note text:=btrim(coalesce(p_note,''));
begin
  perform office_private.require_tte_demo();
  select d.* into doc from public.documents d join public.office_tte_demo t on d.id=t.document_id
    where t.id=p_id for update of d;
  select * into item from public.office_tte_demo where id=p_id for update;
  if not found or not office_private.can_read_document(item.document_id) or actor is null then raise exception 'Akses TTE ditolak'; end if;
  if p_action='cancelled' then
    if item.requested_by<>auth.uid() and actor<>'administrator' then raise exception 'Akses pembatalan ditolak'; end if;
  elsif p_action in ('approved_demo','rejected') then
    if item.signer_id<>auth.uid() or actor not in ('administrator','leadership') then raise exception 'Hanya penandatangan yang ditunjuk dapat memutuskan'; end if;
    if p_action='rejected' and note='' then raise exception 'Isi alasan penolakan'; end if;
  else raise exception 'Tindakan TTE tidak valid'; end if;
  if item.status=p_action then return item; end if;
  if item.status<>'pending' then raise exception 'Permintaan sudah diputuskan'; end if;
  if p_action='approved_demo' then
    if doc.id is null or doc.status<>'approved' or doc.revision<>item.document_revision or doc.number is distinct from item.document_number
    then raise exception 'Dokumen berubah. Ajukan permintaan baru.'; end if;
  end if;
  update public.office_tte_demo set status=p_action,decision_note=note,decided_at=now() where id=p_id returning * into item;
  insert into public.audit_events(document_id,actor_id,event) values(item.document_id,auth.uid(),'tte_demo.'||p_action);
  return item;
end $$;

revoke all on function public.office_tte_demo_signers(),public.office_tte_demo_request(uuid,uuid,uuid),public.office_tte_demo_decide(uuid,text,text) from public,anon,authenticated;
grant execute on function public.office_tte_demo_signers(),public.office_tte_demo_request(uuid,uuid,uuid),public.office_tte_demo_decide(uuid,text,text) to authenticated;

create or replace function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','office_private.disposition_links','public.audit_events','public.office_tasks','public.office_agenda','public.office_meeting_minutes','public.office_contacts','public.office_document_monitoring','public.office_tte_demo','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders','office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state'];
$$;

create or replace function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  if t in ('office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state','office_private.disposition_links','public.office_tasks','public.office_agenda','public.office_meeting_minutes','public.office_contacts','public.office_document_monitoring','public.office_tte_demo') and not (saved.snapshot ? t) then continue; end if;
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
