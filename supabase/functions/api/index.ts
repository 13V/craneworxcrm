// Craneworx Yard server function: first-time setup, user logins, sending
// email and SMS, and the website enquiry intake.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY, EMAIL_FROM            email, e.g. "Craneworx <office@craneworx.net.au>"
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN SMS through Twilio, or
//   CLICKSEND_USERNAME, CLICKSEND_API_KEY SMS through ClickSend
//   SMS_FROM                              sending number or registered sender name
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const env = (k: string) => (Deno.env.get(k) || "").trim();

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-crm-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const fail = (error: string, status = 400) => json({ ok: false, error }, status);

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function secret(key: string) {
  const { data } = await db.from("server_secrets").select("value").eq("key", key).maybeSingle();
  return data?.value as string | undefined;
}
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

async function staffCount() {
  const { count } = await db.from("profiles").select("id", { count: "exact", head: true });
  return count ?? 0;
}

async function whoIs(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: p } = await db.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
  return p && p.active ? p : null;
}

// Australian mobile or landline to +61 form. Returns "" if it doesn't look like a number.
function e164(raw: string) {
  const d = raw.replace(/[^\d+]/g, "");
  if (/^\+\d{8,15}$/.test(d)) return d;
  if (/^0\d{9}$/.test(d)) return "+61" + d.slice(1);
  if (/^61\d{9}$/.test(d)) return "+" + d;
  return "";
}

function smsProvider() {
  if (!env("SMS_FROM")) return null;
  if (env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN")) return "twilio";
  if (env("CLICKSEND_USERNAME") && env("CLICKSEND_API_KEY")) return "clicksend";
  return null;
}

async function sendSms(to: string, body: string): Promise<string | null> {
  const provider = smsProvider();
  if (!provider) return "not_configured";
  if (provider === "twilio") {
    const sid = env("TWILIO_ACCOUNT_SID");
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + btoa(`${sid}:${env("TWILIO_AUTH_TOKEN")}`), "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: to, From: env("SMS_FROM"), Body: body }),
    });
    return r.ok ? null : `Twilio ${r.status}: ${(await r.text()).slice(0, 200)}`;
  }
  const r = await fetch("https://rest.clicksend.com/v3/sms/send", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(`${env("CLICKSEND_USERNAME")}:${env("CLICKSEND_API_KEY")}`), "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ source: "craneworx-yard", from: env("SMS_FROM"), to, body }] }),
  });
  if (!r.ok) return `ClickSend ${r.status}: ${(await r.text()).slice(0, 200)}`;
  const out = await r.json().catch(() => null);
  const st = out?.data?.messages?.[0]?.status;
  return st && st !== "SUCCESS" ? `ClickSend: ${st}` : null;
}

