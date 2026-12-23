// MAM Hub: a school's private lesson booking page (/<slug>/lessons) and each family's own booking page (/<slug>/lessons/<token>).
// No sign-in. It only works for a school with Private Lesson Booking (private_lessons) and online booking open.
// 'book' takes the time through pl_book, which checks and takes it in one step so an instructor can't be booked twice.
// 'status' shows one lesson, found by its random token. Families see their school's own name, logo and colours, never MAM's,
// and only each instructor's first name. No card or bank details are taken: families go to the school's own payment page.
// POST {act: 'get', s: slug}
//      {act: 'book', s, type, date, time, who, student_name, student_age, parent_name, mobile, email, notes, agree: true}
//      {act: 'status', s, t: token}
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, n);
// The visitor's real address, set by Cloudflare in front of Supabase. x-forwarded-for can be made up, so it isn't used.
const ipOf = (req: Request) => clean(req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip"), 60) || "unknown";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const OFF = { ok: false, error: "Private lessons aren't open for online booking right now. Please contact the school." };
// The starter set, as site/app.js PL_DEFAULTS, until the school saves its own.
const DEF = {
  on: false, lead_days: 1, weeks_ahead: 4, step: 30, pay_link: "",
  types: [{ name: "Private lesson", minutes: 30, price: 45 }, { name: "Extended private lesson", minutes: 60, price: 80 }, { name: "Grading preparation", minutes: 30, price: 50 }],
  rules: "Please arrive five minutes early, in uniform.\nIf you need to change or cancel, let us know at least 24 hours before so we can offer the time to someone else.\nLessons missed without 24 hours notice are charged in full.\nPlease pay before the lesson.",
};
type Type = { name: string; minutes: number; price: number | null };
type Hours = { day: string; from: string; to: string };
type Teacher = { person_id: string; hours: Hours[] };
type Busy = { person_id: string; on_date: string; start_time: string; end_time: string };
const p2 = (n: number) => String(n).padStart(2, "0"), toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); }, toHM = (n: number) => p2(Math.floor(n / 60)) + ":" + p2(n % 60);
const HM = /^\d{2}:\d{2}$/;
// deno-lint-ignore no-explicit-any
function settings(cfg: Record<string, any>) {
  const p = { ...DEF, ...(cfg.privates && typeof cfg.privates === "object" ? cfg.privates : {}) } as typeof DEF & Record<string, unknown>;
  const num = (v: unknown) => (v === "" || v == null || isNaN(Number(v)) ? null : Math.max(0, Number(v)));
  const types: Type[] = (Array.isArray(p.types) && p.types.length ? p.types : DEF.types).slice(0, 12).map((x: Record<string, unknown>) => ({
    name: clean(x.name, 80), minutes: Math.min(240, Math.max(10, Math.round(num(x.minutes) ?? 30))), price: num(x.price) })).filter((x: Type) => x.name);
  return { on: p.on === true, lead_days: Math.min(30, Math.round(num(p.lead_days) ?? 1)), weeks_ahead: Math.min(12, Math.max(1, Math.round(num(p.weeks_ahead) ?? 4))),
    step: [15, 30, 60].includes(Number(p.step)) ? Number(p.step) : 30, pay_link: /^https:\/\//.test(String(p.pay_link ?? "")) ? clean(p.pay_link, 500) : "", types, rules: clean(p.rules, 4000) || DEF.rules };
}
// Where the school is (Australian schools by default): today's date and the minutes past midnight now.
function nowIn(tz: string) {
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { date: `${parts.year}-${parts.month}-${parts.day}`, min: Number(parts.hour) * 60 + Number(parts.minute) };
  } catch { const d = new Date(); return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; }
}
const addDays = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Each instructor's weekly hours, in steps, where the lesson fits and doesn't clash. Mirrors site/lessons.js.
function freeTimes(p: ReturnType<typeof settings>, teachers: Teacher[], busy: Busy[], minutes: number, now: { date: string; min: number }) {
  const out: { date: string; time: string; end: string; who: string }[] = [];
  for (let i = p.lead_days; i <= p.weeks_ahead * 7; i++) {
    const d = addDays(now.date, i), day = DAYS[new Date(d + "T00:00:00Z").getUTCDay()];
    teachers.forEach((t) => t.hours.filter((h) => h.day === day).forEach((h) => {
      for (let a = toMin(h.from); a + minutes <= toMin(h.to); a += p.step) {
        if (i === 0 && a <= now.min) continue;
        const s = toHM(a), e = toHM(a + minutes);
        if (!busy.some((l) => l.person_id === t.person_id && l.on_date === d && l.start_time < e && l.end_time > s)) out.push({ date: d, time: s, end: e, who: t.person_id });
      }
    }));
  }
  return out.sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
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
    db.rpc("has_system", { p_school: sid, p_key: "private_lessons" }),
    db.from("hub_config").select("cfg").eq("school_id", sid).maybeSingle(),
  ]);
  if (!sch || sch.status === "ended" || has !== true) return json(OFF, 404);
  // deno-lint-ignore no-explicit-any
  const cfg = (conf?.cfg ?? {}) as Record<string, any>, p = settings(cfg);
  const brand = { name: setup.brand_name || sch.name, logo: setup.logo_url || null, colour: setup.colour || "#1f2937", phone: cfg.contact_phone || null, email: cfg.contact_email || null };
  const first = async (ids: string[]) => { const { data } = ids.length ? await db.from("people").select("id, name").in("id", ids) : { data: [] };
    return Object.fromEntries((data ?? []).map((x: { id: string; name: string }) => [x.id, String(x.name || "").trim().split(/\s+/)[0]])); };

  if (act === "status") {
    if (!UUID.test(t)) return json({ ok: false, error: "This link isn't right. Please contact the school." }, 400);
    const { data: r } = await db.from("pl_lessons").select("person_id, status, lesson, on_date, start_time, end_time, student_name, paid_at").eq("school_id", sid).eq("token", t).maybeSingle();
    if (!r) return json({ ok: false, error: "We couldn't find this booking. Please contact the school.", brand }, 404);
    const names = await first(r.person_id ? [r.person_id] : []);
    return json({ ok: true, brand, rules: p.rules, pay_link: p.pay_link || null, booking: { status: r.status, lesson: r.lesson, on_date: r.on_date, start_time: r.start_time, end_time: r.end_time,
      student_name: r.student_name, instructor: names[r.person_id] || "", paid: !!r.paid_at } });
  }
  if (!p.on) return json({ ...OFF, brand }, 404);
  const { data: tRows } = await db.from("pl_teachers").select("person_id, hours, bio").eq("school_id", sid).eq("active", true);
  const teachers: (Teacher & { bio: string | null })[] = (tRows ?? []).map((x: { person_id: string; hours: unknown; bio: string | null }) => ({ person_id: x.person_id, bio: x.bio,
    hours: (Array.isArray(x.hours) ? x.hours : []).filter((h: Hours) => DAYS.includes(h?.day) && HM.test(h?.from ?? "") && HM.test(h?.to ?? "") && h.to > h.from) })).filter((x) => x.hours.length);
  if (!teachers.length) return json({ ...OFF, brand }, 404);
  const now = nowIn(clean(cfg.timezone, 60) || "Australia/Sydney");
  const { data: bRows } = await db.from("pl_lessons").select("person_id, on_date, start_time, end_time").eq("school_id", sid).in("status", ["booked", "done"]).eq("archived", false).gte("on_date", now.date);
  const busy = (bRows ?? []) as Busy[];
  if (act === "get") {
    const names = await first(teachers.map((x) => x.person_id));
    return json({ ok: true, brand, rules: p.rules, types: p.types, teachers: teachers.map((x) => ({ id: x.person_id, name: names[x.person_id] || "", bio: clean(x.bio, 200) })),
      free: p.types.map((ty) => freeTimes(p, teachers, busy, ty.minutes, now)) });
  }
  if (act !== "book") return json({ ok: false, error: "Unknown request." }, 400);
  return await once(db, "lessons:" + sid, b.once, async () => {
  const ty = Number.isInteger(Number(b.type)) ? p.types[Number(b.type)] : undefined;
  const student = clean(b.student_name, 120), parent = clean(b.parent_name, 120), mobile = clean(b.mobile, 30), email = clean(b.email, 200).toLowerCase(), age = Math.round(Number(b.student_age));
  if (!ty) return json({ ok: false, error: "Choose a lesson." }, 400);
  if (!student) return json({ ok: false, error: "Add the student's name." }, 400);
  if (!parent) return json({ ok: false, error: "Add your name." }, 400);
  if (mobile.replace(/\D/g, "").length < 8) return json({ ok: false, error: "Add your mobile number." }, 400);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "Check your email address." }, 400);
  if (b.agree !== true) return json({ ok: false, error: "Tick the box to agree to the rules." }, 400);
  const s = freeTimes(p, teachers, busy, ty.minutes, now).find((x) => x.date === clean(b.date, 10) && x.time === clean(b.time, 5) && x.who === String(b.who ?? ""));
  if (!s) return json({ ok: false, error: "Sorry, that time has just been taken. Please choose another." }, 409);

  if ((await db.rpc("take_try", { p_what: "lessons", p_ip: ipOf(req), p_limit: 5 })).data !== true) return json({ ok: false, error: "Too many bookings from this connection. Please try again later or call the school." }, 429);
  const { data: token, error } = await db.rpc("pl_book", { p_school: sid, p_row: { person_id: s.who, on_date: s.date, start_time: s.time, end_time: s.end, lesson: ty, student_name: student,
    student_age: age >= 1 && age <= 99 ? String(age) : "", parent_name: parent, mobile, email, notes: clean(b.notes, 2000) } });
  if (error) return /taken/.test(error.message || "") ? json({ ok: false, error: "Sorry, that time has just been taken. Please choose another." }, 409) : json({ ok: false, error: "Couldn't save. Please try again." }, 500);
  return json({ ok: true, token, pay_link: p.pay_link || null });
  });
});
