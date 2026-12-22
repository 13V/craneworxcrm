// Craneworx Yard automations: the messages the system sends on its own.
// A database timer calls this every five minutes. Each automation is off until the office
// turns it on in the Automations tab, and nothing is sent through a channel that isn't connected.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const env = (k: string) => (Deno.env.get(k) || "").trim();
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MAX_PER_RUN = 40;

// deno-lint-ignore no-explicit-any
type Doc = Record<string, any>;
type Item = { rule: string; ref: string; stamp: string; channel: "email" | "sms"; to: string; who: string; subject?: string; text: string; summary: string; after?: () => Promise<void> };

// ---- sending ----
const smsProvider = () => !env("SMS_FROM") ? null : env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN") ? "twilio" : env("CLICKSEND_USERNAME") && env("CLICKSEND_API_KEY") ? "clicksend" : null;
const emailOn = () => !!(env("RESEND_API_KEY") && env("EMAIL_FROM"));
const e164 = (v: string) => { const d = v.replace(/[^\d+]/g, ""); return d.startsWith("+") ? d : d.startsWith("0") ? "+61" + d.slice(1) : d.startsWith("61") ? "+" + d : d; };
const validPhone = (v: string) => /^\+\d{9,15}$/.test(e164(v || ""));
const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || "");

async function sendSms(to: string, body: string): Promise<string | null> {
  if (smsProvider() === "twilio") {
    const sid = env("TWILIO_ACCOUNT_SID");
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST", headers: { Authorization: "Basic " + btoa(`${sid}:${env("TWILIO_AUTH_TOKEN")}`), "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: to, From: env("SMS_FROM"), Body: body }),
    });
    return r.ok ? null : `Twilio ${r.status}: ${(await r.text()).slice(0, 200)}`;
  }
  const r = await fetch("https://rest.clicksend.com/v3/sms/send", {
    method: "POST", headers: { Authorization: "Basic " + btoa(`${env("CLICKSEND_USERNAME")}:${env("CLICKSEND_API_KEY")}`), "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ source: "craneworx-yard", from: env("SMS_FROM"), to, body }] }),
  });
  if (!r.ok) return `ClickSend ${r.status}: ${(await r.text()).slice(0, 200)}`;
  const st = (await r.json().catch(() => null))?.data?.messages?.[0]?.status;
  return st && st !== "SUCCESS" ? `ClickSend: ${st}` : null;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
async function sendEmail(to: string, subject: string, text: string, replyTo: string): Promise<string | null> {
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1c2834;max-width:600px">${text.split("\n\n").map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}</div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("EMAIL_FROM"), to: [to], subject, html, text, reply_to: replyTo || undefined }),
  });
  return r.ok ? null : `Resend ${r.status}: ${(await r.text()).slice(0, 200)}`;
}

// ---- dates, in Adelaide time ----
function clock() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, hour: Number(p.hour), stampNow: `${date} ${p.hour}:${p.minute}`, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
const addDays = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
const nice = (d: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T12:00:00Z"));
const time12 = (t?: string) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`; };
const money = (n: number) => "$" + (Number(n) || 0).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const first = (n?: string) => (n || "").trim().split(/\s+/)[0] || "there";
const num = (v: unknown, d: number, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

// ---- records ----
async function docs(table: string): Promise<Doc[]> {
  const { data, error } = await db.from(table).select("id, doc");
  if (error) throw new Error(`Couldn't read ${table}`);
  return (data || []).map((r) => ({ ...(r.doc as Doc), id: r.id }));
}
const patchDoc = async (table: string, id: string, patch: Doc) => {
  const { data } = await db.from(table).select("doc").eq("id", id).maybeSingle();
  if (data) await db.from(table).update({ doc: { ...(data.doc as Doc), ...patch }, updated_at: new Date().toISOString() }).eq("id", id);
};

export const RULES = ["enquiry_ack", "quote_followup", "customer_reminder", "crew_reminder", "invoice_overdue", "job_thanks", "compliance_digest", "daily_summary"];

