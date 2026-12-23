// The 1:1 recap: what Claude writes for a school owner after a coaching call, from the call's Zoom transcript
// (or the coach's notes when there is no recording), the school's open actions, its numbers and the last recap.
// It is saved as a draft on the call. Nothing reaches the school until a MAM coach approves it in the hub.
// Used by mb-ai (the "Write the recap" button) and mb-zoom-hook (automatically, when Zoom sends the transcript).
import Anthropic from "npm:@anthropic-ai/sdk@1";
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { admin } from "./push.ts";

const MODEL = "claude-opus-5-5", HOLD = 0.6; // the most one recap from a long transcript could cost (US$), held before it starts
type Used = { model: string; usage: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null } };
const costOf = (m: Used) => ((m.usage.input_tokens + (m.usage.cache_creation_input_tokens ?? 0) * 1.25 + (m.usage.cache_read_input_tokens ?? 0) * 0.1) * 4 + m.usage.output_tokens * 20) / 1e6 * (m.model.startsWith(MODEL) ? 1 : 2);

type Row = Record<string, unknown>;

export const RECAP_SYSTEM = `You write the recap a Martial Arts Mentors (MAM) coach sends a martial arts school owner after their 1:1 coaching call.
The owner reads it to remember what was agreed and to act on it before the next call. It also shows them the value of the coaching.

Voice: the coach speaking to the owner as "you". Plain, warm, direct Australian English. Short sentences. No emoji. No hype.
Never use "you don't have an X problem, you have a Y problem" or any "not X but Y" contrast phrasing.

Truth rules, which matter more than anything else:
- Use only what is in the transcript, the coach's notes, the numbers and the actions you are given. Never invent figures, names, dates, prices or promises.
- If a number or name was not clear in the transcript, do not use it as a fact: say so in "unclear".
- Quotes must be the owner's own words from the transcript, short (under 20 words), and only if there is a transcript.
- Leave a field empty ("" or []) rather than pad it.

Fields:
- headline: up to 3 stat tiles for the top of the recap, each {label, value, note}: the most important numbers or results from the call.
- letter: one paragraph (4 to 6 sentences) that opens the recap: where they are, the good news, what you worked on today.
- quote: the owner's own words that best capture the call, or "".
- win: the win of the week, {title (one sentence), body (a short paragraph)}. Empty strings if there was no clear win.
- points: 3 to 7 coaching points, each {title (a short instruction, e.g. "Change what you are selling"), body (2 to 4 sentences: the situation and what to do)}.
- insight: one or two sentences: the key insight from the call.
- numbers: the figures discussed, each {label, value, note}, as a table.
- unclear: one or two sentences about any figure or name that was not clear on the recording, or "".
- money_work: 3 to 6 things the owner does before the next call, each {title (starts with a verb), body (one or two sentences)}. These become the owner's actions in the hub.
- bring_next: what the owner should bring or report at the next call.
- next_agenda: the next call's agenda, 2 to 4 items.
- rx: one sentence: the prescription, the one thing to focus on.
- follow_ups: what the coach or MAM will do before the next call.
- one_sentence: the whole call in one sentence.
- next_session: when the next call is, exactly as said on the call (e.g. "Thursday 8 January, 10am"), or "".`;

const tile = { type: "object", additionalProperties: false, required: ["label", "value", "note"],
  properties: { label: { type: "string" }, value: { type: "string" }, note: { type: "string" } } };
const titled = { type: "object", additionalProperties: false, required: ["title", "body"],
  properties: { title: { type: "string" }, body: { type: "string" } } };
const strs = { type: "array", items: { type: "string" } };

export const RECAP_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["headline", "letter", "quote", "win", "points", "insight", "numbers", "unclear", "money_work", "bring_next", "next_agenda", "rx", "follow_ups", "one_sentence", "next_session"],
  properties: {
    headline: { type: "array", items: tile }, letter: { type: "string" }, quote: { type: "string" }, win: titled,
    points: { type: "array", items: titled }, insight: { type: "string" }, numbers: { type: "array", items: tile },
    unclear: { type: "string" }, money_work: { type: "array", items: titled }, bring_next: strs, next_agenda: strs,
    rx: { type: "string" }, follow_ups: strs, one_sentence: { type: "string" }, next_session: { type: "string" },
  },
};

// Zoom's transcript (WebVTT) to plain "Speaker: words" lines, joining one speaker's lines together.
export function vttToText(vtt: string): string {
  const out: string[] = [];
  for (const raw of vtt.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l === "WEBVTT" || /^\d+$/.test(l) || l.includes("-->")) continue;
    const m = l.match(/^([^:]{1,60}):\s*(.*)$/);
    const who = m ? m[1] : "", said = m ? m[2] : l;
    const last = out.length ? out[out.length - 1] : "";
    if (who && last.startsWith(who + ": ")) out[out.length - 1] = last + " " + said;
    else out.push(who ? `${who}: ${said}` : said);
  }
  return out.join("\n");
}

