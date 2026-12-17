// MAM Hub: a new school signs itself up (no sign-in yet, so this checks everything itself).
// POST {name, email, mobile, school, city, website}  ("website" is a trap field people never see; robots fill it in)
// Adds the school (on a trial), the owner, and a blank setup; the app then sends the owner a sign-in link by email.
// Never says whether an email is already in use beyond "sign in instead", and refuses once too many schools sign up in an hour.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false }, 405);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (clean(b.website, 200)) return json({ ok: true }); // a robot: say yes, do nothing
  const name = clean(b.name, 120), email = clean(b.email, 200).toLowerCase(), mobile = clean(b.mobile, 30), school = clean(b.school, 120), city = clean(b.city, 80);
  if (!name || !school) return json({ ok: false, error: "Add your name and your school's name." }, 400);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "That email doesn't look right." }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const hourAgo = new Date(Date.now() - 3600e3).toISOString();
  const { count } = await db.from("schools").select("id", { count: "exact", head: true }).gte("created_at", hourAgo);
  if ((count ?? 0) >= 30) return json({ ok: false, error: "Lots of schools are signing up right now. Please try again in an hour." }, 429);

  const { data: existing } = await db.from("people").select("id").eq("email", email).maybeSingle();
  if (existing) return json({ ok: true, existing: true }); // they already have an account: the app sends a sign-in link

  const { data: sc, error: e1 } = await db.from("schools").insert({ name: school, city: city || null, plan: "trial", status: "active", started: new Date().toISOString().slice(0, 10), notes: "Signed up on the web." }).select("id").single();
  if (e1 || !sc) return json({ ok: false, error: "Couldn't set up your school. Please try again." }, 500);
  const { data: me, error: e2 } = await db.from("people").insert({ email, name, mobile: mobile || null }).select("id").single();
  if (e2 || !me) { await db.from("schools").update({ status: "ended", notes: "Sign-up didn't finish." }).eq("id", sc.id); return json({ ok: false, error: "Couldn't set up your account. Please try again." }, 500); }
  await db.from("school_people").insert({ school_id: sc.id, person_id: me.id, role: "owner" });
  await db.from("school_setup").insert({ school_id: sc.id, brand_name: school });
  return json({ ok: true });
});
