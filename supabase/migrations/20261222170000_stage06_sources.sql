begin;
create table office_private.legacy_drive_sources (
 category_id text primary key references public.document_categories(id),
 folder_id text not null check(folder_id ~ '^[A-Za-z0-9_-]{10,150}$'),
 updated_at timestamptz not null default now(),
 updated_by uuid not null references public.profiles(id)
);
alter table office_private.legacy_drive_sources enable row level security;
revoke all on office_private.legacy_drive_sources from public,anon,authenticated;
create function public.office_legacy_sources() returns table(category_id text,folder_id text)
 language plpgsql security definer set search_path='' as $$
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 return query select s.category_id,s.folder_id from office_private.legacy_drive_sources s order by s.category_id;
end $$;
create function public.office_legacy_source_save(p_category text,p_folder text) returns void
 language plpgsql security definer set search_path='' as $$
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 if p_folder is null or p_folder !~ '^[A-Za-z0-9_-]{10,150}$' then raise exception 'ID folder tidak valid'; end if;
 insert into office_private.legacy_drive_sources(category_id,folder_id,updated_by)
 values(p_category,p_folder,auth.uid())
 on conflict(category_id) do update set folder_id=excluded.folder_id,updated_at=now(),updated_by=excluded.updated_by;
 insert into public.audit_events(actor_id,event) values(auth.uid(),'migration.source_folder_saved');
end $$;
revoke all on function public.office_legacy_sources(),public.office_legacy_source_save(text,text) from public,anon,authenticated;
grant execute on function public.office_legacy_sources(),public.office_legacy_source_save(text,text) to authenticated;
create or replace function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','public.audit_events','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders','office_private.legacy_drive_sources'];
$$;
create or replace function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  if t='office_private.legacy_drive_sources' and not (saved.snapshot ? t) then continue; end if;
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
