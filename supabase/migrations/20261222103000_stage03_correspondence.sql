begin;
alter table public.documents add column revision integer not null default 0;
alter table public.documents add column archived_previous_status text check (archived_previous_status in ('draft','approved','rejected'));
create table office_private.document_counters (
 family text not null, year integer not null, last_value bigint not null check(last_value>0), primary key(family,year)
);
alter table office_private.document_counters enable row level security;
revoke all on office_private.document_counters from public, anon, authenticated;

create function public.office_save_document(p_id uuid,p_revision integer,p_data jsonb)
returns public.documents language plpgsql security definer set search_path='' as $$
declare r public.documents; actor text := office_private.actor_role();
begin
 if actor is null or actor not in ('administrator','secretariat','staff') then raise exception 'Akses perubahan ditolak'; end if;
 if not exists(select 1 from public.document_types where category_id=p_data->>'category_id' and code=p_data->>'type_code' and active) then raise exception 'Jenis dokumen tidak valid'; end if;
 if p_data->>'template_id' is not null and not exists(select 1 from public.document_templates where id=p_data->>'template_id' and active and category_id=p_data->>'category_id' and type_code=p_data->>'type_code') then raise exception 'Template tidak sesuai'; end if;
 if length(p_data::text)>2000000 then raise exception 'Isi draft terlalu besar'; end if;
 select * into r from public.documents where id=p_id for update;
 if not found then
  if p_revision is not null then raise exception 'Dokumen tidak ditemukan'; end if;
  insert into public.documents(id,category_id,type_code,division_id,created_by,subject,party,document_date,classification,note,expires_on,template_id,draft_content)
  values(p_id,p_data->>'category_id',p_data->>'type_code',office_private.actor_division(),auth.uid(),p_data->>'subject',p_data->>'party',(p_data->>'document_date')::date,p_data->>'classification',coalesce(p_data->>'note',''),nullif(p_data->>'expires_on','')::date,p_data->>'template_id',nullif(p_data->'draft_content','null'::jsonb)) returning * into r;
  return r;
 end if;
 if not office_private.can_read_document(p_id) or (actor not in ('administrator','secretariat') and r.created_by<>auth.uid()) then raise exception 'Akses perubahan ditolak'; end if;
 if r.revision is distinct from p_revision or r.status not in ('draft','rejected') or r.number is not null then raise exception 'Dokumen telah berubah atau terkunci. Muat ulang.'; end if;
 update public.documents set category_id=p_data->>'category_id',type_code=p_data->>'type_code',subject=p_data->>'subject',party=p_data->>'party',document_date=(p_data->>'document_date')::date,classification=p_data->>'classification',note=coalesce(p_data->>'note',''),expires_on=nullif(p_data->>'expires_on','')::date,template_id=p_data->>'template_id',draft_content=nullif(p_data->'draft_content','null'::jsonb),revision=revision+1,updated_at=now() where id=p_id returning * into r;
 return r;
end $$;

create function public.office_document_action(p_id uuid,p_revision integer,p_action text,p_note text default '')
returns public.documents language plpgsql security definer set search_path='' as $$
declare r public.documents; actor text:=office_private.actor_role(); next_status text; v_family text; seq bigint; yr integer;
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
  yr:=extract(year from now() at time zone 'Asia/Jakarta');
  insert into office_private.document_counters as c values(v_family,yr,1) on conflict (family,year) do update set last_value=c.last_value+1 returning last_value into seq;
  r.number:='DEMO-'||v_family||'.'||lpad(seq::text,greatest(3,length(seq::text)),'0')||'/ZISWAF-CTARSA/'||to_char(now() at time zone 'Asia/Jakarta','FMRM')||'/'||yr;
 end if;
 update public.documents set number=r.number,status=next_status,archived_previous_status=case when p_action='archive' then r.status else null end,revision=revision+1,updated_at=now() where id=p_id returning * into r;
 if p_action in ('submit','approve','reject') then
  insert into public.approval_events(document_id,actor_id,action,note) values(p_id,auth.uid(),case p_action when 'submit' then 'submitted' when 'approve' then 'approved' else 'rejected' end,coalesce(p_note,''));
 end if;
 return r;
end $$;

create function public.office_recipients() returns table(id uuid,display_name text,role_id text)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.role_id from public.profiles p join public.divisions d on d.id=p.division_id where p.active and d.active and office_private.actor_role() in ('administrator','secretariat','leadership') order by p.display_name;
$$;
create function public.office_disposition(p_id uuid,p_document uuid,p_recipient uuid,p_instructions text,p_complete boolean default false)
returns public.dispositions language plpgsql security definer set search_path='' as $$
declare r public.dispositions; actor text:=office_private.actor_role();
begin
 if actor is null or not office_private.can_read_document(p_document) then raise exception 'Akses ditolak'; end if;
 if p_complete then
  update public.dispositions set state='completed',completed_at=coalesce(completed_at,now()) where id=p_id and document_id=p_document and (recipient_id=auth.uid() or actor='administrator') returning * into r;
  if not found then raise exception 'Akses disposisi ditolak'; end if;
 else
  if actor not in ('administrator','secretariat','leadership') or length(trim(coalesce(p_instructions,''))) not between 1 and 5000 then raise exception 'Disposisi tidak valid'; end if;
  if not exists(select 1 from public.profiles p join public.divisions d on d.id=p.division_id where p.id=p_recipient and p.active and d.active) then raise exception 'Penerima tidak aktif'; end if;
  if exists(select 1 from public.documents where id=p_document and status='archived') then raise exception 'Dokumen diarsipkan'; end if;
  insert into public.dispositions(id,document_id,sender_id,recipient_id,instructions) values(p_id,p_document,auth.uid(),p_recipient,p_instructions) returning * into r;
  insert into public.document_access(document_id,profile_id,granted_by) values(p_document,p_recipient,auth.uid()) on conflict do nothing;
 end if;
 insert into public.audit_events(document_id,actor_id,event) values(p_document,auth.uid(),case when p_complete then 'disposition.completed' else 'disposition.created' end);
 return r;
end $$;

revoke all on function public.office_save_document(uuid,integer,jsonb),public.office_document_action(uuid,integer,text,text),public.office_recipients(),public.office_disposition(uuid,uuid,uuid,text,boolean) from public,anon;
grant execute on function public.office_save_document(uuid,integer,jsonb),public.office_document_action(uuid,integer,text,text),public.office_recipients(),public.office_disposition(uuid,uuid,uuid,text,boolean) to authenticated;


commit;