// Writes the recap for one call and saves it as a draft. db can be the caller's client (RLS: MAM only) or the service client.
// Every Claude call goes through the daily spending limits (ai_start / ai_end, 0033_security_and_limits.sql), counted as
// a call summary for the person it is done for: so at most 5 per call, and inside the person's and MAM's daily limits.
export async function draftRecap(db: SupabaseClient, callId: string, who: { person: string; ip: string }): Promise<{ ok: true; recap: Row } | { ok: false; error: string }> {
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return { ok: false, error: "No Claude key yet. Add ANTHROPIC_API_KEY in Supabase: Edge Functions, Secrets." };
  const { data: call } = await db.from("calls").select("*").eq("id", callId).maybeSingle();
  if (!call) return { ok: false, error: "Call not found." };
  const [{ data: school }, { data: rec }, { data: acts }, { data: kpis }, { data: owners }, { data: coach }, { data: last }] = await Promise.all([
    db.from("schools").select("name, city, plan, bm_week").eq("id", call.school_id).maybeSingle(),
    db.from("call_recordings").select("transcript, topic, started_at, minutes").eq("call_id", callId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("actions").select("title, side, due, status").eq("school_id", call.school_id).eq("status", "open"),
    db.from("kpi_weekly").select("week_start, active_students, trials_booked, trials_shown, joined, cancels, holds, absent_2w, revenue, note")
      .eq("school_id", call.school_id).order("week_start", { ascending: false }).limit(8),
    db.from("school_people").select("role, people(name)").eq("school_id", call.school_id).eq("role", "owner"),
    call.coach_id ? db.from("people").select("name").eq("id", call.coach_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("calls").select("call_date, recap").eq("school_id", call.school_id).eq("recap_status", "approved").neq("id", callId)
      .order("call_date", { ascending: false }).limit(1).maybeSingle(),
  ]);
  // the coach's notes sit in call_notes, which only MAM can read (0033_security_and_limits.sql)
  const { data: kept } = await db.from("call_notes").select("notes").eq("call_id", callId).maybeSingle();
  const transcript = String((rec && rec.transcript) || "").trim(), notes = String((kept && kept.notes) || call.notes || "").trim();
  if (!transcript && !notes) return { ok: false, error: "There is no recording or notes for this call yet." };
  const prev = last && last.recap ? { date: last.call_date, money_work: (last.recap as Row).money_work, bring_next: (last.recap as Row).bring_next } : null;
  const input = [
    `Call date: ${call.call_date}`,
    `School: ${JSON.stringify(school)}`,
    `Owner: ${((owners ?? []) as Row[]).map((o) => (o.people as Row | null)?.name).filter(Boolean).join(", ") || "not recorded"}`,
    `Coach: ${(coach as Row | null)?.name ?? "MAM coach"}`,
    `Open actions: ${JSON.stringify(acts ?? [])}`,
    `Weekly numbers, newest first: ${JSON.stringify(kpis ?? [])}`,
    prev ? `Last recap (${prev.date}): work set ${JSON.stringify(prev.money_work)}; asked to bring ${JSON.stringify(prev.bring_next)}` : "No earlier recap.",
    notes ? `Coach's notes:\n${notes}` : "No coach notes.",
    transcript ? `Transcript of the call:\n${transcript.slice(0, 180000)}` : "No recording: write from the notes only, and leave quote empty.",
  ].join("\n\n");

  const sv = admin();
  const { data: go, error: ge } = await sv.rpc("ai_start", { p_person: who.person, p_school: null, p_kind: "summary", p_ref: callId, p_hold: HOLD, p_ip: who.ip });
  if (ge || !go) return { ok: false, error: "Something went wrong on our side. Try again in a minute." };
  if (!go.ok) return { ok: false, error: String(go.error) };
  let cost: number | null = null; // not known (it timed out): the held amount counts
  const client = new Anthropic({ maxRetries: 1, timeout: 150_000 });
  try {
    const msg = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: RECAP_SCHEMA } },
      system: RECAP_SYSTEM,
      messages: [{ role: "user", content: input }],
    });
    cost = costOf(msg);
    if (msg.stop_reason === "refusal") return { ok: false, error: "Claude declined to write this recap." };
    if (msg.stop_reason === "max_tokens") return { ok: false, error: "The recap was cut off. Try again." };
    const text = msg.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
    const recap = JSON.parse(text) as Row;
    recap.from = transcript ? "recording" : "notes";
    const { error } = await db.from("calls").update({ recap, recap_status: "draft", recap_at: new Date().toISOString() }).eq("id", callId);
    if (error) return { ok: false, error: error.message };
    return { ok: true, recap };
  } catch (e) {
    if (cost === null && e instanceof Anthropic.APIError && e.status) cost = 0; // Claude turned it away: nothing was charged
    if (e instanceof Anthropic.RateLimitError) return { ok: false, error: "Claude is busy. Try again in a minute." };
    if (e instanceof Anthropic.APIError) return { ok: false, error: `Claude answered ${e.status}: ${e.message}`.slice(0, 300) };
    if (e instanceof SyntaxError) return { ok: false, error: "Claude's answer couldn't be read. Try again." };
    throw e;
  } finally { await sv.rpc("ai_end", { p_id: go.id, p_cost: cost }); }
}
