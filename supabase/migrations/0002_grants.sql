-- Newer Supabase projects do not auto-grant table privileges to API roles.
-- Only the server role (secret / service_role key) gets access; anon and
-- authenticated (browser keys) stay locked out.

grant usage on schema public to service_role;

grant select, insert, update, delete
  on public.customers, public.deliveries, public.transactions, public.counters
  to service_role;

revoke all
  on public.customers, public.deliveries, public.transactions, public.counters
  from anon, authenticated;

grant execute on function public.next_invoice_sequence() to service_role;
