// Push notifications for MAM Hub.
// act "key": the public key a device needs to turn notifications on.
// act "event": the hub tells this function something happened (a post, a reply, an approval, an approved recap);
// it checks the caller really did it, works out who should hear, and sends to their devices.
// Who hears: replies go to the post's author and everyone else in that thread; mentor answers and approvals to the
// member; new questions to MAM staff; an approved recap to the school's owner and admins. New posts on The Mat go to no one.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { admin, notify, pushKeys } from "../_shared/push.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const short = (s: unknown, n = 90) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: me } = await user.rpc("my_person_id");
  if (!me) return json({ ok: false, error: "Sign in first." }, 401);
  const db = admin();
  const body = (await req.json().catch(() => ({}))) as { act?: string; kind?: string; id?: string };

  if (body.act === "key") return json({ ok: true, key: (await pushKeys(db)).public_key });
  if (body.act !== "event" || !body.id) return json({ ok: false, error: "Unknown action." }, 400);
  const { data: mam } = await user.rpc("is_mam");
  let sent = 0;
  // Each event is announced once, however often it's asked for.
  const first = async (key: string) => !(await db.from("push_events").insert({ key })).error;

  if (body.kind === "cm_post") {
    const { data: p } = await db.from("cm_posts").select("id, kind, title, author_id").eq("id", body.id).maybeSingle();
    if (!p || p.author_id !== me) return json({ ok: false, error: "Not your post." }, 403);
    if (p.kind === "question" && await first("cm_post:" + p.id)) {
      const { data: staff } = await db.from("people").select("id").not("mam_role", "is", null).eq("active", true);
      sent = await notify(db, (staff ?? []).map((x) => x.id).filter((id) => id !== me),
        { topic: "questions", title: "New question for the mentors", body: short(p.title), url: "#cpost/" + p.id, tag: "q-" + p.id });
    }
  } else if (body.kind === "cm_reply") {
    const { data: r } = await db.from("cm_replies").select("id, post_id, author_id, body, is_mentor").eq("id", body.id).maybeSingle();
    if (!r || r.author_id !== me) return json({ ok: false, error: "Not your reply." }, 403);
    if (!(await first("cm_reply:" + r.id))) return json({ ok: true, sent: 0 });
    const [{ data: p }, { data: others }, { data: who }] = await Promise.all([
      db.from("cm_posts").select("id, title, author_id, kind").eq("id", r.post_id).maybeSingle(),
      db.from("cm_replies").select("author_id").eq("post_id", r.post_id),
      db.from("people").select("name").eq("id", me).maybeSingle(),
    ]);
    if (!p) return json({ ok: true, sent: 0 });
    const name = String(who?.name ?? "Someone").split(" ")[0];
    if (r.is_mentor && p.author_id !== me) {
      sent += await notify(db, [p.author_id], { topic: "answers", title: "A mentor answered your question", body: short(p.title), url: "#cpost/" + p.id, tag: "p-" + p.id });
    }
    const thread = [p.author_id, ...(others ?? []).map((x) => x.author_id)].filter((id) => id !== me && !(r.is_mentor && id === p.author_id));
    sent += await notify(db, thread, { topic: "replies", title: `${name} replied: ${short(p.title, 60)}`, body: short(r.body), url: "#cpost/" + p.id, tag: "p-" + p.id });
  } else if (body.kind === "cm_approve") {
    if (!mam) return json({ ok: false, error: "MAM staff only." }, 403);
    const { data: r } = await db.from("cm_replies").select("id, post_id, author_id, approved").eq("id", body.id).maybeSingle();
    if (r && r.approved && r.author_id !== me && await first("cm_approve:" + r.id)) {
      const { data: p } = await db.from("cm_posts").select("title").eq("id", r.post_id).maybeSingle();
      sent = await notify(db, [r.author_id], { topic: "answers", title: "A mentor approved your reply", body: short(p?.title), url: "#cpost/" + r.post_id, tag: "a-" + r.id });
    }
  } else if (body.kind === "recap") {
    if (!mam) return json({ ok: false, error: "MAM staff only." }, 403);
    const { data: c } = await db.from("calls").select("id, school_id, status, recap_status, recap_at, recap").eq("id", body.id).maybeSingle();
    if (c && c.status === "done" && c.recap_status === "approved" && await first("recap:" + c.id + ":" + c.recap_at)) {
      const { data: team } = await db.from("school_people").select("person_id").eq("school_id", c.school_id).in("role", ["owner", "admin"]);
      sent = await notify(db, (team ?? []).map((x) => x.person_id), { topic: "recaps", title: "Your call recap is ready",
        body: short((c.recap as Record<string, unknown> | null)?.one_sentence) || "Your coach has written up your 1:1.", url: "#recap/" + c.id, tag: "r-" + c.id });
    }
  } else if (body.kind === "referral") {
    // A school referred another school owner (0042): MAM staff hear straight away.
    const { data: r } = await db.from("referrals").select("id, school_id, referred_by, name, school_name").eq("id", body.id).maybeSingle();
    if (!r || r.referred_by !== me) return json({ ok: false, error: "Not your referral." }, 403);
    if (!(await first("referral:" + r.id))) return json({ ok: true, sent: 0 });
    const [{ data: staff }, { data: sc }] = await Promise.all([db.from("people").select("id").not("mam_role", "is", null).eq("active", true), db.from("schools").select("name").eq("id", r.school_id).maybeSingle()]);
    sent = await notify(db, (staff ?? []).map((x) => x.id), { topic: "questions", title: `New referral from ${short(sc?.name, 50)}`,
      body: short(`${r.name}${r.school_name ? ", " + r.school_name : ""}`), url: "#referrals", tag: "ref-" + r.id });
  } else return json({ ok: false, error: "Unknown event." }, 400);
  return json({ ok: true, sent });
});
