// MAM Hub: sign-in emails sent through MAM's GoHighLevel instead of Supabase's own mailer.
// Supabase Auth calls this (Authentication > Hooks > Send Email) whenever it would send an email: it makes the secure link,
// this sends it from MAM's GHL, so it comes from MAM's own sending domain and shows in the contact's conversation.
//   Signed by Supabase with the hook secret (Supabase secret SEND_EMAIL_HOOK_SECRET, "v1,whsec_..."); anything unsigned is refused.
//   GHL: the token GHL_TOKEN needs Contacts (view and edit) and Conversation Messages (edit); the location is GHL_LOCATION_ID
//   or Connections. A person without a GHL contact gets one, tagged "mam-hub"; an existing contact is used as it is (not changed).
import { Webhook } from "npm:standardwebhooks@1.0.0";
import { createClient } from "jsr:@supabase/supabase-js@2";

type Row = Record<string, unknown>;
const BASE = "https://services.leadconnectorhq.com";
const s = (v: unknown) => String(v ?? "");
const fail = (message: string, http_code = 500) =>
  new Response(JSON.stringify({ error: { http_code, message } }), { status: 500, headers: { "Content-Type": "application/json" } });
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function ghl(path: string, token: string, version: string, init: RequestInit = {}) {
  const r = await fetch(BASE + path, { ...init, headers: { Authorization: "Bearer " + token, Version: version, Accept: "application/json", "Content-Type": "application/json" } });
  const body = await r.json().catch(() => ({})) as Row;
  if (!r.ok) throw new Error(`GHL ${r.status}: ${s(body.message || body.error).slice(0, 160)}`);
  return body;
}

// Sign-in emails also carry the code (email_data.token): on a phone, the emailed link opens the browser, so the
// installed app signs in with the code typed in.
const WHAT: Record<string, [string, string, string]> = {
  magiclink: ["Your MAM Hub sign-in link", "Sign in to MAM Hub", "Tap the button to sign in. The link works once and expires in an hour."],
  signup: ["Your MAM Hub sign-in link", "Sign in to MAM Hub", "Tap the button to sign in. The link works once and expires in an hour."],
  invite: ["You're invited to MAM Hub", "Open MAM Hub", "Tap the button to sign in for the first time."],
  recovery: ["Sign in to MAM Hub", "Sign in to MAM Hub", "Tap the button to sign in. The link works once and expires in an hour."],
  email_change: ["Confirm your new email for MAM Hub", "Confirm this email", "Tap the button to use this email for MAM Hub."],
};

