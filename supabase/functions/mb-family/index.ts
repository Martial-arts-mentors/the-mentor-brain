// MAM Hub: the pages families open from a link their school sends them (enrolment, hold, cancellation).
// No sign-in: the link carries a random token for one record, and this function reads and writes only that record.
// Families see their school's own name, logo and colours, never MAM's.
// No card or bank details are taken: after signing, the family is sent to the school's billing provider's own page.
// POST {act: 'get', k: 'enrol'|'hold'|'cancel', t}
//      {act: 'draft', k: 'enrol', t, draft}
//      {act: 'submit', k: 'enrol', t, data, signed_name, signature, photo_ok, agree}
//      {act: 'sign', k: 'hold'|'cancel', t, signed_name, signature}
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, n);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TABLE: Record<string, string> = { enrol: "fd_enrolments", hold: "fd_holds", cancel: "fd_cancels" };
const DAYS30 = 30 * 864e5;
const HEARD = ["Google search", "Google Maps", "Facebook or Instagram", "Friend or family", "A current member", "Walked or drove past", "School or community event", "Birthday party", "Other"];

// Only what the family's own form needs, with nothing about other families or the school's staff.
function cleanData(d: Record<string, unknown>) {
  const s = (k: string, n = 200) => clean(d[k], n);
  const kids = Array.isArray(d.students) ? (d.students as Record<string, unknown>[]).slice(0, 8).map((k) => ({
    id: UUID.test(String(k.id ?? "")) ? String(k.id) : null, name: clean(k.name, 120), dob: /^\d{4}-\d{2}-\d{2}$/.test(String(k.dob ?? "")) ? String(k.dob) : null,
    program: clean(k.program, 120), days: clean(k.days, 200), medical: clean(k.medical, 2000),
  })).filter((k) => k.name) : [];
  return { first_name: s("first_name", 80), last_name: s("last_name", 80), mobile: s("mobile", 30), email: s("email", 200).toLowerCase(), address: s("address", 400),
    emergency_name: s("emergency_name", 120), emergency_phone: s("emergency_phone", 30), heard: s("heard", 80), students: kids };
}
const sigOk = (v: unknown) => typeof v === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) && v.length > 200 && v.length < 300000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false }, 405);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const k = String(b.k ?? ""), t = String(b.t ?? ""), act = String(b.act ?? "");
  if (!TABLE[k] || !UUID.test(t)) return json({ ok: false, error: "This link isn't right. Ask the school to send it again." }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: r } = await db.from(TABLE[k]).select("*").eq("token", t).maybeSingle();
  const gone = { ok: false, error: "This link has expired or been replaced. Ask the school to send a new one." };
  if (!r) return json(gone, 404);
  const expires = k === "enrol" ? Date.parse(r.expires_at) : Date.parse(r.created_at) + DAYS30;
  if (expires < Date.now() || (k === "enrol" && r.status === "cancelled") || (k !== "enrol" && ["declined", "withdrawn", "duplicate"].includes(r.status))) return json(gone, 410);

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
        billing: signed ? { name: cfg.billing_name || null, link: cfg.billing_link || null } : null });
    }
    const common = { ok: true, brand, status: r.status, signed, family: { first_name: fam?.first_name, last_name: fam?.last_name }, students: (kids ?? []).map((x) => ({ name: x.name })), their_words: r.their_words };
    if (k === "hold") return json({ ...common, reason: r.reason, start_on: r.start_on, back_on: r.back_on, needs_ok: !r.within_terms && r.status === "pending" });
    return json({ ...common, notice_days: r.notice_days, notice_on: r.notice_on, last_class_on: r.last_class_on, last_payment_on: r.last_payment_on,
      uniform_balance: r.uniform_balance, early_stop: r.early_stop, can_sign: r.status === "to_sign" });
  }

  if (act === "draft" && k === "enrol") {
    if (r.signed_at) return json({ ok: false, error: "This form is already signed." }, 409);
    const draft = cleanData((b.draft ?? {}) as Record<string, unknown>);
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
    const data = cleanData((b.data ?? {}) as Record<string, unknown>);
    if (!data.first_name || !data.mobile) return json({ ok: false, error: "Add your first name and mobile." }, 400);
    if (!data.students.length) return json({ ok: false, error: "Add at least one student." }, 400);
    if (!data.emergency_name || !data.emergency_phone) return json({ ok: false, error: "Add an emergency contact." }, 400);
    const { error } = await db.from("fd_enrolments").update({ submitted: data, draft: data, status: "signed", signed_name, signature: b.signature, signed_at: now, photo_ok: b.photo_ok === true }).eq("id", r.id);
    if (error) return json({ ok: false, error: "Couldn't save. Please try again." }, 500);
    const { data: conf } = await db.from("hub_config").select("cfg").eq("school_id", r.school_id).maybeSingle();
    const cfg = (conf?.cfg ?? {}) as Record<string, any>;
    return json({ ok: true, billing: { name: cfg.billing_name || null, link: cfg.billing_link || null } });
  }

  if (act === "sign" && k === "hold") {
    if (!r.within_terms && r.status !== "approved") return json({ ok: false, error: "The school needs to approve this hold before you sign. They'll be in touch." }, 409);
    if (!["pending", "approved"].includes(r.status)) return json({ ok: false, error: "This hold can't be signed now." }, 409);
    await db.from("fd_holds").update({ status: "signed", signed_name, signature: b.signature, signed_at: now }).eq("id", r.id);
    return json({ ok: true });
  }
  if (act === "sign" && k === "cancel") {
    if (r.status !== "to_sign") return json({ ok: false, error: "This can't be signed now." }, 409);
    await db.from("fd_cancels").update({ status: r.early_stop ? "pending" : "notice", notice_on: r.notice_on || now.slice(0, 10), signed_name, signature: b.signature, signed_at: now }).eq("id", r.id);
    return json({ ok: true });
  }
  return json({ ok: false, error: "Unknown request." }, 400);
});
