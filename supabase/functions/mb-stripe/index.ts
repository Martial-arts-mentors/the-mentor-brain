// MAM Hub: card payments through each school's own Stripe (Stripe Connect, Standard accounts: the school owns its account).
// Money goes straight to the school. MAM Hub never sees card or bank details: Stripe's own pages take them.
// Staff (signed in; someone with Payments permission at the school, or MAM's owners and admins):
//   {act: 'status', school}                 the school's Stripe link, refreshed from Stripe
//   {act: 'connect', school, back}           {url}: Stripe's onboarding, to link (or finish linking) the school's account
//   {act: 'card', school, on}                turn card payments on or off without unlinking
//   {act: 'sync', school}                    check payments families started, in case they closed the page before coming back
// Families (no sign-in; the random token on their link is the key):
//   {act: 'can', s}                          is card payment on for this school (s: slug or school id)
//   {act: 'pay', s, kind, t, back}           {url}: Stripe Checkout for the exact amount (worked out here, never from the page)
//   {act: 'check', s, kind, t, cs}           after Stripe sends them back: marks it paid if Stripe says it is
// Stripe itself, for every school's account (?hook=1, signed with STRIPE_CONNECT_WEBHOOK_SECRET): says when a payment has come
// through, so a family who closes the page still shows as paid. Stripe is always asked again before anything is marked paid.
// kind: grading (the grading fee), camp (the camp booking), lessons (the private lesson), party (the party deposit).
import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { stripeSigned } from "./sig.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
// The visitor's real address, set by Cloudflare in front of Supabase. x-forwarded-for can be made up, so it isn't used.
const ipOf = (req: Request) => clean(req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip"), 60) || "unknown";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Where Stripe may send people back to: the hub's own addresses only.
const ORIGINS = ["https://hub.martialartsmentors.com", "https://the-mentor-brain.pages.dev", ...String(Deno.env.get("SITE_ORIGINS") ?? "").split(",").map((x) => x.trim()).filter(Boolean)];
const okBack = (u: string) => { try { const x = new URL(u); return ORIGINS.includes(x.origin) || /^https:\/\/[a-z0-9-]+\.the-mentor-brain\.pages\.dev$/.test(x.origin); } catch { return false; } };
const KEY = () => Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const MODULE: Record<string, string> = { grading: "grading", camp: "holiday_camp", lessons: "private_lessons", party: "birthday_party" };

async function stripe(path: string, params?: Record<string, string>, method = "POST", account?: string, once?: string) {
  const res = await fetch("https://api.stripe.com/v1/" + path, {
    method, headers: { Authorization: `Bearer ${KEY()}`, ...(account ? { "Stripe-Account": account } : {}), ...(once ? { "Idempotency-Key": once } : {}), ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: params ? new URLSearchParams(params) : undefined,
  });
  const body = await res.json();
  if (!res.ok) throw Object.assign(new Error(body?.error?.message ?? `Stripe answered ${res.status}`), { code: body?.error?.code ?? body?.error?.type });
  return body;
}

type Item = { ref: string; cents: number; name: string; email: string | null; paid: boolean; open: boolean; mark: Record<string, string>; table: string };
// What is being paid for, from the database: the amount is never taken from the page.
async function itemOf(db: SupabaseClient, sid: string, kind: string, t: string): Promise<Item | null> {
  const cents = (n: unknown) => Math.round(Number(n) * 100);
  if (kind === "grading") {
    const { data: x } = await db.from("gr_entries").select("id, event_id, student_name, email, reply, paid_at, result, archived").eq("school_id", sid).eq("token", t).maybeSingle();
    if (!x || x.archived) return null;
    const { data: e } = await db.from("gr_events").select("name, fee, status, archived").eq("id", x.event_id).maybeSingle();
    if (!e || e.archived) return null;
    return { ref: x.id, cents: cents(e.fee), name: `Grading fee: ${x.student_name} (${e.name})`, email: x.email, paid: !!x.paid_at, open: e.status === "planned" && x.reply !== "no" && !x.result, mark: { paid_at: "" }, table: "gr_entries" };
  }
  if (kind === "camp") {
    const { data: x } = await db.from("hc_bookings").select("id, camp_id, status, total, email, parent_name, paid_at, archived").eq("school_id", sid).eq("token", t).maybeSingle();
    if (!x || x.archived) return null;
    const { data: c } = await db.from("hc_camps").select("name").eq("id", x.camp_id).maybeSingle();
    return { ref: x.id, cents: cents(x.total), name: `Holiday camp: ${c?.name ?? "booking"}`, email: x.email, paid: !!x.paid_at, open: x.status !== "cancelled", mark: { paid_at: "" }, table: "hc_bookings" };
  }
  if (kind === "lessons") {
    const { data: x } = await db.from("pl_lessons").select("id, status, lesson, student_name, email, paid_at, archived").eq("school_id", sid).eq("token", t).maybeSingle();
    if (!x || x.archived) return null;
    const l = (x.lesson ?? {}) as { name?: string; price?: number };
    return { ref: x.id, cents: cents(l.price), name: `${l.name || "Private lesson"}: ${x.student_name}`, email: x.email, paid: !!x.paid_at, open: x.status === "booked", mark: { paid_at: "" }, table: "pl_lessons" };
  }
  if (kind === "party") {
    const { data: x } = await db.from("bp_bookings").select("id, status, package, child_name, email, deposit_paid_at, paid_at, archived").eq("school_id", sid).eq("token", t).maybeSingle();
    if (!x || x.archived) return null;
    const p = (x.package ?? {}) as { name?: string; deposit?: number };
    return { ref: x.id, cents: cents(p.deposit), name: `Party deposit: ${x.child_name}${p.name ? " (" + p.name + ")" : ""}`, email: x.email, paid: !!(x.deposit_paid_at || x.paid_at), open: !["cancelled", "done", "declined"].includes(x.status), mark: { deposit_paid_at: "" }, table: "bp_bookings" };
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false }, 405);
  const hook = new URL(req.url).searchParams.get("hook") === "1", raw = await req.text();
  // deno-lint-ignore no-explicit-any
  const read = (t: string): any => { try { return JSON.parse(t) ?? {}; } catch { return {}; } };
  if (hook) {
    const secret = Deno.env.get("STRIPE_CONNECT_WEBHOOK_SECRET");
    if (!secret) return json({ ok: false, error: "Not set up yet" }, 503);
    if (!(await stripeSigned(raw, req.headers.get("stripe-signature") ?? "", secret))) return json({ ok: false, error: "Bad signature" }, 400);
  }
  const b = read(raw) as Record<string, unknown>;
  const act = String(b.act ?? "");
  const url = Deno.env.get("SUPABASE_URL")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const acctOf = async (sid: string) => (await db.from("pay_accounts").select("*").eq("school_id", sid).maybeSingle()).data;
  const live = KEY().startsWith("sk_live") || KEY().startsWith("rk_live");
  // Mark one payment paid: the session row, and the entry or booking it was for.
  const settle = async (sid: string, kind: string, ref: string, cs: string, acct: string) => {
    const s = await stripe("checkout/sessions/" + encodeURIComponent(cs), undefined, "GET", acct);
    if (s.payment_status !== "paid" || s.metadata?.ref !== ref || s.metadata?.school !== sid) return false;
    const { error } = await db.rpc("pay_settle", { p_session: cs });
    if (error) throw new Error(error.message);
    return true;
  };

  // ---------- Stripe's own messages ----------
  if (hook) {
    // deno-lint-ignore no-explicit-any
    const type = String(b.type ?? ""), cs = String((b.data as any)?.object?.id ?? "");
    if (!type.startsWith("checkout.session.") || !/^cs_[A-Za-z0-9_]+$/.test(cs)) return json({ ok: true, skipped: true });
    const { data: p } = await db.from("pay_sessions").select("school_id, kind, ref_id, status").eq("session_id", cs).maybeSingle();
    const a = p ? await acctOf(p.school_id) : null;
    if (!p || !a || a.stripe_account !== b.account) return json({ ok: true, skipped: true }); // not one of ours
    try {
      if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(type)) return json({ ok: true, paid: await settle(p.school_id, p.kind, p.ref_id, cs, a.stripe_account) });
      if (["checkout.session.expired", "checkout.session.async_payment_failed"].includes(type)) await db.from("pay_sessions").update({ status: "expired" }).eq("session_id", cs).eq("status", "open");
      return json({ ok: true });
    } catch (e) { console.error((e as Error).message); return json({ ok: false }, 500); } // Stripe tries again later
  }

  // ---------- staff ----------
  if (["status", "connect", "card", "sync"].includes(act)) {
    const sid = String(b.school ?? "");
    if (!UUID.test(sid)) return json({ ok: false, error: "No school." }, 400);
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const [{ data: lead }, { data: mamAdmin }, { data: member }, { data: me }] = await Promise.all([
      user.rpc("has_perm", { p_school: sid, p_perm: "payments" }), user.rpc("is_mam_admin"), user.rpc("pay_member", { p_school: sid }), user.rpc("my_person_id")]);
    const canChange = lead === true || mamAdmin === true;
    if (!canChange && !(act === "status" || act === "sync") || (act === "status" || act === "sync") && !canChange && member !== true) return json({ ok: false, error: "Only someone with Payments permission can do this." }, 403);
    if (!KEY()) return json({ ok: false, nokey: true, error: "Card payments aren't switched on in MAM Hub yet. MAM needs to add its Stripe key." }, 503);
    let a = await acctOf(sid);
    try {
      if (act === "status" || act === "connect") {
        if (a) {
          const s = await stripe("accounts/" + a.stripe_account, undefined, "GET");
          await db.from("pay_accounts").update({ charges_enabled: !!s.charges_enabled, details_submitted: !!s.details_submitted, checked_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("school_id", sid);
          a = await acctOf(sid);
        }
      }
      if (act === "connect") {
        const back = String(b.back ?? "");
        if (!okBack(back)) return json({ ok: false, error: "Open this from the MAM Hub." }, 400);
        if (!a) {
          const [{ data: sch }, { data: st }, { data: conf }] = await Promise.all([db.from("schools").select("name").eq("id", sid).single(), db.from("school_setup").select("brand_name").eq("school_id", sid).maybeSingle(), db.from("hub_config").select("cfg").eq("school_id", sid).maybeSingle()]);
          const email = clean((conf?.cfg ?? {}).contact_email, 200);
          const s = await stripe("accounts", { type: "standard", country: "AU", ...(email ? { email } : {}), "business_profile[name]": clean(st?.brand_name || sch?.name, 100), "metadata[school_id]": sid });
          await db.from("pay_accounts").insert({ school_id: sid, stripe_account: s.id, mode: live ? "live" : "test", updated_by: me });
          a = await acctOf(sid);
        }
        const sep = back.includes("?") ? "&" : "?";
        const link = await stripe("account_links", { account: a!.stripe_account, type: "account_onboarding", refresh_url: back + sep + "stripe=again", return_url: back + sep + "stripe=back" });
        return json({ ok: true, url: link.url });
      }
      if (act === "card") {
        if (!a) return json({ ok: false, error: "Link your Stripe account first." }, 400);
        await db.from("pay_accounts").update({ card_on: b.on === true, updated_at: new Date().toISOString(), updated_by: me }).eq("school_id", sid);
        a = await acctOf(sid);
      }
      if (act === "sync") {
        if (!a) return json({ ok: true, paid: 0 });
        const since = new Date(Date.now() - 7 * 864e5).toISOString();
        const { data: open } = await db.from("pay_sessions").select("kind, ref_id, session_id, created_at").eq("school_id", sid).eq("status", "open").gte("created_at", since).limit(50);
        let paid = 0;
        for (const p of open ?? []) { try { if (await settle(sid, p.kind, p.ref_id, p.session_id, a.stripe_account)) paid++; } catch (_) { /* try again next time */ } }
        await db.from("pay_sessions").update({ status: "expired" }).eq("school_id", sid).eq("status", "open").lt("created_at", since);
        const { count: extra } = await db.from("pay_sessions").select("id", { count: "exact", head: true }).eq("school_id", sid).eq("extra", true);
        return json({ ok: true, paid, extra: extra ?? 0 });
      }
    } catch (e) { return json({ ok: false, error: "Stripe said: " + (e as Error).message }, 502); }
    return json({ ok: true, live, account: a ? { linked: true, ready: a.charges_enabled, details: a.details_submitted, card_on: a.card_on, mode: a.mode, since: a.connected_at, id_end: a.stripe_account.slice(-4) } : null });
  }

  // ---------- families ----------
  const s = String(b.s ?? "");
  if (!(/^[a-z0-9-]{1,40}$/.test(s) || UUID.test(s))) return json({ ok: false, error: "This link isn't right." }, 400);
  const { data: st } = await (UUID.test(s) ? db.from("school_setup").select("school_id").eq("school_id", s) : db.from("school_setup").select("school_id").eq("slug", s)).maybeSingle();
  if (!st) return json({ ok: false, error: "This link isn't right." }, 404);
  const sid = st.school_id as string, a = await acctOf(sid), on = !!(KEY() && a && a.charges_enabled && a.card_on);
  if (act === "can") return json({ ok: true, on });
  if (!["pay", "check"].includes(act)) return json({ ok: false, error: "Unknown request." }, 400);
  if (!on) return json({ ok: false, error: "Card payment isn't available. Please contact the school." }, 409);
  const kind = String(b.kind ?? ""), t = String(b.t ?? "");
  if (!MODULE[kind] || !UUID.test(t)) return json({ ok: false, error: "This link isn't right." }, 400);
  const { data: has } = await db.rpc("has_system", { p_school: sid, p_key: MODULE[kind] });
  const it = has === true ? await itemOf(db, sid, kind, t) : null;
  if (!it) return json({ ok: false, error: "We couldn't find this booking. Please contact the school." }, 404);
  try {
    if (act === "check") {
      const cs = String(b.cs ?? "");
      if (!/^cs_[A-Za-z0-9_]+$/.test(cs)) return json({ ok: false, error: "This link isn't right." }, 400);
      const { data: p } = await db.from("pay_sessions").select("ref_id, kind").eq("session_id", cs).eq("school_id", sid).maybeSingle();
      if (!p || p.ref_id !== it.ref || p.kind !== kind) return json({ ok: false, error: "This payment isn't for this booking." }, 400);
      const paid = it.paid || await settle(sid, kind, it.ref, cs, a!.stripe_account);
      return json({ ok: true, paid });
    }
    // pay
    if (it.paid) return json({ ok: false, paid: true, error: "This is already paid. Thank you." }, 409);
    if (!it.open) return json({ ok: false, error: "This can't be paid online now. Please contact the school." }, 409);
    if (!(it.cents >= 50)) return json({ ok: false, error: "There's nothing to pay online for this. Please contact the school." }, 409);
    const back = String(b.back ?? "");
    if (!okBack(back)) return json({ ok: false, error: "This link isn't right." }, 400);
    // slow down anyone starting payments over and over
    if ((await db.rpc("take_try", { p_what: "stripe", p_ip: ipOf(req), p_limit: 30 })).data !== true) return json({ ok: false, error: "Too many tries. Please try again later or call the school." }, 429);
    // MAM's platform fee (0040): nothing unless MAM has switched it on. Stripe moves it to MAM as part of this payment.
    const { data: pct } = await db.rpc("platform_fee_for", { p_school: sid });
    const fee = Math.max(0, Math.min(Math.round(it.cents * Number(pct || 0) / 100), Math.floor(it.cents / 5)));
    const sep = back.includes("?") ? "&" : "?", meta = { kind, ref: it.ref, school: sid };
    const params: Record<string, string> = {
      mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "aud", "line_items[0][price_data][unit_amount]": String(it.cents),
      "line_items[0][price_data][product_data][name]": clean(it.name, 200), success_url: back + sep + "cs={CHECKOUT_SESSION_ID}", cancel_url: back,
      ...Object.fromEntries(Object.entries(meta).flatMap(([k, v]) => [["metadata[" + k + "]", v], ["payment_intent_data[metadata][" + k + "]", v]])),
      ...(it.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(it.email) ? { customer_email: it.email } : {}),
      ...(fee > 0 ? { "payment_intent_data[application_fee_amount]": String(fee) } : {}),
    };
    // One open payment page per booking. Going back and paying again, or tapping twice, gets the same page.
    for (let go = 0; go < 4; go++) {
      const { data: had } = await db.from("pay_sessions").select("session_id, amount_cents, fee_cents, status").eq("kind", kind).eq("ref_id", it.ref).eq("school_id", sid);
      const open = (had ?? []).find((x) => x.status === "open");
      if (open) {
        const o = await stripe("checkout/sessions/" + open.session_id, undefined, "GET", a!.stripe_account);
        if (o.payment_status === "paid") { await settle(sid, kind, it.ref, open.session_id, a!.stripe_account); return json({ ok: false, paid: true, error: "This is already paid. Thank you." }, 409); }
        if (o.status === "complete") {
          const pi = o.payment_intent ? await stripe("payment_intents/" + o.payment_intent, undefined, "GET", a!.stripe_account) : null;
          if (["requires_payment_method", "canceled"].includes(pi?.status)) { await db.from("pay_sessions").update({ status: "expired" }).eq("session_id", open.session_id).eq("status", "open"); continue; } // it didn't go through
          return json({ ok: false, error: "Your payment is still going through. Please check back later, or contact the school." }, 409);
        }
        if (o.status === "open" && open.amount_cents === it.cents && (open.fee_cents ?? 0) === fee && o.url) return json({ ok: true, url: o.url });
        // The price changed: close the old page first. If it was paid just then, Stripe refuses and we look again.
        if (o.status === "open") { try { await stripe(`checkout/sessions/${open.session_id}/expire`, {}, "POST", a!.stripe_account); } catch (_) { continue; } }
        await db.from("pay_sessions").update({ status: "expired" }).eq("session_id", open.session_id).eq("status", "open");
        continue;
      }
      // The same key for the same attempt: Stripe makes one page even if this is asked twice at the same moment.
      let cs;
      try { cs = await stripe("checkout/sessions", params, "POST", a!.stripe_account, `mam-${kind}-${it.ref}-${it.cents}-${fee}-${(had ?? []).length}`); }
      catch (e) { if (!/idempotency/.test(String((e as { code?: string }).code))) throw e; await new Promise((r) => setTimeout(r, 600)); continue; }
      const { error } = await db.from("pay_sessions").insert({ school_id: sid, kind, ref_id: it.ref, session_id: cs.id, amount_cents: it.cents, fee_cents: fee });
      if (!error || (error.code === "23505" && /session_id/.test(error.message))) return json({ ok: true, url: cs.url });
      if (error.code !== "23505") throw new Error("the payment couldn't be saved"); // never hand out a page we haven't kept a record of
    }
    return json({ ok: false, error: "Please wait a moment and try again." }, 409);
  } catch (e) { return json({ ok: false, error: "Couldn't start the payment. Please try again or contact the school. (" + clean((e as Error).message, 200) + ")" }, 502); }
});
