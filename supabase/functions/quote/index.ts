// The customer's side of a quote link: read the quote, sign it, pay a deposit
// or decline. No login: the long random token in the link is the key. The
// database decides what's allowed; this handles Stripe and the emails.
// Stripe's own messages (webhooks) arrive here too, told apart by their signature.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   STRIPE_SECRET_KEY      a Stripe key allowed to write Checkout Sessions only
//   STRIPE_WEBHOOK_SECRET  from the Stripe webhook that points at this function, sending
//                          checkout.session.completed, checkout.session.async_payment_succeeded,
//                          checkout.session.async_payment_failed and charge.refunded
//   RESEND_API_KEY, EMAIL_FROM  shared with the api function
import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@23.4.0";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const env = (k: string) => (Deno.env.get(k) || "").trim();
// Payments need both: without the webhook, a customer who closes the page after paying would be missed.
const cardsOn = () => !!(env("STRIPE_SECRET_KEY") && env("STRIPE_WEBHOOK_SECRET"));
const stripe = cardsOn() ? new Stripe(env("STRIPE_SECRET_KEY"), { httpClient: Stripe.createFetchHttpClient() }) : null;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => json({ ok: false, error }, status);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n: number) => "$" + Number(n || 0).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const niceDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const niceTime = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`; };

// deno-lint-ignore no-explicit-any
type Row = any;
async function rpc(fn: string, args: Record<string, unknown>): Promise<Row> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw error;
  return data;
}

// A failed email never undoes the customer's answer.
async function email(to: string, ref: string, subject: string, text: string, replyTo?: string, button?: { url: string; label: string }) {
  try {
    if (!to || !env("RESEND_API_KEY") || !env("EMAIL_FROM")) return;
    const html = `<div style="font:15px/1.55 Arial,Helvetica,sans-serif;color:#1a1a17;max-width:640px">${esc(text).replace(/\n/g, "<br>")}${button
      ? `<p style="margin:20px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#c0560a;color:#fff;text-decoration:none;font-weight:bold;padding:13px 22px;border-radius:8px">${esc(button.label)}</a></p>` : ""}</div>`;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env("EMAIL_FROM"), to: [to], subject, html, text: button ? `${text}\n\n${button.label}: ${button.url}` : text, reply_to: replyTo || undefined }),
    });
    await db.from("messages").insert({ kind: "email", recipient: to, subject, body: text, ref, actor_name: "Quote link",
      status: r.ok ? "sent" : "failed", error: r.ok ? null : `Resend ${r.status}: ${(await r.text()).slice(0, 200)}` });
  } catch (e) { console.error("email", e); }
}
async function officeAddress() {
  const { data } = await db.from("settings").select("value").eq("key", "company").maybeSingle();
  return data?.value?.email as string || "";
}

// Emails after something new happened to a link: signed, booked, held or declined.
async function tell(d: Row) {
  if (!d?.new) return;
  const office = await officeAddress(), v = d.view, f = v.f;
  const job = `${f.title}\n${f.address ? `${f.address}\n` : ""}${niceDay(f.date)} at ${niceTime(f.start)}\n${money(v.price.total)} inc GST`;
  const extra = `${d.po ? `\nPO: ${d.po}` : ""}${d.note ? `\nNote: ${d.note}` : ""}`;
  if (d.state === "accepted") {
    await Promise.all([
      email(office, d.quoteId, `Quote ${d.quoteId} accepted by ${v.custName}`,
        `${d.by} signed quote ${d.quoteId} for ${v.custName}.${d.paid ? ` Deposit paid: ${money(d.paid)}.` : ""}\n\n${job}${extra}\n\nIt's booked as ${d.jobId}. Check the crane is free and allocate a crew.`),
      email(d.email, d.quoteId, `Your signed Craneworx quote ${d.quoteId}`,
        `Hi ${String(d.by || "").split(" ")[0]},\n\nThanks, you're booked in. We'll be in touch to confirm the crane and crew.\n\n${job}${extra}${d.paid ? `\nDeposit paid: ${money(d.paid)}, which comes off your final invoice` : ""}\n\nYour signed copy is at the link below. Questions? Call ${v.company.phone}.\n\nCraneworx`,
        office, d.link ? { url: d.link, label: "View your signed copy" } : undefined),
    ]);
  } else if (d.state === "held") {
    await email(office, d.quoteId, `Deposit paid on an old version of ${d.quoteId}`,
      `${v.custName} paid a ${money(d.paid)} deposit, but quote ${d.quoteId} had changed or closed by the time the payment arrived, so no job was booked.\n\nCall them, then mark the quote accepted, send a new version, or refund the payment in Stripe.`);
  } else if (d.state === "declined") {
    await email(office, d.quoteId, `Quote ${d.quoteId} declined by ${v.custName}`, `${v.custName} declined quote ${d.quoteId}.\n\n${job}${d.reason ? `\n\nReason: ${d.reason}` : ""}`);
  }
}

// Books the job once Stripe says the money is really there. Safe to call twice.
async function settle(session: Stripe.Checkout.Session) {
  const link = session.metadata?.quote_link;
  if (!link || session.payment_status !== "paid") return null;
  const payment = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  const d = await rpc("settle_quote_deposit", { link, payment, cents: session.amount_total, test: !session.livemode });
  await tell(d);
  return d;
}

