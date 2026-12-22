begin;
alter table public.attachments add column version_group uuid;
update public.attachments set version_group=id where version_group is null;
alter table public.attachments alter column version_group set not null;
alter table public.attachments add column version integer not null default 1 check(version>0);
alter table public.attachments add column archived_at timestamptz;
alter table public.attachments add column uploaded_by uuid references public.profiles(id);
create unique index attachments_group_version on public.attachments(version_group,version);
create unique index attachments_one_active_version on public.attachments(version_group) where archived_at is null;
create table office_private.drive_folders (
 folder_key text primary key, provider_id text not null unique, created_at timestamptz default now()
);
create table office_private.drive_uploads (
 id uuid primary key, document_id uuid not null references public.documents(id), actor_id uuid not null references public.profiles(id),
 filename text not null check(length(trim(filename)) between 1 and 255), mime_type text not null, size_bytes bigint not null check(size_bytes between 1 and 50000000),
 replaces uuid references public.attachments(id), provider_id text not null unique, folder_id text not null, session_url text,
 created_at timestamptz not null default now(), cancelled_at timestamptz
);
alter table office_private.drive_folders enable row level security;
alter table office_private.drive_uploads enable row level security;
revoke all on office_private.drive_folders,office_private.drive_uploads from public,anon,authenticated;
-- User RPC is the authorization boundary for the server gateway; no provider IDs are returned.
create function public.office_attachment_gate(p_document uuid,p_write boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select office_private.can_read_document(p_document) and (
 not p_write or exists(select 1 from public.documents d where d.id=p_document and d.status in ('draft','rejected') and
 (office_private.actor_role() in ('administrator','secretariat') or (office_private.actor_role()='staff' and d.created_by=auth.uid()))));
$$;
revoke all on function public.office_attachment_gate(uuid,boolean) from public,anon;
grant execute on function public.office_attachment_gate(uuid,boolean) to authenticated;
-- Atomic mapping: concurrent workers receive the same pre-generated Drive ID.
create function public.office_drive_folder(p_key text,p_candidate text) returns text
language plpgsql security definer set search_path='' as $$
declare result text;
begin
 insert into office_private.drive_folders(folder_key,provider_id) values(p_key,p_candidate)
 on conflict(folder_key) do update set folder_key=excluded.folder_key returning provider_id into result;
 return result;
end $$;
create function public.office_drive_reserve(p_id uuid,p_document uuid,p_actor uuid,p_filename text,p_mime text,p_size bigint,p_replace uuid,p_provider text,p_folder text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u office_private.drive_uploads;
begin
 perform 1 from public.documents where id=p_document and status in ('draft','rejected') for update;
 if not found then raise exception 'Dokumen terkunci'; end if;
 if not exists(select 1 from office_private.drive_uploads where id=p_id) and p_replace is not null and not exists(select 1 from public.attachments where id=p_replace and document_id=p_document and archived_at is null) then raise exception 'Versi aktif tidak tersedia'; end if;
 insert into office_private.drive_uploads(id,document_id,actor_id,filename,mime_type,size_bytes,replaces,provider_id,folder_id)
 values(p_id,p_document,p_actor,p_filename,p_mime,p_size,p_replace,p_provider,p_folder) on conflict(id) do nothing;
 select * into u from office_private.drive_uploads where id=p_id;
 if u.cancelled_at is not null or u.actor_id<>p_actor or u.document_id<>p_document or u.filename<>p_filename or u.mime_type<>p_mime or u.size_bytes<>p_size or u.replaces is distinct from p_replace then raise exception 'Data unggahan berbeda'; end if;
 return to_jsonb(u);
end $$;
create function public.office_drive_upload(p_id uuid,p_document uuid,p_actor uuid,p_session text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u office_private.drive_uploads;
begin
 if p_session is not null then update office_private.drive_uploads set session_url=p_session where id=p_id and document_id=p_document and actor_id=p_actor and cancelled_at is null; end if;
 select * into u from office_private.drive_uploads where id=p_id and document_id=p_document and actor_id=p_actor and cancelled_at is null;
 return case when found then to_jsonb(u) else null end;
end $$;
create function public.office_drive_finish(p_id uuid,p_document uuid,p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u office_private.drive_uploads; prior public.attachments; result public.attachments; new_version integer:=1; group_id uuid:=p_id;
begin
 select * into u from office_private.drive_uploads where id=p_id and document_id=p_document and actor_id=p_actor and cancelled_at is null for update;
 if not found then raise exception 'Unggahan tidak ditemukan'; end if;
 select * into result from public.attachments where id=p_id;
 if found then return to_jsonb(result); end if;
 -- Lock documents for consistency with approval and attachment revisions.
 perform 1 from public.documents where id=p_document and status in ('draft','rejected') for update;
 if not found then raise exception 'Dokumen terkunci'; end if;
 if u.replaces is not null then
  select * into prior from public.attachments where id=u.replaces and document_id=p_document and archived_at is null for update;
  if not found then raise exception 'Versi aktif telah berubah'; end if;
  group_id:=prior.version_group;
  select coalesce(max(version),0)+1 into new_version from public.attachments where version_group=group_id;
  update public.attachments set archived_at=now() where id=prior.id;
 end if;
 insert into public.attachments(id,document_id,filename,mime_type,size_bytes,version_group,version,uploaded_by)
 values(u.id,u.document_id,u.filename,u.mime_type,u.size_bytes,group_id,new_version,u.actor_id) returning * into result;
 insert into office_private.attachment_objects(attachment_id,object_id) values(u.id,u.provider_id);
 insert into public.audit_events(document_id,actor_id,event) values(p_document,p_actor,'attachment.uploaded');
 update office_private.drive_uploads set session_url=null where id=p_id;
 return to_jsonb(result);
end $$;
create function public.office_drive_object(p_id uuid,p_document uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(a)||jsonb_build_object('object_id',o.object_id) from public.attachments a join office_private.attachment_objects o on o.attachment_id=a.id where a.id=p_id and a.document_id=p_document;
$$;
create function public.office_drive_archive(p_id uuid,p_document uuid,p_actor uuid,p_restore boolean)
returns void language plpgsql security definer set search_path='' as $$
declare a public.attachments;
begin
 perform 1 from public.documents where id=p_document and status in ('draft','rejected') for update;
 if not found then raise exception 'Dokumen terkunci'; end if;
 select * into a from public.attachments where id=p_id and document_id=p_document for update;
 if not found then raise exception 'Lampiran tidak ditemukan'; end if;
 if p_restore then
  update public.attachments set archived_at=now() where version_group=a.version_group and id<>p_id and archived_at is null;
  update public.attachments set archived_at=null where id=p_id;
 else
  update public.attachments set archived_at=coalesce(archived_at,now()) where id=p_id;
 end if;
 insert into public.audit_events(document_id,actor_id,event) values(p_document,p_actor,case when p_restore then 'attachment.restored' else 'attachment.archived' end);
end $$;
revoke all on function public.office_drive_folder(text,text),public.office_drive_reserve(uuid,uuid,uuid,text,text,bigint,uuid,text,text),public.office_drive_upload(uuid,uuid,uuid,text),public.office_drive_finish(uuid,uuid,uuid),public.office_drive_object(uuid,uuid),public.office_drive_archive(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.office_drive_folder(text,text),public.office_drive_reserve(uuid,uuid,uuid,text,text,bigint,uuid,text,text),public.office_drive_upload(uuid,uuid,uuid,text),public.office_drive_finish(uuid,uuid,uuid),public.office_drive_object(uuid,uuid),public.office_drive_archive(uuid,uuid,uuid,boolean) to service_role;
create table office_private.drive_connection (singleton boolean primary key default true check(singleton), encrypted_token text not null);
alter table office_private.drive_connection enable row level security;
revoke all on office_private.drive_connection from public,anon,authenticated;
create function public.office_drive_connection(p_token text default null) returns text
language plpgsql security definer set search_path='' as $$
declare value text;
begin
 if p_token is not null then insert into office_private.drive_connection(singleton,encrypted_token) values(true,p_token) on conflict(singleton) do update set encrypted_token=excluded.encrypted_token; end if;
 select encrypted_token into value from office_private.drive_connection where singleton;
 return value;
end $$;
create function public.office_drive_cancel(p_id uuid,p_document uuid,p_actor uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update office_private.drive_uploads set cancelled_at=now(),session_url=null where id=p_id and document_id=p_document and actor_id=p_actor and not exists(select 1 from public.attachments where id=p_id);
end $$;
create function office_private.check_uploads_before_approval() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status in ('pending','approved') and old.status is distinct from new.status and exists(
 select 1 from office_private.drive_uploads u where u.document_id=new.id and u.cancelled_at is null and u.created_at>now()-interval '7 days' and not exists(select 1 from public.attachments a where a.id=u.id)) then
 raise exception 'Selesaikan atau batalkan unggahan lampiran sebelum persetujuan';
 end if;
 return new;
end $$;
create trigger attachment_uploads_before_approval before update of status on public.documents for each row execute function office_private.check_uploads_before_approval();
revoke all on function public.office_drive_connection(text),public.office_drive_cancel(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.office_drive_connection(text),public.office_drive_cancel(uuid,uuid,uuid) to service_role;
create function public.office_drive_pending(p_document uuid,p_actor uuid) returns table(id uuid,filename text,size_bytes bigint,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select u.id,u.filename,u.size_bytes,u.created_at from office_private.drive_uploads u where u.document_id=p_document and u.actor_id=p_actor and u.cancelled_at is null and not exists(select 1 from public.attachments a where a.id=u.id) order by u.created_at;
$$;
revoke all on function public.office_drive_pending(uuid,uuid) from public,anon,authenticated;
grant execute on function public.office_drive_pending(uuid,uuid) to service_role;
commit;


