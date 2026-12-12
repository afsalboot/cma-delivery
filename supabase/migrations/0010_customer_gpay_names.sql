-- GPay names: the name(s) a customer's money arrives under in GPay or the
-- bank SMS ("MUHAMMED RAHIM K"), which is often not the name saved in the app.
-- One name per line; a customer can have several (wife's or son's account).
-- Used to tell who paid when a payment notification comes in, and by search.
-- Empty for every existing customer.
alter table public.customers
  add column if not exists gpay_names text not null default '';
