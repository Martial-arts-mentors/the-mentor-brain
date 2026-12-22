// MAM Hub: a school's holiday camp booking page (/<slug>/camp) and each family's own booking page (/<slug>/camp/<token>).
// No sign-in. It only works for a school with the Holiday Camp System (holiday_camp), and only for camps it has opened.
// 'book' takes places through hc_book, which checks and takes them in one step so the last place can't go twice.
// 'status' shows one booking, found by its random token. Families see their school's own name, logo and colours, never MAM's.
// No card or bank details are taken: families are sent to the school's own payment page.
// POST {act: 'get', s: slug}
//      {act: 'book', s, camp, days: [date], kids: [{name, age, medical}], parent_name, mobile, email, pickup, notes, photo_ok, agree: true}
//      {act: 'status', s, t: token}
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, n);
// The visitor's real address, set by Cloudflare in front of Supabase. x-forwarded-for can be made up, so it isn't used.
const ipOf = (req: Request) => clean(req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip"), 60) || "unknown";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OFF = { ok: false, error: "Holiday camp bookings aren't open online right now. Please contact the school." };
// The starter rules, as site/app.js CAMP_DEFAULTS, until the school saves its own.
const RULES = "Drop off from 15 minutes before the start, and pick up by 15 minutes after the finish.\nPack a lunch, two snacks and a water bottle. We are a nut-free space.\nWear comfortable clothes. No shoes on the mats.\nOnly you and the people you list can collect your child. We will ask for ID if we do not know them.\nTell us about any medical needs or allergies before the first day.\nPlease pay in full before the camp starts.";
type Camp = { id: string; name: string; about: string | null; ages: string | null; days: string[]; start_time: string; end_time: string; places: number; price_day: number | null; price_all: number | null; pay_link: string | null };
// What one child costs: the whole-camp price when every day is booked, otherwise the day price for each day. As site/camp.js.
const each = (c: Camp, n: number) => (c.price_all != null && n === c.days.length ? Number(c.price_all) : (Number(c.price_day) || 0) * n);
const todayIn = (tz: string) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };
const fmtS = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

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
    db.rpc("has_system", { p_school: sid, p_key: "holiday_camp" }),
    db.from("hub_config").select("cfg").eq("school_id", sid).maybeSingle(),
  ]);
  if (!sch || sch.status === "ended" || has !== true) return json(OFF, 404);
  // deno-lint-ignore no-explicit-any
  const cfg = (conf?.cfg ?? {}) as Record<string, any>, rules = clean(cfg.camp?.rules, 4000) || RULES;
  const brand = { name: setup.brand_name || sch.name, logo: setup.logo_url || null, colour: setup.colour || "#1f2937", phone: cfg.contact_phone || null, email: cfg.contact_email || null };
  const COLS = "id, name, about, ages, days, start_time, end_time, places, price_day, price_all, pay_link";

  if (act === "status") {
    if (!UUID.test(t)) return json({ ok: false, error: "This link isn't right. Please contact the school." }, 400);
    const { data: r } = await db.from("hc_bookings").select("camp_id, status, kids, days, whole, total, paid_at").eq("school_id", sid).eq("token", t).maybeSingle();
    const { data: c } = r ? await db.from("hc_camps").select(COLS).eq("id", r.camp_id).single() : { data: null };
    if (!r || !c) return json({ ok: false, error: "We couldn't find this booking. Please contact the school.", brand }, 404);
    return json({ ok: true, brand, rules, pay_link: c.pay_link || null, camp: { name: c.name, start_time: c.start_time, end_time: c.end_time },
      booking: { status: r.status, kids: (r.kids as { name: string }[]).map((k) => k.name), days: r.days, whole: r.whole, total: r.total, paid: !!r.paid_at } });
  }

  const today = todayIn(clean(cfg.timezone, 60) || "Australia/Sydney");
  const { data: camps } = await db.from("hc_camps").select(COLS).eq("school_id", sid).eq("open", true).eq("archived", false);
  const ids = (camps ?? []).map((c: Camp) => c.id);
  const { data: bks } = ids.length ? await db.from("hc_bookings").select("camp_id, kids, days").in("camp_id", ids).eq("status", "booked").eq("archived", false) : { data: [] };
  const on = (cid: string, d: string) => (bks ?? []).filter((x: { camp_id: string; days: string[] }) => x.camp_id === cid && x.days.includes(d)).reduce((n: number, x: { kids: unknown[] }) => n + x.kids.length, 0);
  const show = (c: Camp) => ({ id: c.id, name: c.name, about: c.about, ages: c.ages, start_time: c.start_time, end_time: c.end_time, price_day: c.price_day, price_all: c.price_all, all_days: c.days.length,
    days: [...c.days].sort().filter((d) => d >= today).map((d) => ({ date: d, left: Math.max(0, c.places - on(c.id, d)) })) });
  const open = (camps ?? []).map(show).filter((c) => c.days.length).sort((a, z) => a.days[0].date.localeCompare(z.days[0].date));
  if (act === "get") return json(open.length ? { ok: true, brand, rules, camps: open } : { ...OFF, brand });
  if (act !== "book") return json({ ok: false, error: "Unknown request." }, 400);
  return await once(db, "camp:" + sid, b.once, async () => {
  const c = (camps ?? []).find((x: Camp) => x.id === String(b.camp ?? "")) as Camp | undefined;
  if (!c) return json({ ok: false, error: "This camp isn't taking bookings now." }, 400);
  const sc = show(c), days = [...new Set((Array.isArray(b.days) ? b.days : []).map((d) => clean(d, 10)))].sort();
  const kids = (Array.isArray(b.kids) ? b.kids : []).slice(0, 6).map((k: Record<string, unknown>) => {
    const age = Math.round(Number(k?.age)); return { name: clean(k?.name, 120), age: age >= 1 && age <= 18 ? age : null, medical: clean(k?.medical, 1000) }; }).filter((k) => k.name);
  const parent = clean(b.parent_name, 120), mobile = clean(b.mobile, 30), email = clean(b.email, 200).toLowerCase();
  if (!days.length || days.some((d) => !sc.days.some((x) => x.date === d))) return json({ ok: false, error: "Choose the days again." }, 400);
  if (!kids.length) return json({ ok: false, error: "Add your child's name." }, 400);
  if (!parent) return json({ ok: false, error: "Add your name." }, 400);
  if (mobile.replace(/\D/g, "").length < 8) return json({ ok: false, error: "Add your mobile number." }, 400);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "Check your email address." }, 400);
  if (b.agree !== true) return json({ ok: false, error: "Tick the box to agree to the camp rules." }, 400);

  const total = each(c, days.length) * kids.length;
  if ((await db.rpc("take_try", { p_what: "camp", p_ip: ipOf(req), p_limit: 5 })).data !== true) return json({ ok: false, error: "Too many bookings from this connection. Please try again later or call the school." }, 429);
  const { data: token, error } = await db.rpc("hc_book", { p_camp: c.id, p_row: { kids, days, total, parent_name: parent, mobile, email, pickup: clean(b.pickup, 300), notes: clean(b.notes, 2000), photo_ok: b.photo_ok === true } });
  if (error) {
    const m = /full:(\d{4}-\d{2}-\d{2})/.exec(error.message || "");
    if (m) return json({ ok: false, error: `Sorry, ${fmtS(m[1])} has just filled up. Please choose other days.` }, 409);
    if (/camp_closed/.test(error.message || "")) return json({ ok: false, error: "This camp isn't taking bookings now." }, 409);
    return json({ ok: false, error: "Couldn't save. Please try again." }, 500);
  }
  return json({ ok: true, token, total, pay_link: c.pay_link || null });
  });
});
