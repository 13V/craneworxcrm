// Craneworx Yard ↔ Xero: connect, send invoices across, pull payments back.
//
// Secrets (Supabase → Edge Functions → Secrets): XERO_CLIENT_ID, XERO_CLIENT_SECRET
// In the Xero app (developer.xero.com), set the redirect URI to this function's URL:
//   https://<project>.supabase.co/functions/v1/xero
import { createClient } from "npm:@supabase/supabase-js@2";

const BASE = Deno.env.get("SUPABASE_URL")!;
const db = createClient(BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const ID = (Deno.env.get("XERO_CLIENT_ID") || "").trim(), SECRET = (Deno.env.get("XERO_CLIENT_SECRET") || "").trim();
const REDIRECT = `${BASE}/functions/v1/xero`;
const SCOPES = "offline_access accounting.invoices accounting.contacts";
const API = "https://api.xero.com/api.xro/2.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const fail = (error: string, status = 200) => json({ ok: false, error }, status);

async function getSecret(key: string) {
  const { data } = await db.from("server_secrets").select("value").eq("key", key).maybeSingle();
  return data?.value ? JSON.parse(data.value) : null;
}
const setSecret = (key: string, value: unknown) => db.from("server_secrets").upsert({ key, value: JSON.stringify(value), updated_at: new Date().toISOString() });

async function officeUser(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await db.auth.getUser(token);
  if (!data?.user) return null;
  const { data: p } = await db.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
  return p && p.active && p.role === "office" ? p : null;
}

async function tokenRequest(params: Record<string, string>) {
  const r = await fetch("https://identity.xero.com/connect/token", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(`${ID}:${SECRET}`), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  if (!r.ok) throw new Error(`Xero sign-in failed (${r.status})`);
  return await r.json();
}

// A current access token, refreshed when it is about to run out.
async function connection() {
  const c = await getSecret("xero");
  if (!c) return null;
  if (c.expires_at - 60_000 > Date.now()) return c;
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: c.refresh_token });
  const next = { ...c, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + t.expires_in * 1000 };
  await setSecret("xero", next);
  return next;
}

async function xfetch(c: { access_token: string; tenant_id: string }, path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${c.access_token}`, "Xero-tenant-id": c.tenant_id, Accept: "application/json", "Content-Type": "application/json" } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const v = body?.Elements?.[0]?.ValidationErrors?.map((e: { Message: string }) => e.Message).join("; ");
    throw new Error(v || body?.Message || body?.Detail || `Xero error ${r.status}`);
  }
  return body;
}

const xeroDate = (v?: string) => { const m = /\/Date\((\d+)/.exec(v || ""); return m ? new Date(Number(m[1])).toISOString().slice(0, 10) : null; };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(new Date());
const r4 = (n: number) => Math.round(n * 10000) / 10000;

async function patchDoc(table: string, id: string, patch: Record<string, unknown>) {
  const { data } = await db.from(table).select("doc").eq("id", id).maybeSingle();
  if (data) await db.from(table).update({ doc: { ...data.doc, ...patch }, updated_at: new Date().toISOString() }).eq("id", id);
}

async function callback(url: URL) {
  const saved = await getSecret("xero_state");
  const back = (note: string) => Response.redirect(`${saved?.returnTo || "https://craneworx.net.au"}${note ? `?xero=${note}` : ""}`.replace(/(#[^?]*)\?(.*)$/, "?$2$1"), 302);
  if (!saved || saved.state !== url.searchParams.get("state") || saved.exp < Date.now()) return new Response("This Xero sign-in link has expired. Go back to Settings and try again.", { status: 400 });
  await db.from("server_secrets").delete().eq("key", "xero_state");
  const code = url.searchParams.get("code");
  if (!code) return back("cancelled");
  try {
    const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: REDIRECT });
    const r = await fetch("https://api.xero.com/connections", { headers: { Authorization: `Bearer ${t.access_token}`, Accept: "application/json" } });
    const tenants = await r.json();
    const org = (Array.isArray(tenants) ? tenants : []).find((x) => x.tenantType === "ORGANISATION");
    if (!org) return back("no_organisation");
    await setSecret("xero", { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + t.expires_in * 1000,
      tenant_id: org.tenantId, tenant_name: org.tenantName, connection_id: org.id });
    await db.from("activity").insert({ text: `Xero connected to ${org.tenantName}`, actor_name: saved.by || "Office" });
    return back("");
  } catch (e) {
    console.error("xero callback", e);
    return back("failed");
  }
}

async function push(invoiceId: string) {
  const c = await connection();
  if (!c) return fail("Xero isn’t connected");
  const { data: row } = await db.from("invoices").select("doc").eq("id", invoiceId).maybeSingle();
  const inv = row?.doc;
  if (!inv) return fail("Invoice not found");
  if (inv.xeroId) return json({ ok: true, xeroId: inv.xeroId });
  if (!Array.isArray(inv.jobs)) return fail("This invoice has no saved lines");
  const { data: cust } = await db.from("customers").select("doc").eq("id", inv.customerId).maybeSingle();
  const customer = cust?.doc;
  if (!customer?.name) return fail("Customer not found");
  const { data: co } = await db.from("settings").select("value").eq("key", "company").maybeSingle();
  const account = String(co?.value?.xeroSalesAccount || "200");

  // Match the customer to a Xero contact by name, or create one.
  const where = encodeURIComponent(`Name=="${customer.name.replace(/"/g, '\\"')}"`);
  let contactId = (await xfetch(c, `/Contacts?where=${where}`)).Contacts?.[0]?.ContactID;
  if (!contactId) {
    const acc = (customer.contacts || []).find((x: { role?: string }) => /account/i.test(x.role || "")) || customer.contacts?.[0];
    const made = await xfetch(c, "/Contacts", { method: "POST", body: JSON.stringify({ Contacts: [{ Name: customer.name, EmailAddress: acc?.email || undefined }] }) });
    contactId = made.Contacts?.[0]?.ContactID;
  }
  if (!contactId) return fail("Couldn’t find or create the Xero contact");

  const LineItems = inv.jobs.flatMap((j: { id: string; title: string; lines: { label: string; qty: number; unit: string; rate: number; amount: number; note?: string }[] }) =>
    j.lines.map((l) => ({
      Description: `${j.id} ${j.title}: ${l.label}${l.note ? ` (${l.note})` : ""}`,
      Quantity: l.unit ? r4(l.qty) : 1, UnitAmount: l.unit ? r4(l.rate) : r4(l.amount), AccountCode: account, TaxType: "OUTPUT",
    })));
  const pos = [...new Set(inv.jobs.map((j: { po?: string }) => j.po).filter(Boolean)), ...(inv.deposit ? [`$${Number(inv.deposit).toFixed(2)} deposit paid by card`] : [])].join(", ");
  const out = await xfetch(c, "/Invoices?unitdp=4", { method: "POST", body: JSON.stringify({ Invoices: [{
    Type: "ACCREC", Contact: { ContactID: contactId }, Date: inv.issued, DueDate: inv.due, InvoiceNumber: inv.id, Reference: pos || undefined,
    LineAmountTypes: "Exclusive", Status: "AUTHORISED", LineItems }] }) });
  const xeroId = out.Invoices?.[0]?.InvoiceID;
  if (!xeroId) return fail("Xero didn’t return an invoice");
  await patchDoc("invoices", invoiceId, { xero: true, xeroId });
  await db.from("activity").insert({ text: `Invoice ${invoiceId} sent to Xero`, actor_name: "Xero" });
  return json({ ok: true, xeroId });
}

