-- ZISWAF Digital Office, Stage 02: initial database and read-only staging access.
-- Workflow mutations, official numbers and Drive access are later roadmap gates.
begin;
create schema office_private;
revoke all on schema office_private from public, anon, authenticated;
grant usage on schema office_private to authenticated;

create table public.office_roles (
 id text primary key check (id in ('administrator','secretariat','staff','leadership','reviewer')),
 label text not null unique
);
create table public.divisions (
 id uuid primary key default gen_random_uuid(), code text not null unique,
 name text not null, active boolean not null default true
);
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check (length(trim(display_name)) between 1 and 160),
 role_id text not null references public.office_roles(id),
 division_id uuid not null references public.divisions(id),
 active boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.document_categories (
 id text primary key, label text not null unique, number_family text not null unique
);
create table public.document_types (
 category_id text not null references public.document_categories(id), code text not null,
 label text not null, active boolean not null default true,
 primary key (category_id,code)
);
create table public.document_templates (
 id text primary key, category_id text not null, type_code text not null, title text not null,
 version integer not null default 1 check (version > 0), active boolean not null default true,
 foreign key (category_id,type_code) references public.document_types(category_id,code)
);
create table public.documents (
 id uuid primary key default gen_random_uuid(),
 category_id text not null, type_code text not null,
 division_id uuid not null references public.divisions(id),
 created_by uuid not null references public.profiles(id), assigned_to uuid references public.profiles(id),
 number text unique check (number is null or number like 'DEMO-%'),
 subject text not null check (length(trim(subject)) between 1 and 500),
 party text not null check (length(trim(party)) between 1 and 500),
 document_date date not null, expires_on date,
 status text not null default 'draft' check (status in ('draft','pending','approved','rejected','archived')),
 classification text not null default 'internal' check (classification in ('internal','restricted')),
 note text not null default '', template_id text references public.document_templates(id),
 draft_content jsonb check (draft_content is null or jsonb_typeof(draft_content)='object'),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key (category_id,type_code) references public.document_types(category_id,code)
);
create index documents_division_idx on public.documents(division_id);
create index documents_creator_idx on public.documents(created_by);
create index documents_assignee_idx on public.documents(assigned_to);
create index documents_category_date_idx on public.documents(category_id,document_date desc);
create table public.document_access (
 document_id uuid not null references public.documents(id) on delete cascade,
 profile_id uuid not null references public.profiles(id) on delete cascade,
 granted_by uuid not null references public.profiles(id), granted_at timestamptz not null default now(),
 primary key(document_id,profile_id)
);
create index document_access_profile_idx on public.document_access(profile_id);
create table public.attachments (
 id uuid primary key default gen_random_uuid(), document_id uuid not null references public.documents(id) on delete cascade,
 filename text not null check(length(trim(filename)) between 1 and 255), mime_type text,
 size_bytes bigint not null check(size_bytes between 1 and 50000000),
 created_at timestamptz not null default now()
);
create index attachments_document_idx on public.attachments(document_id);
-- Provider object identifiers are not exposed through the Data API.
create table office_private.attachment_objects (
 attachment_id uuid primary key references public.attachments(id) on delete cascade,
 provider text not null default 'google_drive' check(provider='google_drive'), object_id text not null unique
);
create table public.approval_events (
 id uuid primary key default gen_random_uuid(), document_id uuid not null references public.documents(id),
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('submitted','approved','rejected')), note text not null default '',
 created_at timestamptz not null default now()
);
create index approval_events_document_idx on public.approval_events(document_id);
create table public.dispositions (
 id uuid primary key default gen_random_uuid(), document_id uuid not null references public.documents(id),
 sender_id uuid not null references public.profiles(id), recipient_id uuid not null references public.profiles(id),
 instructions text not null, state text not null default 'open' check(state in ('open','completed')),
 created_at timestamptz not null default now(), completed_at timestamptz
);
create index dispositions_document_idx on public.dispositions(document_id);
create table public.audit_events (
 id uuid primary key default gen_random_uuid(), document_id uuid references public.documents(id),
 actor_id uuid references public.profiles(id), event text not null,
 created_at timestamptz not null default now()
);
create index audit_events_document_idx on public.audit_events(document_id);
-- Receipt foundation is intentionally distinct from the five correspondence registers.
create table public.zakat_receipts (
 id uuid primary key default gen_random_uuid(), created_by uuid not null references public.profiles(id),
 division_id uuid not null references public.divisions(id),
 number text unique check (number is null or number like 'DEMO-%'), receipt_date date not null,
 period text not null, muzaki_name text not null, npwz text, npwp text, address text, contact text,
 amil text, depositor text, amount_words text, created_at timestamptz not null default now()
);
create index zakat_receipts_creator_idx on public.zakat_receipts(created_by);
create table public.zakat_receipt_items (
 id uuid primary key default gen_random_uuid(), receipt_id uuid not null references public.zakat_receipts(id) on delete cascade,
 position integer not null check(position > 0), object text not null, description text not null, channel text not null,
 amount_rupiah bigint not null check(amount_rupiah between 1 and 999999999999999), unique(receipt_id,position)
);

