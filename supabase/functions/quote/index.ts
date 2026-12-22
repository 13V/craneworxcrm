// The customer's side of a quote link: read the quote, accept it or decline it.
// No login: the long random token in the link is the key. The database decides
// what's allowed; this passes the answer on and emails the office.
//
// Uses the same RESEND_API_KEY and EMAIL_FROM secrets as the api function.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const env = (k: string) => (Deno.env.get(k) || "").trim();
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => json({ ok: false, error }, status);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Tells the office. A failed email never undoes the customer's answer.
async function tellOffice(ref: string, subject: string, text: string) {
  try {
    if (!env("RESEND_API_KEY") || !env("EMAIL_FROM")) return;
    const { data: co } = await db.from("settings").select("value").eq("key", "company").maybeSingle();
    const to = co?.value?.email;
    if (!to) return;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env("EMAIL_FROM"), to: [to], subject, text }),
    });
    await db.from("messages").insert({ kind: "email", recipient: to, subject, body: text, ref, actor_name: "Quote link",
      status: r.ok ? "sent" : "failed", error: r.ok ? null : `Resend ${r.status}: ${(await r.text()).slice(0, 200)}` });
  } catch (e) { console.error("tellOffice", e); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("method", 405);
  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return fail("body"); }
  const action = str(input.action, 20), link_token = str(input.token, 60);
  if (!/^[\w-]{20,40}$/.test(link_token)) return fail("not_found", 404);

  try {
    if (action === "view") {
      const { data, error } = await db.rpc("view_quote_link", { link_token });
      if (error) throw error;
      return data ? json({ ok: true, ...data }) : fail("not_found", 404);
    }
    if (action === "accept") {
      const who = str(input.name, 120), po = str(input.po, 60), note = str(input.note, 1000);
      if (who.length < 2) return fail("name", 422);
      const { data, error } = await db.rpc("accept_quote_link", { link_token, who, po, note });
      if (error) throw error;
      if (!data) return fail("not_found", 404);
      if (data.new) {
        const v = data.view;
        await tellOffice(data.quoteId, `Quote ${data.quoteId} accepted by ${v.custName}`,
          `${who} accepted quote ${data.quoteId} for ${v.custName}.\n\n${v.f.title}\n${v.f.address || ""}\n${v.f.date} at ${v.f.start}\n${po ? `PO: ${po}\n` : ""}${note ? `Note: ${note}\n` : ""}\nIt's booked as ${data.jobId}. Check the crane is free and allocate a crew.`);
      }
      return json({ ok: true, state: data.state });
    }
    if (action === "decline") {
      const reason = str(input.reason, 500);
      const { data, error } = await db.rpc("decline_quote_link", { link_token, reason });
      if (error) throw error;
      if (!data) return fail("not_found", 404);
      if (data.new) await tellOffice(data.quoteId, `Quote ${data.quoteId} declined by ${data.view.custName}`,
        `${data.view.custName} declined quote ${data.quoteId} for ${data.view.f.title}.${reason ? `\n\nReason: ${reason}` : ""}`);
      return json({ ok: true, state: data.state });
    }
    return fail("unknown_action", 404);
  } catch (e) {
    console.error(action, e);
    return fail("server", 500);
  }
});