function page(name: string, heading: string, line: string, button: string, link: string, code = "") {
  return `<!doctype html><html><body style="margin:0;background:#0a0a0a;font-family:Arial,Helvetica,sans-serif;color:#f2f2ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#141414;border:1px solid #262626;border-radius:14px;padding:28px">
<tr><td style="font-size:22px;font-weight:bold;letter-spacing:.5px;color:#d4f53c;text-transform:uppercase">MAM Hub</td></tr>
<tr><td style="padding-top:18px;font-size:16px">Hi${name ? " " + esc(name.split(" ")[0]) : ""},</td></tr>
<tr><td style="padding-top:8px;font-size:15px;color:#c6c6bf">${esc(line)}</td></tr>
<tr><td style="padding:24px 0"><a href="${esc(link)}" style="display:inline-block;background:#d4f53c;color:#0a0a0a;text-decoration:none;font-weight:bold;padding:13px 22px;border-radius:10px">${esc(button)}</a></td></tr>
${code ? `<tr><td style="padding-bottom:20px;font-size:15px;color:#c6c6bf">Or, in the MAM Hub app on your phone, type this code: <b style="color:#f2f2ee;font-size:20px;letter-spacing:3px">${esc(code)}</b></td></tr>` : ""}
<tr><td style="font-size:12px;color:#8c8c85">If you didn't ask for this, you can ignore this email. Nobody can sign in without this link.</td></tr>
</table><div style="font-size:12px;color:#8c8c85;padding-top:14px">Martial Arts Mentors</div></td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return fail("POST only", 405);
  const raw = await req.text();
  const secret = s(Deno.env.get("SEND_EMAIL_HOOK_SECRET")).replace("v1,whsec_", "");
  if (!secret) return fail("SEND_EMAIL_HOOK_SECRET isn't set");
  let data: { user: Row; email_data: Row };
  try { data = new Webhook(secret).verify(raw, Object.fromEntries(req.headers)) as typeof data; }
  catch { return fail("Bad signature", 401); }

  const token = s(Deno.env.get("GHL_TOKEN"));
  if (!token) return fail("MAM's GHL isn't connected (no GHL_TOKEN).");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: set } = await db.from("settings").select("value").eq("key", "ghl").maybeSingle();
  const location = s(Deno.env.get("GHL_LOCATION_ID") || (set?.value as Row | null)?.location_id);
  if (!location) return fail("MAM's GHL location isn't set.");

  const ed = data.email_data, type = s(ed.email_action_type);
  if (type === "reauthentication") return fail("Not used in MAM Hub", 400);
  // email_change sends to the new address with token_hash_new where Supabase asks for it.
  const to = s(type === "email_change" && data.user.new_email ? data.user.new_email : data.user.email).toLowerCase();
  const hash = s(type === "email_change" && ed.token_hash_new ? ed.token_hash_new : ed.token_hash);
  const link = `${Deno.env.get("SUPABASE_URL")}/auth/v1/verify?token=${encodeURIComponent(hash)}&type=${encodeURIComponent(type)}&redirect_to=${encodeURIComponent(s(ed.redirect_to || ed.site_url))}`;
  // 1 a minute and 5 an hour to one address, 200 a day in total, and MAM's off switch. Counted before anything is sent.
  const { data: may, error: me } = await db.rpc("mail_take", { p_email: to });
  if (me || !may) return fail("The sign-in email couldn't be sent. Please try again in a minute.");
  const NO: Record<string, string> = { minute: "We've just sent one. Check your email, or wait a minute and try again.", hour: "That's 5 sign-in emails this hour. Use the newest one, or try again in an hour.",
    day: "MAM Hub has sent all its sign-in emails for today. Please try again tomorrow.", off: "Sign-in emails are paused right now. Please try again later." };
  if (may !== "ok") return fail(NO[may] ?? "Please try again later.", 429);
  const [subject, button, line] = WHAT[type] ?? WHAT.magiclink;
  const { data: person } = await db.from("people").select("name").eq("email", to).maybeSingle();
  const name = s(person?.name);

  try {
    // The contact: found by email, or made new (tagged so MAM can keep it out of sales workflows).
    const found = await ghl(`/contacts/search/duplicate?locationId=${encodeURIComponent(location)}&email=${encodeURIComponent(to)}`, token, "2021-07-28");
    let contactId = s((found.contact as Row | null)?.id);
    if (!contactId) {
      const [firstName, ...rest] = name.split(" ");
      const made = await ghl("/contacts/", token, "2021-07-28", { method: "POST", body: JSON.stringify({ locationId: location, email: to, firstName: firstName || undefined, lastName: rest.join(" ") || undefined, tags: ["mam-hub"], source: "MAM Hub sign-in" }) });
      contactId = s((made.contact as Row)?.id);
    }
    if (!contactId) throw new Error("GHL didn't return a contact");
    await ghl("/conversations/messages", token, "2021-04-15", { method: "POST", body: JSON.stringify({ type: "Email", contactId, subject, html: page(name, subject, line, button, link, ["magiclink", "signup"].includes(type) ? s(ed.token) : "") }) });
    return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error(String((e as Error).message ?? e));
    return fail("The sign-in email couldn't be sent. Please try again in a minute.");
  }
});
