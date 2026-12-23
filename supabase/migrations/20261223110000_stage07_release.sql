begin;
create table office_private.release_state (
 singleton boolean primary key default true check(singleton),
 environment text not null default 'staging' check(environment in ('staging','production')),
 writes_enabled boolean not null default true,
 updated_at timestamptz not null default now()
);
insert into office_private.release_state default values;
alter table office_private.release_state enable row level security;
revoke all on office_private.release_state from public,anon,authenticated;

create table public.historical_archive (
 id uuid primary key default gen_random_uuid(),
 source_key text unique not null check(length(source_key) between 1 and 500),
 source_name text not null, source_row integer,
 record_kind text not null check(record_kind in ('document','file')),
 category_id text not null references public.document_categories(id),
 original_number text not null default '', original_type text not null default '', mapped_type text not null default '',
 subject text not null default '', party text not null default '', document_date date, raw_date text not null default '',
 raw jsonb not null check(jsonb_typeof(raw)='object'),
 attachments jsonb not null default '[]'::jsonb check(jsonb_typeof(attachments)='array'),
 flags jsonb not null default '[]'::jsonb check(jsonb_typeof(flags)='array'),
 imported_at timestamptz not null default now(), batch_id uuid not null
);
create index historical_archive_category_idx on public.historical_archive(category_id,record_kind);
alter table public.historical_archive enable row level security;
revoke all on public.historical_archive from public,anon,authenticated;
grant select on public.historical_archive to authenticated;
create policy historical_archive_scope on public.historical_archive for select to authenticated using (
 (select office_private.actor_role())='administrator' or ((select office_private.actor_role())='secretariat' and category_id<>'proposal')
);
create table office_private.archive_batches(id uuid primary key, created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), imported_count integer not null default 0, changed_count integer not null default 0);
alter table office_private.archive_batches enable row level security;
revoke all on office_private.archive_batches from public,anon,authenticated;

create function public.office_release_status() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r office_private.release_state;
begin
 if office_private.actor_role() is null then raise exception 'Akses ditolak'; end if;
 select * into r from office_private.release_state where singleton;
 return jsonb_build_object('environment',r.environment,'writes_enabled',r.writes_enabled,'updated_at',r.updated_at);
