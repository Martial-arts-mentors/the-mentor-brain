// MAM Hub: the pages families open from a link their school sends them (enrolment, hold, cancellation), and the school's
// open joining form (k: 'join'), which a school puts on its website or opens on the front desk tablet.
// No sign-in: the link carries a random token for one record, and this function reads and writes only that record.
// The joining form's link carries the school's join key instead; it can only add a new family with its signed form.
// Families see their school's own name, logo and colours, never MAM's.
// No card or bank details are taken: after signing, the family is sent to the school's billing provider's own page.
// POST {act: 'get', k: 'enrol'|'hold'|'cancel', t}
//      {act: 'draft', k: 'enrol', t, draft}
//      {act: 'submit', k: 'enrol', t, data, signed_name, signature, photo_ok, agree}
//      {act: 'sign', k: 'hold'|'cancel', t, signed_name, signature}
//      {act: 'get', k: 'join', t: join key}   or {act: 'get', k: 'join', s: the school's slug} from /<slug>/join   {act: 'submit', k: 'join', t, data, signed_name, signature, photo_ok, agree}
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, n);
// The visitor's real address, set by Cloudflare in front of Supabase. x-forwarded-for can be made up, so it isn't used.
const ipOf = (req: Request) => clean(req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip"), 60) || "unknown";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TABLE: Record<string, string> = { enrol: "fd_enrolments", hold: "fd_holds", cancel: "fd_cancels" };
const DAYS30 = 30 * 864e5;
const HEARD = ["Google search", "Google Maps", "Facebook or Instagram", "Friend or family", "A current member", "Walked or drove past", "School or community event", "Birthday party", "Other"];

// The school's form builder (Admin Hub > Forms): which standard questions are asked (off, ask, must) and its own questions.
// Mirrors site/forms.js. First name, mobile, each student's name, the terms and the signature are always asked.
const FIELDS: Record<string, string> = { last_name: "ask", email: "ask", address: "ask", emergency: "must", heard: "ask", photo: "ask", dob: "ask", program: "ask", days: "ask", membership: "ask", medical: "ask" };
type Q = { id: string; label: string; help: string; type: string; who: string; req: boolean; options: string[] };
// deno-lint-ignore no-explicit-any
function formOf(cfg: Record<string, any>) {
  const f = (cfg.form ?? {}) as Record<string, any>, fields: Record<string, string> = {};
  Object.entries(FIELDS).forEach(([k, d]) => { const v = (f.fields ?? {})[k]; fields[k] = ["off", "ask", "must"].includes(v) && !(v === "must" && k === "photo") ? v : d; });
  const qs: Q[] = (Array.isArray(f.qs) ? f.qs : []).slice(0, 15).filter((q: any) => q && q.id && clean(q.label, 200)).map((q: any) => ({
    id: String(q.id).replace(/[^a-z0-9]/gi, "").slice(0, 12), label: clean(q.label, 200), help: clean(q.help, 300),
    type: ["text", "long", "yesno", "choice", "date"].includes(q.type) ? q.type : "text", who: q.who === "kid" ? "kid" : "fam", req: !!q.req,
    options: q.type === "choice" && Array.isArray(q.options) ? q.options.map((o: unknown) => clean(o, 100)).filter(Boolean).slice(0, 20) : [] })).filter((q: Q) => q.id);
  return { fields, qs };
}
// deno-lint-ignore no-explicit-any
const recOf = (cfg: Record<string, any>) => (cfg.rec && typeof cfg.rec === "object" ? cfg.rec : {});
const extraOf = (v: unknown, qs: Q[]) => { const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, out: Record<string, string> = {};
  qs.forEach((q) => { const x = clean(o[q.id], q.type === "long" ? 2000 : 300); if (x && (q.type !== "choice" || q.options.includes(x)) && (q.type !== "yesno" || ["Yes", "No"].includes(x))) out[q.id] = x; }); return out; };
// Only what the family's own form needs, with nothing about other families or the school's staff.
function cleanData(d: Record<string, unknown>, form: ReturnType<typeof formOf>) {
  const s = (k: string, n = 200) => clean(d[k], n), off = (k: string) => form.fields[k] === "off";
  const kq = form.qs.filter((q) => q.who === "kid"), fq = form.qs.filter((q) => q.who === "fam");
  const kids = Array.isArray(d.students) ? (d.students as Record<string, unknown>[]).slice(0, 8).map((k) => ({
    id: UUID.test(String(k.id ?? "")) ? String(k.id) : null, name: clean(k.name, 120), dob: !off("dob") && /^\d{4}-\d{2}-\d{2}$/.test(String(k.dob ?? "")) ? String(k.dob) : null,
    program: off("program") ? "" : clean(k.program, 120), membership: off("membership") ? "" : clean(k.membership, 120), days: off("days") ? "" : clean(k.days, 200), medical: off("medical") ? "" : clean(k.medical, 2000),
    extra: extraOf(k.extra, kq),
  })).filter((k) => k.name) : [];
  return { first_name: s("first_name", 80), last_name: off("last_name") ? "" : s("last_name", 80), mobile: s("mobile", 30), email: off("email") ? "" : s("email", 200).toLowerCase(), address: off("address") ? "" : s("address", 400),
    emergency_name: off("emergency") ? "" : s("emergency_name", 120), emergency_phone: off("emergency") ? "" : s("emergency_phone", 30), heard: off("heard") ? "" : s("heard", 80), extra: extraOf(d.extra, fq), students: kids };
}
// What's still missing, by the school's rules. join: the open joining form (membership can be required there).
function missing(data: ReturnType<typeof cleanData>, form: ReturnType<typeof formOf>, join: boolean) {
  const must = (k: string) => form.fields[k] === "must", kids = data.students;
  if (!data.first_name || !data.mobile) return "Add your first name and mobile.";
  for (const [k, l] of [["last_name", "your last name"], ["email", "your email"], ["address", "your address"]]) if (must(k) && !(data as Record<string, unknown>)[k]) return "Add " + l + ".";
  if (!kids.length) return "Add at least one student.";
  if (must("dob") && kids.some((k) => !k.dob)) return "Add each student's date of birth.";
  for (const k of ["program", "days", "medical"] as const) if (must(k) && kids.some((x) => !x[k])) return "Fill in " + k + " for each student.";
  if (join && must("membership") && kids.some((x) => !x.membership)) return "Choose a membership for each student.";
  if (must("emergency") && (!data.emergency_name || !data.emergency_phone)) return "Add an emergency contact.";
  if (must("heard") && !data.heard) return "Tell us how you heard about us.";
  const q = form.qs.find((q) => q.req && (q.who === "fam" ? !data.extra[q.id] : kids.some((k) => !k.extra[q.id])));
  return q ? "Answer: " + q.label : "";
}
const sigOk = (v: unknown) => typeof v === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) && v.length > 200 && v.length < 300000;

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
  const k = String(b.k ?? ""), t = String(b.t ?? ""), act = String(b.act ?? "");
  const slug = k === "join" && /^[a-z0-9-]{1,40}$/.test(String(b.s ?? "")) ? String(b.s) : "";
  if (!(TABLE[k] || k === "join") || (!UUID.test(t) && !slug)) return json({ ok: false, error: "This link isn't right. Ask the school to send it again." }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (k === "join") return join(db, req, act, t, b, slug);
  const { data: r } = await db.from(TABLE[k]).select("*").eq("token", t).maybeSingle();
  const gone = { ok: false, error: "This link has expired or been replaced. Ask the school to send a new one." };
  if (!r) return json(gone, 404);
  const expires = k === "enrol" ? Date.parse(r.expires_at) : Date.parse(r.created_at) + DAYS30;
  if (expires < Date.now() || (k === "enrol" && r.status === "cancelled") || (k !== "enrol" && ["declined", "withdrawn", "duplicate"].includes(r.status))) return json(gone, 410);
  const { data: conf0 } = k === "enrol" && act !== "get" ? await db.from("hub_config").select("cfg").eq("school_id", r.school_id).maybeSingle() : { data: null };
  const form = formOf((conf0?.cfg ?? {}) as Record<string, unknown>);

  if (act === "get") {
    const [{ data: setup }, { data: sch }, { data: conf }, { data: fam }] = await Promise.all([
      db.from("school_setup").select("brand_name, logo_url, colour, programs").eq("school_id", r.school_id).maybeSingle(),
      db.from("schools").select("name, status").eq("id", r.school_id).single(),
      db.from("hub_config").select("cfg").eq("school_id", r.school_id).maybeSingle(),
      db.from("fd_families").select("first_name, last_name, mobile, email, address, emergency_name, emergency_phone, heard").eq("id", r.family_id).single(),
    ]);
    if (!sch || sch.status === "ended") return json(gone, 410);
    const cfg = (conf?.cfg ?? {}) as Record<string, any>;
    const brand = { name: setup?.brand_name || sch.name, logo: setup?.logo_url || null, colour: setup?.colour || "#1f2937",
      phone: cfg.contact_phone || null, email: cfg.contact_email || null };
    const ids = k === "enrol" ? ((r.plan?.students ?? []) as { id: string }[]).map((x) => x.id).filter((x) => UUID.test(String(x))) : r.student_ids;
    const { data: kids } = ids.length ? await db.from("os_students").select("id, name, dob, program, medical").in("id", ids).eq("school_id", r.school_id) : { data: [] };
    const signed = !!r.signed_at;
    if (k === "enrol") {
      const { data: terms } = r.terms_id ? await db.from("fd_terms").select("version, body").eq("id", r.terms_id).single() : { data: null };
      return json({ ok: true, brand, status: r.status, signed, plan: r.plan, draft: r.draft, family: fam, students: kids, terms,
        programs: ((setup?.programs ?? []) as { name: string }[]).map((p) => p.name).filter(Boolean),
        heard: Array.isArray(cfg.heard) && cfg.heard.length ? cfg.heard : HEARD,
        billing: signed ? { name: cfg.billing_name || null, link: cfg.billing_link || null } : null,
        form: formOf(cfg), rec: recOf(cfg), classes: (Array.isArray(cfg.classes) ? cfg.classes : []).map((c: Record<string, unknown>) => ({ day: clean(c.day, 3), time: clean(c.time, 5), name: clean(c.name, 80) })),
        journey: Object.fromEntries(((setup?.programs ?? []) as { name: string; belts?: string[] }[]).filter((p) => p.name).map((p) => [p.name, (p.belts ?? []).filter(Boolean).slice(0, 12)])) });
    }
    const common = { ok: true, brand, status: r.status, signed, family: { first_name: fam?.first_name, last_name: fam?.last_name }, students: (kids ?? []).map((x) => ({ name: x.name })), their_words: r.their_words };
    if (k === "hold") return json({ ...common, reason: r.reason, start_on: r.start_on, back_on: r.back_on, needs_ok: !r.within_terms && r.status === "pending" });
    return json({ ...common, notice_days: r.notice_days, notice_on: r.notice_on, last_class_on: r.last_class_on, last_payment_on: r.last_payment_on,
      uniform_balance: r.uniform_balance, early_stop: r.early_stop, can_sign: r.status === "to_sign" });
  }

  if (act === "draft" && k === "enrol") {
    if (r.signed_at) return json({ ok: false, error: "This form is already signed." }, 409);
    const draft = cleanData((b.draft ?? {}) as Record<string, unknown>, form);
    await db.from("fd_enrolments").update({ draft, status: r.status === "sent" ? "started" : r.status }).eq("id", r.id);
    return json({ ok: true });
  }

  const signed_name = clean(b.signed_name, 120);
  if (["submit", "sign"].includes(act)) {
    if (r.signed_at) return json({ ok: false, error: "This form is already signed. Thank you." }, 409);
    if (signed_name.length < 2) return json({ ok: false, error: "Type your full name." }, 400);
    if (!sigOk(b.signature)) return json({ ok: false, error: "Sign in the box first." }, 400);
  }
  const now = new Date().toISOString();

  if (act === "submit" && k === "enrol") {
    if (b.agree !== true) return json({ ok: false, error: "Tick that you agree to the terms first." }, 400);
    const data = cleanData((b.data ?? {}) as Record<string, unknown>, form), miss = missing(data, form, false);
    if (miss) return json({ ok: false, error: miss }, 400);
    const { data: did, error } = await db.from("fd_enrolments").update({ submitted: data, draft: data, status: "signed", signed_name, signature: b.signature, signed_at: now, photo_ok: form.fields.photo !== "off" && b.photo_ok === true }).eq("id", r.id).is("signed_at", null).select("id");
    if (!error && !did?.length) return json({ ok: false, error: "This form is already signed. Thank you." }, 409);
    if (error) return json({ ok: false, error: "Couldn't save. Please try again." }, 500);
    const cfg = (conf0?.cfg ?? {}) as Record<string, any>;
    return json({ ok: true, billing: { name: cfg.billing_name || null, link: cfg.billing_link || null } });
  }

  if (act === "sign" && k === "hold") {
    if (!r.within_terms && r.status !== "approved") return json({ ok: false, error: "The school needs to approve this hold before you sign. They'll be in touch." }, 409);
    if (!["pending", "approved"].includes(r.status)) return json({ ok: false, error: "This hold can't be signed now." }, 409);
    await db.from("fd_holds").update({ status: "signed", signed_name, signature: b.signature, signed_at: now }).eq("id", r.id).is("signed_at", null);
    return json({ ok: true });
  }
  if (act === "sign" && k === "cancel") {
    if (r.status !== "to_sign") return json({ ok: false, error: "This can't be signed now." }, 409);
    await db.from("fd_cancels").update({ status: r.early_stop ? "pending" : "notice", notice_on: r.notice_on || now.slice(0, 10), signed_name, signature: b.signature, signed_at: now }).eq("id", r.id).is("signed_at", null);
    return json({ ok: true });
  }
  return json({ ok: false, error: "Unknown request." }, 400);
});