async function webhook(req: Request, signature: string) {
  if (!stripe) return fail("not_configured", 503);
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), signature, env("STRIPE_WEBHOOK_SECRET"), undefined, Stripe.createSubtleCryptoProvider());
  } catch { return fail("bad_signature", 400); }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    await settle(event.data.object);
  } else if (event.type === "checkout.session.async_payment_failed") {
    if (event.data.object.metadata?.quote_link) {
      await db.from("activity").insert({ text: `${event.data.object.client_reference_id}: the deposit payment failed`, actor_name: "Stripe" });
    }
  } else if (event.type === "charge.refunded") {
    const c = event.data.object, payment = typeof c.payment_intent === "string" ? c.payment_intent : c.payment_intent?.id;
    if (payment) await rpc("refund_quote_deposit", { payment, cents: c.amount_refunded });
  }
  return json({ received: true });
}

// Opens Stripe's payment page for the deposit, reusing one that's already open so nobody pays twice.
async function startPayment(token: string) {
  if (!stripe) return fail("not_configured");
  const p = await rpc("quote_link_payment", { link_token: token });
  if (!p) return fail("not_found", 404);
  if (p.state !== "signed") return json({ ok: true, state: p.state });
  if (p.checkoutId) {
    const old = await stripe.checkout.sessions.retrieve(p.checkoutId);
    if (old.status === "open" && old.url) return json({ ok: true, url: old.url });
    if (old.status === "complete") { const d = await settle(old); return json({ ok: true, state: d?.state || "signed", processing: !d }); }
  }
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ quantity: 1, price_data: { currency: "aud", unit_amount: p.cents,
      product_data: { name: `Deposit for quote ${p.quoteId}`, description: `${p.title}. Comes off your final invoice. Includes GST.`.slice(0, 500) } } }],
    client_reference_id: p.quoteId,
    metadata: { quote_link: p.linkId, quote: p.quoteId },
    payment_intent_data: { description: `Deposit for Craneworx quote ${p.quoteId}`, metadata: { quote_link: p.linkId, quote: p.quoteId } },
    customer_email: p.email || undefined,
    success_url: p.link.replace("/q#", "/q?paid=1#"),
    cancel_url: p.link,
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    integration_identifier: "craneworx_deposit_kqvtmzre",
  }, { idempotencyKey: `deposit-${p.linkId}-${p.checkoutId || "first"}` });
  const { error } = await db.from("quote_links").update({ checkout_id: session.id }).eq("id", p.linkId);
  if (error) throw error;
  return json({ ok: true, url: session.url });
}

// A drawn signature is a set of pen strokes; a typed one is the name itself.
function readSignature(v: unknown) {
  const s = (v || {}) as { d?: unknown; text?: unknown };
  if (typeof s.d === "string" && s.d.length >= 20 && s.d.length <= 60000 && /^M[ML\d. ]+$/.test(s.d)) return { d: s.d };
  const text = str(s.text, 120);
  return text.length >= 2 ? { text } : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("method", 405);
  const signature = req.headers.get("stripe-signature");
  if (signature) {
    // An error here makes Stripe try again later, which is what we want.
    try { return await webhook(req, signature); } catch (e) { console.error("webhook", e); return fail("server", 500); }
  }
  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return fail("body"); }
  const action = str(input.action, 20);
  if (action === "status") return json({ ok: true, cards: cardsOn(), test: /_test_/.test(env("STRIPE_SECRET_KEY")) });
  const link_token = str(input.token, 60);
  if (!/^[\w-]{20,40}$/.test(link_token)) return fail("not_found", 404);

  try {
    if (action === "view") {
      const data = await rpc("view_quote_link", { link_token });
      return data ? json({ ok: true, ...data }) : fail("not_found", 404);
    }
    if (action === "sign") {
      const who = str(input.name, 120), sig = readSignature(input.signature);
      if (who.length < 2) return fail("name", 422);
      if (!sig) return fail("signature", 422);
      const data = await rpc("sign_quote_link", { link_token, who, po_no: str(input.po, 60), message: str(input.note, 1000), sig,
        sig_from: { ip: (req.headers.get("x-forwarded-for") || "").split(",")[0].trim().slice(0, 60), device: (req.headers.get("user-agent") || "").slice(0, 300) } });
      if (!data) return fail("not_found", 404);
      await tell(data);
      return json({ ok: true, state: data.state });
    }
    if (action === "pay") return await startPayment(link_token);
    if (action === "check") {
      // Back from Stripe: don't make the customer wait for the webhook.
      const p = await rpc("quote_link_payment", { link_token });
      if (!p) return fail("not_found", 404);
      if (stripe && p.checkoutId && p.state !== "accepted") await settle(await stripe.checkout.sessions.retrieve(p.checkoutId));
      return json({ ok: true, ...(await rpc("view_quote_link", { link_token })) });
    }
    if (action === "decline") {
      const reason = str(input.reason, 500);
      const data = await rpc("decline_quote_link", { link_token, reason });
      if (!data) return fail("not_found", 404);
      await tell({ ...data, reason });
      return json({ ok: true, state: data.state });
    }
    return fail("unknown_action", 404);
  } catch (e) {
    console.error(action, e);
    return fail("server", 500);
  }
});