end $$;
create function public.office_archive_import(p_batch uuid,p_records jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare n integer; changed integer; env text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 if p_batch is null or jsonb_typeof(p_records) is distinct from 'array' or jsonb_array_length(p_records) not between 1 and 100 or length(p_records::text)>4000000 then raise exception 'Batch arsip tidak valid'; end if;
 select environment into env from office_private.release_state where singleton;
 if env='staging' and exists(select 1 from jsonb_array_elements(p_records) item where coalesce(item->>'source_key','') not like 'demo:%') then raise exception 'Staging hanya menerima arsip DEMO'; end if;
 if exists(select 1 from jsonb_array_elements(p_records) item where coalesce(item->>'source_key','')='' or jsonb_typeof(item->'raw') is distinct from 'object' or jsonb_typeof(item->'attachments') is distinct from 'array' or jsonb_typeof(item->'flags') is distinct from 'array') then raise exception 'Record arsip tidak valid'; end if;
 if (select count(distinct item->>'source_key') from jsonb_array_elements(p_records) item)<>jsonb_array_length(p_records) then raise exception 'ID sumber duplikat dalam batch'; end if;
 insert into office_private.archive_batches(id,created_by) values(p_batch,auth.uid()) on conflict(id) do nothing;
 insert into public.historical_archive as h(source_key,source_name,source_row,record_kind,category_id,original_number,original_type,mapped_type,subject,party,document_date,raw_date,raw,attachments,flags,batch_id)
 select x.source_key,x.source_name,x.source_row,x.record_kind,x.category_id,coalesce(x.original_number,''),coalesce(x.original_type,''),coalesce(x.mapped_type,''),coalesce(x.subject,''),coalesce(x.party,''),x.document_date,coalesce(x.raw_date,''),x.raw,x.attachments,x.flags,p_batch
 from jsonb_to_recordset(p_records) as x(source_key text,source_name text,source_row integer,record_kind text,category_id text,original_number text,original_type text,mapped_type text,subject text,party text,document_date date,raw_date text,raw jsonb,attachments jsonb,flags jsonb)
 on conflict(source_key) do update set source_name=excluded.source_name,source_row=excluded.source_row,record_kind=excluded.record_kind,category_id=excluded.category_id,original_number=excluded.original_number,original_type=excluded.original_type,mapped_type=excluded.mapped_type,subject=excluded.subject,party=excluded.party,document_date=excluded.document_date,raw_date=excluded.raw_date,raw=excluded.raw,attachments=excluded.attachments,flags=excluded.flags,batch_id=excluded.batch_id,imported_at=now()
 where (h.source_name,h.source_row,h.record_kind,h.category_id,h.original_number,h.original_type,h.mapped_type,h.subject,h.party,h.document_date,h.raw_date,h.raw,h.attachments,h.flags) is distinct from (excluded.source_name,excluded.source_row,excluded.record_kind,excluded.category_id,excluded.original_number,excluded.original_type,excluded.mapped_type,excluded.subject,excluded.party,excluded.document_date,excluded.raw_date,excluded.raw,excluded.attachments,excluded.flags);
 get diagnostics changed=row_count;
 n:=jsonb_array_length(p_records);
 update office_private.archive_batches set imported_count=imported_count+n,changed_count=changed_count+changed where id=p_batch;
 if changed>0 then insert into public.audit_events(actor_id,event) values(auth.uid(),'migration.archive_imported'); end if;
 return jsonb_build_object('processed',n,'changed',changed);
end $$;
revoke all on function public.office_release_status(),public.office_archive_import(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.office_release_status(),public.office_archive_import(uuid,jsonb) to authenticated;

create function office_private.check_release_write() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and exists(select 1 from office_private.release_state where singleton and not writes_enabled) then raise exception 'Sistem sedang dalam freeze. Perubahan sementara ditutup.'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function office_private.check_release_write() from public,anon,authenticated;
create trigger release_documents_guard before insert or update or delete on public.documents for each row execute function office_private.check_release_write();
create trigger release_dispositions_guard before insert or update or delete on public.dispositions for each row execute function office_private.check_release_write();
create trigger release_attachments_guard before insert or update or delete on public.attachments for each row execute function office_private.check_release_write();
alter table public.documents drop constraint documents_number_check;
alter table public.documents add constraint documents_number_check check(number is null or number like 'DEMO-%' or number ~ '^(02|03|04|SM|PR)\.[0-9]+/ZISWAF-CTARSA/(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)/[0-9]{4}$');
create function office_private.allocate_document_number(p_family text) returns text language plpgsql security definer set search_path='' as $$
declare mode text; enabled boolean; seq bigint; yr integer; bucket integer;
begin
 select environment,writes_enabled into mode,enabled from office_private.release_state where singleton;
 if not enabled then raise exception 'Sistem sedang dalam freeze'; end if;
 if p_family not in ('02','03','04','SM','PR') then raise exception 'Keluarga nomor tidak valid'; end if;
 yr:=extract(year from now() at time zone 'Asia/Jakarta');
 bucket:=case when mode='production' then 0 else yr end;
 insert into office_private.document_counters as c values(p_family,bucket,1) on conflict(family,year) do update set last_value=c.last_value+1 returning last_value into seq;
 return case when mode='staging' then 'DEMO-' else '' end||p_family||'.'||lpad(seq::text,greatest(3,length(seq::text)),'0')||'/ZISWAF-CTARSA/'||to_char(now() at time zone 'Asia/Jakarta','FMRM')||'/'||yr;
end $$;
revoke all on function office_private.allocate_document_number(text) from public,anon,authenticated;

-- The original correspondence action is redefined in this migration below.
create or replace function public.office_document_action(p_id uuid,p_revision integer,p_action text,p_note text default '')
returns public.documents language plpgsql security definer set search_path='' as $$
declare r public.documents; actor text:=office_private.actor_role(); next_status text; v_family text;
begin
 if actor is null or not office_private.can_read_document(p_id) then raise exception 'Akses ditolak'; end if;
 select * into r from public.documents where id=p_id for update;
 if p_action in ('submit','archive','restore') then
  if actor not in ('administrator','secretariat','staff') or (actor='staff' and r.created_by<>auth.uid()) then raise exception 'Akses ditolak'; end if;
 elsif p_action in ('approve','reject') then
  if actor not in ('administrator','leadership') then raise exception 'Akses persetujuan ditolak'; end if;
 else raise exception 'Tindakan tidak valid'; end if;
 if r.revision is distinct from p_revision then raise exception 'Dokumen telah berubah. Muat ulang.'; end if;
 if p_action='submit' and r.status in ('draft','rejected') then next_status:='pending';
 elsif p_action='approve' and r.status='pending' then next_status:='approved';
 elsif p_action='reject' and r.status='pending' then next_status:='rejected';
 elsif p_action='archive' and r.status in ('draft','approved','rejected') then next_status:='archived';
 elsif p_action='restore' and r.status='archived' and r.archived_previous_status is not null then next_status:=r.archived_previous_status;
 else raise exception 'Status dokumen tidak mengizinkan tindakan ini'; end if;
 if p_action='approve' and r.number is null then
  select number_family into v_family from public.document_categories where id=r.category_id;
  r.number:=office_private.allocate_document_number(v_family);
 end if;
 update public.documents set number=r.number,status=next_status,archived_previous_status=case when p_action='archive' then r.status else null end,revision=revision+1,updated_at=now() where id=p_id returning * into r;
 if p_action in ('submit','approve','reject') then
  insert into public.approval_events(document_id,actor_id,action,note) values(p_id,auth.uid(),case p_action when 'submit' then 'submitted' when 'approve' then 'approved' else 'rejected' end,coalesce(p_note,''));
 end if;
 return r;
end $$;
create or replace function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','public.audit_events','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders','office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state'];
$$;
create or replace function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  if t in ('office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state') and not (saved.snapshot ? t) then continue; end if;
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
