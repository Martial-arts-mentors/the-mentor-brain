// MAM Hub: a new school signs itself up (no sign-in yet, so this checks everything itself).
// POST {name, email, mobile, school, city, website}  ("website" is a trap field people never see; robots fill it in)
// Saves the sign-up; the app then sends a sign-in link to that email. The school, its owner and a blank setup are made when
// that link is opened (link_me in the database), so an address nobody owns never makes a school. One free trial per person,
// 3 sign-ups a day from one connection, 40 new schools a day. The answer never says whether an email is already in use.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

// The visitor's real address, set by Cloudflare in front of Supabase. x-forwarded-for can be made up, so it isn't used.
const ipOf = (req: Request) => String(req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "").slice(0, 60) || "unknown";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false }, 405);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (clean(b.website, 200)) return json({ ok: true }); // a robot: say yes, do nothing
  const name = clean(b.name, 120), email = clean(b.email, 200).toLowerCase(), mobile = clean(b.mobile, 30), school = clean(b.school, 120), city = clean(b.city, 80);
  if (!name || !school) return json({ ok: false, error: "Add your name and your school's name." }, 400);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "That email doesn't look right." }, 400);

  // A bot check (Cloudflare Turnstile), once MAM adds its secret.
  const bot = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (bot) {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret: bot, response: clean(b.check, 2048), remoteip: ipOf(req) }) }).then((x) => x.json()).catch(() => null);
    if (r?.success !== true) return json({ ok: false, error: "Please tick the box to show you're not a robot, then try again." }, 400);
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await db.rpc("signup_ask", { p_email: email, p_name: name, p_mobile: mobile, p_school: school, p_city: city, p_ip: ipOf(req) });
  if (error) { console.error(error.message); return json({ ok: false, error: "Couldn't save your sign-up. Please try again." }, 500); }
  if (data === "off") return json({ ok: false, error: "New schools are paused right now. Please try again later." }, 503);
  if (data === "slow") return json({ ok: false, error: "That's 3 sign-ups from this connection today, the most for one day. Please try again tomorrow." }, 429);
  return json({ ok: true }); // the same answer whether or not they already have an account
});
