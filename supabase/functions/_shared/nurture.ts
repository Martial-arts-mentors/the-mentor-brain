// Nurture emails to Business Mastery members (0037). Who is due, the email itself, sending it through MAM's GHL,
// and spotting an "interested" reply. Everything here runs with the service role, inside mb-nurture-hook.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { notify } from "./push.ts";

type Row = Record<string, unknown>;
const BASE = "https://services.leadconnectorhq.com";
const s = (v: unknown) => String(v ?? "");
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const HUB = "https://hub.martialartsmentors.com";
export const FROM = "Mark and Hakan <info@martialartsmentors.com>";

export type Settings = { on: boolean; audience_tags: string[]; exclude_tags: string[]; first_after_days: number; gap_days: number; per_run: number; from?: string; last_run?: string; last_result?: string };
export type Email = { key: string; name: string; has_tags: string[]; subject: string; body: string; sort: number; active: boolean };
export type Contact = { id: string; name: string; first: string; email: string; tags: string[]; added: string };
export type Due = { contact: Contact; email: Email };

export async function settings(db: SupabaseClient): Promise<Settings> {
  const { data } = await db.from("settings").select("value").eq("key", "nurture").maybeSingle();
  const v = (data?.value ?? {}) as Partial<Settings>;
  return { on: v.on === true, audience_tags: v.audience_tags ?? [], exclude_tags: v.exclude_tags ?? [], first_after_days: Number(v.first_after_days ?? 14),
    gap_days: Number(v.gap_days ?? 42), per_run: Math.min(Number(v.per_run ?? 30), 100), from: v.from, last_run: v.last_run, last_result: v.last_result };
}
export async function saveRun(db: SupabaseClient, result: string) {
  const { data } = await db.from("settings").select("value").eq("key", "nurture").maybeSingle();
  await db.from("settings").update({ value: { ...(data?.value as Row ?? {}), last_run: new Date().toISOString(), last_result: result } }).eq("key", "nurture");
}

export async function ghlConn(db: SupabaseClient) {
  const token = s(Deno.env.get("GHL_TOKEN"));
  const { data: set } = await db.from("settings").select("value").eq("key", "ghl").maybeSingle();
  const location = s(Deno.env.get("GHL_LOCATION_ID") || (set?.value as Row | null)?.location_id);
  if (!token || !location) throw new Error("MAM's GHL isn't connected (GHL_TOKEN and the location ID).");
  return { token, location };
}
async function ghl(path: string, token: string, version: string, init: RequestInit = {}) {
  const r = await fetch(BASE + path, { ...init, signal: AbortSignal.timeout(20000), headers: { Authorization: "Bearer " + token, Version: version, Accept: "application/json", "Content-Type": "application/json" } });
  const body = await r.json().catch(() => ({})) as Row;
  if (!r.ok) throw new Error(`GHL ${r.status}: ${s(body.message || body.error).slice(0, 160)}`);
  return body;
}

