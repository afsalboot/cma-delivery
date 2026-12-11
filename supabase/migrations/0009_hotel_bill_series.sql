-- Each hotel gets its own bill numbers: its own prefix (e.g. RNF- for
-- Rice N Fish) and its own count. Delivery orders keep one common series.
-- The date, digits and "start from 1 again" rules for hotel bills still come
-- from Settings (numbering 'hotel').

alter table public.hotels add column if not exists bill_prefix text;

-- A prefix from the hotel's name: first letters of its words (RNF), or the
-- first three letters of a one-word name (SAR). A number is added if another
-- hotel already uses it (RNF2-).
create or replace function public.hotel_default_prefix(p_name text, p_id text default null)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_words text[] := regexp_split_to_array(upper(regexp_replace(coalesce(p_name, ''), '[^A-Za-z0-9 ]', '', 'g')), '\s+');
  v_base text := '';
  v_word text;
  v_try text;
  v_n int := 1;
begin
  v_words := array_remove(v_words, '');
  if coalesce(array_length(v_words, 1), 0) = 0 then
    v_base := 'H';
  elsif array_length(v_words, 1) = 1 then
    v_base := left(v_words[1], 3);
  else
    foreach v_word in array v_words loop
      v_base := v_base || left(v_word, 1);
    end loop;
    v_base := left(v_base, 6);
  end if;

  v_try := v_base || '-';
  while exists (
    select 1 from public.hotels
    where upper(bill_prefix) = upper(v_try) and (p_id is null or id::text <> p_id)
  ) loop
    v_n := v_n + 1;
    v_try := v_base || v_n || '-';
  end loop;

  return v_try;
end;
$$;

create or replace function public.hotels_fill_bill_prefix()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(trim(new.bill_prefix), '') = '' then
    new.bill_prefix := public.hotel_default_prefix(new.name, new.id::text);
  end if;
  return new;
end;
$$;

drop trigger if exists hotels_fill_bill_prefix on public.hotels;
create trigger hotels_fill_bill_prefix
  before insert or update of bill_prefix on public.hotels
  for each row execute function public.hotels_fill_bill_prefix();

-- Existing hotels get a prefix now.
do $$
declare
  v_hotel record;
begin
  for v_hotel in select id, name from public.hotels where coalesce(trim(bill_prefix), '') = '' order by created_at loop
    update public.hotels set bill_prefix = public.hotel_default_prefix(v_hotel.name, v_hotel.id::text) where id = v_hotel.id;
  end loop;
end;
$$;

alter table public.hotels alter column bill_prefix set not null;
create unique index if not exists hotels_bill_prefix_key on public.hotels (upper(bill_prefix));

-- One hotel's counter at a local time (per day / month / year when the count
-- starts again).
create or replace function public.hotel_bill_counter_id(p_hotel text, p_cfg jsonb, p_at timestamp)
returns text
language sql
stable
set search_path = public
as $$
  select 'hotel_bill:' || p_hotel
    || case p_cfg ->> 'reset'
         when 'daily' then ':' || to_char(p_at, 'YYYYMMDD')
         when 'monthly' then ':' || to_char(p_at, 'YYYYMM')
         when 'yearly' then ':' || to_char(p_at, 'YYYY')
         else ''
       end;
$$;

-- Each hotel carries on from the bills it already has (Rice N Fish has 2,
-- so its next is RNF-0003).
insert into public.counters (id, sequence)
select public.hotel_bill_counter_id(h.id::text, public.numbering_config('hotel'), now() at time zone 'Asia/Kolkata'), count(b.id)
from public.hotels h
join public.hotel_bills b on b.hotel_id = h.id
group by h.id
on conflict (id) do nothing;