// Work out everything each automation would send right now. ignoreClock is for the preview.
async function collect(cfg: Record<string, Doc>, wanted: string[], ignoreClock: boolean) {
  const now = clock(), out: Item[] = [];
  const need = (r: string) => wanted.includes(r);
  const [jobs, quotes, invoices, enquiries, customers, crew, assets, companyRow, prior] = await Promise.all([
    docs("jobs"), need("quote_followup") || need("daily_summary") ? docs("quotes") : [], need("invoice_overdue") || need("daily_summary") ? docs("invoices") : [],
    need("enquiry_ack") || need("daily_summary") ? docs("enquiries") : [], docs("customers"), docs("crew"), docs("assets"),
    db.from("settings").select("value").eq("key", "company").maybeSingle(),
    db.from("automation_runs").select("rule, ref, at, status").eq("rule", "invoice_overdue").order("at"),
  ]);
  const company: Doc = { name: "Craneworx", phone: "0430 041 135", email: "", ...(companyRow.data?.value as Doc || {}) };
  const cust = new Map(customers.map((c) => [c.id, c])), asset = new Map(assets.map((a) => [a.id, a])), person = new Map(crew.map((p) => [p.id, p]));
  const contactOf = (c: Doc | undefined, name?: string) => c?.contacts?.find((x: Doc) => x.name === name) || c?.contacts?.[0];
  const accountsOf = (c: Doc | undefined) => c?.contacts?.find((x: Doc) => /account/i.test(x.role || "")) || c?.contacts?.[0];
  const sign = `Craneworx\n${company.phone}`;
  const office = (r: string) => String(cfg[r]?.to || company.email || "").trim();
  const weekday = now.dow >= 1 && now.dow <= 5, business = ignoreClock || (weekday && now.hour >= 9 && now.hour < 16);
  const from = (r: string, hour: number) => ignoreClock || (now.hour >= hour && now.hour < 20);

  if (need("enquiry_ack")) {
    const since = String(cfg.enquiry_ack?.since || now.stampNow), floor = addDays(now.date, -2);
    for (const e of enquiries) {
      if (e.source !== "website" || !e.received || e.received < since || e.received.slice(0, 10) < floor) continue;
      const text = `Hi ${first(e.name)}, thanks for your enquiry with Craneworx. We have your details and will call you back shortly, usually within a few business hours. If it's urgent, call ${company.phone}.`;
      if (validEmail(e.email)) out.push({ rule: "enquiry_ack", ref: e.id, stamp: "", channel: "email", to: e.email, who: e.name, subject: "We've got your enquiry", text: `${text}\n\n${sign}`, summary: `Enquiry ${e.id} acknowledged to ${e.name}` });
      else if (validPhone(e.phone)) out.push({ rule: "enquiry_ack", ref: e.id, stamp: "", channel: "sms", to: e164(e.phone), who: e.name, text, summary: `Enquiry ${e.id} acknowledged to ${e.name}` });
    }
  }
  if (need("quote_followup") && business) {
    const days = num(cfg.quote_followup?.days, 3, 1, 30), since = String(cfg.quote_followup?.since || now.date).slice(0, 10);
    for (const q of quotes) {
      if (q.status !== "sent" || !q.sentOn || q.sentOn < since || daysBetween(q.sentOn, now.date) < days) continue;
      const c = cust.get(q.customerId), k = contactOf(c, q.contact);
      if (!validEmail(k?.email)) continue;
      out.push({ rule: "quote_followup", ref: q.id, stamp: "", channel: "email", to: k.email, who: `${k.name} (${c?.name})`, subject: `Following up quote ${q.id} from Craneworx`,
        text: `Hi ${first(k.name)},\n\nJust following up on quote ${q.id}${q.title ? ` for ${q.title}` : ""}${q.sentTotal ? ` (${money(q.sentTotal)} inc GST)` : ""}, sent on ${nice(q.sentOn)}.${q.linkUrl ? `\n\nYou can read it and sign it here: ${q.linkUrl}` : ""}\n\nHappy to answer any questions or lock in a date. Reply to this email or call ${company.phone}.\n\n${sign}`,
        summary: `Quote ${q.id} followed up with ${k.name} (${c?.name})`, after: () => patchDoc("quotes", q.id, { followedUp: now.date }) });
    }
  }
  const tomorrow = addDays(now.date, 1), upcoming = jobs.filter((j) => j.date === tomorrow && ["booked", "confirmed"].includes(j.status) && j.assetId);
  if (need("customer_reminder") && from("customer_reminder", num(cfg.customer_reminder?.hour, 15, 6, 19))) for (const j of upcoming) {
    const c = cust.get(j.customerId), k = contactOf(c, j.contact);
    if (!validPhone(k?.phone)) continue;
    out.push({ rule: "customer_reminder", ref: j.id, stamp: j.date, channel: "sms", to: e164(k.phone), who: `${k.name} (${c?.name})`,
      text: `Hi ${first(k.name)}, a reminder your Craneworx ${asset.get(j.assetId)?.name || "crane"} is booked for tomorrow, ${nice(j.date)}, ${time12(j.start)} at ${j.address || j.suburb || "site"}. Any changes, call ${company.phone}.`,
      summary: `Reminder for ${j.id} texted to ${k.name} (${c?.name})` });
  }
  if (need("crew_reminder") && from("crew_reminder", num(cfg.crew_reminder?.hour, 15, 6, 19))) for (const j of upcoming) for (const id of [j.operatorId, j.dogmanId]) {
    const p = person.get(id);
    if (!p || !validPhone(p.phone)) continue;
    out.push({ rule: "crew_reminder", ref: j.id, stamp: j.date, channel: "sms", to: e164(p.phone), who: p.name,
      text: `Hi ${first(p.name)}, tomorrow you're on ${j.id}: ${j.title}, ${[j.address, j.suburb].filter(Boolean).join(", ")}. ${time12(j.start)} start, ${asset.get(j.assetId)?.name || "crane"}. Customer ${cust.get(j.customerId)?.name || ""}. Details are in the app.`,
      summary: `Tomorrow's job ${j.id} texted to ${p.name}` });
  }
  if (need("invoice_overdue") && business) {
    const days = num(cfg.invoice_overdue?.days, 7, 1, 90), repeat = num(cfg.invoice_overdue?.repeat, 7, 3, 60), max = num(cfg.invoice_overdue?.max, 3, 1, 6);
    for (const inv of invoices) {
      if (["paid", "void", "draft"].includes(inv.status) || !inv.due) continue;
      const late = daysBetween(inv.due, now.date);
      if (late < days) continue;
      const done = (prior.data || []).filter((r) => r.ref === inv.id && r.status !== "failed");
      const last = [done.at(-1)?.at?.slice(0, 10), inv.reminded].filter(Boolean).sort().at(-1);
      if (done.length >= max || (last && daysBetween(last, now.date) < repeat)) continue;
      const c = cust.get(inv.customerId), k = accountsOf(c);
      if (!validEmail(k?.email)) continue;
      out.push({ rule: "invoice_overdue", ref: inv.id, stamp: `r${done.length + 1}`, channel: "email", to: k.email, who: `${k.name} (${c?.name})`, subject: `Overdue invoice ${inv.id} from Craneworx`,
        text: `Hi ${first(k.name)},\n\nA friendly reminder that invoice ${inv.id}${inv.total ? ` for ${money(inv.total - (Number(inv.deposit) || 0))} inc GST` : ""} was due on ${nice(inv.due)} and is now ${late} day${late === 1 ? "" : "s"} overdue.\n\n${company.bank ? `Pay by EFT to ${company.bank}, quoting ${inv.id}.` : `Pay by EFT, quoting ${inv.id}.`}\n\nIf it's already been paid, thanks and please ignore this email.\n\n${sign}`,
        summary: `Overdue reminder ${done.length + 1} for ${inv.id} emailed to ${k.name} (${c?.name})`, after: () => patchDoc("invoices", inv.id, { reminded: now.date }) });
    }
  }
  if (need("job_thanks") && (ignoreClock || (now.dow >= 1 && now.hour >= 9 && now.hour < 16))) {
    const days = num(cfg.job_thanks?.days, 1, 0, 14), since = String(cfg.job_thanks?.since || now.date).slice(0, 10), url = String(cfg.job_thanks?.reviewUrl || "").trim();
    for (const j of jobs) {
      if (!["completed", "invoiced", "paid"].includes(j.status) || !j.date || j.date < since) continue;
      const gone = daysBetween(j.date, now.date);
      if (gone < days || gone > days + 7) continue;
      const c = cust.get(j.customerId), k = contactOf(c, j.contact);
      if (!validEmail(k?.email)) continue;
      out.push({ rule: "job_thanks", ref: j.id, stamp: "", channel: "email", to: k.email, who: `${k.name} (${c?.name})`, subject: "Thanks from Craneworx",
        text: `Hi ${first(k.name)},\n\nThanks for having us on site${j.address ? ` at ${j.address}` : ""} on ${nice(j.date)}. We hope the lift went the way you needed.${/^https:\/\//.test(url) ? `\n\nIf you were happy with the job, a quick Google review helps a small business like ours a lot: ${url}` : ""}\n\nNext time you need a crane, reply to this email or call ${company.phone}.\n\n${sign}`,
        summary: `Thank-you for ${j.id} emailed to ${k.name} (${c?.name})` });
    }
  }
  if (need("compliance_digest") && (ignoreClock || (now.dow === num(cfg.compliance_digest?.dow, 1, 0, 6) && from("compliance_digest", num(cfg.compliance_digest?.hour, 7, 5, 19)))) && validEmail(office("compliance_digest"))) {
    const within = num(cfg.compliance_digest?.within, 30, 7, 120), lines: string[] = [];
    const say = (what: string, d?: string) => { if (!d) return; const left = daysBetween(now.date, d); if (left <= within) lines.push(`${left < 0 ? "EXPIRED" : `${left} day${left === 1 ? "" : "s"}`}: ${what}, ${nice(d)}`); };
    crew.forEach((p) => (p.tickets || []).forEach((t: Doc) => say(`${p.name}, ${t.t} ticket`, t.exp)));
    assets.forEach((a) => { say(`${a.name}, annual inspection`, a.annualDue); say(`${a.name}, registration`, a.regoExpiry); say(`${a.name}, CraneSafe`, a.craneSafe); });
    if (lines.length) out.push({ rule: "compliance_digest", ref: "digest", stamp: now.date, channel: "email", to: office("compliance_digest"), who: "Office", subject: `Craneworx compliance: ${lines.length} item${lines.length === 1 ? "" : "s"} need attention`,
      text: `Tickets and inspections that have expired or run out within ${within} days:\n\n${lines.sort().join("\n")}\n\nUpdate them in Craneworx Yard under Compliance.`, summary: `Compliance list (${lines.length}) emailed to the office` });
  }
  if (need("daily_summary") && (ignoreClock || (now.dow >= 1 && from("daily_summary", num(cfg.daily_summary?.hour, 6, 4, 12)))) && validEmail(office("daily_summary"))) {
    const today = jobs.filter((j) => j.date === now.date && j.status !== "cancelled").sort((a, b) => String(a.start).localeCompare(String(b.start)));
    const open = jobs.filter((j) => !j.assetId && j.status !== "cancelled" && j.date >= now.date && j.date <= addDays(now.date, 7));
    const overdue = invoices.filter((i) => !["paid", "void", "draft"].includes(i.status) && i.due && i.due < now.date);
    const text = [
      `${nice(now.date)}: ${today.length} job${today.length === 1 ? "" : "s"} today.`,
      today.length ? today.map((j) => `${time12(j.start)}  ${j.id} ${j.title}, ${cust.get(j.customerId)?.name || ""}, ${j.suburb || j.address || ""}. ${asset.get(j.assetId)?.name || "NO CRANE"}, ${person.get(j.operatorId)?.name || "NO OPERATOR"}`).join("\n") : "",
      open.length ? `Needs a crane or operator in the next 7 days:\n${open.map((j) => `${nice(j.date)}  ${j.id} ${j.title}`).join("\n")}` : "",
      [`New enquiries waiting: ${enquiries.filter((e) => e.status === "new").length}`, `Quotes waiting on an answer: ${quotes.filter((q) => q.status === "sent").length}`,
        `Finished jobs not invoiced: ${jobs.filter((j) => j.status === "completed").length}`, `Overdue invoices: ${overdue.length}${overdue.length ? ` (${money(overdue.reduce((t, i) => t + (Number(i.total) || 0) - (Number(i.deposit) || 0), 0))})` : ""}`].join("\n"),
    ].filter(Boolean).join("\n\n");
    out.push({ rule: "daily_summary", ref: "summary", stamp: now.date, channel: "email", to: office("daily_summary"), who: "Office", subject: `Craneworx today: ${today.length} job${today.length === 1 ? "" : "s"}`, text, summary: "Morning summary emailed to the office" });
  }
  return { items: out, company };
}

