-- Hotels module: hotels/restaurants supplied daily, each with a running
-- account (ledger). Separate from customers/deliveries on purpose.
--
-- The ledger is the single source of truth for a hotel's money:
--   balance = opening_balance + supply - payment - food +/- adjust
-- Bill-wise paid/due is computed from it (src/lib/ledger/allocate.js), never stored.

-- Hotels ---------------------------------------------------------------------

create table if not exists public.hotels (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  phone text,
  place text not null default '',
  payment_mode text not null default 'credit' check (payment_mode in ('daily', 'credit')),
  opening_balance numeric(12, 2) not null default 0,
  opening_balance_date date not null default current_date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hotels_name_idx on public.hotels (lower(name));

create trigger hotels_set_updated_at
before update on public.hotels
for each row execute function public.set_updated_at();

-- Supply bills ---------------------------------------------------------------

create table if not exists public.hotel_bills (
  id text primary key default gen_random_uuid()::text,
  hotel_id text not null references public.hotels (id) on delete cascade,
  bill_number text not null unique,
  date date not null default current_date,
  items jsonb not null default '[]'::jsonb,
  amount numeric(12, 2) not null check (amount > 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hotel_bills_hotel_date_idx on public.hotel_bills (hotel_id, date);

create trigger hotel_bills_set_updated_at
before update on public.hotel_bills
for each row execute function public.set_updated_at();

-- Ledger ---------------------------------------------------------------------

create table if not exists public.hotel_ledger (
  id text primary key default gen_random_uuid()::text,
  hotel_id text not null references public.hotels (id) on delete cascade,
  date date not null default current_date,
  type text not null check (type in ('supply', 'payment', 'food', 'adjust')),
  amount numeric(12, 2) not null check (amount > 0),
  direction text check (direction in ('plus', 'minus')),
  bill_id text references public.hotel_bills (id) on delete cascade,
  mode text check (mode in ('cash', 'upi')),
  allocated_to text[] not null default '{}',
  -- 'bill' = created by the supply bill form (supply entry, or the payment
  -- typed on a daily hotel's bill); 'manual' = added on the hotel page.
  source text not null default 'manual' check (source in ('manual', 'bill')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type <> 'adjust' or direction is not null),
  check (type <> 'payment' or mode is not null),
  check (type <> 'supply' or bill_id is not null)
);

create index if not exists hotel_ledger_hotel_date_idx on public.hotel_ledger (hotel_id, date, created_at);

-- One supply entry per bill, and at most one bill-form payment per bill:
-- retries can never create duplicates.
create unique index if not exists hotel_ledger_supply_bill_key
  on public.hotel_ledger (bill_id) where type = 'supply';
create unique index if not exists hotel_ledger_bill_payment_key
  on public.hotel_ledger (bill_id) where type = 'payment' and source = 'bill';

create trigger hotel_ledger_set_updated_at
before update on public.hotel_ledger
for each row execute function public.set_updated_at();

-- Bill numbers: H-0001, H-0002, ... -----------------------------------------

create or replace function public.next_hotel_bill_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  next_seq bigint;
begin
  insert into public.counters as c (id, sequence)
  values ('hotel_bill', 1)
  on conflict (id) do update set sequence = c.sequence + 1
  returning c.sequence into next_seq;

  return 'H-' || lpad(next_seq::text, 4, '0');
end;
$$;

-- Save a supply bill + its ledger entries in one transaction ----------------
-- p_bill:    { id, hotel_id, date, items, amount, note }  (id chosen by the
--            client, so a retried save updates instead of duplicating)
-- p_payment: null, or { amount, mode, note } for a daily hotel's payment
--            typed on the bill form (amount 0 / null removes it)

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
      public.next_hotel_bill_number(),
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

-- Security: server (service_role) only -------------------------------------

alter table public.hotels enable row level security;
alter table public.hotel_bills enable row level security;
alter table public.hotel_ledger enable row level security;

grant select, insert, update, delete
  on public.hotels, public.hotel_bills, public.hotel_ledger
  to service_role;
revoke all on public.hotels, public.hotel_bills, public.hotel_ledger from anon, authenticated;

revoke execute on function public.next_hotel_bill_number() from public, anon, authenticated;
revoke execute on function public.save_hotel_bill(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.next_hotel_bill_number() to service_role;
grant execute on function public.save_hotel_bill(jsonb, jsonb) to service_role;
