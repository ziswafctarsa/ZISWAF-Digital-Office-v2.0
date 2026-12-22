begin;
create table office_private.metadata_backups (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 created_by uuid not null references public.profiles(id),
 snapshot jsonb not null, counts jsonb not null,
 verified_at timestamptz
);
alter table office_private.metadata_backups enable row level security;
revoke all on office_private.metadata_backups from public,anon,authenticated;
create function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','public.audit_events','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders'];
$$;
create function public.office_backup_list() returns table(id uuid,created_at timestamptz,verified_at timestamptz,counts jsonb)
language plpgsql security definer set search_path='' as $$
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 return query select b.id,b.created_at,b.verified_at,b.counts from office_private.metadata_backups b order by b.created_at desc;
end $$;
create function public.office_backup_create() returns uuid language plpgsql security definer set search_path='' as $$
declare parts text[] := array[]::text[]; t text; payload jsonb; counts jsonb; result uuid;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 foreach t in array office_private.backup_tables() loop
  parts:=array_append(parts,format('select %L as table_name, coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)), ''[]''::jsonb) as rows from %s r',t,t::regclass));
 end loop;
 execute 'select jsonb_object_agg(table_name,rows),jsonb_object_agg(table_name,jsonb_array_length(rows)) from ('||array_to_string(parts,' union all ')||') source' into payload,counts;
 insert into office_private.metadata_backups(created_by,snapshot,counts) values(auth.uid(),payload,counts) returning id into result;
 insert into public.audit_events(actor_id,event) values(auth.uid(),'backup.created');
 return result;
end $$;
create function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text; n integer:=0;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  n:=n+1; name:='restore_'||replace(gen_random_uuid()::text,'-','');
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
revoke all on function office_private.backup_tables(),public.office_backup_list(),public.office_backup_create(),public.office_backup_verify(uuid) from public,anon,authenticated;
grant execute on function public.office_backup_list(),public.office_backup_create(),public.office_backup_verify(uuid) to authenticated;
commit;
