-- Old pending collected for someone else: a customer pays an old due that is
-- not in this app (owed to the shop, the father, another delivery boy) along
-- with this order. Kept only as a note on the order, with who it is for, so
-- the money can be passed on. Not part of the bill, the customer's balance or
-- cash in hand.
alter table public.deliveries
  add column if not exists old_due_amount double precision not null default 0,
  add column if not exists old_due_for text not null default '',
  add column if not exists old_due_at timestamptz;

create index if not exists deliveries_old_due_at_idx
  on public.deliveries (old_due_at) where old_due_amount > 0;
