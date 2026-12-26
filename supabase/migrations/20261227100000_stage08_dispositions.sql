begin;

-- A separate relation keeps existing disposition rows and older snapshots compatible.
alter table public.dispositions add constraint dispositions_id_document_unique unique (id, document_id);
create table office_private.disposition_links (
  child_id uuid primary key,
  parent_id uuid not null,
  document_id uuid not null,
  foreign key (child_id, document_id) references public.dispositions(id, document_id),
  foreign key (parent_id, document_id) references public.dispositions(id, document_id),
  check (child_id <> parent_id)
);
create index disposition_links_parent_idx on office_private.disposition_links(parent_id);
alter table office_private.disposition_links enable row level security;
revoke all on office_private.disposition_links from public, anon, authenticated;

create function public.office_disposition_thread(p_document uuid)
returns table(id uuid, parent_id uuid, sender_id uuid, sender_name text, recipient_id uuid,
  recipient_name text, instructions text, state text, created_at timestamptz, open_children bigint)
language sql stable security definer set search_path='' as $$
  select d.id, l.parent_id, d.sender_id, sender.display_name, d.recipient_id,
    recipient.display_name, d.instructions, d.state, d.created_at,
    (select count(*) from office_private.disposition_links c
     join public.dispositions child on child.id=c.child_id
     where c.parent_id=d.id and child.state='open')
  from public.dispositions d
  join public.profiles sender on sender.id=d.sender_id
  join public.profiles recipient on recipient.id=d.recipient_id
  left join office_private.disposition_links l on l.child_id=d.id
  where d.document_id=p_document and office_private.can_read_document(p_document)
    and (office_private.actor_role()='administrator' or auth.uid() in (d.sender_id, d.recipient_id))
  order by d.created_at, d.id;
$$;

create function public.office_disposition_forward_targets(p_parent uuid)
returns table(id uuid, display_name text, role_id text)
language sql stable security definer set search_path='' as $$
  with recursive chain as (
    select d.id,d.sender_id,d.recipient_id from public.dispositions d
    where d.id=p_parent and d.state='open' and d.recipient_id=auth.uid()
      and office_private.actor_role() is not null and office_private.can_read_document(d.document_id)
      and exists (select 1 from public.documents doc where doc.id=d.document_id and doc.status<>'archived')
    union all
    select d.id,d.sender_id,d.recipient_id from chain c
    join office_private.disposition_links l on l.child_id=c.id
    join public.dispositions d on d.id=l.parent_id
  )
  select p.id,p.display_name,p.role_id from public.profiles p
  join public.divisions div on div.id=p.division_id
  where p.active and div.active and exists (select 1 from chain)
    and (office_private.actor_role() in ('administrator','secretariat','leadership')
         or p.division_id=office_private.actor_division())
    and not exists (select 1 from chain c where p.id in (c.sender_id,c.recipient_id))
  order by p.display_name,p.id;
$$;

create function public.office_disposition_forward(p_id uuid,p_parent uuid,p_recipient uuid,p_instructions text)
returns public.dispositions language plpgsql security definer set search_path='' as $$
declare source public.dispositions; result public.dispositions;
begin
  select * into source from public.dispositions where id=p_parent and recipient_id=auth.uid() for update;
  if not found or not office_private.can_read_document(source.document_id) then raise exception 'Akses disposisi ditolak'; end if;
  if not exists (select 1 from office_private.release_state where singleton and writes_enabled) then
    raise exception 'Sistem sedang dalam freeze. Perubahan sementara ditutup.';
  end if;
  if length(trim(coalesce(p_instructions,''))) not between 1 and 5000 then raise exception 'Instruksi tidak valid'; end if;
  if not exists (select 1 from public.office_disposition_forward_targets(p_parent) where id=p_recipient) then
    raise exception 'Penerima terusan tidak tersedia untuk disposisi ini';
  end if;
  -- Document status and scope are checked again after acquiring the document lock.
  perform 1 from public.documents where id=source.document_id and status<>'archived' for update;
  if not found then raise exception 'Dokumen diarsipkan'; end if;
  select * into result from public.dispositions d where d.id=p_id;
  if found then
    if result.sender_id=auth.uid() and result.recipient_id=p_recipient and result.instructions=trim(p_instructions)
      and exists(select 1 from office_private.disposition_links l where l.child_id=p_id and l.parent_id=p_parent)
    then return result; end if;
    raise exception 'ID terusan sudah digunakan';
  end if;
  insert into public.dispositions(id,document_id,sender_id,recipient_id,instructions)
    values(p_id,source.document_id,auth.uid(),p_recipient,trim(p_instructions)) returning * into result;
  insert into office_private.disposition_links(child_id,parent_id,document_id)
    values(result.id,p_parent,source.document_id);
  insert into public.document_access(document_id,profile_id,granted_by)
    values(source.document_id,p_recipient,auth.uid()) on conflict do nothing;
  insert into public.audit_events(document_id,actor_id,event)
    values(source.document_id,auth.uid(),'disposition.forwarded');
  return result;
end $$;

create function office_private.require_closed_disposition_children()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists (select 1 from office_private.disposition_links l
    join public.dispositions child on child.id=l.child_id
    where l.parent_id=old.id and child.state='open')
  then raise exception 'Selesaikan disposisi terusan terlebih dahulu'; end if;
  return new;
end $$;
create trigger disposition_children_complete before update of state on public.dispositions
for each row when (old.state='open' and new.state='completed')
execute function office_private.require_closed_disposition_children();

revoke all on function public.office_disposition_thread(uuid),public.office_disposition_forward_targets(uuid),public.office_disposition_forward(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.office_disposition_thread(uuid),public.office_disposition_forward_targets(uuid),public.office_disposition_forward(uuid,uuid,uuid,text) to authenticated;
revoke all on function office_private.require_closed_disposition_children() from public,anon,authenticated;

create or replace function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','office_private.disposition_links','public.audit_events','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders','office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state'];
$$;

create or replace function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  if t in ('office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state','office_private.disposition_links') and not (saved.snapshot ? t) then continue; end if;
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
