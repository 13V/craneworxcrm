-- Automations: what the system has sent on its own, and the five-minute timer that drives it.

create table public.automation_runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  rule text not null,
  ref text not null,
  stamp text not null default '',
  recipient text not null,
  channel text not null check (channel in ('email', 'sms')),
  summary text,
  status text not null default 'sending',
  error text,
  unique (rule, ref, stamp, recipient)
);
create index automation_runs_at on public.automation_runs (at desc);
alter table public.automation_runs enable row level security;
create policy automation_runs_office on public.automation_runs for select to authenticated using ((select private.is_office()));
grant select on public.automation_runs to authenticated;

-- The timer calls the automations server function with a secret only the database and that function know.
create extension if not exists pg_cron;
create extension if not exists pg_net;
insert into public.server_secrets (key, value)
  values ('cron_secret', to_json(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))::text)
  on conflict (key) do nothing;
select cron.schedule('craneworx-automations', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://zgycuxfpiphybgoabrrl.supabase.co/functions/v1/automations',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value::jsonb #>> '{}' from public.server_secrets where key = 'cron_secret')),
    body := '{"action":"run"}'::jsonb,
    timeout_milliseconds := 60000);
$job$);