// GHL's search gives names in lower case: "thomas william lowe" becomes "Thomas William Lowe" (a name with capitals is kept).
const proper = (t: string) => (t && t === t.toLowerCase() ? t.replace(/(^|[\s'-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase()) : t);
const toContact = (c: Row): Contact => {
  const name = proper(s(c.contactName || c.name || [c.firstName, c.lastName].filter(Boolean).join(" ")).trim());
  const first = proper(s(c.firstName || name.split(" ")[0]).trim());
  return { id: s(c.id), name, first, email: s(c.email).toLowerCase(), tags: ((c.tags as string[]) ?? []).map((t) => s(t).toLowerCase()), added: s(c.dateAdded || c.added_at) };
};

// Everyone with an audience tag, read fresh from GHL. If GHL can't be searched, the hub's last copy (ghl_contacts) is used.
export async function audience(db: SupabaseClient, st: Settings): Promise<{ list: Contact[]; from: "ghl" | "copy" }> {
  const tags = st.audience_tags.map((t) => t.toLowerCase());
  const byId = new Map<string, Contact>();
  try {
    const { token, location } = await ghlConn(db);
    for (const tag of tags) {
      for (let page = 1; page <= 10; page++) {
        const r = await ghl("/contacts/search", token, "2021-07-28", { method: "POST", body: JSON.stringify({ locationId: location, page, pageLimit: 100, filters: [{ field: "tags", operator: "contains", value: tag }] }) });
        const got = (r.contacts as Row[]) ?? [];
        for (const c of got) { const x = toContact(c); if (x.id) byId.set(x.id, x); }
        if (got.length < 100) break;
      }
    }
    return { list: [...byId.values()].filter((c) => c.tags.some((t) => tags.includes(t))), from: "ghl" };
  } catch (_) {
    const { data } = await db.from("ghl_contacts").select("id, name, email, tags, added_at").overlaps("tags", st.audience_tags);
    return { list: (data ?? []).map((c) => toContact(c as Row)), from: "copy" };
  }
}

// Who gets which email next. One email per person at a time, at least gap_days apart, starting first_after_days after
// they first had an audience tag, in the emails' order, never for a program they already have, never twice.
export async function due(db: SupabaseClient, st: Settings, people: Contact[], now = new Date()) {
  const [{ data: emails }, { data: sends }, { data: known }] = await Promise.all([
    db.from("nurture_emails").select("*").eq("active", true).order("sort"),
    db.from("nurture_sends").select("contact_id, email_key, sent_at, status").in("status", ["sent"]),
    db.from("nurture_people").select("contact_id, first_seen, skip"),
  ]);
  const seen = new Map((known ?? []).map((k) => [k.contact_id as string, k]));
  const fresh = people.filter((p) => !seen.has(p.id));
  if (fresh.length) {
    // Someone who was in GHL long before the nurture saw them is treated as an existing member, ready now.
    const rows = fresh.map((p) => ({ contact_id: p.id, name: p.name, email: p.email, first_seen: p.added && new Date(p.added) < new Date(now.getTime() - st.first_after_days * 864e5) ? p.added : now.toISOString() }));
    await db.from("nurture_people").upsert(rows, { onConflict: "contact_id", ignoreDuplicates: true });
    rows.forEach((r) => seen.set(r.contact_id, { contact_id: r.contact_id, first_seen: r.first_seen, skip: false }));
  }
  const exclude = st.exclude_tags.map((t) => t.toLowerCase());
  const out: Due[] = [], waiting: { contact: Contact; why: string }[] = [];
  for (const p of people) {
    const k = seen.get(p.id) as Row | undefined;
    if (!p.email) { waiting.push({ contact: p, why: "No email address in GHL" }); continue; }
    if (k?.skip) { waiting.push({ contact: p, why: "Taken out" }); continue; }
    if (p.tags.some((t) => exclude.includes(t))) { waiting.push({ contact: p, why: "Has a do-not-email tag" }); continue; }
    const mine = (sends ?? []).filter((x) => x.contact_id === p.id);
    const last = mine.map((x) => s(x.sent_at)).sort().pop();
    const ready = new Date(new Date(s(k?.first_seen) || now.toISOString()).getTime() + st.first_after_days * 864e5);
    if (ready > now) { waiting.push({ contact: p, why: "Joined recently: first email from " + ready.toISOString().slice(0, 10) }); continue; }
    if (last && new Date(last).getTime() + st.gap_days * 864e5 > now.getTime()) { waiting.push({ contact: p, why: "Next email from " + new Date(new Date(last).getTime() + st.gap_days * 864e5).toISOString().slice(0, 10) }); continue; }
    const next = ((emails ?? []) as Email[]).find((e) => !mine.some((x) => x.email_key === e.key) && !e.has_tags.some((t) => p.tags.includes(t.toLowerCase())));
    if (!next) { waiting.push({ contact: p, why: "Has had every email that fits" }); continue; }
    out.push({ contact: p, email: next });
  }
  return { due: out, waiting };
}

// The email: the approved words as paragraphs, then a button for "I'm interested" and a way to stop these emails.
export function html(e: Email, first: string, token: string) {
  const text = e.body.replaceAll("{first name}", first || "there");
  const paras = text.split(/\n\s*\n/).map((p) => `<p style="margin:0 0 16px">${esc(p.trim()).replace(/\n/g, "<br>")}</p>`).join("");
  const yes = `${HUB}/interested?t=${token}`, stop = `${yes}&stop=1`;
  return `<!DOCTYPE html><html><body style="margin:0;background:#f5f4ef;font-family:Arial,Helvetica,sans-serif;color:#1c2333">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f4ef;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;border-top:4px solid #c9a227;padding:28px 26px;font-size:16px;line-height:1.55">
<tr><td>${paras}
<p style="margin:8px 0 22px"><a href="${yes}" style="display:inline-block;background:#1c2333;color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 22px;border-radius:10px">I'm interested</a></p>
<p style="margin:0;font-size:12px;color:#7a7f8c">You're getting this because you're a Business Mastery member. <a href="${stop}" style="color:#7a7f8c">Stop these emails</a>.</p>
</td></tr></table><div style="font-size:12px;color:#7a7f8c;padding-top:12px">Martial Arts Mentors · martialartsmentors.com</div></td></tr></table></body></html>`;
}

// Sends one email through MAM's GHL and records it. A test goes to the given contact and is marked as a test.
export async function send(db: SupabaseClient, d: Due, test = false, from = FROM) {
  const { data: row, error } = await db.from("nurture_sends").insert({ contact_id: d.contact.id, name: d.contact.name, email: d.contact.email, email_key: d.email.key, status: test ? "test" : "sent" }).select("id, token").single();
  if (error || !row) throw new Error("Couldn't record the email: " + (error?.message ?? ""));
  try {
    const { token } = await ghlConn(db);
    await ghl("/conversations/messages", token, "2021-04-15", { method: "POST", body: JSON.stringify({ type: "Email", contactId: d.contact.id, subject: d.email.subject, emailFrom: from, html: html(d.email, d.contact.first, s(row.token)) }) });
    return true;
  } catch (e) {
    await db.from("nurture_sends").update({ status: "failed", error: s((e as Error).message).slice(0, 300) }).eq("id", row.id);
    return false;
  }
}

// The MAM people who hear about an interested member: MAM owners and admins.
async function mamTeam(db: SupabaseClient) {
  const { data } = await db.from("people").select("id").in("mam_role", ["owner", "admin"]);
  return (data ?? []).map((p) => s(p.id));
}
export async function interested(db: SupabaseClient, id: string, via: "button" | "reply") {
  const { data: x } = await db.from("nurture_sends").update({ interested_at: new Date().toISOString(), interested_via: via }).eq("id", id).is("interested_at", null).select("name, email, email_key").maybeSingle();
  if (!x) return;
  const { data: e } = await db.from("nurture_emails").select("name").eq("key", x.email_key).maybeSingle();
  await notify(db, await mamTeam(db), { title: `${s(x.name) || s(x.email)} is interested`, body: `${e?.name ?? x.email_key}: ${via === "reply" ? "replied to" : "tapped the button in"} the nurture email.`, url: "/#nurture", topic: "questions", tag: "nurture-" + id }).catch(() => 0);
}
export async function stop(db: SupabaseClient, contactId: string, note: string) {
  await db.from("nurture_people").upsert({ contact_id: contactId, skip: true, skip_note: note, updated_at: new Date().toISOString() }, { onConflict: "contact_id" });
}

// Replies in GHL since each email went out: "interested" marks them interested, "stop" takes them out.
export async function checkReplies(db: SupabaseClient) {
  const since = new Date(Date.now() - 30 * 864e5).toISOString(), lastCheck = new Date(Date.now() - 20 * 36e5).toISOString();
  const { data: open } = await db.from("nurture_sends").select("id, contact_id, sent_at, reply_checked_at").eq("status", "sent").is("interested_at", null).gte("sent_at", since)
    .or(`reply_checked_at.is.null,reply_checked_at.lt.${lastCheck}`).limit(60);
  if (!open?.length) return { checked: 0, interested: 0, errors: 0 };
  const { token, location } = await ghlConn(db);
  let yes = 0, errors = 0;
  for (const o of open) {
    try {
      const c = await ghl(`/conversations/search?locationId=${encodeURIComponent(location)}&contactId=${encodeURIComponent(s(o.contact_id))}`, token, "2021-04-15");
      const conv = ((c.conversations as Row[]) ?? [])[0];
      if (conv) {
        const m = await ghl(`/conversations/${encodeURIComponent(s(conv.id))}/messages?limit=30`, token, "2021-04-15");
        const list = (((m.messages as Row)?.messages as Row[]) ?? (m.messages as Row[]) ?? []) as Row[];
        const replies = list.filter((x) => s(x.direction) === "inbound" && s(x.dateAdded) > s(o.sent_at)).map((x) => s(x.body || x.text || x.message));
        if (replies.some((t) => /\binterested\b/i.test(t) && !/\bnot interested\b/i.test(t))) { await interested(db, s(o.id), "reply"); yes++; }
        else if (replies.some((t) => /^\s*(stop|unsubscribe)\b/i.test(t))) await stop(db, s(o.contact_id), "Replied stop");
      }
      await db.from("nurture_sends").update({ reply_checked_at: new Date().toISOString() }).eq("id", o.id);
    } catch (_) { errors++; }
  }
  return { checked: open.length, interested: yes, errors };
}
