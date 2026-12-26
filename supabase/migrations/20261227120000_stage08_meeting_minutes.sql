begin;

create table public.office_meeting_minutes (
  agenda_id uuid primary key references public.office_agenda(id),
  attendees text not null default '' check (length(attendees)<=4000),
  discussion text not null default '' check (length(discussion)<=20000),
  decisions text not null default '' check (length(decisions)<=12000),
  follow_up text not null default '' check (length(follow_up)<=12000),
  status text not null default 'draft' check (status in ('draft','final')),
  finalized_at timestamptz,
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  revision integer not null default 1,
  check ((status='final')=(finalized_at is not null))
);
alter table public.office_meeting_minutes enable row level security;
revoke all on public.office_meeting_minutes from public,anon,authenticated;
grant select on public.office_meeting_minutes to authenticated;
-- The agenda lookup uses the existing agenda RLS. Drafts are restricted further.
create policy scoped_meeting_minutes on public.office_meeting_minutes for select to authenticated
using (exists(select 1 from public.office_agenda a where a.id=agenda_id
  and (status='final' or a.organizer_id=(select auth.uid()) or (select office_private.actor_role())='administrator')));
create trigger release_minutes_guard before insert or update or delete on public.office_meeting_minutes
for each row execute function office_private.check_release_write();

create function public.office_meeting_minutes_save(
  p_agenda uuid,p_revision integer,p_attendees text,p_discussion text,p_decisions text,p_follow_up text,p_action text)
returns public.office_meeting_minutes
language plpgsql security definer set search_path='' as $$
declare meeting public.office_agenda; item public.office_meeting_minutes;
  actor text:=office_private.actor_role(); next_status text;
begin
  if actor is null then raise exception 'Akses notulen ditolak'; end if;
  if not exists(select 1 from office_private.release_state where singleton and writes_enabled) then
    raise exception 'Sistem sedang dalam freeze. Perubahan sementara ditutup.';
  end if;
  select * into meeting from public.office_agenda where id=p_agenda for update;
  if not found or (actor<>'administrator' and meeting.organizer_id<>auth.uid()) then
    raise exception 'Akses notulen ditolak';
  end if;
  if meeting.cancelled_at is not null then raise exception 'Agenda sudah dibatalkan'; end if;

  select * into item from public.office_meeting_minutes where agenda_id=p_agenda for update;
  if item.revision is distinct from p_revision then raise exception 'Notulen berubah. Muat ulang dan coba lagi.'; end if;
  if p_action='reopen' then
    if item.status is distinct from 'final' then raise exception 'Hanya notulen final yang dapat dibuka kembali'; end if;
    update public.office_meeting_minutes set status='draft',finalized_at=null,updated_by=auth.uid(),updated_at=now(),
      revision=revision+1 where agenda_id=p_agenda returning * into item;
  elsif p_action in ('save','finalize') then
    if item.status='final' then raise exception 'Buka kembali notulen final sebelum mengedit'; end if;
    if p_action='finalize' and (btrim(coalesce(p_attendees,''))='' or btrim(coalesce(p_discussion,''))='') then
      raise exception 'Isi peserta dan ringkasan pembahasan sebelum finalisasi';
    end if;
    next_status:=case when p_action='finalize' then 'final' else 'draft' end;
    insert into public.office_meeting_minutes as m
      (agenda_id,attendees,discussion,decisions,follow_up,status,finalized_at,updated_by)
    values(p_agenda,btrim(coalesce(p_attendees,'')),btrim(coalesce(p_discussion,'')),
      btrim(coalesce(p_decisions,'')),btrim(coalesce(p_follow_up,'')),next_status,
      case when next_status='final' then now() else null end,auth.uid())
    on conflict(agenda_id) do update set
      attendees=excluded.attendees,discussion=excluded.discussion,decisions=excluded.decisions,
      follow_up=excluded.follow_up,status=excluded.status,finalized_at=excluded.finalized_at,
      updated_by=excluded.updated_by,updated_at=now(),revision=m.revision+1 returning * into item;
  else
    raise exception 'Tindakan notulen tidak valid';
  end if;
  insert into public.audit_events(actor_id,event) values(auth.uid(),case p_action
    when 'finalize' then 'minutes.finalized' when 'reopen' then 'minutes.reopened' else 'minutes.saved' end);
  return item;
end $$;
revoke all on function public.office_meeting_minutes_save(uuid,integer,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.office_meeting_minutes_save(uuid,integer,text,text,text,text,text) to authenticated;

create or replace function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','office_private.disposition_links','public.audit_events','public.office_tasks','public.office_agenda','public.office_meeting_minutes','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders','office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state'];
$$;

create or replace function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  if t in ('office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state','office_private.disposition_links','public.office_tasks','public.office_agenda','public.office_meeting_minutes') and not (saved.snapshot ? t) then continue; end if;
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
