-- Places: one clean list of delivery areas, each with its short forms
-- (e.g. Mankulam = mkm). Customers and orders keep the place as text, set to
-- a place's name; renaming a place renames it on every customer and order.
--
-- client_requests: ids of payment requests already processed, so a payment
-- saved offline and uploaded twice (lost reply, retry) is applied only once.

create table if not exists public.places (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  short_names text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists places_name_lower_idx on public.places (lower(name));

drop trigger if exists places_set_updated_at on public.places;
create trigger places_set_updated_at
  before update on public.places
  for each row execute function public.set_updated_at();

create table if not exists public.client_requests (
  id text primary key,
  created_at timestamptz not null default now()
);

-- Only the server (service_role, which bypasses RLS) uses these tables.
alter table public.places enable row level security;
alter table public.client_requests enable row level security;

grant select, insert, update, delete on public.places, public.client_requests to service_role;
revoke all on public.places, public.client_requests from anon, authenticated;

-- Seed the delivery areas (short forms in lower case).
insert into public.places (name, short_names) values
  ('Pavittappuram', '{ppm}'),
  ('Pavittappuram School', '{ppm school}'),
  ('Pavittappuram Padam', '{ppm padam}'),
  ('Mankulam', '{mkm}'),
  ('Kunnumpuram', '{knprm,knnprm,knpuram,knpurm}'),
  ('Kottayamkunnu', '{ktymkn,krymkn}'),
  ('Pallikunnu', '{pkn}'),
  ('Valayamkulam', '{vkm}'),
  ('Valayamkulam Assabah Side', '{assabah,assabah back}'),
  ('Kolikkara', '{klr}'),
  ('Kizhikkara', '{kzr}'),
  ('Kokkur', '{kkr}'),
  ('Othaloor', '{otr}'),
  ('Othaloor Road', '{otr rd}'),
  ('Eravaramkunnu', '{ekn}'),
  ('Lakshamveed', '{lakveed,lekveed}')
on conflict do nothing;

-- Clean up what was typed before: short forms / spellings -> the place name.
update public.customers c
set place = p.name, normalized_place = lower(p.name)
from public.places p
where c.place <> p.name
  and (lower(btrim(c.place)) = lower(p.name) or lower(btrim(c.place)) = any (p.short_names));

update public.deliveries d
set place = p.name
from public.places p
where d.place <> p.name
  and (lower(btrim(d.place)) = lower(p.name) or lower(btrim(d.place)) = any (p.short_names));
