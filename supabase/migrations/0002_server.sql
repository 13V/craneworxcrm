-- Server-side storage and the website enquiry intake.

-- Only the server functions (service role) can read or write this.
create table public.server_secrets (key text primary key, value text not null, updated_at timestamptz not null default now());
alter table public.server_secrets enable row level security;
revoke all on public.server_secrets from anon, authenticated;

-- A website enquiry gets the next E- number and a line in the activity feed.
create function public.ingest_enquiry(body jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare new_id text;
begin
  update public.counters set value = value + 1 where key = 'enquiries' returning prefix || (value - 1) into new_id;
  insert into public.enquiries (id, doc) values (new_id, body || jsonb_build_object(
    'id', new_id, 'status', 'new',
    'received', to_char(now() at time zone 'Australia/Adelaide', 'YYYY-MM-DD HH24:MI')));
  insert into public.activity (text, actor_name) values ('New website enquiry from ' || coalesce(body->>'name', 'someone') ||
    case when coalesce(body->>'liftType', '') <> '' then ' (' || (body->>'liftType') || ')' else '' end, 'Website');
  return new_id;
end $$;
revoke execute on function public.ingest_enquiry(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_enquiry(jsonb) to service_role;
