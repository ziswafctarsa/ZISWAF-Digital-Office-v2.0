begin;

create table public.office_contacts (
  id uuid primary key,
  owner_id uuid not null references public.profiles(id),
  division_id uuid not null references public.divisions(id),
  display_name text not null check(length(btrim(display_name)) between 1 and 200),
  organization text not null default '' check(length(organization)<=200),
  position text not null default '' check(length(position)<=150),
  category text not null check(category in ('mitra','vendor','instansi','lainnya')),
  email text not null default '' check(length(email)<=254 and (email='' or email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')),
  phone text not null default '' check(length(phone)<=50),
  notes text not null default '' check(length(notes)<=5000),
  visibility text not null check(visibility in ('private','division')),
  archived_at timestamptz,
  updated_at timestamptz not null default now(),
  revision integer not null default 1,
  search_text text generated always as (display_name || ' ' || organization || ' ' || position || ' ' || email || ' ' || phone) stored
);
create index office_contacts_list_idx on public.office_contacts(archived_at,display_name,id);
create index office_contacts_division_idx on public.office_contacts(division_id);
alter table public.office_contacts enable row level security;
revoke all on public.office_contacts from public,anon,authenticated;
grant select on public.office_contacts to authenticated;
create policy scoped_contacts on public.office_contacts for select to authenticated
using ((select office_private.actor_role()) is not null and (
  owner_id=(select auth.uid()) or (select office_private.actor_role())='administrator'
  or (visibility='division' and division_id=(select office_private.actor_division()))
));
create trigger release_contacts_guard before insert or update or delete on public.office_contacts
for each row execute function office_private.check_release_write();

create function public.office_contact_change(p_id uuid,p_revision integer,p_action text,p_data jsonb default null)
returns public.office_contacts language plpgsql security definer set search_path='' as $$
declare item public.office_contacts; actor text:=office_private.actor_role();
begin
  if actor is null then raise exception 'Akses kontak ditolak'; end if;
  if not exists(select 1 from office_private.release_state where singleton and writes_enabled) then
    raise exception 'Sistem sedang dalam freeze. Perubahan sementara ditutup.';
  end if;
  select * into item from public.office_contacts where id=p_id for update;
  if found and actor<>'administrator' and item.owner_id<>auth.uid() then raise exception 'Akses kontak ditolak'; end if;
  if item.revision is distinct from p_revision then raise exception 'Kontak berubah. Muat ulang dan coba lagi.'; end if;
  if p_action='save' then
    if item.archived_at is not null then raise exception 'Pulihkan kontak sebelum mengedit'; end if;
    if jsonb_typeof(p_data) is distinct from 'object' or length(btrim(coalesce(p_data->>'display_name',''))) not between 1 and 200
    then raise exception 'Isi nama kontak'; end if;
    insert into public.office_contacts as c (id,owner_id,division_id,display_name,organization,position,category,email,phone,notes,visibility)
    values(p_id,coalesce(item.owner_id,auth.uid()),coalesce(item.division_id,office_private.actor_division()),
      btrim(p_data->>'display_name'),btrim(coalesce(p_data->>'organization','')),btrim(coalesce(p_data->>'position','')),
      p_data->>'category',btrim(coalesce(p_data->>'email','')),btrim(coalesce(p_data->>'phone','')),
      btrim(coalesce(p_data->>'notes','')),p_data->>'visibility')
    on conflict(id) do update set display_name=excluded.display_name,organization=excluded.organization,position=excluded.position,
      category=excluded.category,email=excluded.email,phone=excluded.phone,notes=excluded.notes,visibility=excluded.visibility,
      revision=c.revision+1,updated_at=now()
      where c.revision=p_revision and (c.owner_id=auth.uid() or actor='administrator')
    returning * into item;
    if not found then raise exception 'Kontak berubah. Muat ulang dan coba lagi.'; end if;
  elsif p_action in ('archive','restore') and item.id is not null then
    if (item.archived_at is not null)=(p_action='archive') then return item; end if;
    update public.office_contacts set archived_at=case when p_action='archive' then now() else null end,
      revision=revision+1,updated_at=now() where id=p_id returning * into item;
  else raise exception 'Tindakan kontak tidak valid'; end if;
  insert into public.audit_events(actor_id,event) values(auth.uid(),case p_action
    when 'archive' then 'contact.archived' when 'restore' then 'contact.restored'
    else case when p_revision is null then 'contact.created' else 'contact.updated' end end);
  return item;
end $$;
revoke all on function public.office_contact_change(uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.office_contact_change(uuid,integer,text,jsonb) to authenticated;

create or replace function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','office_private.disposition_links','public.audit_events','public.office_tasks','public.office_agenda','public.office_meeting_minutes','public.office_contacts','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders','office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state'];
$$;

create or replace function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  if t in ('office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state','office_private.disposition_links','public.office_tasks','public.office_agenda','public.office_meeting_minutes','public.office_contacts') and not (saved.snapshot ? t) then continue; end if;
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
