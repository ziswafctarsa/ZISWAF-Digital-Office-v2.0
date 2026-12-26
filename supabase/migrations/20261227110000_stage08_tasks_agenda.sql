begin;

create table public.office_tasks (
  id uuid primary key,
  created_by uuid not null references public.profiles(id),
  assignee_id uuid not null references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 200),
  notes text not null default '' check (length(notes) <= 5000),
  due_on date,
  priority text not null default 'normal' check (priority in ('normal','high','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','completed')),
  completed_at timestamptz,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  check ((status='completed')=(completed_at is not null))
);
create index office_tasks_assignee_idx on public.office_tasks(assignee_id,status,due_on);
create index office_tasks_creator_idx on public.office_tasks(created_by);
alter table public.office_tasks enable row level security;
revoke all on public.office_tasks from public, anon, authenticated;
grant select on public.office_tasks to authenticated;
create policy scoped_tasks on public.office_tasks for select to authenticated
using ((select office_private.actor_role()) is not null and
  ((select office_private.actor_role())='administrator' or (select auth.uid()) in (created_by,assignee_id)));
create trigger release_tasks_guard before insert or update or delete on public.office_tasks
for each row execute function office_private.check_release_write();

create table public.office_agenda (
  id uuid primary key,
  organizer_id uuid not null references public.profiles(id),
  division_id uuid not null references public.divisions(id),
  title text not null check (length(btrim(title)) between 1 and 200),
  notes text not null default '' check (length(notes) <= 5000),
  location text not null default '' check (length(location) <= 250),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  visibility text not null default 'division' check (visibility in ('private','division')),
  cancelled_at timestamptz,
  revision integer not null default 1,
  check (ends_at > starts_at)
);
create index office_agenda_range_idx on public.office_agenda(starts_at,ends_at);
create index office_agenda_division_idx on public.office_agenda(division_id);
alter table public.office_agenda enable row level security;
revoke all on public.office_agenda from public, anon, authenticated;
grant select on public.office_agenda to authenticated;
create policy scoped_agenda on public.office_agenda for select to authenticated
using ((select office_private.actor_role()) is not null and (
  organizer_id=(select auth.uid()) or (select office_private.actor_role())='administrator'
  or (visibility='division' and division_id=(select office_private.actor_division()))
));
create trigger release_agenda_guard before insert or update or delete on public.office_agenda
for each row execute function office_private.check_release_write();

create function public.office_task_people()
returns table(id uuid,display_name text)
language sql stable security definer set search_path='' as $$
  select p.id,p.display_name from public.profiles p join public.divisions d on d.id=p.division_id
  where p.active and d.active and office_private.actor_role() is not null and
    (p.id=auth.uid() or office_private.actor_role() in ('administrator','secretariat','leadership'))
  order by p.display_name,p.id;
$$;

create function public.office_task_names(p_ids uuid[])
returns table(id uuid,display_name text)
language sql stable security definer set search_path='' as $$
  select p.id,p.display_name from public.profiles p
  where p.id=any(p_ids) and office_private.actor_role() is not null and (
    p.id=auth.uid() or exists (
      select 1 from public.office_tasks t
      where p.id in (t.created_by,t.assignee_id) and
        (office_private.actor_role()='administrator' or auth.uid() in (t.created_by,t.assignee_id))
    )
  );
$$;

create function public.office_task_save(p_id uuid,p_revision integer,p_title text,p_notes text,
  p_assignee uuid,p_due_on date,p_priority text)
returns public.office_tasks language plpgsql security definer set search_path='' as $$
declare item public.office_tasks; actor text:=office_private.actor_role();
begin
  if actor is null then raise exception 'Akses tugas ditolak'; end if;
  if not exists(select 1 from office_private.release_state where singleton and writes_enabled) then
    raise exception 'Sistem sedang dalam freeze. Perubahan sementara ditutup.';
  end if;
  select * into item from public.office_tasks where id=p_id for update;
  if found then
    if item.created_by<>auth.uid() and actor<>'administrator' then raise exception 'Akses tugas ditolak'; end if;
    if item.revision is distinct from p_revision then raise exception 'Tugas berubah. Muat ulang dan coba lagi.'; end if;
    if item.status='completed' then raise exception 'Buka kembali tugas sebelum mengubah rinciannya'; end if;
  elsif p_revision is not null then
    raise exception 'Tugas tidak ditemukan';
  end if;
  if (item.id is null or item.assignee_id is distinct from p_assignee) and
    not exists(select 1 from public.office_task_people() p where p.id=p_assignee)
  then raise exception 'Penanggung jawab tidak tersedia'; end if;

  if item.id is null then
    insert into public.office_tasks(id,created_by,assignee_id,title,notes,due_on,priority)
    values(p_id,auth.uid(),p_assignee,btrim(p_title),coalesce(p_notes,''),p_due_on,p_priority)
    returning * into item;
  else
    update public.office_tasks set assignee_id=p_assignee,title=btrim(p_title),notes=coalesce(p_notes,''),
      due_on=p_due_on,priority=p_priority,revision=revision+1 where id=p_id returning * into item;
  end if;
  insert into public.audit_events(actor_id,event) values(auth.uid(),case when p_revision is null then 'task.created' else 'task.updated' end);
  return item;
end $$;

