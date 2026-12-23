// MAM Hub: nurture emails to Business Mastery members (0037). Three ways in, each checked here (no sign-in at the gateway):
//   daily   from pg_cron every morning, with the key only the database has (x-cron-key). Does nothing while it's off.
//   click   from interested.html, with the token in an email's link: "I'm interested" or "Stop these emails".
//   preview / test / run   from MAM staff signed in to the hub (Authorization). Test sends one email to the person
//           asking; run sends what's due now (MAM admins, and only while it's on).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { admin } from "../_shared/push.ts";
import { audience, checkReplies, due, interested, saveRun, send, settings, stop, FROM, type Contact } from "../_shared/nurture.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const s = (v: unknown) => String(v ?? "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function runDue(db: ReturnType<typeof admin>) {
  const st = await settings(db);
  if (!st.on) return { ok: true, off: true };
  const replies = await checkReplies(db).catch((e) => ({ error: s((e as Error).message) }));
  const { list, from } = await audience(db, st);
  const { due: d } = await due(db, st, list);
  let sent = 0, failed = 0;
  for (const x of d.slice(0, st.per_run)) (await send(db, x, false, st.from || FROM)) ? sent++ : failed++;
  const result = `${sent} sent, ${failed} failed, ${Math.max(d.length - st.per_run, 0)} left for tomorrow (members read from ${from === "ghl" ? "GHL" : "the hub's copy"})`;
  await saveRun(db, result);
  return { ok: true, sent, failed, replies, result };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);
  const body = (await req.json().catch(() => ({}))) as { act?: string; t?: string; stop?: boolean; key?: string };
  const db = admin();

  if (body.act === "daily") {
    const { data: okKey } = await db.rpc("cron_key_ok", { p_name: "daily", p_secret: s(req.headers.get("x-cron-key")) });
    if (okKey !== true) return json({ ok: false, error: "Not allowed" }, 401);
    try { return json(await runDue(db)); } catch (e) { await saveRun(db, "Stopped: " + s((e as Error).message)); return json({ ok: false, error: s((e as Error).message) }, 500); }
  }

  if (body.act === "click") {
    if (!UUID.test(s(body.t))) return json({ ok: false, error: "This link isn't complete. Reply to the email instead." }, 400);
    const { data: x } = await db.from("nurture_sends").select("id, contact_id, name, email_key, status").eq("token", body.t).maybeSingle();
    if (!x) return json({ ok: false, error: "This link has expired. Reply to the email instead." }, 404);
    const first = s(x.name).split(" ")[0];
    if (body.stop) { if (x.status !== "test") await stop(db, s(x.contact_id), "Stopped from the email"); return json({ ok: true, stopped: true, first }); }
    if (x.status !== "test") await interested(db, s(x.id), "button");
    const { data: e } = await db.from("nurture_emails").select("name").eq("key", x.email_key).maybeSingle();
    return json({ ok: true, first, program: e?.name ?? "" });
  }

  // Everything else: MAM staff only.
  const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const [{ data: mam }, { data: isAdmin }, { data: auth }] = await Promise.all([user.rpc("is_mam"), user.rpc("is_mam_admin"), user.auth.getUser()]);
  if (!mam) return json({ ok: false, error: "MAM staff only." }, 403);
  const st = await settings(db);
  try {
    if (body.act === "preview") {
      const { list, from } = await audience(db, st);
      const { due: d, waiting } = await due(db, st, list);
      return json({ ok: true, on: st.on, from, members: list.length, due: d.map((x) => ({ id: x.contact.id, name: x.contact.name, email: x.contact.email, key: x.email.key })),
        waiting: waiting.map((w) => ({ id: w.contact.id, name: w.contact.name, email: w.contact.email, why: w.why })), per_run: st.per_run });
    }
    if (body.act === "test") {
      const email = s(auth?.user?.email).toLowerCase();
      const { data: e } = await db.from("nurture_emails").select("*").eq("key", s(body.key)).maybeSingle();
      if (!e || !email) return json({ ok: false, error: "Pick an email to test." }, 400);
      // The test goes to the MAM person's own GHL contact (found by their sign-in email).
      const { data: me } = await db.from("people").select("name").eq("email", email).maybeSingle();
      const { data: g } = await db.from("ghl_contacts").select("id, name, email, tags, added_at").eq("email", email).limit(1).maybeSingle();
      if (!g) return json({ ok: false, error: `There's no GHL contact for ${email} in the hub's copy. Pull contacts on Connections first.` }, 400);
      const c: Contact = { id: s(g.id), name: s(me?.name || g.name), first: s(me?.name || g.name).split(" ")[0], email, tags: [], added: "" };
      const ok = await send(db, { contact: c, email: e }, true, st.from || FROM);
      return json(ok ? { ok: true, to: email } : { ok: false, error: "GHL didn't send it. See the failed test in the log." });
    }
    if (body.act === "run") {
      if (!isAdmin) return json({ ok: false, error: "MAM admins only." }, 403);
      if (!st.on) return json({ ok: false, error: "Switch the nurture on first." }, 400);
      return json(await runDue(db));
    }
    return json({ ok: false, error: "Unknown request" }, 400);
  } catch (e) { return json({ ok: false, error: s((e as Error).message) }, 500); }
});
