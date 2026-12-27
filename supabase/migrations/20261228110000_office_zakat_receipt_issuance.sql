begin;

alter table public.zakat_receipts drop constraint zakat_receipts_number_check;
alter table public.zakat_receipts add constraint zakat_receipts_number_check
  check (number is null or number like 'DEMO-%' or number ~ '^05\.[0-9]+/ZISWAF-CTARSA/[IVX]+/[0-9]{4}$');

create function public.office_issue_zakat_receipt(p_id uuid, p_data jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  release office_private.release_state;
  existing public.zakat_receipts;
  receipt_day date;
  receipt_year integer;
  counter_year integer;
  sequence_number bigint;
  issued_number text;
  gross numeric;
begin
  if office_private.actor_role() is distinct from 'administrator' then
    raise exception 'Akses administrator diperlukan';
  end if;
  if p_id is null or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>40000 then
    raise exception 'Data bukti setor tidak valid';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into existing from public.zakat_receipts where id=p_id;
  if found then
    if existing.created_by is distinct from auth.uid() or existing.number is null then
      raise exception 'ID bukti setor sudah digunakan';
    end if;
    return existing.id;
  end if;

  select * into strict release from office_private.release_state where singleton for share;
  if not release.writes_enabled then
    raise exception 'Sistem sedang dalam freeze';
  end if;
  if coalesce(p_data->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or exists (
      select 1 from unnest(array['period','name','address','contact','amil','words']) field
      where length(trim(coalesce(p_data->>field,''))) not between 1 and 500
    )
    or length(trim(coalesce(p_data->>'npwz','')))>120
    or length(trim(coalesce(p_data->>'npwp','')))>120
    or length(trim(coalesce(p_data->>'depositor','')))>500
    or jsonb_typeof(p_data->'items') is distinct from 'array' then
    raise exception 'Lengkapi data bukti setor';
  end if;
  if jsonb_array_length(p_data->'items') not between 1 and 50
    or exists (
      select 1 from jsonb_array_elements(p_data->'items') item
      where jsonb_typeof(item) is distinct from 'object'
        or length(trim(coalesce(item->>'object',''))) not between 1 and 160
        or length(trim(coalesce(item->>'description',''))) not between 1 and 500
        or length(trim(coalesce(item->>'via',''))) not between 1 and 160
        or coalesce(item->>'amount','') !~ '^[1-9][0-9]{0,14}$'
    ) then
    raise exception 'Rincian atau jumlah zakat tidak valid';
  end if;
  select sum((item->>'amount')::numeric) into gross from jsonb_array_elements(p_data->'items') item;
  if gross>=1000000000000000 then
    raise exception 'Total setoran melebihi batas';
  end if;

  receipt_day := (p_data->>'date')::date;
  receipt_year := extract(year from receipt_day);
  counter_year := case when release.environment='production' then 0 else receipt_year end;
  if release.environment='production' then
    update office_private.document_counters
      set last_value=last_value+1
      where family='05' and year=0
      returning last_value into sequence_number;
    if not found then
      raise exception 'Nomor terakhir Bukti Setor Zakat belum disiapkan';
    end if;
  else
    insert into office_private.document_counters as c (family,year,last_value) values ('05',counter_year,1)
      on conflict (family,year) do update set last_value=c.last_value+1 returning last_value into sequence_number;
  end if;
  issued_number := case when release.environment='staging' then 'DEMO-' else '' end ||
    '05.' || lpad(sequence_number::text,greatest(3,length(sequence_number::text)),'0') ||
    '/ZISWAF-CTARSA/' || to_char(receipt_day,'FMRM') || '/' || receipt_year;

  insert into public.zakat_receipts (
    id,created_by,division_id,number,receipt_date,period,muzaki_name,npwz,npwp,address,contact,amil,depositor,amount_words
  ) values (
    p_id,auth.uid(),office_private.actor_division(),issued_number,receipt_day,trim(p_data->>'period'),trim(p_data->>'name'),
    trim(p_data->>'npwz'),trim(p_data->>'npwp'),trim(p_data->>'address'),trim(p_data->>'contact'),
    trim(p_data->>'amil'),coalesce(nullif(trim(p_data->>'depositor'),''),trim(p_data->>'name')),trim(p_data->>'words')
  );
  insert into public.zakat_receipt_items (receipt_id,position,object,description,channel,amount_rupiah)
    select p_id,position,trim(item->>'object'),trim(item->>'description'),trim(item->>'via'),(item->>'amount')::bigint
    from jsonb_array_elements(p_data->'items') with ordinality as entry(item,position);
  insert into public.audit_events (actor_id,event) values (auth.uid(),'zakat_receipt.issued');
  return p_id;
end $$;

revoke all on function public.office_issue_zakat_receipt(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.office_issue_zakat_receipt(uuid,jsonb) to authenticated;

create or replace function public.office_release_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare release office_private.release_state;
begin
  if office_private.actor_role() is null then
    raise exception 'Akses ditolak';
  end if;
  select * into release from office_private.release_state where singleton;
  return jsonb_build_object(
    'environment', release.environment,
    'writes_enabled', release.writes_enabled,
    'updated_at', release.updated_at,
    'secretariat_modules_ready', (
      to_regclass('office_private.disposition_links') is not null
      and to_regclass('public.office_tasks') is not null
      and to_regclass('public.office_agenda') is not null
      and to_regclass('public.office_meeting_minutes') is not null
      and to_regclass('public.office_contacts') is not null
      and to_regclass('public.office_document_monitoring') is not null
    ),
    'zakat_receipt_ready', true
  );
end $$;

commit;
