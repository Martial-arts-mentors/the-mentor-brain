// The Mentor Brain: MAM's own billing, called from the app (signed in).
// act "status"   {}                         -> which keys are set and the webhook address (MAM only)
// act "checkout" {school_id, price_ref}     -> {url} a Stripe Checkout page for that school (MAM owner/admin, or the school's owner/admin)
// act "portal"   {school_id}                -> {url} the Stripe customer portal for that school (same people): change card, cancel
// A price can carry a free trial (once per school per program) and can be set up for one school only (a founding rate).
// Money only moves on Stripe's own pages; no card details come here. The key is the Supabase secret STRIPE_SECRET_KEY.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const s = (v: unknown) => String(v ?? "");

// Where Stripe may send people back to: the hub's own addresses only.
const HOME = "https://hub.martialartsmentors.com/";
const ORIGINS = ["https://hub.martialartsmentors.com", "https://the-mentor-brain.pages.dev", ...String(Deno.env.get("SITE_ORIGINS") ?? "").split(",").map((x) => x.trim()).filter(Boolean)];
const okBack = (u: string) => { try { const x = new URL(u); return ORIGINS.includes(x.origin) || /^https:\/\/[a-z0-9-]+\.the-mentor-brain\.pages\.dev$/.test(x.origin); } catch { return false; } };

// A Stripe API call with a form-encoded body (Stripe's own format).
async function stripe(path: string, params?: Record<string, string>, method = "POST") {
  const key = Deno.env.get("STRIPE_SECRET_KEY")!;
  const res = await fetch("https://api.stripe.com/v1/" + path, {
    method, headers: { Authorization: `Bearer ${key}`, ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: params ? new URLSearchParams(params) : undefined,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message ?? `Stripe answered ${res.status}`);
  return body;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: me } = await user.rpc("my_person_id");
  if (!me) return json({ ok: false, error: "Sign in first." }, 401);
  const { data: mamAdmin } = await user.rpc("is_mam_admin");
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  try {
    if (b.act === "status") {
      const { data: mam } = await user.rpc("is_mam");
      if (!mam) return json({ ok: false, error: "MAM only." }, 403);
      return json({ ok: true, stripe: !!Deno.env.get("STRIPE_SECRET_KEY"), stripe_hook: !!Deno.env.get("STRIPE_WEBHOOK_SECRET"),
        ghl_hook: !!Deno.env.get("GHL_WEBHOOK_SECRET"), hook_url: `${url}/functions/v1/mb-billing-hook` });
    }

    // Who may open Checkout or the portal for a school: MAM owners/admins, or that school's owner/admin.
    const school = s(b.school_id);
    const { data: canPay } = await user.rpc("has_perm", { p_school: school, p_perm: "payments" });
    if (!mamAdmin && canPay !== true) return json({ ok: false, error: "Only MAM or someone at the school with Payments permission can do this." }, 403);
    if (!Deno.env.get("STRIPE_SECRET_KEY")) return json({ ok: false, error: "Stripe isn't connected yet. Add the STRIPE_SECRET_KEY secret in Supabase." });
    const { data: sc } = await db.from("schools").select("id, name").eq("id", school).maybeSingle();
    if (!sc) return json({ ok: false, error: "No such school." });
    const back = okBack(s(b.return_url)) ? s(b.return_url) : HOME;
    const { data: subs } = await db.from("subscriptions").select("customer_ref").eq("school_id", school).eq("provider", "stripe").not("customer_ref", "is", null).limit(1);
    const customer = subs?.[0]?.customer_ref as string | undefined;

    if (b.act === "checkout") {
      const priceRef = s(b.price_ref);
      const { data: prod } = await db.from("billing_products").select("*").eq("provider", "stripe").eq("ref", priceRef).eq("active", true).maybeSingle();
      if (!prod) return json({ ok: false, error: "That price isn't set up in Connections." });
      if (prod.school_id && prod.school_id !== school) return json({ ok: false, error: "That price is for another school." }, 403);
      const price = await stripe("prices/" + encodeURIComponent(priceRef), undefined, "GET");
      const recurring = price.type === "recurring";
      const p: Record<string, string> = {
        mode: recurring ? "subscription" : "payment",
        "line_items[0][price]": priceRef, "line_items[0][quantity]": "1",
        success_url: back + "#billing-done", cancel_url: back,
        client_reference_id: school,
        "metadata[school_id]": school, "metadata[program_key]": s(prod.program_key),
      };
      if (recurring) { p["subscription_data[metadata][school_id]"] = school; p["subscription_data[metadata][program_key]"] = s(prod.program_key); }
      // A free trial, once per school per program.
      if (recurring && Number(prod.trial_days) > 0) {
        const { count } = await db.from("subscriptions").select("id", { count: "exact", head: true }).eq("school_id", school).eq("program_key", s(prod.program_key));
        if (!count) p["subscription_data[trial_period_days]"] = String(prod.trial_days);
      }
      if (customer) p.customer = customer;
      else {
        const { data: owner } = await db.from("school_people").select("people(email)").eq("school_id", school).eq("role", "owner").limit(1).maybeSingle();
        const email = (owner as { people?: { email?: string } } | null)?.people?.email;
        if (email) p.customer_email = email;
      }
      const session = await stripe("checkout/sessions", p);
      return json({ ok: true, url: session.url });
    }

    if (b.act === "portal") {
      if (!customer) return json({ ok: false, error: "This school doesn't pay through Stripe yet." });
      const session = await stripe("billing_portal/sessions", { customer, return_url: back });
      return json({ ok: true, url: session.url });
    }
    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    return json({ ok: false, error: "Stripe: " + String((e as Error).message ?? e).slice(0, 200) });
  }
});
