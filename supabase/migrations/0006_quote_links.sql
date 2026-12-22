-- Quote links: a private page where a customer reads their quote, signs it and,
-- if asked, pays a deposit by card. Each send makes a new link holding exactly
-- what the customer was shown, so a signed quote is always the one they saw.
-- Only the server functions read this table.
create table public.quote_links (
  token text primary key,
  id uuid not null unique default gen_random_uuid(),  -- safe to hand to Stripe
  quote_id text not null references public.quotes (id) on delete cascade,
  view jsonb not null,            -- the page: prices, terms, company details
  job jsonb not null,             -- the booking to make once it's signed (and paid)
  email text,                     -- where the customer's signed copy goes
  expires date not null,
  -- signed = signed, deposit still to pay
  status text not null default 'open' check (status in ('open', 'signed', 'accepted', 'declined', 'replaced')),
  created_at timestamptz not null default now(),
  viewed_at timestamptz,
  signed_at timestamptz, signed_by text, signature jsonb, signed_from jsonb, po text, note text,
  deposit_cents integer not null default 0 check (deposit_cents >= 0),
  checkout_id text, payment_id text, paid_cents integer, paid_at timestamptz, refunded_cents integer not null default 0
);
create index quote_links_quote on public.quote_links (quote_id);
create unique index quote_links_payment on public.quote_links (payment_id);
alter table public.quote_links enable row level security;
revoke all on public.quote_links from anon, authenticated;
grant all on public.quote_links to service_role;

create function private.adelaide_now() returns text language sql stable set search_path = '' as $$
  select to_char(now() at time zone 'Australia/Adelaide', 'YYYY-MM-DD HH24:MI')
$$;

-- Office: mark a quote as sent and make its link. Any earlier link stops working.
create function public.send_quote_link(rec_id text, sent jsonb, view jsonb, job jsonb, expires date, site text, deposit_cents integer, email text) returns text
language plpgsql security definer set search_path = '' as $$
declare q jsonb; new_token text; url text;
begin
  if not private.is_office() then raise exception 'office staff only'; end if;
  if site !~ '^https?://[^/\s]+$' then raise exception 'bad site address'; end if;
  select doc into q from public.quotes where id = rec_id for update;
  if q is null then raise exception 'quote not found'; end if;
  if q->>'jobId' is not null or q->>'status' = 'accepted' then raise exception 'quote already accepted'; end if;
  if deposit_cents > 0 and q->>'depositPaid' is not null then raise exception 'deposit already paid'; end if;
  new_token := translate(rtrim(encode(extensions.gen_random_bytes(18), 'base64'), '='), '+/', '-_');
  url := site || '/q#' || new_token;
  update public.quote_links set status = 'replaced' where quote_id = rec_id and status in ('open', 'signed', 'declined');
  insert into public.quote_links (token, quote_id, view, job, expires, deposit_cents, email)
    values (new_token, rec_id, view, job, expires, coalesce(deposit_cents, 0), nullif(email, ''));
  update public.quotes set updated_at = now(), doc = doc || sent || jsonb_build_object(
    'status', 'sent', 'sentSnap', sent, 'linkUrl', url, 'linkExpires', expires, 'linkViewedAt', null, 'lostReason', null,
    'deposit', coalesce(deposit_cents, 0) / 100.0, 'signedAt', null, 'signedBy', null, 'depositHold', null)
  where id = rec_id;
  return url;
end $$;

-- Where a link stands: open, signed, accepted, declined, expired, changed, replaced or closed.
create function private.quote_link_state(l public.quote_links, q jsonb) returns text
language sql stable set search_path = '' as $$
  select case
    when l.status not in ('open', 'signed') then l.status
    when q->>'status' = 'accepted' then 'accepted'
    when q->>'status' is distinct from 'sent' then 'closed'
    when not q @> (q->'sentSnap') then 'changed'
    when least(l.expires, (q->>'date')::date) < (now() at time zone 'Australia/Adelaide')::date then 'expired'
    else l.status end
$$;

