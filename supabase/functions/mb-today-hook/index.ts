// MAM Hub: the 8am summary (0039). pg_cron calls this at 21:00 and 22:00 UTC with the key only the database has; it sends
// only when it's 8am in Sydney, so it's 8am all year. For each active school, the owners and admins whose device has the
// "today" topic on get one notification with what needs doing today. Nothing is sent when there's nothing to do.
import { admin, notify } from "../_shared/push.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const s = (v: unknown) => String(v ?? "");
const n = (k: Record<string, number>, key: string) => Number(k[key] || 0);
const plural = (x: number, one: string, many = one + "s") => `${x} ${x === 1 ? one : many}`;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  const db = admin();
  const { data: okKey } = await db.rpc("cron_key_ok", { p_name: "daily", p_secret: s(req.headers.get("x-cron-key")) });
  if (okKey !== true) return json({ ok: false, error: "Not allowed" }, 401);
  const hour = Number(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const body = (await req.json().catch(() => ({}))) as { force?: boolean };
  if (hour !== 8 && !body.force) return json({ ok: true, skipped: "not 8am in Sydney" });

  const [{ data: schools }, { data: staff }, { data: subs }, { data: brands }] = await Promise.all([
    db.from("schools").select("id, name").eq("status", "active"),
    db.from("school_people").select("school_id, person_id, role").in("role", ["owner", "admin"]),
    db.from("push_subscriptions").select("person_id, topics").contains("topics", ["today"]),
    db.from("school_setup").select("school_id, brand_name"),
  ]);
  const wants = new Set((subs ?? []).map((x) => s(x.person_id)));
  let sent = 0;
  for (const sc of schools ?? []) {
    const people = (staff ?? []).filter((x) => x.school_id === sc.id && wants.has(s(x.person_id))).map((x) => s(x.person_id));
    if (!people.length) continue;
    const { data: k } = await db.rpc("today_counts", { p_school: sc.id });
    const c = (k ?? {}) as Record<string, number>;
    const parts = [
      n(c, "trials_today") && plural(n(c, "trials_today"), "trial") + " today",
      n(c, "trials_check") && plural(n(c, "trials_check"), "trial") + " to check",
      n(c, "calls") && plural(n(c, "calls"), "follow-up call"),
      n(c, "approve") && plural(n(c, "approve"), "hold or cancel", "holds and cancels") + " to approve",
      n(c, "actions") && plural(n(c, "actions"), "action") + " due",
    ].filter(Boolean) as string[];
    if (!parts.length) continue;
    const brand = s((brands ?? []).find((b) => b.school_id === sc.id)?.brand_name || sc.name);
    sent += await notify(db, people, { title: `Today at ${brand}`, body: parts.join(" · "), url: "/#today", topic: "today", tag: "today-" + sc.id }).catch(() => 0);
  }
  return json({ ok: true, sent });
});
