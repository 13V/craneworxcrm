-- Craneworx Yard: live schema.
-- Each record is one JSON document (the same shape the screens use), with the
-- few fields the access rules need pulled out as generated columns.

create extension if not exists pgcrypto with schema extensions;

-- ---------- People who can log in ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  email text not null,
  role text not null check (role in ('office', 'operator')),
  crew_id text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create schema if not exists private;

create function private.is_office() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'office' and p.active)
$$;
create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.active)
$$;
create function private.my_crew_id() returns text
language sql stable security definer set search_path = '' as $$
  select p.crew_id from public.profiles p where p.id = (select auth.uid()) and p.active
$$;
grant usage on schema private to authenticated;
grant execute on function private.is_office(), private.is_staff(), private.my_crew_id() to authenticated;

-- ---------- Records ----------
create table public.jobs (
  id text primary key, doc jsonb not null,
  operator_id text generated always as (doc->>'operatorId') stored,
  dogman_id text generated always as (doc->>'dogmanId') stored,
  updated_at timestamptz not null default now()
);
create table public.quotes    (id text primary key, doc jsonb not null, updated_at timestamptz not null default now());
create table public.enquiries (id text primary key, doc jsonb not null, updated_at timestamptz not null default now());
create table public.invoices  (id text primary key, doc jsonb not null, updated_at timestamptz not null default now());
create table public.assets    (id text primary key, doc jsonb not null, updated_at timestamptz not null default now());
create table public.crew      (id text primary key, doc jsonb not null, updated_at timestamptz not null default now());
create table public.customers (id text primary key, doc jsonb not null, updated_at timestamptz not null default now());
create index jobs_operator on public.jobs (operator_id);
create index jobs_dogman on public.jobs (dogman_id);

create table public.activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  text text not null,
  actor uuid default auth.uid(),
  actor_name text
);
create index activity_at on public.activity (at desc);

create table public.settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create table public.counters (key text primary key, prefix text not null, value integer not null);

-- Every text and email the system sends, and whether the provider took it.
create table public.messages (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('email', 'sms')),
  recipient text not null,
  subject text,
  body text,
  ref text,
  status text not null,
  error text,
  actor uuid,
  actor_name text
);
create index messages_at on public.messages (at desc);

-- Server-only: nothing in this schema is reachable from the browser.
create table private.secrets (key text primary key, value text not null, updated_at timestamptz not null default now());
alter table private.secrets enable row level security;

-- ---------- Access rules ----------
alter table public.profiles  enable row level security;
alter table public.jobs      enable row level security;
alter table public.quotes    enable row level security;
alter table public.enquiries enable row level security;
alter table public.invoices  enable row level security;
alter table public.assets    enable row level security;
alter table public.crew      enable row level security;
alter table public.customers enable row level security;
alter table public.activity  enable row level security;
alter table public.settings  enable row level security;
alter table public.counters  enable row level security;
alter table public.messages  enable row level security;

create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_office()));

-- Office staff: everything.
do $$
declare t text;
begin
  foreach t in array array['jobs','quotes','enquiries','invoices','assets','crew','customers','settings','counters'] loop
    execute format('create policy %I on public.%I for all to authenticated using ((select private.is_office())) with check ((select private.is_office()))', t || '_office', t);
  end loop;
end $$;

-- Operators and dogmen: their own jobs, plus the reference lists a job sheet needs.
create policy jobs_crew_read on public.jobs for select to authenticated
  using ((select private.my_crew_id()) in (operator_id, dogman_id));
create policy jobs_crew_update on public.jobs for update to authenticated
  using ((select private.my_crew_id()) in (operator_id, dogman_id))
  with check ((select private.my_crew_id()) in (operator_id, dogman_id));
create policy assets_staff_read on public.assets for select to authenticated using ((select private.is_staff()));
create policy crew_staff_read on public.crew for select to authenticated using ((select private.is_staff()));
create policy customers_staff_read on public.customers for select to authenticated using ((select private.is_staff()));
create policy settings_staff_read on public.settings for select to authenticated using ((select private.is_staff()));

create policy activity_office_read on public.activity for select to authenticated using ((select private.is_office()));
create policy activity_staff_add on public.activity for insert to authenticated
  with check ((select private.is_staff()) and actor = (select auth.uid()));
create policy messages_office_read on public.messages for select to authenticated using ((select private.is_office()));

