begin;

create table public.office_message_demo (
 id uuid primary key,
 actor_id uuid not null references public.profiles(id),
 channel text not null check(channel in ('email','whatsapp')),
 mode text not null check(mode in ('sandbox','external')),
 subject text not null check(length(subject)<=200),
 body text not null check(length(body) between 1 and 2000),
 status text not null check(status in ('received_demo','sending','accepted','unknown')),
 created_at timestamptz not null default now(),
 check(subject like '[DEMO]%'),
 check((mode='sandbox')=(status='received_demo'))
);
create index office_message_demo_actor_idx on public.office_message_demo(actor_id,created_at desc);
alter table public.office_message_demo enable row level security;
revoke all on public.office_message_demo from public,anon,authenticated;
grant select on public.office_message_demo to authenticated;
create policy message_demo_owner on public.office_message_demo for select to authenticated using (
 (select office_private.actor_role()) in ('administrator','secretariat') and actor_id=(select auth.uid())
);

create function office_private.require_message_demo()
returns void language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from office_private.release_state where singleton and environment='staging' and writes_enabled)
 then raise exception 'Uji pemberitahuan hanya tersedia di staging aktif'; end if;
end $$;
revoke all on function office_private.require_message_demo() from public,anon,authenticated;

create function public.office_message_demo_send(p_id uuid,p_channel text,p_subject text,p_body text)
returns public.office_message_demo language plpgsql security definer set search_path='' as $$
declare item public.office_message_demo;
begin
 perform office_private.require_message_demo();
 if coalesce(office_private.actor_role(),'') not in ('administrator','secretariat') then raise exception 'Akses pemberitahuan ditolak'; end if;
 insert into public.office_message_demo(id,actor_id,channel,mode,subject,body,status)
 values(p_id,auth.uid(),p_channel,'sandbox','[DEMO] '||btrim(p_subject),btrim(p_body),'received_demo')
 on conflict(id) do nothing returning * into item;
 if not found then
  select * into item from public.office_message_demo where id=p_id and actor_id=auth.uid() and mode='sandbox'
    and channel=p_channel and subject='[DEMO] '||btrim(p_subject) and body=btrim(p_body);
  if not found then raise exception 'ID pesan sudah digunakan'; end if;
 else
  insert into public.audit_events(actor_id,event) values(auth.uid(),'message_demo.received');
 end if;
 return item;
end $$;

create function public.office_message_external_claim(p_id uuid,p_actor uuid,p_channel text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform office_private.require_message_demo();
 perform 1 from public.profiles p join public.divisions d on d.id=p.division_id
 where p.id=p_actor and p.active and d.active and p.role_id='administrator' for update of p;
 if not found then raise exception 'Akses admin diperlukan'; end if;
 if exists(select 1 from public.office_message_demo where id=p_id) then return false; end if;
 if (select count(*) from public.office_message_demo where actor_id=p_actor and mode='external'
     and created_at>now()-interval '10 minutes')>=5 then raise exception 'Batas pengiriman uji tercapai'; end if;
 insert into public.office_message_demo(id,actor_id,channel,mode,subject,body,status)
 values(p_id,p_actor,p_channel,'external','[DEMO] Uji pengiriman Tahap 09',
   case when p_channel='whatsapp' then 'Template tes Meta hello_world.' else 'Pesan fiktif uji SMTP ZISWAF.' end,'sending')
 on conflict(id) do nothing;
 return found;
end $$;

create function public.office_message_external_result(p_id uuid,p_accepted boolean)
returns void language plpgsql security definer set search_path='' as $$
declare owner uuid;
begin
 perform office_private.require_message_demo();
 update public.office_message_demo set status=case when p_accepted then 'accepted' else 'unknown' end
 where id=p_id and mode='external' and status='sending' returning actor_id into owner;
 if found then
  insert into public.audit_events(actor_id,event) values(owner,case when p_accepted then 'message_demo.provider_accepted' else 'message_demo.provider_unknown' end);
 end if;
end $$;

revoke all on function public.office_message_demo_send(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.office_message_demo_send(uuid,text,text,text) to authenticated;
revoke all on function public.office_message_external_claim(uuid,uuid,text),public.office_message_external_result(uuid,boolean) from public,anon,authenticated;
grant execute on function public.office_message_external_claim(uuid,uuid,text),public.office_message_external_result(uuid,boolean) to service_role;

create or replace function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','office_private.disposition_links','public.audit_events','public.office_tasks','public.office_agenda','public.office_meeting_minutes','public.office_contacts','public.office_document_monitoring','public.office_tte_demo','public.office_message_demo','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders','office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state'];
$$;

create or replace function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  if t in ('office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state','office_private.disposition_links','public.office_tasks','public.office_agenda','public.office_meeting_minutes','public.office_contacts','public.office_document_monitoring','public.office_tte_demo','public.office_message_demo') and not (saved.snapshot ? t) then continue; end if;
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
