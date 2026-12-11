-- Bill numbers you set up in Settings: prefix, optional date or date+time,
-- digits, when the count starts again, and the next number. One set of rules
-- for orders ("order") and one for hotel bills ("hotel").
--
-- The defaults give the same numbers as before (INV-0001, H-0001) and keep
-- counting from the same counters ('invoice', 'hotel_bill'). Dates use India
-- time. A number already in use is skipped, so a lowered "next number" can't
-- make a duplicate.

create table if not exists public.app_settings (
  id text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;
grant select, insert, update, delete on public.app_settings to service_role;
revoke all on public.app_settings from anon, authenticated;

-- Rules for one kind, with defaults filled in and unknown values dropped.
create or replace function public.numbering_config(p_kind text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_saved jsonb;
  v_cfg jsonb;
begin
  if p_kind not in ('order', 'hotel') then
    raise exception 'Unknown bill kind %', p_kind;
  end if;

  select value -> 'numbering' -> p_kind into v_saved from public.app_settings where id = 'app';

  v_cfg := jsonb_build_object(
    'prefix', case p_kind when 'order' then 'INV-' else 'H-' end,
    'date', '',
    'padding', 4,
    'reset', 'never'
  ) || coalesce(v_saved, '{}'::jsonb);

  if coalesce(v_cfg ->> 'date', '') not in ('', 'YYYYMMDD', 'YYMMDD', 'DDMMYY', 'DDMMYYYY', 'YYYYMM', 'YYYYMMDD-HH24MI') then
    v_cfg := v_cfg || '{"date": ""}';
  end if;
  if coalesce(v_cfg ->> 'reset', '') not in ('never', 'daily', 'monthly', 'yearly') then
    v_cfg := v_cfg || '{"reset": "never"}';
  end if;
  if (v_cfg ->> 'padding') !~ '^[1-8]$' then
    v_cfg := v_cfg || '{"padding": 4}';
  end if;

  return v_cfg;
end;
$$;

-- Counter row for a kind at a local time: one per day / month / year when the
-- count starts again, else the long-running one.
create or replace function public.numbering_counter_id(p_kind text, p_cfg jsonb, p_at timestamp)
returns text
language sql
stable
set search_path = public
as $$
  select case p_kind when 'order' then 'invoice' else 'hotel_bill' end
    || case p_cfg ->> 'reset'
         when 'daily' then ':' || to_char(p_at, 'YYYYMMDD')
         when 'monthly' then ':' || to_char(p_at, 'YYYYMM')
         when 'yearly' then ':' || to_char(p_at, 'YYYY')
         else ''
       end;
$$;

-- p_on: the bill's date (hotel bills can be dated earlier); null = now.
create or replace function public.next_document_number(p_kind text, p_on date default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg jsonb := public.numbering_config(p_kind);
  v_now timestamp := now() at time zone 'Asia/Kolkata';
  v_at timestamp := case when p_on is null then v_now else p_on + v_now::time end;
  v_counter text := public.numbering_counter_id(p_kind, v_cfg, v_at);
  v_date text := case when v_cfg ->> 'date' = '' then '' else to_char(v_at, v_cfg ->> 'date') || '-' end;
  v_padding int := (v_cfg ->> 'padding')::int;
  v_seq bigint;
  v_number text;
  v_tries int := 0;
begin
  loop
    insert into public.counters as c (id, sequence)
    values (v_counter, 1)
    on conflict (id) do update set sequence = c.sequence + 1
    returning c.sequence into v_seq;

    v_number := (v_cfg ->> 'prefix') || v_date || lpad(v_seq::text, greatest(v_padding, length(v_seq::text)), '0');

    exit when not (
      case p_kind
        when 'order' then exists (select 1 from public.deliveries where invoice_number = v_number)
        else exists (select 1 from public.hotel_bills where bill_number = v_number)
      end
    );

    v_tries := v_tries + 1;
    if v_tries >= 1000 then
      raise exception 'No free bill number found. Change the next number in Settings.';
    end if;
  end loop;

  return v_number;
end;
$$;

-- For Settings: the rules and the number the next bill will get (now).
create or replace function public.numbering_state(p_kind text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cfg jsonb := public.numbering_config(p_kind);
  v_counter text := public.numbering_counter_id(p_kind, v_cfg, now() at time zone 'Asia/Kolkata');
  v_seq bigint;
begin
  select sequence into v_seq from public.counters where id = v_counter;
  return v_cfg || jsonb_build_object('next', coalesce(v_seq, 0) + 1);
end;
$$;

-- Saves the rules for one kind and, when p_next is given, the next number
-- (for the current day / month / year when the count starts again).
create or replace function public.save_numbering(p_kind text, p_cfg jsonb, p_next bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg jsonb;
begin
  if p_kind not in ('order', 'hotel') then
    raise exception 'Unknown bill kind %', p_kind;
  end if;

  insert into public.app_settings as s (id, value)
  values ('app', jsonb_build_object('numbering', jsonb_build_object(p_kind, p_cfg)))
  on conflict (id) do update
    set value = jsonb_set(
          coalesce(s.value, '{}'::jsonb) || jsonb_build_object('numbering', coalesce(s.value -> 'numbering', '{}'::jsonb)),
          array['numbering', p_kind],
          p_cfg
        ),
        updated_at = now();

  if p_next is not null then
    if p_next < 1 then
      raise exception 'The next number must be 1 or more';
    end if;
    v_cfg := public.numbering_config(p_kind);
    insert into public.counters as c (id, sequence)
    values (public.numbering_counter_id(p_kind, v_cfg, now() at time zone 'Asia/Kolkata'), p_next - 1)
    on conflict (id) do update set sequence = excluded.sequence;
  end if;

  return public.numbering_state(p_kind);
end;
$$;

-- Hotel bills now take their number from the rules above (dated by the bill).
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
      public.next_document_number('hotel', v_date),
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

revoke execute on function public.numbering_config(text) from public, anon, authenticated;
revoke execute on function public.numbering_counter_id(text, jsonb, timestamp) from public, anon, authenticated;
revoke execute on function public.next_document_number(text, date) from public, anon, authenticated;
revoke execute on function public.numbering_state(text) from public, anon, authenticated;
revoke execute on function public.save_numbering(text, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.numbering_config(text) to service_role;
grant execute on function public.numbering_counter_id(text, jsonb, timestamp) to service_role;
grant execute on function public.next_document_number(text, date) to service_role;
grant execute on function public.numbering_state(text) to service_role;
grant execute on function public.save_numbering(text, jsonb, bigint) to service_role;
