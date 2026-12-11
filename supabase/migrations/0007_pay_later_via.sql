-- "GPay later": the customer said they'll send the money by GPay later.
-- Only a mark on an unpaid order: amounts and shop credit are untouched.
-- Empty (null) for every existing order; cleared once the order is paid or
-- turned into shop pay later.
alter table public.deliveries
  add column if not exists pay_later_via text
  check (pay_later_via in ('GPAY'));

create index if not exists deliveries_pay_later_via_idx
  on public.deliveries (pay_later_via)
  where pay_later_via is not null;
