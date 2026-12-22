-- Quote links: a private page where a customer reads their quote and accepts it.
-- Each send makes a new link holding exactly what the customer was shown, so an
-- accepted quote is always the one they saw. Only the server functions read it.
create table public.quote_links (
  token text primary key,
  quote_id text not null references public.quotes (id) on delete cascade,
  view jsonb not null,            -- the page: prices, terms, company details
  job jsonb not null,             -- the booking to make if they accept
  expires date not null,
  status text not null default 'open' check (status in ('open', 'accepted', 'declined', 'replaced')),
  created_at timestamptz not null default now(),
  viewed_at timestamptz,
  answered_at timestamptz,
  answered_by text
);
create index quote_links_quote on public.quote_links (quote_id);
alter table public.quote_links enable row level security;
revoke all on public.quote_links from anon, authenticated;
grant all on public.quote_links to service_role;

-- Office: mark a quote as sent and make its link. Any earlier link stops working.
create function public.send_quote_link(rec_id text, sent jsonb, view jsonb, job jsonb, expires date, site text) returns text
language plpgsql security definer set search_path = '' as $$
declare q jsonb; new_token text; url text;
begin
  if not private.is_office() then raise exception 'office staff only'; end if;
  if site !~ '^https?://[^/\s]+$' then raise exception 'bad site address'; end if;
  select doc into q from public.quotes where id = rec_id for update;
  if q is null then raise exception 'quote not found'; end if;
  if q->>'jobId' is not null or q->>'status' = 'accepted' then raise exception 'quote already accepted'; end if;
  new_token := translate(rtrim(encode(extensions.gen_random_bytes(18), 'base64'), '='), '+/', '-_');
  url := site || '/q#' || new_token;
  update public.quote_links set status = 'replaced' where quote_id = rec_id and status in ('open', 'declined');
  insert into public.quote_links (token, quote_id, view, job, expires) values (new_token, rec_id, view, job, expires);
  update public.quotes set updated_at = now(), doc = doc || sent || jsonb_build_object(
    'status', 'sent', 'sentSnap', sent, 'linkUrl', url, 'linkExpires', expires, 'linkViewedAt', null, 'lostReason', null)
  where id = rec_id;
  return url;
end $$;
revoke execute on function public.send_quote_link(text, jsonb, jsonb, jsonb, date, text) from public, anon;
grant execute on function public.send_quote_link(text, jsonb, jsonb, jsonb, date, text) to authenticated;

-- Where a link stands: open, accepted, declined, expired, changed, replaced or closed.
create function private.quote_link_state(l public.quote_links, q jsonb) returns text
language sql stable set search_path = '' as $$
  select case
    when l.status <> 'open' then l.status
    when q->>'status' = 'accepted' then 'accepted'
    when q->>'status' is distinct from 'sent' then 'closed'
    when not q @> (q->'sentSnap') then 'changed'
    when least(l.expires, (q->>'date')::date) < (now() at time zone 'Australia/Adelaide')::date then 'expired'
    else 'open' end
$$;

-- What the customer's page shows. Prices only come back while they still stand.
create function public.view_quote_link(link_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.quote_links; q jsonb; st text; first_look boolean;
begin
  select * into l from public.quote_links where token = link_token;
  if l.token is null then return null; end if;
  select doc into q from public.quotes where id = l.quote_id;
  st := private.quote_link_state(l, q);
  if st = 'open' and l.viewed_at is null then
    update public.quote_links set viewed_at = now() where token = link_token and viewed_at is null;
    first_look := found;
    if first_look then
      update public.quotes set updated_at = now(), doc = doc || jsonb_build_object(
        'linkViewedAt', to_char(now() at time zone 'Australia/Adelaide', 'YYYY-MM-DD HH24:MI')) where id = l.quote_id;
    end if;
  end if;
  return jsonb_build_object('state', st, 'quoteId', l.quote_id, 'company', l.view->'company', 'by', l.answered_by,
    'view', case when st in ('open', 'expired') or l.status = 'accepted' then l.view end);
end $$;

-- The customer accepts: books the job they were quoted. Safe to call twice.
create function public.accept_quote_link(link_token text, who text, po text, note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.quote_links; q jsonb; st text; qid text; new_job text; at_local text;
begin
  select quote_id into qid from public.quote_links where token = link_token;
  if qid is null then return null; end if;
  -- Lock the quote first, as sending does, so two taps or a resend can't cross over.
  select doc into q from public.quotes where id = qid for update;
  select * into l from public.quote_links where token = link_token for update;
  st := private.quote_link_state(l, q);
  if st <> 'open' then return jsonb_build_object('state', st, 'quoteId', qid, 'new', false); end if;
  at_local := to_char(now() at time zone 'Australia/Adelaide', 'YYYY-MM-DD HH24:MI');
  update public.counters set value = value + 1 where key = 'jobs' returning prefix || (value - 1) into new_job;
  insert into public.jobs (id, doc) values (new_job, l.job || jsonb_build_object(
    'id', new_job, 'quoteId', qid, 'status', 'booked', 'po', po, 'acceptedOnline', true,
    'notes', case when note <> '' then 'From ' || who || ' when accepting: ' || note end));
  update public.quotes set updated_at = now(), doc = doc || jsonb_build_object(
    'status', 'accepted', 'jobId', new_job, 'acceptedAt', at_local, 'acceptedBy', who, 'acceptedVia', 'link') where id = qid;
  update public.quote_links set status = 'accepted', answered_at = now(), answered_by = who where token = link_token;
  insert into public.activity (text, actor_name) values (qid || ' accepted online by ' || who || ', booked as ' || new_job, 'Customer');
  return jsonb_build_object('state', 'accepted', 'quoteId', qid, 'jobId', new_job, 'new', true, 'view', l.view);
end $$;

-- The customer says no thanks.
create function public.decline_quote_link(link_token text, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.quote_links; q jsonb; st text; qid text;
begin
  select quote_id into qid from public.quote_links where token = link_token;
  if qid is null then return null; end if;
  select doc into q from public.quotes where id = qid for update;
  select * into l from public.quote_links where token = link_token for update;
  st := private.quote_link_state(l, q);
  if st <> 'open' then return jsonb_build_object('state', st, 'quoteId', qid, 'new', false); end if;
  update public.quotes set updated_at = now(), doc = doc || jsonb_build_object('status', 'lost', 'lostReason', reason, 'lostVia', 'link') where id = qid;
  update public.quote_links set status = 'declined', answered_at = now() where token = link_token;
  insert into public.activity (text, actor_name) values (qid || ' declined online' || case when reason <> '' then ': ' || reason else '' end, 'Customer');
  return jsonb_build_object('state', 'declined', 'quoteId', qid, 'new', true, 'view', l.view);
end $$;

revoke execute on function public.view_quote_link(text), public.accept_quote_link(text, text, text, text), public.decline_quote_link(text, text) from public, anon, authenticated;
grant execute on function public.view_quote_link(text), public.accept_quote_link(text, text, text, text), public.decline_quote_link(text, text) to service_role;
revoke execute on function private.quote_link_state(public.quote_links, jsonb) from public;
