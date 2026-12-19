-- Where each crew member's truck is, sent from their phone while they are on a job.
-- One row per crew member, overwritten as they move.
create table public.positions (
  crew_id text primary key,
  asset_id text,
  job_id text,
  lat double precision not null,
  lng double precision not null,
  heading real,
  speed real,
  accuracy real,
  updated_at timestamptz not null default now()
);
alter table public.positions enable row level security;
revoke all on public.positions from anon;
grant select, insert, update, delete on public.positions to authenticated;

-- The office sees every truck. Crew can only write and read their own position.
create policy positions_read on public.positions for select to authenticated
  using ((select private.is_office()) or crew_id = (select private.my_crew_id()));
create policy positions_add on public.positions for insert to authenticated
  with check ((select private.is_staff()) and crew_id = (select private.my_crew_id()));
create policy positions_move on public.positions for update to authenticated
  using (crew_id = (select private.my_crew_id())) with check (crew_id = (select private.my_crew_id()));
create policy positions_clear on public.positions for delete to authenticated
  using ((select private.is_office()));

alter publication supabase_realtime add table public.positions;
