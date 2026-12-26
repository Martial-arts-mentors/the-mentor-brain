// Writes Curriculum Builder weeks ahead, so instructors always have the full week ready when their month opens.
// act "daily" from pg_cron (hourly), with the key only the database has (x-cron-key). Each run takes up to 3 weeks that
// start in the next 35 days and have no full week yet, at schools that have the add-on, one per person so they can run
// together, and writes them. Costs and limits go through ai_start/ai_end as the school's own builds do.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { writePack } from "../_shared/packwrite.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
type Row = Record<string, unknown>;

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: okKey } = await db.rpc("cron_key_ok", { p_name: "daily", p_secret: String(req.headers.get("x-cron-key") ?? "") });
  if (okKey !== true) return json({ ok: false }, 401);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ ok: true, wrote: 0, note: "no Claude key yet" });
  const today = new Date().toISOString().slice(0, 10), until = new Date(Date.now() + 35 * 864e5).toISOString().slice(0, 10);
  const { data: due } = await db.from("hub_items").select("id, school_id, fields").eq("kind", "lesson").eq("fields->>builder", "1")
    .gte("fields->>starts", today).lte("fields->>starts", until).is("fields->pack", null).order("fields->>starts").limit(60);
  const picked: { school: string; itemId: string; person: string }[] = [], people = new Set<string>(), ok = new Map<string, boolean>();
  for (const r of (due ?? []) as Row[]) {
    if (picked.length >= 3) break;
    const school = String(r.school_id);
    if (!ok.has(school)) { const { data } = await db.rpc("has_system", { p_school: school, p_key: "curriculum_builder" }); ok.set(school, data === true); }
    if (!ok.get(school)) continue;
    const { data: bd } = await db.from("curriculum_builds").select("created_by").eq("id", String((r.fields as Row)?.build ?? "")).eq("school_id", school).maybeSingle();
    const person = String(bd?.created_by ?? "");
    if (!person || people.has(person)) continue;
    people.add(person); picked.push({ school, itemId: String(r.id), person });
  }
  const out = await Promise.all(picked.map((p) => writePack(db, { ...p, ip: "cron" })));
  return json({ ok: true, wrote: out.filter((x) => x.ok).length, tried: picked.length, errors: out.filter((x) => !x.ok).map((x) => x.error) });
});