-- ---------- Helpers the app calls ----------
-- Merge a few fields into one record, so two people editing different parts
-- of the same job don't overwrite each other.
create function public.patch_doc(tbl text, rec_id text, patch jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare result jsonb;
begin
  if tbl not in ('jobs','quotes','enquiries','invoices','assets','crew','customers') then
    raise exception 'unknown table %', tbl;
  end if;
  execute format('update public.%I set doc = doc || $1, updated_at = now() where id = $2 returning doc', tbl)
    into result using patch, rec_id;
  if result is null then raise exception 'not found or not allowed: % %', tbl, rec_id; end if;
  return result;
end $$;

-- Create a record with the next number in its series (J-1001, Q-1001, ...).
create function public.create_doc(tbl text, body jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare new_id text;
begin
  if not private.is_office() then raise exception 'office staff only'; end if;
  if tbl not in ('jobs','quotes','enquiries','invoices','assets','crew','customers') then
    raise exception 'unknown table %', tbl;
  end if;
  update public.counters set value = value + 1 where key = tbl returning prefix || (value - 1) into new_id;
  execute format('insert into public.%I (id, doc) values ($1, $2)', tbl) using new_id, body || jsonb_build_object('id', new_id);
  return new_id;
end $$;

-- An operator reporting pre-start defects against a crane they can't otherwise edit.
create function public.report_defects(asset_id text, defects jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'staff only'; end if;
  if jsonb_typeof(defects) <> 'array' then raise exception 'defects must be a list'; end if;
  update public.assets set doc = doc || jsonb_build_object('defects', defects), updated_at = now() where id = asset_id;
end $$;

revoke execute on function public.patch_doc(text, text, jsonb), public.create_doc(text, jsonb), public.report_defects(text, jsonb) from public, anon;
grant execute on function public.patch_doc(text, text, jsonb), public.create_doc(text, jsonb), public.report_defects(text, jsonb) to authenticated;

-- ---------- Live updates ----------
alter publication supabase_realtime add table public.jobs, public.quotes, public.enquiries, public.invoices,
  public.assets, public.crew, public.customers, public.activity, public.settings;

-- ---------- Starting data ----------
insert into public.counters (key, prefix, value) values
  ('jobs', 'J-', 1001), ('quotes', 'Q-', 1001), ('invoices', 'INV-', 1001), ('enquiries', 'E-', 1),
  ('customers', 'C', 1), ('crew', 'P', 1), ('assets', 'A', 8);

insert into public.settings (key, value) values
  ('rateCard', '{"minHours":4,"dogman":105,"rigger":110,"trafficController":95,"pilotVehicle":110,"afterHours":0.25,"sunday":0.5,"cancellation":"Full minimum charge if cancelled within 24 hours of start","quoteValidDays":14,"gst":0.1}'),
  ('company', '{"name":"Craneworx","yard":"11–15 Millers Road, Wingfield SA 5013","phone":"0430 041 135","email":"daniel@craneworx.net.au","serviceArea":"Adelaide, Angle Vale, Gawler and the Barossa","abn":"","bank":"","xeroSalesAccount":"200"}');

-- The fleet and hourly rates carry over as a starting point. Registrations,
-- inspection dates and hours are blank until the office enters the real ones.
insert into public.assets (id, doc)
select a->>'id', a || '{"rego":"","regoExpiry":null,"plantReg":"","plantRegExpiry":null,"annual":null,"annualDue":null,"craneSafe":null,"major10":"","hours":0,"nextService":null,"status":"available","notes":"","defects":[]}'::jsonb
from jsonb_array_elements('[
  {"id":"A1","code":"F20","name":"Franna AT-20","kind":"crane","type":"Pick and carry","tonnes":20,"color":"#ed6d0f","needs":["CN"],"rate":230,"year":2014},
  {"id":"A2","code":"F25","name":"Franna MAC 25","kind":"crane","type":"Pick and carry","tonnes":25,"color":"#ed6d0f","needs":["CN"],"rate":250,"year":2017},
  {"id":"A3","code":"F25S","name":"Franna MAC 25 SuperSteel","kind":"crane","type":"Pick and carry","tonnes":25,"color":"#ed6d0f","needs":["CN"],"rate":255,"year":2022},
  {"id":"A4","code":"F40","name":"Franna AT-40","kind":"crane","type":"Pick and carry","tonnes":40,"color":"#ed6d0f","needs":["CN"],"rate":320,"year":2023},
  {"id":"A5","code":"T60","name":"Tadano 60t all-terrain","kind":"crane","type":"Slewing","tonnes":60,"color":"#ed6d0f","needs":["C6"],"rate":395,"year":2016},
  {"id":"A6","code":"HIAB","name":"Hino flat-top with HIAB","kind":"truck","type":"Transport","tonnes":12,"color":"#7b7b70","needs":["CV","HR"],"rate":185,"year":2019},
  {"id":"A7","code":"EWP","name":"Genie Z-45 boom lift","kind":"platform","type":"Work platform","tonnes":0.23,"color":"#7b7b70","needs":["WP"],"rate":120,"year":2020}
]'::jsonb) a;

grant usage on schema private to service_role;
grant all on private.secrets to service_role;
