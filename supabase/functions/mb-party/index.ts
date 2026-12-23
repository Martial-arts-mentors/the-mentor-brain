// MAM Hub: a school's birthday party booking page (/<slug>/party) and each family's own booking page (/<slug>/party/<token>).
// No sign-in. It only works for a school with the Birthday Party System (birthday_party) and its booking page open.
// 'book' only adds a request for a time that is still free; the school confirms it. 'status' shows one booking, found by
// its random token. Families see their school's own name, logo and colours, never MAM's.
// No card or bank details are taken: families are sent to the school's own payment page for the deposit.
// POST {act: 'get', s: slug}
//      {act: 'book', s, pkg, date, time, child_name, child_age, kids, parent_name, mobile, email, notes, agree: true}
//      {act: 'status', s, t: token}
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, n);
// The visitor's real address, set by Cloudflare in front of Supabase. x-forwarded-for can be made up, so it isn't used.
const ipOf = (req: Request) => clean(req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip"), 60) || "unknown";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const OFF = { ok: false, error: "Party bookings aren't open online right now. Please contact the school." };

// The starter set, as site/app.js PARTY_DEFAULTS, until the school saves its own.
const DEF = {
  on: false, lead_days: 7, weeks_ahead: 12, deposit_link: "", blackouts: [] as string[],
  packages: [
    { name: "Party Starter", minutes: 60, kids: 12, price: 249, deposit: 100, about: "An hour of martial arts games and drills led by our instructors, then time in the party area for food and cake." },
    { name: "Black Belt Party", minutes: 90, kids: 20, price: 349, deposit: 100, about: "Ninety minutes with two instructors: games, board breaking for the birthday child, a certificate, and time in the party area." }],
  slots: [{ day: "Sat", time: "11:00" }, { day: "Sat", time: "13:30" }, { day: "Sun", time: "10:00" }, { day: "Sun", time: "12:30" }],
  rules: "Your booking is held once the deposit is paid. The balance is due on the day.\nPlease tell us the final number of children and any allergies three days before.\nAn adult stays with the group for the whole party.\nYou bring the food and cake; we look after the activities and clean up the mats.\nIf you need to move the date, let us know at least seven days before and we will move your deposit.",
};
type Pkg = { name: string; minutes: number; kids: number | null; price: number | null; deposit: number | null; about: string };
type Party = typeof DEF & { packages: Pkg[] };
// deno-lint-ignore no-explicit-any
function partyOf(cfg: Record<string, any>): Party {
  const p = (cfg.party && typeof cfg.party === "object" ? cfg.party : {}) as Record<string, unknown>, out = { ...DEF } as Record<string, unknown>;
  Object.entries(p).forEach(([k, v]) => { if (v !== "" && v != null && !(Array.isArray(v) && !v.length && k !== "blackouts")) out[k] = v; });
  const num = (v: unknown) => (v === "" || v == null || isNaN(Number(v)) ? null : Math.max(0, Number(v)));
  out.packages = (Array.isArray(out.packages) ? out.packages : []).slice(0, 12).map((x: Record<string, unknown>) => ({
    name: clean(x.name, 80), minutes: num(x.minutes) ?? 60, kids: num(x.kids), price: num(x.price), deposit: num(x.deposit), about: clean(x.about, 600) })).filter((x: Pkg) => x.name);
  out.slots = (Array.isArray(out.slots) ? out.slots : []).map((x: Record<string, unknown>) => ({ day: clean(x.day, 3), time: clean(x.time, 5) })).filter((x: { day: string; time: string }) => DAYS.includes(x.day) && /^\d{2}:\d{2}$/.test(x.time));
  out.blackouts = (Array.isArray(out.blackouts) ? out.blackouts : []).map((x: unknown) => clean(x, 10)).filter((x: string) => /^\d{4}-\d{2}-\d{2}$/.test(x));
  out.deposit_link = /^https:\/\//.test(String(out.deposit_link ?? "")) ? clean(out.deposit_link, 500) : "";
  out.rules = clean(out.rules, 4000).replace(/ {2,}/g, " ");
  return out as Party;
}
// Today where the school is (Australian schools by default), as YYYY-MM-DD.
const todayIn = (tz: string) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };
const addDays = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Each weekly time from lead_days ahead to weeks_ahead out, less closed days and times already taken. Mirrors site/party.js.
function freeTimes(p: Party, taken: Set<string>, from: string) {
  const out: { date: string; time: string }[] = [];
  for (let i = Math.min(60, Number(p.lead_days) || 0); i <= Math.min(52, Number(p.weeks_ahead) || 12) * 7; i++) {
    const d = addDays(from, i), day = DAYS[new Date(d + "T00:00:00Z").getUTCDay()];
    if (p.blackouts.includes(d)) continue;
    p.slots.filter((x) => x.day === day).forEach((x) => { if (!taken.has(d + " " + x.time)) out.push({ date: d, time: x.time }); });
  }
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

// The same form sent twice (a double tap, going back, a slow phone) is done once: the second gets the first one's answer.
// The page makes the key; without a good one the form still works.
// deno-lint-ignore no-explicit-any
async function once(db: any, scope: string, key: unknown, run: () => Promise<Response>) {
  if (!UUID.test(String(key ?? ""))) return await run();
  const k = scope + ":" + String(key).toLowerCase();
  for (let i = 0; ; i++) {
    const { data, error } = await db.rpc("once_start", { p_key: k });
    if (error) return json({ ok: false, error: "Couldn't save. Please try again." }, 500);
    if (data?.answer) return json(data.answer);
    if (data?.go) break;
    if (i > 20) return json({ ok: false, error: "Still sending. Please wait a moment and try again." }, 409);
    await new Promise((r) => setTimeout(r, 400));
  }
  let answer = null;
  try { const res = await run(), body = await res.clone().json(); if (res.ok && body.ok) answer = body; return res; }
  finally { await db.rpc("once_end", { p_key: k, p_answer: answer }); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false }, 405);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const act = String(b.act ?? ""), slug = /^[a-z0-9-]{1,40}$/.test(String(b.s ?? "")) ? String(b.s) : "", t = String(b.t ?? "");
  if (!slug) return json({ ok: false, error: "This link isn't right. Please contact the school." }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: setup } = await db.from("school_setup").select("school_id, brand_name, logo_url, colour").eq("slug", slug).maybeSingle();
  if (!setup) return json(OFF, 404);
  const sid = setup.school_id as string;
  const [{ data: sch }, { data: has }, { data: conf }] = await Promise.all([
    db.from("schools").select("name, status").eq("id", sid).single(),
    db.rpc("has_system", { p_school: sid, p_key: "birthday_party" }),
    db.from("hub_config").select("cfg").eq("school_id", sid).maybeSingle(),
  ]);
  if (!sch || sch.status === "ended" || has !== true) return json(OFF, 404);
  // deno-lint-ignore no-explicit-any
  const cfg = (conf?.cfg ?? {}) as Record<string, any>, p = partyOf(cfg);
  const brand = { name: setup.brand_name || sch.name, logo: setup.logo_url || null, colour: setup.colour || "#1f2937", phone: cfg.contact_phone || null, email: cfg.contact_email || null };

  if (act === "status") {
    if (!UUID.test(t)) return json({ ok: false, error: "This link isn't right. Please contact the school." }, 400);
    const { data: r } = await db.from("bp_bookings").select("status, package, party_on, start_time, child_name, kids, deposit_paid_at, paid_at").eq("school_id", sid).eq("token", t).maybeSingle();
    if (!r) return json({ ok: false, error: "We couldn't find this booking. Please contact the school." }, 404);
    return json({ ok: true, brand, deposit_link: p.deposit_link || null, rules: p.rules, booking: { status: r.status, package: r.package, party_on: r.party_on, start_time: r.start_time, child_name: r.child_name, kids: r.kids,
      deposit_paid: !!r.deposit_paid_at, paid: !!r.paid_at } });
  }
  if (p.on !== true) return json(OFF, 404);
  const from = todayIn(clean(cfg.timezone, 60) || "Australia/Sydney");
  const { data: rows } = await db.from("bp_bookings").select("party_on, start_time").eq("school_id", sid).neq("status", "cancelled").eq("archived", false).gte("party_on", from);
  const taken = new Set((rows ?? []).map((r: { party_on: string; start_time: string }) => r.party_on + " " + r.start_time));
  if (act === "get") return json({ ok: true, brand, packages: p.packages, free: freeTimes(p, taken, from), rules: p.rules, deposit: !!p.deposit_link });
  if (act !== "book") return json({ ok: false, error: "Unknown request." }, 400);
  return await once(db, "party:" + sid, b.once, async () => {
  const pkg = p.packages[Number(b.pkg)], date = clean(b.date, 10), time = clean(b.time, 5);
  const child = clean(b.child_name, 120), parent = clean(b.parent_name, 120), mobile = clean(b.mobile, 30), email = clean(b.email, 200).toLowerCase();
  const int = (v: unknown, lo: number, hi: number) => { const n = Math.round(Number(v)); return v == null || v === "" || isNaN(n) ? null : Math.min(hi, Math.max(lo, n)); };
  if (!Number.isInteger(Number(b.pkg)) || !pkg) return json({ ok: false, error: "Choose a package." }, 400);
  if (!child) return json({ ok: false, error: "Add the birthday child's name." }, 400);
  if (!parent) return json({ ok: false, error: "Add your name." }, 400);
  if (mobile.replace(/\D/g, "").length < 8) return json({ ok: false, error: "Add your mobile number." }, 400);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "Check your email address." }, 400);
  if (b.agree !== true) return json({ ok: false, error: "Tick the box to agree first." }, 400);
  if (!freeTimes(p, taken, from).some((x) => x.date === date && x.time === time)) return json({ ok: false, error: "Sorry, that time has just been taken. Please choose another." }, 409);

  if ((await db.rpc("take_try", { p_what: "party", p_ip: ipOf(req), p_limit: 5 })).data !== true) return json({ ok: false, error: "Too many bookings from this connection. Please try again later or call the school." }, 429);
  const { data: row, error } = await db.from("bp_bookings").insert({ school_id: sid, status: "requested", source: "online", package: pkg, party_on: date, start_time: time,
    child_name: child, child_age: int(b.child_age, 1, 18), kids: int(b.kids, 1, 60), parent_name: parent, mobile, email: email || null, notes: clean(b.notes, 2000) || null,
    agreed_at: new Date().toISOString() }).select("token").single();
  if (error?.code === "23505") return json({ ok: false, error: "Sorry, that time has just been taken. Please choose another." }, 409);
  if (error || !row) return json({ ok: false, error: "Couldn't save. Please try again." }, 500);
  return json({ ok: true, token: row.token, deposit_link: p.deposit_link || null });
  });
});
