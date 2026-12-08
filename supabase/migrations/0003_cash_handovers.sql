-- Cash the delivery boy hands over at the shop ("Cash in hand").

create table if not exists public.cash_handovers (
  id text primary key default gen_random_uuid()::text,
  amount double precision not null check (amount > 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists cash_handovers_created_at_idx
  on public.cash_handovers (created_at desc);

alter table public.cash_handovers enable row level security;

grant select, insert, update, delete on public.cash_handovers to service_role;
revoke all on public.cash_handovers from anon, authenticated;