// Leave out anything already sent.
async function fresh(items: Item[]) {
  if (!items.length) return items;
  const { data } = await db.from("automation_runs").select("rule, ref, stamp, recipient").in("rule", [...new Set(items.map((i) => i.rule))]).in("ref", [...new Set(items.map((i) => i.ref))]);
  const seen = new Set((data || []).map((r) => `${r.rule}|${r.ref}|${r.stamp}|${r.recipient}`));
  return items.filter((i) => !seen.has(`${i.rule}|${i.ref}|${i.stamp}|${i.to}`));
}

async function caller(req: Request) {
  const cron = req.headers.get("x-cron-secret");
  if (cron) {
    const { data } = await db.from("server_secrets").select("value").eq("key", "cron_secret").maybeSingle();
    return data?.value && JSON.parse(data.value) === cron ? "timer" : null;
  }
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await db.auth.getUser(token);
  if (!data?.user) return null;
  const { data: p } = await db.from("profiles").select("role, active").eq("id", data.user.id).maybeSingle();
  return p?.active && p.role === "office" ? "office" : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);
  const who = await caller(req);
  if (!who) return json({ ok: false, error: "not_allowed" }, 403);
  const body = await req.json().catch(() => ({}));
  try {
    const { data: row } = await db.from("settings").select("value").eq("key", "automations").maybeSingle();
    const cfg = ((row?.value as Doc)?.rules || {}) as Record<string, Doc>;
    const channels = { email: emailOn(), sms: !!smsProvider() };

    // What each automation would send right now if it were on, whatever the time of day.
    if (body.action === "preview" && who === "office") {
      const { items } = await collect(cfg, RULES, true);
      const todo = await fresh(items), preview: Record<string, unknown> = {};
      for (const r of RULES) { const mine = todo.filter((i) => i.rule === r); preview[r] = { count: mine.length, items: mine.slice(0, 6).map((i) => ({ ref: i.ref, who: i.who, to: i.to, channel: i.channel, text: i.text, subject: i.subject })) }; }
      return json({ ok: true, channels, preview });
    }
    if (body.action !== "run") return json({ ok: false, error: "unknown_action" }, 400);

    const on = RULES.filter((r) => cfg[r]?.on);
    if (!on.length) return json({ ok: true, sent: 0, note: "nothing switched on" });
    const { items, company } = await collect(cfg, on, false);
    const todo = (await fresh(items)).filter((i) => channels[i.channel]).slice(0, MAX_PER_RUN);
    let sent = 0, failed = 0;
    for (const i of todo) {
      // Claim it first, so two runs can never send the same message twice.
      const { data: claim, error: taken } = await db.from("automation_runs").insert({ rule: i.rule, ref: i.ref, stamp: i.stamp, recipient: i.to, channel: i.channel, summary: i.summary }).select("id").maybeSingle();
      if (taken || !claim) continue;
      let error: string | null;
      try { error = i.channel === "sms" ? await sendSms(i.to, i.text) : await sendEmail(i.to, i.subject || "Craneworx", i.text, String(company.email || "")); }
      catch (e) { error = (e as Error).message; }
      await db.from("automation_runs").update({ status: error ? "failed" : "sent", error }).eq("id", claim.id);
      await db.from("messages").insert({ kind: i.channel, recipient: i.to, subject: i.subject || null, body: i.text.slice(0, 5000), ref: i.ref, actor_name: "Automation", status: error ? "failed" : "sent", error });
      if (error) { failed++; continue; }
      sent++;
      await db.from("activity").insert({ text: `Automation: ${i.summary}`, actor_name: "Automation" });
      if (i.after) await i.after().catch(() => {});
    }
    return json({ ok: true, sent, failed, waiting: items.length - todo.length });
  } catch (e) {
    console.error("automations", e);
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});
