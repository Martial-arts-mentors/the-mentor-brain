// MAM's own Stripe, watched (0038): copies every subscription and every unpaid invoice into the hub, and alerts MAM
// about failed payments straight away and at 3, 7 and 14 days. Reads only, except voiding an invoice MAM chose to void.
// The key is the Supabase secret STRIPE_SECRET_KEY (a restricted key with read access to Customers, Subscriptions,
// Invoices and Products, and write access to Invoices for voiding, is enough).
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { notify } from "./push.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const STATUS: Record<string, string> = { active: "active", trialing: "trialing", past_due: "past_due", unpaid: "unpaid", paused: "unpaid",
  canceled: "cancelled", incomplete: "incomplete", incomplete_expired: "cancelled" };

export async function stripe(path: string, params?: Record<string, string>, method = params ? "POST" : "GET") {
  const key = s(Deno.env.get("STRIPE_SECRET_KEY"));
  if (!key) throw new Error("Stripe isn't connected yet (the STRIPE_SECRET_KEY secret in Supabase).");
  const res = await fetch("https://api.stripe.com/v1/" + path, { method, signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${key}`, ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) }, body: params ? new URLSearchParams(params) : undefined });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error("Stripe: " + s(body?.error?.message || res.status).slice(0, 200));
  return body as Row;
}
async function all(path: string, max = 1000) {
  const out: Row[] = [];
  let after = "";
  while (out.length < max) {
    const r = await stripe(`${path}${path.includes("?") ? "&" : "?"}limit=100${after ? "&starting_after=" + after : ""}`);
    const d = (r.data as Row[]) ?? [];
    out.push(...d);
    if (!r.has_more || !d.length) break;
    after = s(d[d.length - 1].id);
  }
  return out;
}

// The school a Stripe customer belongs to: a subscription already linked, or the one school that email owns or agreed to run
// (buyer_school, 0047). Being typed in as staff by somebody else doesn't count; if it isn't clear, MAM links it.
async function schoolFor(db: SupabaseClient, customer: string, email: string) {
  if (customer) {
    const { data } = await db.from("subscriptions").select("school_id").eq("provider", "stripe").eq("customer_ref", customer).not("school_id", "is", null).limit(1);
    if (data?.[0]?.school_id) return s(data[0].school_id);
  }
  if (!email) return null;
  const { data } = await db.rpc("buyer_school", { p_email: email });
  return s((data as Row | null)?.school) || null;
}

const cust = (c: unknown) => (typeof c === "object" && c ? c as Row : { id: c }) as Row;
const subOf = (inv: Row) => s(inv.subscription || ((inv.parent as Row)?.subscription_details as Row)?.subscription || "");
const when = (n: unknown) => (Number(n) ? new Date(Number(n) * 1000).toISOString() : null);

export function invoiceRow(inv: Row, school: string | null) {
  const c = cust(inv.customer), line = (((inv.lines as Row)?.data as Row[]) ?? [])[0] ?? {};
  return { id: s(inv.id), customer_ref: s(c.id) || null, customer_name: s(inv.customer_name || c.name) || null, customer_email: s(inv.customer_email || c.email).toLowerCase() || null,
    school_id: school, subscription_ref: subOf(inv) || null, what: s(line.description).slice(0, 160) || null,
    amount_cents: Number(inv.amount_remaining ?? inv.amount_due) || 0, currency: s(inv.currency || "aud"), status: s(inv.status) || "open",
    attempts: Number(inv.attempt_count) || 0, next_attempt_at: when(inv.next_payment_attempt), invoice_at: when(inv.created), link: s(inv.hosted_invoice_url) || null,
    updated_at: new Date().toISOString() };
}

// Copies MAM's Stripe into the hub. Subscriptions: all of them. Invoices: every open one, and closes any the hub
// still thinks are open but Stripe has since paid or voided.
export async function sync(db: SupabaseClient) {
  const subs = await all("subscriptions?status=all&expand[]=data.customer");
  // Product names come separately (Stripe expands 4 levels at most). Without them the copy still runs and keeps the names it has.
  const ids = [...new Set(subs.map((o) => s((((((o.items as Row)?.data as Row[]) ?? [])[0] ?? {}).price as Row)?.product)).filter(Boolean))], names: Record<string, string> = {};
  for (let i = 0; i < ids.length; i += 100) {
    const r = await stripe("products?limit=100&" + ids.slice(i, i + 100).map((x) => "ids[]=" + encodeURIComponent(x)).join("&")).catch(() => ({} as Row));
    for (const p of (r.data as Row[]) ?? []) names[s(p.id)] = s(p.name);
  }
  let nSubs = 0, failed = 0;
  for (const o of subs) {
    const c = cust(o.customer), item = (((o.items as Row)?.data as Row[]) ?? [])[0] ?? {}, price = (item.price ?? {}) as Row, rec = (price.recurring ?? {}) as Row;
    const email = s(c.email).toLowerCase(), school = await schoolFor(db, s(c.id), email);
    const { data: prod } = await db.from("billing_products").select("program_key").eq("provider", "stripe").eq("ref", s(price.id)).maybeSingle();
    const end = Number(o.current_period_end ?? item.current_period_end);
    const row: Row = { provider: "stripe", subscription_ref: s(o.id), customer_ref: s(c.id), customer_name: s(c.name) || null, customer_email: email || null,
      status: STATUS[s(o.status)] ?? "incomplete", amount_cents: Number(price.unit_amount) || null, currency: s(price.currency || "aud"),
      billing_interval: ["week", "month", "year"].includes(s(rec.interval)) ? s(rec.interval) : null, interval_count: Number(rec.interval_count) || 1,
      price_ref: s(price.id) || null,
      current_period_end: end ? new Date(end * 1000).toISOString() : null, cancel_at_period_end: !!o.cancel_at_period_end, synced_at: new Date().toISOString() };
    if (school) row.school_id = school;
    const name = names[s(price.product)] || s(price.nickname);
    if (name) row.product_name = name;
    if (prod?.program_key) row.program_key = prod.program_key;
    const { error } = await db.from("subscriptions").upsert(row, { onConflict: "provider,subscription_ref" });
    if (error) failed++; else nSubs++;
  }
  const open = await all("invoices?status=open&expand[]=data.customer");
  const seen = new Set<string>();
  for (const inv of open) {
    const c = cust(inv.customer);
    const school = await schoolFor(db, s(c.id), s(inv.customer_email || c.email));
    const { error } = await db.from("mam_invoices").upsert(invoiceRow(inv, school), { onConflict: "id" });
    if (error) failed++;
    seen.add(s(inv.id));
  }
  const { data: stale } = await db.from("mam_invoices").select("id").eq("status", "open");
  for (const x of stale ?? []) {
    if (seen.has(s(x.id))) continue;
    try { const inv = await stripe("invoices/" + x.id); await db.from("mam_invoices").update({ status: s(inv.status), amount_cents: Number(inv.amount_remaining) || 0, updated_at: new Date().toISOString() }).eq("id", x.id); } catch (_) { /* next time */ }
  }
  return { subscriptions: nSubs, open: open.length, failed };
}

async function mamTeam(db: SupabaseClient) {
  const { data } = await db.from("people").select("id").in("mam_role", ["owner", "admin"]);
  return (data ?? []).map((p) => s(p.id));
}
const money = (c: number) => "$" + (c / 100).toLocaleString("en-AU", { minimumFractionDigits: c % 100 ? 2 : 0 });

// Alerts for unpaid invoices that have had a failed attempt: once when it fails, then at 3, 7 and 14 days.
export async function alerts(db: SupabaseClient, now = Date.now()) {
  const { data: set } = await db.from("settings").select("value").eq("key", "money").maybeSingle();
  if ((set?.value as Row | null)?.alerts === false) return 0;
  const { data: open } = await db.from("mam_invoices").select("*").eq("status", "open").gt("attempts", 0).or("decision.is.null,decision.eq.chase");
  const { data: sent } = await db.from("money_alerts").select("invoice_id, stage");
  const had = new Set((sent ?? []).map((a) => `${a.invoice_id}:${a.stage}`));
  const team = await mamTeam(db);
  let n = 0;
  for (const i of open ?? []) {
    const days = Math.floor((now - new Date(s(i.invoice_at) || now).getTime()) / 864e5);
    const stage = days >= 14 ? "d14" : days >= 7 ? "d7" : days >= 3 ? "d3" : "failed";
    if (had.has(`${i.id}:${stage}`)) continue;
    const who = s(i.customer_name || i.customer_email || "A client");
    const body = stage === "failed" ? `${money(Number(i.amount_cents))} didn't go through (${i.attempts} attempt${i.attempts === 1 ? "" : "s"}). ${i.next_attempt_at ? "Stripe tries again " + s(i.next_attempt_at).slice(0, 10) + "." : "Stripe won't try again by itself."}`
      : `${money(Number(i.amount_cents))} still unpaid after ${days} days.${stage === "d14" ? " Time to call them, or decide to void it." : ""}`;
    const { error } = await db.from("money_alerts").insert({ invoice_id: i.id, stage });
    if (error) continue; // already sent (another run got there first)
    await notify(db, team, { title: `${who}: payment ${stage === "failed" ? "failed" : "still owing"}`, body, url: "/#money", topic: "questions", tag: "money-" + i.id }).catch(() => 0);
    n++;
  }
  return n;
}
