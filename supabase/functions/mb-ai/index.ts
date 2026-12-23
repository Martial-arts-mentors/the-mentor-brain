// The Mentor Brain: Claude helpers for MAM staff.
// act "call_summary": reads one coaching call (notes, the school, its open actions, its last 8 weeks of numbers) and suggests
// a summary for the school, new actions, and changes to open actions. It saves nothing: the coach ticks what to keep.
// The key is the Supabase secret ANTHROPIC_API_KEY; callers must be signed-in MAM staff, and RLS applies to every read.
import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk@1";
import { draftRecap } from "../_shared/recap.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
const MODEL = "claude-opus-5-5", HOLD = 0.3; // the most one summary could cost, held before it starts
// The visitor's real address, set by Cloudflare in front of Supabase. x-forwarded-for can be made up, so it isn't used.
const ipOf = (req: Request) => String(req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "").slice(0, 60) || "unknown";

// What an answer cost in US dollars, from Claude's own count. If another model stepped in, count double to be safe.
type Used = { model: string; usage: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null } };
const costOf = (m: Used) => ((m.usage.input_tokens + (m.usage.cache_creation_input_tokens ?? 0) * 1.25 + (m.usage.cache_read_input_tokens ?? 0) * 0.1) * 4 + m.usage.output_tokens * 20) / 1e6 * (m.model.startsWith(MODEL) ? 1 : 2);