insert into public.office_roles values
 ('administrator','Administrator'),('secretariat','Sekretariat'),('staff','Staf'),('leadership','Pimpinan'),('reviewer','Pemeriksa');
insert into public.divisions(code,name) values ('secretariat','Sekretariat'),('program','Program');
insert into public.document_categories values
 ('incoming','Surat Masuk','SM'),('outgoing','Surat Keluar','03'),('director','Surat Direktur','02'),('contract','Surat Kontraktual','04'),('proposal','Proposal Bantuan','PR');
insert into public.document_types(category_id,code,label) values
 ('incoming','surat-dinas','Surat Dinas'),('incoming','undangan','Undangan'),('incoming','permohonan','Permohonan'),
 ('outgoing','sk','SK'),('outgoing','sip','SIP'),('outgoing','surat-dinas','Surat Dinas'),('outgoing','surat-tugas','Surat Tugas'),('outgoing','memo','Memo Internal'),
 ('director','sk-direktur','SK Direktur'),('contract','ppp','PPP'),('contract','spk','SPK'),
 ('proposal','pendidikan','Bantuan Pendidikan'),('proposal','kemanusiaan','Bantuan Kemanusiaan'),('proposal','kesehatan','Bantuan Kesehatan'),('proposal','lainnya','Lainnya');
insert into public.document_templates(id,category_id,type_code,title) values
 ('undangan','outgoing','surat-dinas','Undangan Rapat'),('donasi','outgoing','surat-dinas','Permohonan Donasi'),('kerjasama','outgoing','surat-dinas','Permohonan Kerjasama'),
 ('laporan','outgoing','surat-dinas','Laporan Kegiatan'),('pemberitahuan','outgoing','surat-dinas','Surat Pemberitahuan'),('terima-kasih','outgoing','surat-dinas','Ucapan Terima Kasih'),
 ('keterangan','outgoing','surat-dinas','Surat Keterangan'),('tugas','outgoing','surat-tugas','Surat Tugas'),('sip','outgoing','sip','Surat Izin Prinsip'),
 ('sk','outgoing','sk','Surat Keputusan'),('sk-direktur','director','sk-direktur','SK Direktur'),('memo','outgoing','memo','Memo Internal'),
 ('ppp','contract','ppp','Perjanjian Pelaksanaan Program (PPP)'),('spk','contract','spk','Surat Perintah Kerja (SPK)'),
 ('proposal-pendidikan','proposal','pendidikan','Proposal Bantuan Pendidikan'),('proposal-kemanusiaan','proposal','kemanusiaan','Proposal Bantuan Kemanusiaan'),
 ('proposal-kesehatan','proposal','kesehatan','Proposal Bantuan Kesehatan'),('proposal-lainnya','proposal','lainnya','Proposal Bantuan Lainnya');

-- Security-definer lookup functions remain in an unexposed schema; fixed search_path and qualified references.
create function office_private.actor_role() returns text language sql stable security definer set search_path='' as $$
 select p.role_id from public.profiles p join public.divisions d on d.id=p.division_id
 where p.id=(select auth.uid()) and p.active and d.active;
