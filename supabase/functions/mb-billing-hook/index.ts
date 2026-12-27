// The Mentor Brain: billing webhooks. No sign-in (Stripe and GHL call it), so every request is checked here instead:
//   Stripe: POST /functions/v1/mb-billing-hook?source=stripe, signed with STRIPE_WEBHOOK_SECRET (the Stripe-Signature header).
//   GHL:    POST /functions/v1/mb-billing-hook?source=ghl from a workflow on "Order submitted", with the header x-mam-key: <GHL_WEBHOOK_SECRET>
//           (or &key= in the address, which also works but can end up in logs).
// Stripe events keep `subscriptions` up to date, and are what unlocks a school's products: also for sales made in GHL, which charge
// through the same Stripe account. A buyer Stripe can't tie to a school is matched by email, or gets a new school as its owner. A GHL order for a product set up in Connections gives the buyer that course
// (adding them as a person if they're new, so they can sign in with that email). Each event is handled once.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { sameText, stripeSigned } from "./sig.ts";
import { alerts, invoiceRow } from "../_shared/money.ts";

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
  // Who paid, when Stripe didn't say which school (a sale made in a GHL funnel or order form, which charges through the same Stripe account).
  // Finds the buyer by email: their school if they own or run one; otherwise a new school with them as owner, so they can sign in
  // with that email and finish setup. Only for a live subscription to a price set up in Connections; nothing is made for a lapsed one.
  async function buyerSchool(customer: string, email0: string, name0: string, live: boolean, made: string[]) {
    let email = email0.trim().toLowerCase(), name = name0.trim();
    const key = Deno.env.get("STRIPE_SECRET_KEY");
    if ((!email || !name) && customer && key) {
      const r = await fetch(`https://api.stripe.com/v1/customers/${encodeURIComponent(customer)}`, { headers: { Authorization: `Bearer ${key}` } });
      if (r.ok) { const c = await r.json() as Row; email ||= s(c.email).trim().toLowerCase(); name ||= s(c.name).trim(); }
    }
    if (!email.includes("@")) return { school: null as string | null, person: null as string | null, email };
    let { data: person } = await db.from("people").select("id").eq("email", email).maybeSingle();
    if (person) {
      // The one school they own, or run and agreed to join. Being typed in as staff by somebody else doesn't count (0047).
      const { data: b, error: be } = await db.rpc("buyer_school", { p_email: email });
      if (be) throw new Error(be.message);
      const hit = b as { school: string | null; many: boolean };
      if (hit.school || hit.many) return { school: hit.school, person: person.id as string, email }; // more than one: MAM links it
    }
    if (!live) return { school: null, person: person?.id ?? null, email };
    if (!person) ({ data: person } = await db.from("people").insert({ email, name: name || email.split("@")[0] }).select("id").single());
    const { data: sc, error } = await db.from("schools").insert({ name: name ? `${name}'s school` : "New school", plan: "trial", status: "active", notes: "Made from a Stripe payment. Check the name." }).select("id").single();
    if (error) throw new Error(error.message);
    await db.from("school_people").insert({ school_id: sc.id, person_id: person!.id, role: "owner" });
    await db.from("school_setup").insert({ school_id: sc.id, brand_name: name ? `${name}'s school` : "New school" });
    made.push(`new school for ${email}`);
    return { school: sc.id as string, person: person!.id as string, email };
  }
  // A price that also gives a course gives it to the buyer.
  async function giveCourse(price: string, person: string | null, made: string[]) {
    if (!price || !person) return;
    const { data: prod } = await db.from("billing_products").select("course_id, label").eq("provider", "stripe").eq("ref", price).maybeSingle();
    if (!prod?.course_id) return;
    await db.from("enrolments").upsert({ person_id: person, course_id: prod.course_id, source: "order", status: "active", ends: null }, { onConflict: "person_id,course_id" });
    made.push(`gave ${prod.label}`);
  }

  if (source === "stripe") {
    const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    if (!secret || !(await stripeSigned(raw, req.headers.get("stripe-signature") ?? "", secret))) return reply({ ok: false, error: "Bad signature" }, 400);
    const ev = JSON.parse(raw) as Row, o = ((ev.data as Row)?.object ?? {}) as Row, id = s(ev.id), type = s(ev.type);
    if (!(await record("stripe", id, type, { id, type, object: { id: o.id, customer: o.customer, status: o.status, metadata: o.metadata } }))) return reply({ ok: true, repeat: true });
    try {
      let school: string | null = null, summary = "";
      const made: string[] = [];
      if (["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed"].includes(type)) {
        // Finished isn't the same as paid: a bank debit can take days, and can fail. Nothing opens until the money is in.
        const paid = type !== "checkout.session.async_payment_failed" && ["paid", "no_payment_required"].includes(s(o.payment_status));
        school = s((o.metadata as Row)?.school_id || o.client_reference_id) || null;
        const program = s((o.metadata as Row)?.program_key) || null;
        if (paid && !school && o.mode !== "subscription" && program) {
          const cd = (o.customer_details ?? {}) as Row;
          school = (await buyerSchool(s(o.customer), s(cd.email), s(cd.name), true, made)).school;
        }
        if (o.mode === "subscription") {
          // Only a first record: from here the subscription's own events say whether it's active.
          await db.from("subscriptions").upsert({ provider: "stripe", subscription_ref: s(o.subscription), customer_ref: s(o.customer), school_id: school, program_key: program, status: "incomplete" }, { onConflict: "provider,subscription_ref", ignoreDuplicates: true });
          if (paid) await db.from("subscriptions").update({ status: "active" }).eq("provider", "stripe").eq("subscription_ref", s(o.subscription)).eq("status", "incomplete");
        } else {
          await db.from("subscriptions").upsert({ provider: "stripe", subscription_ref: s(o.id), customer_ref: s(o.customer) || null, school_id: school, program_key: program, status: paid ? "active" : type.endsWith("failed") ? "cancelled" : "incomplete",
            amount_cents: Number(o.amount_total) || null, currency: s(o.currency || "aud"), billing_interval: "once" }, { onConflict: "provider,subscription_ref" });
        }
        summary = `${paid ? "Checkout paid" : type.endsWith("failed") ? "The payment didn't go through" : "Checkout finished, waiting for the money"}${o.amount_total ? ` (${(Number(o.amount_total) / 100).toFixed(2)} ${s(o.currency).toUpperCase()})` : ""}${made.length ? ": " + made.join(", ") : ""}`;
      } else if (type.startsWith("customer.subscription.")) {
        const item = (((o.items as Row)?.data as Row[]) ?? [])[0] ?? {}, price = (item.price ?? {}) as Row;
        const { data: prev } = await db.from("subscriptions").select("school_id, program_key").eq("provider", "stripe").eq("subscription_ref", s(o.id)).maybeSingle();
        const { data: sameCustomer } = await db.from("subscriptions").select("school_id").eq("provider", "stripe").eq("customer_ref", s(o.customer)).not("school_id", "is", null).limit(1);
        const { data: prod } = await db.from("billing_products").select("program_key").eq("provider", "stripe").eq("ref", s(price.id)).maybeSingle();
        school = s((o.metadata as Row)?.school_id) || prev?.school_id || sameCustomer?.[0]?.school_id || null;
        const liveNow = ["active", "trialing"].includes(s(o.status)) && type !== "customer.subscription.deleted";
        if (!school && prod) {
          const b = await buyerSchool(s(o.customer), "", "", liveNow, made);
          school = b.school;
          if (liveNow) await giveCourse(s(price.id), b.person, made);
        }
        const end = Number(o.current_period_end ?? item.current_period_end);
        const status = type === "customer.subscription.deleted" ? "cancelled" : STATUS[s(o.status)] ?? "incomplete";
        await db.from("subscriptions").upsert({
          provider: "stripe", subscription_ref: s(o.id), customer_ref: s(o.customer), school_id: school,
          program_key: prod?.program_key ?? (s((o.metadata as Row)?.program_key) || prev?.program_key || null), price_ref: s(price.id) || null,
          status, amount_cents: Number(price.unit_amount) || null, currency: s(price.currency || "aud"),
          billing_interval: s((price.recurring as Row)?.interval) || null, current_period_end: end ? new Date(end * 1000).toISOString() : null,
          cancel_at_period_end: !!o.cancel_at_period_end,
        }, { onConflict: "provider,subscription_ref" });
        summary = `Subscription ${status.replace("_", " ")}${made.length ? ": " + made.join(", ") : ""}${!school ? " (no school found for this customer)" : ""}`;
      } else if (["invoice.payment_failed", "invoice.paid", "invoice.payment_succeeded", "invoice.voided", "invoice.marked_uncollectible"].includes(type)) {
        // MAM's Money page (0038): the invoice as it is now, and an alert to MAM straight away when a payment fails.
        const { data: sub } = await db.from("subscriptions").select("school_id").eq("provider", "stripe").eq("customer_ref", s(o.customer)).not("school_id", "is", null).limit(1);
        school = sub?.[0]?.school_id ?? null;
        await db.from("mam_invoices").upsert(invoiceRow(o, school), { onConflict: "id" });
        if (type === "invoice.payment_failed") await alerts(db).catch(() => 0);
        summary = type === "invoice.payment_failed" ? "A payment failed (Stripe will retry; MAM has been told)" : `Invoice ${s(o.status)}`;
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
    if (!secret || !sameText(req.headers.get("x-mam-key") ?? u.searchParams.get("key") ?? "", secret)) return reply({ ok: false, error: "Bad key" }, 401);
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
