-- Delivery Manager schema (migrated from MongoDB).
-- IDs are text so existing MongoDB ObjectIds are preserved; new rows get UUIDs.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Customers ------------------------------------------------------------------

create table public.customers (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  normalized_name text,
  phone text,
  place text not null default '',
  normalized_place text,
  total_credit double precision not null default 0 check (total_credit >= 0),
  customer_credit_balance double precision not null default 0 check (customer_credit_balance >= 0),
  total_orders integer not null default 0,
  total_spent double precision not null default 0,
  last_order_date timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index customers_phone_key on public.customers (phone) where phone is not null;
create index customers_name_place_idx on public.customers (normalized_name, normalized_place);
create index customers_created_at_idx on public.customers (created_at desc);

create trigger customers_set_updated_at
before update on public.customers
for each row execute function public.set_updated_at();

-- Deliveries -----------------------------------------------------------------

create table public.deliveries (
  id text primary key default gen_random_uuid()::text,
  invoice_number text not null unique,
  customer_id text not null references public.customers (id) on delete cascade,
  delivery_date timestamptz not null default now(),
  place text not null default '',
  items jsonb not null default '[]'::jsonb,
  total_amount double precision not null,
  paid_amount double precision not null default 0,
  credit_amount double precision not null default 0,
  customer_credit double precision not null default 0,
  change_given double precision not null default 0,
  delivery_boy_payout_amount double precision not null default 10,
  delivery_boy_payout_paid boolean not null default false,
  delivery_boy_payout_paid_at timestamptz,
  payment_method text check (
    payment_method in ('CASH', 'GPAY', 'CREDIT', 'SHOP_CREDIT', 'CUSTOMER_CREDIT', 'MIXED')
  ),
  payment_status text not null default 'PENDING' check (
    payment_status in ('PENDING', 'PAID', 'PARTIAL', 'CREDIT')
  ),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index deliveries_customer_idx on public.deliveries (customer_id, created_at);
create index deliveries_created_at_idx on public.deliveries (created_at desc);
create index deliveries_customer_credit_idx on public.deliveries (customer_credit) where customer_credit > 0;
create index deliveries_credit_amount_idx on public.deliveries (credit_amount) where credit_amount > 0;

create trigger deliveries_set_updated_at
before update on public.deliveries
for each row execute function public.set_updated_at();

-- Transactions ---------------------------------------------------------------

create table public.transactions (
  id text primary key default gen_random_uuid()::text,
  delivery_id text not null references public.deliveries (id) on delete cascade,
  customer_id text not null references public.customers (id) on delete cascade,
  amount double precision not null,
  type text not null check (
    type in ('PAYMENT', 'PAYMENT_RECEIVED', 'CREDIT', 'CUSTOMER_CREDIT', 'CHANGE_GIVEN')
  ),
  method text not null check (
    method in ('CASH', 'GPAY', 'CREDIT', 'SHOP_CREDIT', 'CUSTOMER_CREDIT', 'MIXED')
  ),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index transactions_delivery_idx on public.transactions (delivery_id, type);
create index transactions_customer_idx on public.transactions (customer_id);
create index transactions_created_at_idx on public.transactions (created_at desc);

create trigger transactions_set_updated_at
before update on public.transactions
for each row execute function public.set_updated_at();

-- Invoice counter ------------------------------------------------------------

create table public.counters (
  id text primary key,
  sequence bigint not null default 0
);

-- Atomically returns the next invoice sequence, never lower than the highest
-- existing INV-#### number.
create or replace function public.next_invoice_sequence()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  current_max bigint;
  next_seq bigint;
begin
  select coalesce(
    max((regexp_match(invoice_number, '^INV-(?:\d{12}-)?(\d+)$'))[1]::bigint),
    0
  )
  into current_max
  from public.deliveries;

  insert into public.counters as c (id, sequence)
  values ('invoice', current_max + 1)
  on conflict (id) do update
    set sequence = greatest(c.sequence, current_max) + 1
  returning c.sequence into next_seq;

  return next_seq;
end;
$$;

-- Security: only the server (secret / service_role key) may access data. -----

alter table public.customers enable row level security;
alter table public.deliveries enable row level security;
alter table public.transactions enable row level security;
alter table public.counters enable row level security;

revoke execute on function public.next_invoice_sequence() from public, anon, authenticated;
grant execute on function public.next_invoice_sequence() to service_role;