const SYSTEM = `You help a Martial Arts Mentors (MAM) business coach after a coaching call with a martial arts school owner.
Write in plain, warm, direct Australian English. Short sentences. No emoji. No jargon the owner wouldn't use.
Use only what is in the call notes, the open actions and the numbers you are given. Never invent figures, names, dates or promises.
- summary: 3 to 6 short lines the school owner will read: what was covered, what was decided, what happens next. Speak to the owner as "you".
- new_actions: each clear next step from the notes that is not already an open action. side "school" if the school does it, "mam" if MAM does it.
  due_in_days: a sensible number of days from the call date (7 if the notes don't say).
- action_updates: only for open actions the notes clearly say are done or no longer needed (use the action id you were given).
If the notes are thin, return a short summary and few or no actions rather than guessing.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "new_actions", "action_updates"],
  properties: {
    summary: { type: "string" },
    new_actions: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["title", "side", "due_in_days"],
        properties: { title: { type: "string" }, side: { type: "string", enum: ["school", "mam"] }, due_in_days: { type: "integer" } },
      },
    },
    action_updates: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["id", "status", "why"],
        properties: { id: { type: "string" }, status: { type: "string", enum: ["done", "dropped"] }, why: { type: "string" } },
      },
    },
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const db = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: mam } = await db.rpc("is_mam");
  const { data: me } = await db.rpc("my_person_id");
  if (!mam || !me) return json({ ok: false, error: "MAM staff only." }, 403);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ ok: false, error: "No Claude key yet. Add ANTHROPIC_API_KEY in Supabase: Edge Functions, Secrets." });

  const body = (await req.json().catch(() => ({}))) as { act?: string; call_id?: string; rec_id?: string; school_id?: string };
  // act "call_recap": writes the 1:1 recap from the call's Zoom transcript (or the notes) and saves it as a draft.
  if (body.act === "call_recap" && body.call_id) return json(await draftRecap(db, body.call_id, { person: me as string, ip: ipOf(req) }));
  // act "recording_match": a Zoom recording no school claimed; MAM picks the school, the hub opens that day's call and drafts the recap.
  if (body.act === "recording_match" && body.rec_id && body.school_id) {
    const { data: rec } = await db.from("call_recordings").select("*").eq("id", body.rec_id).maybeSingle();
    const { data: s } = await db.from("schools").select("id, coach_id, bm_week").eq("id", body.school_id).maybeSingle();
    if (!rec || !s) return json({ ok: false, error: "Recording or school not found." }, 404);
    const day = new Date(rec.started_at ?? Date.now()).toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
    let { data: call } = await db.from("calls").select("id").eq("school_id", s.id).eq("call_date", day).eq("status", "open").limit(1).maybeSingle();
    if (!call) ({ data: call } = await db.from("calls").insert({ school_id: s.id, coach_id: s.coach_id ?? me, call_date: day, status: "open", notes: "", source: "zoom",
      minutes: rec.minutes, bm_week_before: s.bm_week, bm_week_after: s.bm_week, created_by: me }).select("id").single());
    await db.from("call_recordings").update({ call_id: call!.id, school_id: s.id, status: "matched", error: null }).eq("id", rec.id);
    const r = await draftRecap(db, call!.id, { person: me as string, ip: ipOf(req) });
    await db.from("call_recordings").update(r.ok ? { status: "drafted" } : { status: "failed", error: r.error }).eq("id", rec.id);
    return json({ ...r, call_id: call!.id });
  }
  if (body.act !== "call_summary" || !body.call_id) return json({ ok: false, error: "Unknown action." }, 400);

  const { data: call } = await db.from("calls").select("*").eq("id", body.call_id).maybeSingle();
  if (!call) return json({ ok: false, error: "Call not found." }, 404);
  // the coach's notes and MAM's notes on the school sit in tables only MAM can read
  const { data: kept } = await db.from("call_notes").select("notes").eq("call_id", call.id).maybeSingle();
  call.notes = String(kept?.notes ?? "").slice(0, 20000);
  if (!String(call.notes || "").trim()) return json({ ok: false, error: "Add some notes first." });
  const [{ data: school }, { data: priv }, { data: acts }, { data: kpis }] = await Promise.all([
    db.from("schools").select("name, city, plan, bm_week").eq("id", call.school_id).maybeSingle(),
    db.from("school_private").select("notes").eq("school_id", call.school_id).maybeSingle(),
    db.from("actions").select("id, title, side, due, status").eq("school_id", call.school_id).eq("status", "open"),
    db.from("kpi_weekly").select("week_start, active_students, trials_booked, trials_shown, joined, cancels, holds, absent_2w, note")
      .eq("school_id", call.school_id).order("week_start", { ascending: false }).limit(8),
  ]);

  const input = [
    `Call date: ${call.call_date}`,
    `School: ${JSON.stringify({ ...school, notes: String(priv?.notes ?? "").slice(0, 4000) })}`,
    `Business Mastery week before the call: ${call.bm_week_before ?? "not set"}; after: ${call.bm_week_after ?? "not set"}`,
    `Open actions (id, title, side, due): ${JSON.stringify(acts ?? [])}`,
    `Weekly numbers, newest first: ${JSON.stringify(kpis ?? [])}`,
    `Coach's notes from the call:\n${call.notes}`,
  ].join("\n\n");

  // The database checks the limits and holds the money before Claude is asked; the real cost is written down after.
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: go, error: ge } = await admin.rpc("ai_start", { p_person: me, p_school: null, p_kind: "summary", p_ref: call.id, p_hold: HOLD, p_ip: ipOf(req) });
  if (ge || !go) return json({ ok: false, error: "Something went wrong on our side. Try again in a minute." });
  if (!go.ok) return json({ ok: false, limit: true, error: go.error });
  let cost: number | null = null; // not known (it timed out): the held amount counts
  const client = new Anthropic({ maxRetries: 1, timeout: 60_000 });
  try {
    const msg = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 6000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: input }],
    });
    cost = costOf(msg);
    if (msg.stop_reason === "refusal") return json({ ok: false, error: "Claude declined to summarise these notes." });
    if (msg.stop_reason === "max_tokens") return json({ ok: false, error: "The summary was cut off. Try again." });
    const text = msg.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
    const out = JSON.parse(text) as Row;
    const openIds = new Set((acts ?? []).map((a) => String(a.id)));
    out.action_updates = ((out.action_updates as Row[]) ?? []).filter((u) => openIds.has(String(u.id)));
    return json({ ok: true, ...out });
  } catch (e) {
    if (cost === null && e instanceof Anthropic.APIError && e.status) cost = 0; // Claude turned it away: nothing was charged
    if (e instanceof Anthropic.RateLimitError) return json({ ok: false, error: "Claude is busy. Try again in a minute." });
    if (e instanceof Anthropic.APIError) return json({ ok: false, error: `Claude answered ${e.status}: ${e.message}`.slice(0, 300) });
    if (e instanceof SyntaxError) return json({ ok: false, error: "Claude's answer couldn't be read. Try again." });
    throw e;
  } finally { await admin.rpc("ai_end", { p_id: go.id, p_cost: cost }); }
});