create function public.office_task_status(p_id uuid,p_revision integer,p_status text)
returns public.office_tasks language plpgsql security definer set search_path='' as $$
declare item public.office_tasks; actor text:=office_private.actor_role();
begin
  select * into item from public.office_tasks where id=p_id for update;
  if actor is null or not found or (actor<>'administrator' and auth.uid() not in (item.assignee_id,item.created_by)) then
    raise exception 'Akses tugas ditolak';
  end if;
  if not exists(select 1 from office_private.release_state where singleton and writes_enabled) then
    raise exception 'Sistem sedang dalam freeze. Perubahan sementara ditutup.';
  end if;
  if item.revision is distinct from p_revision then raise exception 'Tugas berubah. Muat ulang dan coba lagi.'; end if;
  if item.status=p_status then return item; end if;
  if item.status='completed' and (p_status is distinct from 'open' or (actor<>'administrator' and item.created_by<>auth.uid())) then
    raise exception 'Hanya pembuat atau administrator dapat membuka kembali tugas';
  end if;
  update public.office_tasks set status=p_status,completed_at=case when p_status='completed' then now() else null end,
    revision=revision+1 where id=p_id returning * into item;
  insert into public.audit_events(actor_id,event) values(auth.uid(),'task.'||item.status);
  return item;
end $$;

create function public.office_agenda_save(p_id uuid,p_revision integer,p_title text,p_notes text,p_location text,
  p_starts_at timestamptz,p_ends_at timestamptz,p_visibility text)
returns public.office_agenda language plpgsql security definer set search_path='' as $$
declare item public.office_agenda; actor text:=office_private.actor_role();
begin
  if actor is null then raise exception 'Akses agenda ditolak'; end if;
  if not exists(select 1 from office_private.release_state where singleton and writes_enabled) then
    raise exception 'Sistem sedang dalam freeze. Perubahan sementara ditutup.';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at then
    raise exception 'Waktu selesai harus setelah waktu mulai';
  end if;
  select * into item from public.office_agenda where id=p_id for update;
  if found then
    if item.organizer_id<>auth.uid() and actor<>'administrator' then raise exception 'Akses agenda ditolak'; end if;
    if item.revision is distinct from p_revision then raise exception 'Agenda berubah. Muat ulang dan coba lagi.'; end if;
    if item.cancelled_at is not null then raise exception 'Agenda sudah dibatalkan'; end if;
    update public.office_agenda set title=btrim(p_title),notes=coalesce(p_notes,''),location=coalesce(p_location,''),
      starts_at=p_starts_at,ends_at=p_ends_at,visibility=p_visibility,revision=revision+1
      where id=p_id returning * into item;
  else
    if p_revision is not null then raise exception 'Agenda tidak ditemukan'; end if;
    insert into public.office_agenda(id,organizer_id,division_id,title,notes,location,starts_at,ends_at,visibility)
    values(p_id,auth.uid(),office_private.actor_division(),btrim(p_title),coalesce(p_notes,''),coalesce(p_location,''),p_starts_at,p_ends_at,p_visibility)
    returning * into item;
  end if;
  insert into public.audit_events(actor_id,event) values(auth.uid(),case when p_revision is null then 'agenda.created' else 'agenda.updated' end);
  return item;
end $$;

create function public.office_agenda_cancel(p_id uuid,p_revision integer)
returns public.office_agenda language plpgsql security definer set search_path='' as $$
declare item public.office_agenda; actor text:=office_private.actor_role();
begin
  select * into item from public.office_agenda where id=p_id for update;
  if actor is null or not found or (actor<>'administrator' and item.organizer_id<>auth.uid()) then raise exception 'Akses agenda ditolak'; end if;
  if not exists(select 1 from office_private.release_state where singleton and writes_enabled) then
    raise exception 'Sistem sedang dalam freeze. Perubahan sementara ditutup.';
  end if;
  if item.revision is distinct from p_revision then raise exception 'Agenda berubah. Muat ulang dan coba lagi.'; end if;
  if item.cancelled_at is not null then return item; end if;
  update public.office_agenda set cancelled_at=now(),revision=revision+1 where id=p_id returning * into item;
  insert into public.audit_events(actor_id,event) values(auth.uid(),'agenda.cancelled');
  return item;
end $$;

revoke all on function public.office_task_people(),public.office_task_names(uuid[]),
  public.office_task_save(uuid,integer,text,text,uuid,date,text),public.office_task_status(uuid,integer,text),
  public.office_agenda_save(uuid,integer,text,text,text,timestamptz,timestamptz,text),public.office_agenda_cancel(uuid,integer)
from public,anon,authenticated;
grant execute on function public.office_task_people(),public.office_task_names(uuid[]),
  public.office_task_save(uuid,integer,text,text,uuid,date,text),public.office_task_status(uuid,integer,text),
  public.office_agenda_save(uuid,integer,text,text,text,timestamptz,timestamptz,text),public.office_agenda_cancel(uuid,integer)
to authenticated;

create or replace function office_private.backup_tables() returns text[] language sql immutable set search_path='' as $$
 select array['public.office_roles','public.divisions','public.profiles','public.document_categories','public.document_types','public.document_templates','public.documents','public.document_access','public.attachments','public.approval_events','public.dispositions','office_private.disposition_links','public.audit_events','public.office_tasks','public.office_agenda','public.zakat_receipts','public.zakat_receipt_items','office_private.document_counters','office_private.attachment_objects','office_private.drive_folders','office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state'];
$$;

create or replace function public.office_backup_verify(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare saved office_private.metadata_backups; t text; restored jsonb; name text;
begin
 if office_private.actor_role() is distinct from 'administrator' then raise exception 'Akses administrator diperlukan'; end if;
 select * into saved from office_private.metadata_backups where id=p_id;
 if not found then raise exception 'Snapshot tidak ditemukan'; end if;
 foreach t in array office_private.backup_tables() loop
  if t in ('office_private.legacy_drive_sources','public.historical_archive','office_private.archive_batches','office_private.release_state','office_private.disposition_links','public.office_tasks','public.office_agenda') and not (saved.snapshot ? t) then continue; end if;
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