$$;
create function office_private.actor_division() returns uuid language sql stable security definer set search_path='' as $$
 select p.division_id from public.profiles p join public.divisions d on d.id=p.division_id
 where p.id=(select auth.uid()) and p.active and d.active;
$$;
create function office_private.can_read_document(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from public.documents d join public.profiles p on p.id=(select auth.uid())
  join public.divisions v on v.id=p.division_id
  where d.id=target and p.active and v.active and (
   p.role_id='administrator' or d.created_by=p.id or d.assigned_to=p.id
   or exists(select 1 from public.document_access a where a.document_id=d.id and a.profile_id=p.id)
   or (d.classification='internal' and (p.role_id='secretariat' or d.division_id=p.division_id))
  )
 );
$$;
create function office_private.can_read_receipt(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.zakat_receipts r join public.profiles p on p.id=(select auth.uid())
 join public.divisions d on d.id=p.division_id where r.id=target and p.active and d.active and (p.role_id='administrator' or r.created_by=p.id));
$$;
revoke all on all functions in schema office_private from public, anon, authenticated;
grant execute on function office_private.actor_role(), office_private.actor_division(), office_private.can_read_document(uuid), office_private.can_read_receipt(uuid) to authenticated;

-- Explicit table grants and RLS. Authenticated staging is read-only until Stage 03.
do $$ declare t text; begin
 foreach t in array array['office_roles','divisions','profiles','document_categories','document_types','document_templates','documents','document_access','attachments','approval_events','dispositions','audit_events','zakat_receipts','zakat_receipt_items'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public, anon, authenticated',t);
  execute format('grant select on table public.%I to authenticated',t);
 end loop;
end $$;
alter table office_private.attachment_objects enable row level security;
revoke all on table office_private.attachment_objects from public,anon,authenticated;
create policy active_roles on public.office_roles for select to authenticated using ((select office_private.actor_role()) is not null);
create policy active_divisions on public.divisions for select to authenticated using ((select office_private.actor_role()) in ('administrator','secretariat') or id=(select office_private.actor_division()));
create policy own_profile on public.profiles for select to authenticated using ((select office_private.actor_role()) is not null and (id=(select auth.uid()) or (select office_private.actor_role())='administrator'));
create policy active_categories on public.document_categories for select to authenticated using ((select office_private.actor_role()) is not null);
create policy active_types on public.document_types for select to authenticated using ((select office_private.actor_role()) is not null);
create policy active_templates on public.document_templates for select to authenticated using ((select office_private.actor_role()) is not null);
create policy scoped_documents on public.documents for select to authenticated using (office_private.can_read_document(id));
create policy scoped_document_access on public.document_access for select to authenticated using (office_private.can_read_document(document_id) and (profile_id=(select auth.uid()) or (select office_private.actor_role())='administrator'));
create policy scoped_attachments on public.attachments for select to authenticated using (office_private.can_read_document(document_id));
create policy scoped_approvals on public.approval_events for select to authenticated using (office_private.can_read_document(document_id));
create policy scoped_dispositions on public.dispositions for select to authenticated using (office_private.can_read_document(document_id) and ((select office_private.actor_role())='administrator' or sender_id=(select auth.uid()) or recipient_id=(select auth.uid())));
create policy scoped_audit on public.audit_events for select to authenticated using ((select office_private.actor_role())='administrator' or ((select office_private.actor_role())='reviewer' and document_id is not null and office_private.can_read_document(document_id)));
create policy scoped_receipts on public.zakat_receipts for select to authenticated using (office_private.can_read_receipt(id));
create policy scoped_receipt_items on public.zakat_receipt_items for select to authenticated using (office_private.can_read_receipt(receipt_id));

-- Audit trigger is private and cannot be invoked through the browser API.
create function office_private.audit_document() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_events(document_id,actor_id,event) values(new.id,(select p.id from public.profiles p where p.id=(select auth.uid())),lower(TG_OP));
 return new;
end;
$$;
revoke all on function office_private.audit_document() from public,anon,authenticated;
create trigger document_audit after insert or update on public.documents for each row execute function office_private.audit_document();
commit;