-- p_hotel: for hotel bills, whose series to use. Orders ignore it.
drop function if exists public.next_document_number(text, date);
create or replace function public.next_document_number(p_kind text, p_on date default null, p_hotel text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg jsonb := public.numbering_config(p_kind);
  v_now timestamp := now() at time zone 'Asia/Kolkata';
  v_at timestamp := case when p_on is null then v_now else p_on + v_now::time end;
  v_counter text;
  v_prefix text := v_cfg ->> 'prefix';
  v_date text := case when v_cfg ->> 'date' = '' then '' else to_char(v_at, v_cfg ->> 'date') || '-' end;
  v_padding int := (v_cfg ->> 'padding')::int;
  v_seq bigint;
  v_number text;
  v_tries int := 0;
begin
  if p_kind = 'hotel' and p_hotel is not null then
    select bill_prefix into v_prefix from public.hotels where id::text = p_hotel;
    if not found then
      raise exception 'Hotel not found';
    end if;
    v_counter := public.hotel_bill_counter_id(p_hotel, v_cfg, v_at);
  else
    v_counter := public.numbering_counter_id(p_kind, v_cfg, v_at);
  end if;

  loop
    insert into public.counters as c (id, sequence)
    values (v_counter, 1)
    on conflict (id) do update set sequence = c.sequence + 1
    returning c.sequence into v_seq;

    v_number := coalesce(v_prefix, '') || v_date || lpad(v_seq::text, greatest(v_padding, length(v_seq::text)), '0');

    exit when not (
      case p_kind
        when 'order' then exists (select 1 from public.deliveries where invoice_number = v_number)
        else exists (select 1 from public.hotel_bills where bill_number = v_number)
      end
    );

    v_tries := v_tries + 1;
    if v_tries >= 1000 then
      raise exception 'No free bill number found. Change the next number.';
    end if;
  end loop;

  return v_number;
end;
$$;

-- One hotel's prefix, the shared rules, and the number its next bill gets.
create or replace function public.hotel_numbering_state(p_hotel text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cfg jsonb := public.numbering_config('hotel');
  v_prefix text;
  v_seq bigint;
begin
  select bill_prefix into v_prefix from public.hotels where id::text = p_hotel;
  if not found then
    raise exception 'Hotel not found';
  end if;
  select sequence into v_seq from public.counters
  where id = public.hotel_bill_counter_id(p_hotel, v_cfg, now() at time zone 'Asia/Kolkata');
  return v_cfg || jsonb_build_object('prefix', v_prefix, 'next', coalesce(v_seq, 0) + 1);
end;
$$;

-- Sets the number one hotel's next bill gets (for the current period when
-- the count starts again).
create or replace function public.save_hotel_bill_next(p_hotel text, p_next bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_next is null or p_next < 1 then
    raise exception 'The next number must be 1 or more';
  end if;
  if not exists (select 1 from public.hotels where id::text = p_hotel) then
    raise exception 'Hotel not found';
  end if;

  insert into public.counters as c (id, sequence)
  values (public.hotel_bill_counter_id(p_hotel, public.numbering_config('hotel'), now() at time zone 'Asia/Kolkata'), p_next - 1)
  on conflict (id) do update set sequence = excluded.sequence;

  return public.hotel_numbering_state(p_hotel);
end;
$$;

-- Hotel bills take the next number of their own hotel's series.
create or replace function public.save_hotel_bill(p_bill jsonb, p_payment jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := coalesce(nullif(p_bill ->> 'id', ''), gen_random_uuid()::text);
  v_hotel text := p_bill ->> 'hotel_id';
  v_date date := coalesce(nullif(p_bill ->> 'date', '')::date, current_date);
  v_amount numeric(12, 2) := round((p_bill ->> 'amount')::numeric, 2);
  v_pay numeric(12, 2) := round(coalesce(nullif(p_payment ->> 'amount', '')::numeric, 0), 2);
  v_bill public.hotel_bills;
begin
  if v_amount is null or v_amount <= 0 then
    raise exception 'Bill amount must be above 0';
  end if;

  -- Edit (or a retried create): update in place and keep the bill number.
  update public.hotel_bills
    set date = v_date,
        items = coalesce(p_bill -> 'items', '[]'::jsonb),
        amount = v_amount,
        note = coalesce(p_bill ->> 'note', '')
    where id = v_id
  returning * into v_bill;

  if not found then
    if v_hotel is null or not exists (select 1 from public.hotels where id = v_hotel) then
      raise exception 'Hotel not found';
    end if;

    insert into public.hotel_bills (id, hotel_id, bill_number, date, items, amount, note)
    values (
      v_id,
      v_hotel,
      public.next_document_number('hotel', v_date, v_hotel),
      v_date,
      coalesce(p_bill -> 'items', '[]'::jsonb),
      v_amount,
      coalesce(p_bill ->> 'note', '')
    )
    returning * into v_bill;
  end if;

  insert into public.hotel_ledger (hotel_id, date, type, amount, bill_id, source, note)
  values (v_bill.hotel_id, v_bill.date, 'supply', v_bill.amount, v_bill.id, 'bill', '')
  on conflict (bill_id) where type = 'supply' do update
    set date = excluded.date, amount = excluded.amount;

  if p_payment is not null then
    if v_pay > 0 then
      insert into public.hotel_ledger (hotel_id, date, type, amount, bill_id, mode, allocated_to, source, note)
      values (
        v_bill.hotel_id,
        v_bill.date,
        'payment',
        v_pay,
        v_bill.id,
        coalesce(nullif(p_payment ->> 'mode', ''), 'cash'),
        array[v_bill.id],
        'bill',
        coalesce(p_payment ->> 'note', '')
      )
      on conflict (bill_id) where type = 'payment' and source = 'bill' do update
        set date = excluded.date,
            amount = excluded.amount,
            mode = excluded.mode,
            note = excluded.note;
    else
      delete from public.hotel_ledger
      where bill_id = v_bill.id and type = 'payment' and source = 'bill';
    end if;
  end if;

  return to_jsonb(v_bill);
end;
$$;

revoke execute on function public.hotel_default_prefix(text, text) from public, anon, authenticated;
revoke execute on function public.hotel_bill_counter_id(text, jsonb, timestamp) from public, anon, authenticated;
revoke execute on function public.next_document_number(text, date, text) from public, anon, authenticated;
revoke execute on function public.hotel_numbering_state(text) from public, anon, authenticated;
revoke execute on function public.save_hotel_bill_next(text, bigint) from public, anon, authenticated;
grant execute on function public.hotel_default_prefix(text, text) to service_role;
grant execute on function public.hotel_bill_counter_id(text, jsonb, timestamp) to service_role;
grant execute on function public.next_document_number(text, date, text) to service_role;
grant execute on function public.hotel_numbering_state(text) to service_role;
grant execute on function public.save_hotel_bill_next(text, bigint) to service_role;
