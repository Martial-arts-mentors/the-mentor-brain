// MAM Hub: MAM's own money (0038). No sign-in at the gateway, so every request is checked here:
//   daily  from pg_cron each morning, with the key only the database has (x-cron-key): copies MAM's Stripe and sends alerts.
//   sync   MAM staff signed in: copies MAM's Stripe now (no alerts).
//   void   MAM admins signed in: voids one unpaid invoice in Stripe, after MAM chose to on the Money page.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { admin } from "../_shared/push.ts";
import { alerts, stripe, sync } from "../_shared/money.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const s = (v: unknown) => String(v ?? "");
const bad = (n: number) => n ? `, ${n} couldn't be saved` : "";

async function saveRun(db: ReturnType<typeof admin>, result: string) {
  const { data } = await db.from("settings").select("value").eq("key", "money").maybeSingle();
  await db.from("settings").upsert({ key: "money", value: { ...((data?.value ?? {}) as Record<string, unknown>), last_sync: new Date().toISOString(), last_result: result } }, { onConflict: "key" });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);
  const body = (await req.json().catch(() => ({}))) as { act?: string; id?: string; note?: string };
  const db = admin();

  if (body.act === "daily") {
    const { data: okKey } = await db.rpc("cron_key_ok", { p_name: "daily", p_secret: s(req.headers.get("x-cron-key")) });
    if (okKey !== true) return json({ ok: false, error: "Not allowed" }, 401);
    try {
      const r = await sync(db), n = await alerts(db);
      const result = `${r.subscriptions} subscriptions, ${r.open} unpaid invoices, ${n} alerts sent${bad(r.failed)}`;
      await saveRun(db, result);
      return json({ ok: true, result });
    } catch (e) { await saveRun(db, "Stopped: " + s((e as Error).message)); return json({ ok: false, error: s((e as Error).message) }, 500); }
  }

  const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const [{ data: mam }, { data: isAdmin }, { data: me }] = await Promise.all([user.rpc("is_mam"), user.rpc("is_mam_admin"), user.rpc("my_person_id")]);
  if (!mam) return json({ ok: false, error: "MAM staff only." }, 403);
  try {
    if (body.act === "sync") {
      const r = await sync(db), result = `${r.subscriptions} subscriptions, ${r.open} unpaid invoices${bad(r.failed)}`;
      await saveRun(db, result);
      return json({ ok: true, result });
    }
    if (body.act === "void") {
      if (!isAdmin) return json({ ok: false, error: "MAM admins only." }, 403);
      if (!/^in_[A-Za-z0-9]+$/.test(s(body.id))) return json({ ok: false, error: "Which invoice?" }, 400);
      const { data: inv } = await db.from("mam_invoices").select("id, status").eq("id", body.id).maybeSingle();
      if (!inv || inv.status !== "open") return json({ ok: false, error: "That invoice isn't open any more." }, 400);
      const v = await stripe(`invoices/${body.id}/void`, {});
      await db.from("mam_invoices").update({ status: s(v.status) || "void", amount_cents: 0, decision: "void", decision_note: s(body.note).slice(0, 300) || null, decided_by: me, decided_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", body.id);
      return json({ ok: true });
    }
    return json({ ok: false, error: "Unknown request" }, 400);
  } catch (e) { return json({ ok: false, error: s((e as Error).message) }, 500); }
});