-- What the customer's page shows. Prices only come back while they still stand.
create function public.view_quote_link(link_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.quote_links; q jsonb; st text;
begin
  select * into l from public.quote_links where token = link_token;
  if l.token is null then return null; end if;
  select doc into q from public.quotes where id = l.quote_id;
  st := private.quote_link_state(l, q);
  if st = 'open' and l.viewed_at is null then
    update public.quote_links set viewed_at = now() where token = link_token and viewed_at is null;
    if found then
      update public.quotes set updated_at = now(), doc = doc || jsonb_build_object('linkViewedAt', private.adelaide_now()) where id = l.quote_id;
    end if;
  end if;
  return jsonb_build_object('state', st, 'quoteId', l.quote_id, 'company', l.view->'company', 'paid', l.paid_at is not null)
    || case when st in ('open', 'signed', 'expired') or l.status = 'accepted'
      then jsonb_build_object('view', l.view, 'signed', private.signed_block(l)) else '{}'::jsonb end;
end $$;

create function private.signed_block(l public.quote_links) returns jsonb
language sql stable set search_path = '' as $$
  select case when l.signed_at is not null then jsonb_build_object('by', l.signed_by, 'signature', l.signature,
    'at', to_char(l.signed_at at time zone 'Australia/Adelaide', 'YYYY-MM-DD HH24:MI'), 'po', l.po, 'note', l.note,
    'paid', l.paid_cents / 100.0) end
$$;

-- Office: the signed copy of a quote, exactly as the customer signed it.
create function public.quote_signed_copy(rec_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.quote_links;
begin
  if not private.is_office() then raise exception 'office staff only'; end if;
  select * into l from public.quote_links where quote_id = rec_id and signed_at is not null order by signed_at desc limit 1;
  if l.token is null then return null; end if;
  return jsonb_build_object('view', l.view, 'signed', private.signed_block(l) || jsonb_build_object('from', l.signed_from));
end $$;

-- Books the job for a signed link. The caller holds the locks.
create function private.book_quote_link(l public.quote_links) returns text
language plpgsql set search_path = '' as $$
declare new_job text; dep jsonb;
begin
  select doc->'depositPaid' into dep from public.quotes where id = l.quote_id;
  update public.counters set value = value + 1 where key = 'jobs' returning prefix || (value - 1) into new_job;
  insert into public.jobs (id, doc) values (new_job, l.job || jsonb_build_object(
    'id', new_job, 'quoteId', l.quote_id, 'status', 'booked', 'po', l.po, 'acceptedOnline', true, 'deposit', dep,
    'notes', case when l.note <> '' then 'From ' || l.signed_by || ' when accepting: ' || l.note end));
  update public.quotes set updated_at = now(), doc = doc || jsonb_build_object(
    'status', 'accepted', 'jobId', new_job, 'acceptedAt', private.adelaide_now(), 'acceptedBy', l.signed_by, 'acceptedVia', 'link') where id = l.quote_id;
  update public.quote_links set status = 'accepted' where token = l.token;
  insert into public.activity (text, actor_name) values (l.quote_id || ' accepted online by ' || l.signed_by || ', booked as ' || new_job, 'Customer');
  return new_job;
end $$;

-- What the server needs to email people about a link.
create function private.link_result(l public.quote_links, st text, job_id text, fresh boolean) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('state', st, 'quoteId', l.quote_id, 'jobId', job_id, 'new', fresh, 'view', l.view, 'email', l.email,
    'by', l.signed_by, 'po', l.po, 'note', l.note, 'paid', l.paid_cents / 100.0,
    'link', (select doc->>'linkUrl' from public.quotes where id = l.quote_id))
$$;

-- The customer signs. With no deposit that books the job; otherwise it waits for the payment.
create function public.sign_quote_link(link_token text, who text, po_no text, message text, sig jsonb, sig_from jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.quote_links; q jsonb; st text; qid text; new_job text;
begin
  select quote_id into qid from public.quote_links where token = link_token;
  if qid is null then return null; end if;
  -- Lock the quote first, as sending does, so two taps or a resend can't cross over.
  select doc into q from public.quotes where id = qid for update;
  select * into l from public.quote_links where token = link_token for update;
  st := private.quote_link_state(l, q);
  if st <> 'open' then return private.link_result(l, st, null, false); end if;
  update public.quote_links set signed_at = now(), signed_by = who, signature = sig, signed_from = sig_from, po = po_no, note = message, status = 'signed'
    where token = link_token returning * into l;
  update public.quotes set updated_at = now(), doc = doc || jsonb_build_object('signedAt', private.adelaide_now(), 'signedBy', who) where id = qid;
  if l.deposit_cents > 0 then
    insert into public.activity (text, actor_name) values (qid || ' signed online by ' || who || ', deposit still to pay', 'Customer');
    return private.link_result(l, 'signed', null, true);
  end if;
  new_job := private.book_quote_link(l);
  return private.link_result(l, 'accepted', new_job, true);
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
  if st <> 'open' then return private.link_result(l, st, null, false); end if;
  update public.quotes set updated_at = now(), doc = doc || jsonb_build_object('status', 'lost', 'lostReason', reason, 'lostVia', 'link') where id = qid;
  update public.quote_links set status = 'declined' where token = link_token;
  insert into public.activity (text, actor_name) values (qid || ' declined online' || case when reason <> '' then ': ' || reason else '' end, 'Customer');
  return private.link_result(l, 'declined', null, true);
end $$;

-- What the server needs to start or check a card payment.
create function public.quote_link_payment(link_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', private.quote_link_state(l, q.doc), 'linkId', l.id, 'quoteId', l.quote_id, 'cents', l.deposit_cents,
    'checkoutId', l.checkout_id, 'email', l.email, 'title', l.view->'f'->>'title', 'link', q.doc->>'linkUrl')
  from public.quote_links l join public.quotes q on q.id = l.quote_id where l.token = link_token
$$;

-- A deposit has been paid. Books the job if the signed quote still stands; if it
-- doesn't, the money is recorded and the office is told. Safe to call twice.
create function public.settle_quote_deposit(link uuid, payment text, cents integer, test boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.quote_links; q jsonb; st text; qid text; new_job text; dep jsonb;
begin
  select quote_id into qid from public.quote_links where id = link;
  if qid is null then return null; end if;
  select doc into q from public.quotes where id = qid for update;
  select * into l from public.quote_links where id = link for update;
  if l.paid_at is not null then
    if l.payment_id is distinct from payment then
      insert into public.activity (text, actor_name) values (qid || ': a second deposit of $' || to_char(cents / 100.0, 'FM999990.00') || ' was paid. Refund it in Stripe (' || payment || ')', 'Stripe');
    end if;
    return private.link_result(l, private.quote_link_state(l, q), q->>'jobId', false);
  end if;
  st := private.quote_link_state(l, q);
  dep := jsonb_build_object('amount', cents / 100.0, 'paidOn', left(private.adelaide_now(), 10), 'paymentId', payment, 'refunded', 0, 'test', test);
  update public.quote_links set paid_at = now(), payment_id = payment, paid_cents = cents where id = link returning * into l;
  update public.quotes set updated_at = now(), doc = doc || jsonb_build_object('depositPaid', dep) where id = qid;
  insert into public.activity (text, actor_name) values (qid || ' deposit of $' || to_char(cents / 100.0, 'FM999990.00') || ' paid by card', 'Stripe');
  -- They signed in time, so a quote that ran out while they were paying is still honoured.
  if st = 'signed' or (st = 'expired' and l.signed_at is not null and (q->>'date')::date >= (now() at time zone 'Australia/Adelaide')::date) then
    new_job := private.book_quote_link(l);
    return private.link_result(l, 'accepted', new_job, true);
  end if;
  if q->>'jobId' is not null then
    update public.jobs set updated_at = now(), doc = doc || jsonb_build_object('deposit', dep) where id = q->>'jobId';
    return private.link_result(l, 'accepted', q->>'jobId', false);
  end if;
  update public.quotes set doc = doc || '{"depositHold": true}' where id = qid;
  return private.link_result(l, 'held', null, true);
end $$;

-- A deposit was refunded in Stripe. cents is the total refunded so far.
create function public.refund_quote_deposit(payment text, cents integer) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.quote_links; change jsonb := jsonb_build_object('refunded', cents / 100.0);
begin
  select * into l from public.quote_links where payment_id = payment for update;
  if l.token is null or l.refunded_cents >= cents then return; end if;
  update public.quote_links set refunded_cents = cents where token = l.token;
  update public.quotes set updated_at = now(), doc = jsonb_set(doc, '{depositPaid}', (doc->'depositPaid') || change) || '{"depositHold": null}'
    where id = l.quote_id and doc->'depositPaid'->>'paymentId' = payment;
  update public.jobs set updated_at = now(), doc = jsonb_set(doc, '{deposit}', (doc->'deposit') || change)
    where doc->'deposit'->>'paymentId' = payment;
  insert into public.activity (text, actor_name) values (l.quote_id || ': $' || to_char(cents / 100.0, 'FM999990.00') || ' of the deposit refunded', 'Stripe');
end $$;

revoke execute on function public.send_quote_link(text, jsonb, jsonb, jsonb, date, text, integer, text), public.quote_signed_copy(text) from public, anon;
grant execute on function public.send_quote_link(text, jsonb, jsonb, jsonb, date, text, integer, text), public.quote_signed_copy(text) to authenticated;
revoke execute on function public.view_quote_link(text), public.sign_quote_link(text, text, text, text, jsonb, jsonb), public.decline_quote_link(text, text),
  public.quote_link_payment(text), public.settle_quote_deposit(uuid, text, integer, boolean), public.refund_quote_deposit(text, integer) from public, anon, authenticated;
grant execute on function public.view_quote_link(text), public.sign_quote_link(text, text, text, text, jsonb, jsonb), public.decline_quote_link(text, text),
  public.quote_link_payment(text), public.settle_quote_deposit(uuid, text, integer, boolean), public.refund_quote_deposit(text, integer) to service_role;
revoke execute on function private.adelaide_now(), private.quote_link_state(public.quote_links, jsonb), private.signed_block(public.quote_links),
  private.book_quote_link(public.quote_links), private.link_result(public.quote_links, text, text, boolean) from public;