async function sendEmail(m: { to: string[]; subject: string; html: string; text: string; replyTo?: string }): Promise<string | null> {
  if (!env("RESEND_API_KEY") || !env("EMAIL_FROM")) return "not_configured";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("EMAIL_FROM"), to: m.to, subject: m.subject, html: m.html, text: m.text, reply_to: m.replyTo || undefined }),
  });
  return r.ok ? null : `Resend ${r.status}: ${(await r.text()).slice(0, 200)}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("method", 405);
  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return fail("body"); }
  const action = str(input.action, 40);

  try {
    // ----- No login needed -----
    if (action === "setup-status") return json({ ok: true, needsSetup: (await staffCount()) === 0 });

    if (action === "setup") {
      if ((await staffCount()) > 0) return fail("already_set_up", 409);
      const want = await secret("setup_code_hash");
      if (!want || (await sha256(str(input.code, 100))) !== want) return fail("bad_code", 403);
      const name = str(input.name, 120), email = str(input.email, 254).toLowerCase(), password = str(input.password, 200);
      if (!name || !validEmail(email) || password.length < 8) return fail("invalid");
      const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
      if (error || !data.user) return fail(error?.message || "create_failed");
      const { error: e2 } = await db.from("profiles").insert({ id: data.user.id, name, email, role: "office" });
      if (e2) { await db.auth.admin.deleteUser(data.user.id); return fail(e2.message); }
      await db.from("server_secrets").delete().eq("key", "setup_code_hash");
      return json({ ok: true });
    }

    if (action === "enquiry") {
      const want = await secret("enquiry_secret_hash");
      const got = req.headers.get("x-crm-secret") || "";
      if (!want || !got || (await sha256(got)) !== want) return fail("forbidden", 403);
      const name = str(input.name, 120), phone = str(input.phone, 40);
      if (!name || !phone) return fail("invalid", 422);
      const where = [str(input.where, 200), str(input.message, 3000)].filter(Boolean).join(". ");
      const { data, error } = await db.rpc("ingest_enquiry", { body: {
        name, phone, email: str(input.email, 254), company: str(input.business, 120), service: str(input.service, 60) || "Crane hire",
        liftType: str(input.lift, 120), weight: str(input.weight, 40), access: str(input.access, 60), where, page: str(input.page, 500), source: "website",
      } });
      if (error) return fail(error.message, 500);
      return json({ ok: true, id: data });
    }

    // ----- Logged-in staff -----
    const me = await whoIs(req);
    if (!me) return fail("not_signed_in", 401);

    if (action === "send") {
      const kind = str(input.kind, 10), ref = str(input.ref, 60);
      const log = async (recipient: string, subject: string | null, body: string, error: string | null) => {
        await db.from("messages").insert({ kind, recipient, subject, body: body.slice(0, 5000), ref, actor: me.id, actor_name: me.name,
          status: error ? (error === "not_configured" ? "not_connected" : "failed") : "sent", error: error === "not_configured" ? null : error });
      };
      if (kind === "sms") {
        const to = e164(str(input.to, 40)), body = str(input.text, 1200);
        if (!to) return fail("bad_number");
        if (!body) return fail("empty");
        const error = await sendSms(to, body);
        await log(to, null, body, error);
        return error ? fail(error, error === "not_configured" ? 200 : 502) : json({ ok: true });
      }
      if (kind === "email") {
        const to = (Array.isArray(input.to) ? input.to : [input.to]).map((x) => str(x, 254)).filter(validEmail).slice(0, 5);
        const subject = str(input.subject, 200), html = str(input.html, 200000), text = str(input.text, 50000);
        if (!to.length) return fail("bad_address");
        if (!subject || (!html && !text)) return fail("empty");
        const { data: co } = await db.from("settings").select("value").eq("key", "company").maybeSingle();
        const error = await sendEmail({ to, subject, html: html || `<pre>${text}</pre>`, text: text || subject, replyTo: co?.value?.email });
        await log(to.join(", "), subject, text || subject, error);
        return error ? fail(error, error === "not_configured" ? 200 : 502) : json({ ok: true });
      }
      return fail("kind");
    }

    // ----- Office only -----
    if (me.role !== "office") return fail("office_only", 403);

    if (action === "status") {
      return json({ ok: true, email: !!(env("RESEND_API_KEY") && env("EMAIL_FROM")), emailFrom: env("EMAIL_FROM") || null,
        sms: smsProvider(), smsFrom: env("SMS_FROM") || null, website: !!(await secret("enquiry_secret_hash")),
        xeroKeys: !!(env("XERO_CLIENT_ID") && env("XERO_CLIENT_SECRET")) });
    }

    if (action === "users") {
      const { data } = await db.from("profiles").select("*").order("created_at");
      return json({ ok: true, users: data || [] });
    }

    if (action === "user-create") {
      const name = str(input.name, 120), email = str(input.email, 254).toLowerCase(), password = str(input.password, 200);
      const role = input.role === "office" ? "office" : "operator", crewId = str(input.crewId, 20) || null;
      if (!name || !validEmail(email)) return fail("invalid");
      if (password.length < 8) return fail("short_password");
      const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
      if (error || !data.user) return fail(error?.message || "create_failed");
      const { error: e2 } = await db.from("profiles").insert({ id: data.user.id, name, email, role, crew_id: crewId });
      if (e2) { await db.auth.admin.deleteUser(data.user.id); return fail(e2.message); }
      return json({ ok: true, id: data.user.id });
    }

    if (action === "user-update") {
      const id = str(input.id, 40);
      const { data: target } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
      if (!target) return fail("not_found", 404);
      const patch: Record<string, unknown> = {};
      if (typeof input.name === "string" && str(input.name, 120)) patch.name = str(input.name, 120);
      if (input.role === "office" || input.role === "operator") patch.role = input.role;
      if ("crewId" in input) patch.crew_id = str(input.crewId, 20) || null;
      if (typeof input.active === "boolean") patch.active = input.active;
      if (id === me.id && (patch.role === "operator" || patch.active === false)) return fail("not_yourself");
      if (typeof input.password === "string") {
        if (input.password.length < 8) return fail("short_password");
        const { error } = await db.auth.admin.updateUserById(id, { password: input.password });
        if (error) return fail(error.message);
      }
      if (patch.active === false) await db.auth.admin.updateUserById(id, { ban_duration: "876000h" });
      if (patch.active === true) await db.auth.admin.updateUserById(id, { ban_duration: "none" });
      if (Object.keys(patch).length) { const { error } = await db.from("profiles").update(patch).eq("id", id); if (error) return fail(error.message); }
      return json({ ok: true });
    }

    return fail("unknown_action", 404);
  } catch (e) {
    console.error(action, e);
    return fail("server", 500);
  }
});
