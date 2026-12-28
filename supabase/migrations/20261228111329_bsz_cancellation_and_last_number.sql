begin;

alter table public.zakat_receipts
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references public.profiles(id),
  add column cancellation_reason text,
  add constraint zakat_receipt_cancellation_complete check (
    (cancelled_at is null and cancelled_by is null and cancellation_reason is null)
    or (
      number is not null and cancelled_at is not null and cancelled_by is not null
      and cancellation_reason is not null and length(trim(cancellation_reason)) between 3 and 500
    )
  );

-- Only this administrator RPC can mark an issued receipt as cancelled.
create function public.office_cancel_zakat_receipt(p_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  reason text := trim(coalesce(p_reason,''));
  receipt public.zakat_receipts;
begin
  if office_private.actor_role() is distinct from 'administrator' then
    raise exception 'Akses administrator diperlukan';
  end if;
  if not exists(select 1 from office_private.release_state where singleton and writes_enabled for share) then
    raise exception 'Sistem sedang dalam freeze';
  end if;
  if length(reason) not between 3 and 500 then
    raise exception 'Masukkan alasan pembatalan 3–500 karakter';
  end if;

  select * into receipt from public.zakat_receipts where id=p_id for update;
  if not found or receipt.number is null then
    raise exception 'Bukti Setor Zakat terbit tidak ditemukan';
  end if;
  if receipt.cancelled_at is not null then
    return receipt.id;
  end if;
  update public.zakat_receipts
    set cancelled_at=now(),cancelled_by=auth.uid(),cancellation_reason=reason
    where id=receipt.id;
  insert into public.audit_events(actor_id,event) values (auth.uid(),'zakat_receipt.cancelled');
  return receipt.id;
end $$;

create function public.office_zakat_receipt_last_number() returns text
language plpgsql stable security definer set search_path='' as $$
declare
  production boolean;
  counter_year integer;
  last_sequence bigint;
  number_prefix text;
  issued_number text;
begin
  if office_private.actor_role() is distinct from 'administrator' then
    raise exception 'Akses administrator diperlukan';
  end if;
  select environment='production' into strict production from office_private.release_state where singleton;
  counter_year := case when production then 0 else extract(year from now() at time zone 'Asia/Jakarta')::integer end;
  select last_value into last_sequence from office_private.document_counters where family='05' and year=counter_year;
  if last_sequence is null then return null; end if;
  number_prefix := case when production then '' else 'DEMO-' end ||
    '05.' || lpad(last_sequence::text,greatest(3,length(last_sequence::text)),'0');
  select number into issued_number from public.zakat_receipts
    where split_part(number,'/',1)=number_prefix
      and (production or extract(year from receipt_date)=counter_year)
    order by created_at desc limit 1;
  return coalesce(issued_number,number_prefix);
end $$;

revoke all on function public.office_cancel_zakat_receipt(uuid,text),public.office_zakat_receipt_last_number() from public,anon,authenticated;
grant execute on function public.office_cancel_zakat_receipt(uuid,text),public.office_zakat_receipt_last_number() to authenticated;

commit;
