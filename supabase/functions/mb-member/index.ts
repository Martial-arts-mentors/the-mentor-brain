// MAM Hub: the Member Hub, the school's own app for its families, and Dojo Quest (the kids' game).
// Families sign in once per phone with an 8-digit code from the front desk; after that the phone holds a random token
// (only its hash is stored). This function reads and writes only that family's rows. Families see their school's own
// name, logo and colours, never MAM's. No texts or emails are sent from here, and no card or bank details are taken.
// Staff can preview a family's app from the Admin Hub (signed in, read-only: nothing is saved).
// Each school has its own address (/<slug>/member): the app sends the slug, so a code or phone only works at its own school.
// POST {act: 'brand', slug}               the school's name, logo and colour for the sign-in screen (no sign-in needed)
//      {act: 'redeem', code, device, slug}
//      {act: 'me', t}                       or {act: 'me', view: family_id, staff: <staff access token>}
//      {act: 'request', t, kind, student, data}
//      {act: 'save', t, student, save}
//      {act: 'prize', t, student, prize}
//      {act: 'signout', t}
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, n);
// The visitor's real address, set by Cloudflare in front of Supabase. x-forwarded-for can be made up, so it isn't used.
const ipOf = (req: Request) => clean(req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip"), 60) || "unknown";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const ABS = ["Sick", "Holiday", "School event", "Family", "Other"];
// Dojo Quest: how real life opens the game (the school can change these in the Admin Hub)
const QDEF = { on: true, start: 3, per_class: 3, per_world: 10 };
const int = (v: unknown, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

type Cfg = Record<string, any>;
const quest = (cfg: Cfg) => { const q = { ...QDEF, ...((cfg.quest ?? {}) as Cfg) }; return { ...q, start: int(q.start, 0, 50, 3), per_class: int(q.per_class, 1, 20, 3), per_world: int(q.per_world, 4, 30, 10) }; };
// How far the game is open for a student: levels from classes attended, worlds from their real belt.
const opened = (q: ReturnType<typeof quest>, classes: number, rankI: number) => {
  const worlds = Math.max(1, rankI + 1);
  return { worlds, levels: Math.min(worlds * q.per_world, q.start + q.per_class * classes) };
};
function cleanSave(s: Record<string, any>, cap: number) {
  const stars: Record<string, number> = {};
  Object.entries((s.stars ?? {}) as Record<string, unknown>).slice(0, 600).forEach(([k, v]) => { const i = int(k, 0, 599, -1); if (i >= 0 && i < cap) stars[String(i)] = int(v, 1, 3, 1); });
  return {
    done: int(s.done, 0, cap, 0), stars,
    coins: int(s.coins, 0, 1e7, 0), // game_save in the database decides how many of these count
    own: Array.isArray(s.own) ? s.own.slice(0, 60).map((x) => clean(x, 60)).filter(Boolean) : [],
    wear: { gi: clean(s.wear?.gi, 60), band: clean(s.wear?.band, 60) },
    best: int(s.best, 0, 9999, 0), sfx: s.sfx !== false, seen: int(s.seen, 0, 99999, 0),
  };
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
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  const act = String(b.act ?? "");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const now = new Date();
  // The Member Hub app is an add-on: only schools that have it can use it.
  const hasApp = async (sid: string) => (await db.rpc("has_system", { p_school: sid, p_key: "member_app" })).data === true;

  // The school at this address, if the app was opened from /<slug>/member.
  const slug = /^[a-z0-9-]{1,40}$/.test(String(b.slug ?? "")) ? String(b.slug) : "";
  const { data: atSlug } = slug ? await db.from("school_setup").select("school_id, brand_name, logo_url, colour").eq("slug", slug).maybeSingle() : { data: null };
  if (slug && !atSlug) return json({ ok: false, noSchool: true, error: "We couldn't find this school. Check the address, or ask the front desk for the link." }, 404);
  if (act === "brand") {
    if (!atSlug) return json({ ok: false, error: "No school." }, 400);
    const [{ data: sch }, { data: conf }] = await Promise.all([db.from("schools").select("name, status").eq("id", atSlug.school_id).single(), db.from("hub_config").select("cfg").eq("school_id", atSlug.school_id).maybeSingle()]);
    if (!sch || sch.status === "ended" || !(await hasApp(atSlug.school_id))) return json({ ok: false, noSchool: true, error: "This app isn't available. Contact your school." }, 404);
    const cfg = (conf?.cfg ?? {}) as Cfg;
    return json({ ok: true, open: cfg.mh_open !== false, brand: { name: atSlug.brand_name || sch.name, logo: atSlug.logo_url || null, colour: atSlug.colour || "#1f2937", phone: cfg.contact_phone || null, email: cfg.contact_email || null } });
  }

  // ---------- sign in with the code from the front desk ----------
  if (act === "redeem") {
    // Every try is counted before the code is looked at: 12 wrong ones an hour from one connection, 60 an hour at one school.
    const ip = ipOf(req), where = atSlug?.school_id ?? "any";
    const slow = () => json({ ok: false, error: "Too many tries. Wait an hour, or ask the front desk for a new code." }, 429);
    if ((await db.rpc("take_try", { p_what: "code", p_ip: ip, p_limit: 12 })).data !== true) return slow();
    if ((await db.rpc("take_try", { p_what: "codes at", p_ip: where, p_limit: 60 })).data !== true) return slow();
    const code = String(b.code ?? "").replace(/\D/g, "");
    const fail = (error: string) => json({ ok: false, error }, 400);
    if (code.length !== 8) return fail("Type the 8 numbers from your code.");
    const { data: c } = await db.from("mh_codes").select("*").eq("code_hash", await sha("mh:" + code)).maybeSingle();
    if (!c || c.used_at || Date.parse(c.expires_at) < now.getTime() || (atSlug && c.school_id !== atSlug.school_id)) return fail("That code isn't right or has expired. Ask the front desk for a new one.");
    const [{ data: sch }, { data: conf }, { data: fam }] = await Promise.all([
      db.from("schools").select("status").eq("id", c.school_id).single(),
      db.from("hub_config").select("cfg").eq("school_id", c.school_id).maybeSingle(),
      db.from("fd_families").select("archived").eq("id", c.family_id).single(),
    ]);
    if (!sch || sch.status === "ended" || !fam || fam.archived || !(await hasApp(c.school_id))) return fail("That code isn't right or has expired. Ask the front desk for a new one.");
    if ((conf?.cfg ?? {}).mh_open === false) return json({ ok: false, error: "Your school hasn't opened the app yet. Try again soon." }, 403);
    const { data: used } = await db.from("mh_codes").update({ used_at: now.toISOString() }).eq("id", c.id).is("used_at", null).select("id");
    if (!used?.length) return fail("That code has already been used. Ask the front desk for a new one.");
    const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    await db.from("mh_devices").insert({ school_id: c.school_id, family_id: c.family_id, token_hash: await sha(token), device: clean(b.device, 40) || null });
    await Promise.all([db.rpc("give_try_back", { p_what: "code", p_ip: ip }), db.rpc("give_try_back", { p_what: "codes at", p_ip: where })]);
    return json({ ok: true, token });
  }

  // ---------- who is asking: a family's phone, or staff previewing ----------
  let famId = "", schoolId = "", view = false;
  if (b.view && b.staff) {
    if (act !== "me" || !UUID.test(String(b.view))) return json({ ok: false, error: "Preview is read-only." }, 400);
    const { data: f } = await db.from("fd_families").select("id, school_id").eq("id", b.view).maybeSingle();
    if (!f) return json({ ok: false, error: "Family not found." }, 404);
    const u = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + clean(b.staff, 4000) } } });
    const { data: okd } = await u.rpc("fd_member", { p_school: f.school_id });
    if (okd !== true) return json({ ok: false, error: "Sign in to the MAM Hub as this school's team to preview." }, 403);
    famId = f.id; schoolId = f.school_id; view = true;
  } else {
    const t = String(b.t ?? "");
    if (!/^[0-9a-f]{64}$/.test(t)) return json({ ok: false, signedOut: true, error: "Please sign in." }, 401);
    const { data: d } = await db.from("mh_devices").select("id, school_id, family_id, ended_at, last_seen").eq("token_hash", await sha(t)).maybeSingle();
    if (!d || d.ended_at) return json({ ok: false, signedOut: true, error: "This phone was signed out. Ask the front desk for a new code." }, 401);
    if (atSlug && d.school_id !== atSlug.school_id) return json({ ok: false, signedOut: true, error: "This phone is signed in to a different school. Sign in again with a code from this school." }, 401);
    famId = d.family_id; schoolId = d.school_id;
    if (act === "signout") { await db.from("mh_devices").update({ ended_at: now.toISOString() }).eq("id", d.id); return json({ ok: true }); }
    if (now.getTime() - Date.parse(d.last_seen) > 36e5) await db.from("mh_devices").update({ last_seen: now.toISOString() }).eq("id", d.id);
  }

  const [{ data: sch }, { data: setup }, { data: conf }, { data: fam }] = await Promise.all([
    db.from("schools").select("name, status").eq("id", schoolId).single(),
    db.from("school_setup").select("brand_name, logo_url, colour, programs, slug").eq("school_id", schoolId).maybeSingle(),
    db.from("hub_config").select("cfg").eq("school_id", schoolId).maybeSingle(),
    db.from("fd_families").select("id, first_name, last_name, archived").eq("id", famId).single(),
  ]);
  const cfg = (conf?.cfg ?? {}) as Cfg;
  if (!sch || sch.status === "ended" || !fam || fam.archived || !(await hasApp(schoolId))) return json({ ok: false, signedOut: true, error: "This app isn't available. Contact your school." }, 403);
  if (!view && cfg.mh_open === false) return json({ ok: false, error: "Your school has closed the app for now. Try again soon." }, 403);
  const q = quest(cfg);
  const programs = ((setup?.programs ?? []) as { name: string; belts?: string[] }[]).filter((p) => p.name);
  const { data: kidsRaw } = await db.from("os_students").select("id, name, program, rank, status, joined_on, last_seen")
    .eq("family_id", famId).eq("school_id", schoolId).in("status", ["active", "hold", "came", "booked"]);
  const kids = kidsRaw ?? [];
  const kidOf = (id: unknown) => kids.find((k) => k.id === id);
  const classesOf = async (id: string) => { const { count } = await db.from("os_checkins").select("day", { count: "exact", head: true }).eq("student_id", id); return count ?? 0; };
  const rankOf = (k: { program: string | null; rank: string | null }) => {
    const p = programs.find((x) => x.name === k.program), belts = (p?.belts ?? []).filter(Boolean);
    return { belts, i: Math.max(0, belts.findIndex((x) => x.toLowerCase() === String(k.rank ?? "").toLowerCase())) };
  };

  if (act === "me") {
    const month = ymd(new Date(now.getFullYear(), now.getMonth(), 1));
    const ids = kids.map((k) => k.id);
    const [{ data: ins }, { data: cur }, { data: games }, { data: holds }, { data: reqs }] = await Promise.all([
      ids.length ? db.from("os_checkins").select("student_id, day").in("student_id", ids).order("day", { ascending: false }).limit(2000) : Promise.resolve({ data: [] as { student_id: string; day: string }[] }),
      db.from("ih_curriculum").select("program, belt, next_belt, min_classes, sections").eq("school_id", schoolId).eq("published", true).eq("archived", false),
      ids.length ? db.from("mh_game").select("student_id, save").in("student_id", ids) : Promise.resolve({ data: [] as { student_id: string; save: Record<string, any> }[] }),
      db.from("fd_holds").select("student_ids, start_on, back_on, status").eq("family_id", famId).in("status", ["approved", "signed", "paused", "on_hold"]),
      db.from("mh_requests").select("id, student_id, kind, data, status, created_at").eq("family_id", famId).order("created_at", { ascending: false }).limit(20),
    ]);
    // Gradings (0027): classes count again from the last grading they passed; an upcoming grading shows with its own page.
    const { data: grs } = ids.length ? await db.from("gr_entries").select("student_id, event_id, token, reply, program, slot, from_belt, to_belt, result").in("student_id", ids).eq("archived", false) : { data: [] as { student_id: string; event_id: string; token: string; reply: string; program: string | null; slot: string | null; from_belt: string | null; to_belt: string; result: string | null }[] };
    const evIds = [...new Set((grs ?? []).map((x) => x.event_id))];
    const { data: grEv } = evIds.length ? await db.from("gr_events").select("id, name, on_date, start_time, slots, status").in("id", evIds).eq("archived", false) : { data: [] as { id: string; name: string; on_date: string; start_time: string; slots: { id?: string; start?: string; belts?: string[] }[]; status: string }[] };
    const evOf = (id: string) => (grEv ?? []).find((e) => e.id === id);
    const lastPass = (kid: string) => (grs ?? []).filter((x) => x.student_id === kid && x.result === "pass").map((x) => evOf(x.event_id)?.on_date ?? "").filter(Boolean).sort().pop() ?? "";
    const nextGrading = (kid: string) => { const x = (grs ?? []).find((r) => r.student_id === kid && !r.result && r.reply !== "no" && evOf(r.event_id)?.status === "planned" && (evOf(r.event_id)?.on_date ?? "") >= ymd(now));
      const e = x && evOf(x.event_id); const sl = x && e && Array.isArray(e.slots) ? (e.slots.find((v) => x.slot && v.id === x.slot) || e.slots.find((v) => (v.belts ?? []).includes((x.program ?? "") + "|" + (x.from_belt ?? "")))) : null;
      return x && e ? { name: e.name, on_date: e.on_date, start_time: sl?.start || e.start_time, to_belt: x.to_belt, reply: x.reply, t: x.token, s: setup?.slug || schoolId } : null; };
    const vid = (v: unknown) => /^https:\/\/\S+$/.test(String(v ?? "")) ? String(v) : null;
    const out = kids.map((k) => {
      const days = (ins ?? []).filter((x) => x.student_id === k.id).map((x) => x.day), r = rankOf(k);
      const c = (cur ?? []).find((x) => x.program === k.program && String(x.belt).toLowerCase() === String(k.rank ?? "").toLowerCase());
      const h = (holds ?? []).find((x) => (x.student_ids ?? []).includes(k.id) && x.back_on >= ymd(now));
      const save = ((games ?? []).find((g) => g.student_id === k.id)?.save ?? {}) as Record<string, any>;
      return { id: k.id, name: k.name, program: k.program, rank: k.rank, status: k.status, joined_on: k.joined_on, last_seen: k.last_seen || days[0] || null,
        total: days.length, since: (() => { const l = lastPass(k.id); return l ? days.filter((d) => d > l).length : days.length; })(), grading: nextGrading(k.id), month: days.filter((d) => d >= month).length, recent: days.slice(0, 12), belts: r.belts, rank_i: r.i,
        curr: c ? { belt: c.belt, next_belt: c.next_belt, min_classes: c.min_classes,
          sections: ((c.sections ?? []) as { name: string; moves?: { name: string; video?: string }[] }[]).map((s) => ({ name: clean(s.name, 80), moves: (s.moves ?? []).map((m) => ({ name: clean(m.name, 120), video: vid(m.video) })) })).filter((s) => s.moves.length) } : null,
        hold: h ? { start_on: h.start_on, back_on: h.back_on } : null,
        game: { save, open: opened(q, days.length, r.i) } };
    });
    return json({ ok: true, view, today: ymd(now),
      brand: { name: setup?.brand_name || sch.name, logo: setup?.logo_url || null, colour: setup?.colour || "#1f2937", phone: cfg.contact_phone || null, email: cfg.contact_email || null },
      family: { first_name: fam.first_name, last_name: fam.last_name }, kids: out,
      classes: Array.isArray(cfg.classes) ? cfg.classes : [], notices: Array.isArray(cfg.mh_notices) ? cfg.mh_notices : [],
      abs_reasons: Array.isArray(cfg.mh_abs_reasons) && cfg.mh_abs_reasons.length ? cfg.mh_abs_reasons : ABS,
      quest: { ...(cfg.quest ?? {}), ...q }, requests: reqs ?? [] });
  }
  if (view) return json({ ok: false, error: "Preview only: nothing is saved." }, 400);

  if (act === "request") {
    const kind = String(b.kind ?? "");
    if (!["absence", "makeup", "details", "message"].includes(kind)) return json({ ok: false, error: "Unknown request." }, 400);
    const k = b.student ? kidOf(b.student) : null;
    if (b.student && !k) return json({ ok: false, error: "Student not found." }, 404);
    const d = (b.data ?? {}) as Record<string, unknown>, data: Record<string, string> = {};
    Object.entries(d).slice(0, 12).forEach(([key, v]) => { const kk = clean(key, 30).replace(/[^a-z_]/gi, ""); if (kk) data[kk] = clean(v, 1000); });
    if (!Object.values(data).some(Boolean)) return json({ ok: false, error: "Fill in the form first." }, 400);
    return await once(db, "member:" + famId, b.once, async () => {
    const { count } = await db.from("mh_requests").select("id", { count: "exact", head: true }).eq("family_id", famId).gte("created_at", new Date(now.getTime() - 864e5).toISOString());
    if ((count ?? 0) >= 20) return json({ ok: false, error: "That's a lot for one day. Please call the school." }, 429);
    const { error } = await db.from("mh_requests").insert({ school_id: schoolId, family_id: famId, student_id: k?.id ?? null, kind, data });
    if (error) return json({ ok: false, error: "Not sent. Please try again." }, 500);
    return json({ ok: true });
    });
  }

  if (act === "save" || act === "prize") {
    const k = kidOf(b.student);
    if (!k) return json({ ok: false, error: "Student not found." }, 404);
    if (q.on === false) return json({ ok: false, error: "The game is switched off for now." }, 403);
    const r = rankOf(k), open = opened(q, await classesOf(k.id), r.i);
    if (act === "save") {
      // At most 30 levels' worth of new coins a day; the database counts them, one save at a time.
      const { data: save, error } = await db.rpc("game_save", { p_school: schoolId, p_student: k.id, p_save: cleanSave((b.save ?? {}) as Record<string, any>, open.levels), p_a_day: 30 * int((q as Cfg).coins, 1, 100, 10) });
      if (error) return json({ ok: false, error: "Not saved. Please try again." }, 500);
      return json({ ok: true, save, open });
    }
    const prizes = (Array.isArray(cfg.quest?.prizes) ? cfg.quest.prizes : []) as { name: string; cost: number }[];
    const p = prizes[int(b.prize, 0, 99, -1)];
    if (!p || !(Number(p.cost) > 0)) return json({ ok: false, error: "That prize isn't on offer now." }, 400);
    const { data: got, error } = await db.rpc("game_prize", { p_school: schoolId, p_family: famId, p_student: k.id, p_prize: clean(p.name, 120), p_cost: Math.ceil(Number(p.cost)) });
    if (error) return json({ ok: false, error: "Not sent. Please try again." }, 500);
    if (got.error === "coins") return json({ ok: false, error: "Not enough coins yet. Keep playing!" }, 400);
    if (got.error) return json({ ok: false, error: "Pick up your other prizes at the front desk first." }, 400);
    return json({ ok: true, save: got.save });
  }
  return json({ ok: false, error: "Unknown request." }, 400);
});