async function sync() {
  const c = await connection();
  if (!c) return fail("Xero isn’t connected");
  const { data: rows } = await db.from("invoices").select("id, doc");
  const open = (rows || []).filter((r) => r.doc.xeroId && r.doc.status !== "paid");
  const paid: string[] = [];
  for (let i = 0; i < open.length; i += 40) {
    const batch = open.slice(i, i + 40);
    const out = await xfetch(c, `/Invoices?IDs=${batch.map((r) => r.doc.xeroId).join(",")}`);
    for (const x of out.Invoices || []) {
      if (x.Status !== "PAID") continue;
      const row = batch.find((r) => r.doc.xeroId === x.InvoiceID);
      if (!row) continue;
      await patchDoc("invoices", row.id, { status: "paid", paidOn: xeroDate(x.FullyPaidOnDate) || today() });
      for (const jobId of row.doc.jobIds || []) await patchDoc("jobs", jobId, { status: "paid" });
      await db.from("activity").insert({ text: `Payment received in Xero for ${row.id}`, actor_name: "Xero" });
      paid.push(row.id);
    }
  }
  return json({ ok: true, checked: open.length, paid });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  try {
    if (req.method === "GET") return await callback(url);
    if (req.method !== "POST") return fail("method", 405);
    const me = await officeUser(req);
    if (!me) return fail("office_only", 403);
    const input = await req.json().catch(() => ({}));

    if (input.action === "status") {
      const c = await getSecret("xero");
      return json({ ok: true, keys: !!(ID && SECRET), connected: !!c, org: c?.tenant_name || null });
    }
    if (input.action === "connect") {
      if (!ID || !SECRET) return fail("Xero keys aren’t set up yet");
      let returnTo = "";
      try { const u = new URL(String(input.returnTo)); if (u.protocol === "https:" || u.hostname === "localhost") returnTo = u.toString(); } catch { /* ignore */ }
      if (!returnTo) return fail("Bad return address");
      const state = crypto.randomUUID();
      await setSecret("xero_state", { state, returnTo, by: me.name, exp: Date.now() + 15 * 60_000 });
      const q = new URLSearchParams({ response_type: "code", client_id: ID, redirect_uri: REDIRECT, scope: SCOPES, state });
      return json({ ok: true, url: `https://login.xero.com/identity/connect/authorize?${q}` });
    }
    if (input.action === "disconnect") {
      const c = await connection().catch(() => null);
      if (c?.connection_id) await fetch(`https://api.xero.com/connections/${c.connection_id}`, { method: "DELETE", headers: { Authorization: `Bearer ${c.access_token}` } }).catch(() => null);
      await db.from("server_secrets").delete().eq("key", "xero");
      await db.from("activity").insert({ text: "Xero disconnected", actor_name: me.name });
      return json({ ok: true });
    }
    if (input.action === "push") return await push(String(input.invoiceId || ""));
    if (input.action === "sync") return await sync();
    return fail("unknown_action", 404);
  } catch (e) {
    console.error("xero", e);
    return fail(e instanceof Error ? e.message : "server");
  }
});
