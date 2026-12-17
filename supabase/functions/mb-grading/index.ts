// MAM Hub: each family's own grading page (/<slug>/grading/<token>). No sign-in: the random token is the key, and it only
// ever shows that one child's entry. It only works for a school with the Grading System (grading).
// Before the grading the family says yes or no; the result (and the instructor's note, and how each part of the syllabus
// went) shows only once the school has finished the grading. Staff notes never leave the hub. Families see their school's
// own name, logo and colours, never MAM's. No card or bank details: families go to the school's own payment page.
// POST {act: 'get', s: slug or school id, t: token}
//      {act: 'reply', s, t, yes: true | false}
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BAD = { ok: false, error: "This link isn't right. Please contact the school." };
// Today where the school is (Australian schools by default).
function todayIn(tz: string) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
  catch { return new Date().toISOString().slice(0, 10); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false }, 405);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const act = String(b.act ?? ""), s = String(b.s ?? ""), t = String(b.t ?? "");
  if (!UUID.test(t) || !(/^[a-z0-9-]{1,40}$/.test(s) || UUID.test(s))) return json(BAD, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: setup } = await (UUID.test(s) ? db.from("school_setup").select("school_id, brand_name, logo_url, colour").eq("school_id", s)
    : db.from("school_setup").select("school_id, brand_name, logo_url, colour").eq("slug", s)).maybeSingle();
  if (!setup) return json(BAD, 404);
  const sid = setup.school_id as string;
  const [{ data: sch }, { data: has }, { data: conf }] = await Promise.all([
    db.from("schools").select("name, status").eq("id", sid).single(),
    db.rpc("has_system", { p_school: sid, p_key: "grading" }),
    db.from("hub_config").select("cfg").eq("school_id", sid).maybeSingle(),
  ]);
  if (!sch || sch.status === "ended" || has !== true) return json(BAD, 404);
  // deno-lint-ignore no-explicit-any
  const cfg = (conf?.cfg ?? {}) as Record<string, any>, g = (cfg.grading && typeof cfg.grading === "object" ? cfg.grading : {}) as Record<string, unknown>;
  const brand = { name: setup.brand_name || sch.name, logo: setup.logo_url || null, colour: setup.colour || "#1f2937", phone: cfg.contact_phone || null, email: cfg.contact_email || null };
  const pay = /^https:\/\//.test(String(g.pay_link ?? "")) ? clean(g.pay_link, 500) : null;

  const load = async () => {
    const { data: x } = await db.from("gr_entries").select("id, event_id, student_name, program, slot, from_belt, to_belt, reply, paid_at, result, result_note, scores").eq("school_id", sid).eq("token", t).eq("archived", false).maybeSingle();
    if (!x) return null;
    const { data: ev } = await db.from("gr_events").select("name, on_date, start_time, end_time, slots, place, fee, notes, status").eq("id", x.event_id).eq("archived", false).maybeSingle();
    return ev ? { x, ev } : null;
  };
  let got = await load();
  if (!got) return json({ ok: false, error: "We couldn't find this grading. Please contact the school.", brand }, 404);
  const today = todayIn(clean(cfg.timezone, 60) || "Australia/Sydney");
  const canReply = (r: NonNullable<typeof got>) => r.ev.status === "planned" && !r.x.result && r.ev.on_date >= today;

  if (act === "reply") {
    if (!canReply(got)) return json({ ok: false, error: "It's too late to change your reply here. Please contact the school.", brand }, 409);
    // slow down anyone pressing it over and over
    const ip = "grading:" + (clean((req.headers.get("x-forwarded-for") ?? "").split(",")[0], 60) || "unknown");
    const hour = new Date(Math.floor(Date.now() / 36e5) * 36e5).toISOString();
    const { data: tr } = await db.from("mh_tries").select("n").eq("ip", ip).eq("hour", hour).maybeSingle();
    if ((tr?.n ?? 0) >= 20) return json({ ok: false, error: "Too many changes from this connection. Please try again later or call the school.", brand }, 429);
    await db.from("mh_tries").upsert({ ip, hour, n: (tr?.n ?? 0) + 1 }, { onConflict: "ip,hour" });
    const { error } = await db.from("gr_entries").update({ reply: b.yes === true ? "yes" : "no", replied_at: new Date().toISOString() }).eq("id", got.x.id);
    if (error) return json({ ok: false, error: "Couldn't save. Please try again.", brand }, 500);
    got = (await load())!;
  } else if (act !== "get") return json({ ok: false, error: "Unknown request." }, 400);

  const { x, ev } = got, done = ev.status === "done";
  // Their child's time slot (0029): the one staff put them in, or the one for their belt.
  const slots = (Array.isArray(ev.slots) ? ev.slots : []) as { id?: string; start?: string; end?: string; belts?: string[] }[];
  const sl = slots.find((v) => x.slot && v.id === x.slot) || slots.find((v) => (v.belts ?? []).includes((x.program ?? "") + "|" + (x.from_belt ?? "")));
  return json({ ok: true, brand, pay_link: pay,
    grading: { name: ev.name, on_date: ev.on_date, start_time: sl?.start || ev.start_time, end_time: sl ? sl.end || null : ev.end_time, place: ev.place, fee: ev.fee, notes: ev.notes, done },
    entry: { student: x.student_name, from_belt: x.from_belt, to_belt: x.to_belt, reply: x.reply, paid: !!x.paid_at, can_reply: canReply(got),
      result: done ? x.result : null, note: done ? x.result_note : null, scores: done ? x.scores ?? {} : {} } });
});