// ---------- the school's open joining form ----------
// Makes a new family, its students (as enquiries) and a signed enrolment. The school checks it in the Admin Hub, sets up
// payment in its own billing system, then taps "Payment set up: enrol". A family already on file is matched there by staff.
// deno-lint-ignore no-explicit-any
async function join(db: any, req: Request, act: string, t: string, b: Record<string, unknown>, slug: string) {
  const off = { ok: false, error: "This joining form isn't open right now. Please contact the school." };
  // From /<slug>/join, or an older link with the school's join key.
  const { data: at } = slug ? await db.from("school_setup").select("school_id").eq("slug", slug).maybeSingle() : { data: null };
  if (slug && !at) return json(off, 404);
  const { data: conf } = at ? await db.from("hub_config").select("school_id, cfg").eq("school_id", at.school_id).maybeSingle()
    : await db.from("hub_config").select("school_id, cfg").eq("cfg->>join_key", t).maybeSingle();
  const cfg = (conf?.cfg ?? {}) as Record<string, any>;
  if (!conf || cfg.join_on !== true) return json(off, 404);
  const sid = conf.school_id as string;
  const [{ data: setup }, { data: sch }, { data: terms }] = await Promise.all([
    db.from("school_setup").select("brand_name, logo_url, colour, programs").eq("school_id", sid).maybeSingle(),
    db.from("schools").select("name, status").eq("id", sid).single(),
    db.from("fd_terms").select("id, version, body").eq("school_id", sid).order("version", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!sch || sch.status === "ended") return json(off, 410);
  const brand = { name: setup?.brand_name || sch.name, logo: setup?.logo_url || null, colour: setup?.colour || "#1f2937", phone: cfg.contact_phone || null, email: cfg.contact_email || null };
  const billing = { name: cfg.billing_name || null, link: cfg.billing_link || null };
  if (act === "get") {
    return json({ ok: true, brand, terms: terms ? { version: terms.version, body: terms.body } : null, intro: clean(cfg.join_intro, 600) || null,
      programs: ((setup?.programs ?? []) as { name: string }[]).map((p) => p.name).filter(Boolean),
      heard: Array.isArray(cfg.heard) && cfg.heard.length ? cfg.heard : HEARD,
      classes: (Array.isArray(cfg.classes) ? cfg.classes : []).map((c: Record<string, unknown>) => ({ day: clean(c.day, 3), time: clean(c.time, 5), name: clean(c.name, 80) })),
      memberships: (Array.isArray(cfg.memberships) ? cfg.memberships : []).filter((m: Record<string, unknown>) => m.name).map((m: Record<string, unknown>) => ({ name: clean(m.name, 120), weekly: Number(m.weekly) > 0 ? Number(m.weekly) : null })),
      form: formOf(cfg) });
  }
  if (act !== "submit") return json({ ok: false, error: "Unknown request." }, 400);
  return await once(db, "join:" + sid, b.once, async () => {
  const signed_name = clean(b.signed_name, 120);
  if (signed_name.length < 2) return json({ ok: false, error: "Type your full name." }, 400);
  if (!sigOk(b.signature)) return json({ ok: false, error: "Sign in the box first." }, 400);
  if (b.agree !== true) return json({ ok: false, error: "Tick that you agree to the terms first." }, 400);
  const form = formOf(cfg), data = cleanData((b.data ?? {}) as Record<string, unknown>, form), miss = missing(data, form, true);
  data.students.forEach((s) => { s.id = null; });
  if (miss) return json({ ok: false, error: miss }, 400);
  if ((await db.rpc("take_try", { p_what: "join", p_ip: ipOf(req), p_limit: 8 })).data !== true) return json({ ok: false, error: "Too many forms from this connection. Please try again later or call the school." }, 429);
  const { data: fam, error: fe } = await db.from("fd_families").insert({ school_id: sid, first_name: data.first_name, last_name: data.last_name || null, mobile: data.mobile,
    email: data.email || null, address: data.address || null, emergency_name: data.emergency_name || null, emergency_phone: data.emergency_phone || null, heard: data.heard || null,
    notes: "Came in through the online joining form." }).select("id").single();
  if (fe || !fam) return json({ ok: false, error: "Couldn't save. Please try again." }, 500);
  const parent = [data.first_name, data.last_name].filter(Boolean).join(" "), plan: Record<string, unknown>[] = [];
  for (const s of data.students) {
    const age = s.dob ? Math.floor((Date.now() - Date.parse(s.dob)) / (365.25 * 864e5)) : null;
    const { data: st } = await db.from("os_students").insert({ school_id: sid, family_id: fam.id, name: s.name, dob: s.dob, age: age && age > 0 && age < 100 ? age : null,
      program: s.program || null, medical: s.medical || null, parent_name: parent, phone: data.mobile, email: data.email || null, status: "lead", source: "Joining form" }).select("id").single();
    s.id = st?.id ?? null;
    plan.push({ id: s.id, name: s.name, program: s.program || null, membership: s.membership || null, days: s.days || null });
  }
  const now = new Date().toISOString();
  const { error } = await db.from("fd_enrolments").insert({ school_id: sid, family_id: fam.id, plan: { students: plan, from_form: true }, status: "signed", draft: data, submitted: data,
    terms_id: terms?.id ?? null, signed_name, signature: b.signature, signed_at: now, photo_ok: form.fields.photo !== "off" && b.photo_ok === true });
  if (error) return json({ ok: false, error: "Couldn't save. Please try again." }, 500);
  return json({ ok: true, billing });
  });
}
