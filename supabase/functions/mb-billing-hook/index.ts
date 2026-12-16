// The Mentor Brain: billing webhooks. No sign-in (Stripe and GHL call it), so every request is checked here instead:
//   Stripe: POST /functions/v1/mb-billing-hook?source=stripe, signed with STRIPE_WEBHOOK_SECRET (the Stripe-Signature header).
//   GHL:    POST /functions/v1/mb-billing-hook?source=ghl&key=<GHL_WEBHOOK_SECRET>, from a workflow on "Order submitted".
// Stripe events keep `subscriptions` up to date. A GHL order for a product set up in Connections gives the buyer that course
// (adding them as a person if they're new, so they can sign in with that email). Each event is handled once.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { sameText, stripeSigned } from "./sig.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const STATUS: Record<string, string> = { active: "active", trialing: "trialing", past_due: "past_due", unpaid: "unpaid", paused: "unpaid",
  canceled: "cancelled", incomplete: "incomplete", incomplete_expired: "cancelled" };

async function handle(req: Request) {
  if (req.method !== "POST") return reply({ ok: false }, 405);
  const u = new URL(req.url), source = u.searchParams.get("source");
  const raw = await req.text();
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Record an event once; returns false if it was already handled.
  async function record(provider: string, event_id: string, type: string, payload: Row) {
    const { error } = await db.from("billing_events").insert({ provider, event_id, type, payload });
    if (error && error.code === "23505") {
      const { data } = await db.from("billing_events").select("handled").eq("provider", provider).eq("event_id", event_id).single();
      return !data?.handled;
    }
    if (error) throw new Error(error.message);
    return true;
  }
  const done = (provider: string, event_id: string, f: Row) => db.from("billing_events").update(f).eq("provider", provider).eq("event_id", event_id);

  if (source === "stripe") {
    const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    if (!secret || !(await stripeSigned(raw, req.headers.get("stripe-signature") ?? "", secret))) return reply({ ok: false, error: "Bad signature" }, 400);
    const ev = JSON.parse(raw) as Row, o = ((ev.data as Row)?.object ?? {}) as Row, id = s(ev.id), type = s(ev.type);
    if (!(await record("stripe", id, type, { id, type, object: { id: o.id, customer: o.customer, status: o.status, metadata: o.metadata } }))) return reply({ ok: true, repeat: true });
    try {
      let school: string | null = null, summary = "";
      if (type === "checkout.session.completed") {
        school = s((o.metadata as Row)?.school_id || o.client_reference_id) || null;
        const program = s((o.metadata as Row)?.program_key) || null;
        if (o.mode === "subscription") {
          await db.from("subscriptions").upsert({ provider: "stripe", subscription_ref: s(o.subscription), customer_ref: s(o.customer), school_id: school, program_key: program, status: "active" }, { onConflict: "provider,subscription_ref" });
        } else {
          await db.from("subscriptions").upsert({ provider: "stripe", subscription_ref: s(o.id), customer_ref: s(o.customer) || null, school_id: school, program_key: program, status: "active",
            amount_cents: Number(o.amount_total) || null, currency: s(o.currency || "aud"), billing_interval: "once" }, { onConflict: "provider,subscription_ref" });
        }
        summary = `Checkout paid${o.amount_total ? ` (${(Number(o.amount_total) / 100).toFixed(2)} ${s(o.currency).toUpperCase()})` : ""}`;
      } else if (type.startsWith("customer.subscription.")) {
        const item = (((o.items as Row)?.data as Row[]) ?? [])[0] ?? {}, price = (item.price ?? {}) as Row;
        const { data: prev } = await db.from("subscriptions").select("school_id, program_key").eq("provider", "stripe").eq("subscription_ref", s(o.id)).maybeSingle();
        const { data: sameCustomer } = await db.from("subscriptions").select("school_id").eq("provider", "stripe").eq("customer_ref", s(o.customer)).not("school_id", "is", null).limit(1);
        const { data: prod } = await db.from("billing_products").select("program_key").eq("provider", "stripe").eq("ref", s(price.id)).maybeSingle();
        school = s((o.metadata as Row)?.school_id) || prev?.school_id || sameCustomer?.[0]?.school_id || null;
        const end = Number(o.current_period_end ?? item.current_period_end);
        const status = type === "customer.subscription.deleted" ? "cancelled" : STATUS[s(o.status)] ?? "incomplete";
        await db.from("subscriptions").upsert({
          provider: "stripe", subscription_ref: s(o.id), customer_ref: s(o.customer), school_id: school,
          program_key: prod?.program_key ?? (s((o.metadata as Row)?.program_key) || prev?.program_key || null), price_ref: s(price.id) || null,
          status, amount_cents: Number(price.unit_amount) || null, currency: s(price.currency || "aud"),
          billing_interval: s((price.recurring as Row)?.interval) || null, current_period_end: end ? new Date(end * 1000).toISOString() : null,
          cancel_at_period_end: !!o.cancel_at_period_end,
        }, { onConflict: "provider,subscription_ref" });
        summary = `Subscription ${status.replace("_", " ")}`;
      } else if (type === "invoice.payment_failed") {
        summary = "A payment failed (Stripe will retry; the subscription shows past due)";
      } else {
        summary = "Not used";
      }
      await done("stripe", id, { handled: true, school_id: school, summary });
      return reply({ ok: true });
    } catch (e) {
      await done("stripe", id, { error: String((e as Error).message ?? e).slice(0, 300) });
      return reply({ ok: false }, 500); // Stripe tries again later
    }
  }

  if (source === "ghl") {
    const secret = Deno.env.get("GHL_WEBHOOK_SECRET");
    if (!secret || !sameText(u.searchParams.get("key") ?? "", secret)) return reply({ ok: false, error: "Bad key" }, 401);
    const p = JSON.parse(raw || "{}") as Row, cd = (p.customData ?? {}) as Row, order = (p.order ?? {}) as Row;
    const email = s(cd.email || p.email || (p.contact as Row)?.email).trim().toLowerCase();
    const name = s(cd.name || p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || email.split("@")[0]).trim();
    const items = ((order.line_items ?? order.items ?? p.products ?? []) as Row[]);
    const products = [cd.product, cd.product_id, p.product_name, p.product_id, ...items.flatMap((i) => [i.product_id, i.id, i.name, i.title])]
      .map((x) => s(x).trim()).filter(Boolean);
    const id = s(order.id || p.order_id || cd.order_id) || `${email}:${products.join("|")}:${s(p.date_created || p.timestamp || raw.length)}`;
    const keep = { email, name, products, contact_id: s(p.contact_id || cd.contact_id) };
    if (!(await record("ghl", id, "order", keep))) return reply({ ok: true, repeat: true });
    try {
      const { data: maps } = await db.from("billing_products").select("*").eq("provider", "ghl").eq("active", true);
      const hit = (maps ?? []).filter((m) => products.some((x) => x.toLowerCase() === s(m.ref).toLowerCase()));
      if (!hit.length) { await done("ghl", id, { summary: `Order for ${products.join(", ") || "an unknown product"}`, error: "No product set up for this in Connections" }); return reply({ ok: true }); }
      if (!email || !email.includes("@")) { await done("ghl", id, { error: "The order has no email address" }); return reply({ ok: true }); }
      let { data: person } = await db.from("people").select("id").eq("email", email).maybeSingle();
      if (!person) ({ data: person } = await db.from("people").insert({ email, name: name || email }).select("id").single());
      const got: string[] = [];
      for (const m of hit) {
        if (m.course_id) {
          await db.from("enrolments").upsert({ person_id: person!.id, course_id: m.course_id, source: "order", status: "active", ends: null }, { onConflict: "person_id,course_id" });
          got.push(m.label);
        }
        if (m.program_key && keep.contact_id) {
          const { data: sc } = await db.from("schools").select("id").eq("ghl_contact_id", keep.contact_id).maybeSingle();
          if (sc) { await db.from("subscriptions").upsert({ provider: "ghl", subscription_ref: id, customer_ref: keep.contact_id, school_id: sc.id, program_key: m.program_key, status: "active" }, { onConflict: "provider,subscription_ref" }); got.push(m.label + " (school billing)"); }
        }
      }
      await done("ghl", id, { handled: true, summary: `${name} (${email}): ${got.join(", ") || "nothing to give"}` });
      return reply({ ok: true });
    } catch (e) {
      await done("ghl", id, { error: String((e as Error).message ?? e).slice(0, 300) });
      return reply({ ok: false }, 500);
    }
  }
  return reply({ ok: false, error: "Say ?source=stripe or ?source=ghl" }, 400);
}

Deno.serve(handle);
