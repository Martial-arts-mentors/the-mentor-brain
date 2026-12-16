// The Mentor Brain: Sales Lab call practice. Claude plays the parent; the staff member types or speaks their side; at the end
// Claude scores the call against the call's checklist (and the school's own wording, if it has some).
// act "start" {scenario_id, level, school_id?} -> {call}
// act "say"   {id, text}                       -> {parent}
// act "end"   {id}                             -> {call} with score and result
// Reads use the caller's own access (RLS). Practice calls are written here with the service role, so nobody can change their
// own score. Practice only: nothing goes to any family. The key is the Supabase secret ANTHROPIC_API_KEY.
import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk@1";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;
type Turn = { r: "parent" | "staff"; t: string };
const s = (v: unknown) => String(v ?? "");
const MODEL = "claude-opus-5-5";
const PER_DAY = 20; // practice calls a person can start in a day

const LEVEL: Record<string, string> = {
  easy: "easy: friendly, and quick to agree when the staff member does the basics",
  normal: "normal: realistic; respond well to good questions and empathy, push back on pressure or vague answers",
  hard: "hard: busier, harder to pin down, push back more, and only give in to a genuinely good answer",
};
const parentSystem = (sc: Row, school: string, level: string) =>
  `You are role-playing a parent on a phone call with a staff member at ${school || "a martial arts school"}. This is practice for the staff member.
Who you are and what you really want: ${s(sc.parent)}
The situation: ${s(sc.situation)}
Difficulty: ${LEVEL[level] ?? LEVEL.normal}.
Stay in character as the parent the whole time. Reply only with what the parent says out loud: 1 to 3 short sentences of natural spoken Australian English. No stage directions, no emoji. Never coach the staff member or mention practice. Don't give away your real reason unless they ask good questions. If they agree a clear next step that suits you, agree and wrap up politely. Don't invent the school's prices or policies; if asked something only the school would know, ask them.`;

const SCORE_SYSTEM = `You coach staff at martial arts schools on their phone calls with parents. Score a staff member's practice call against the checklist for this call.
Be specific, kind and direct, in plain Australian English, no emoji. Quote their actual words when you praise or correct something.
Mark a checklist item done only if the call shows it. If the school gave its own wording, judge against that wording.
score is 0 to 100: mostly how much of the checklist they did well, and how the parent was left feeling.`;
const SCORE_SCHEMA = {
  type: "object", additionalProperties: false, required: ["score", "summary", "checks", "well", "change", "line"],
  properties: {
    score: { type: "integer" }, summary: { type: "string" },
    checks: { type: "array", items: { type: "object", additionalProperties: false, required: ["item", "done", "note"], properties: { item: { type: "string" }, done: { type: "boolean" }, note: { type: "string" } } } },
    well: { type: "array", items: { type: "string" } }, change: { type: "array", items: { type: "string" } }, line: { type: "string" },
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: me } = await user.rpc("my_person_id");
  if (!me) return json({ ok: false, error: "Sign in first." }, 401);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ ok: false, error: "Call practice isn't switched on yet (no Claude key). Ask Martial Arts Mentors." });
  const b = (await req.json().catch(() => ({}))) as Row;
  const client = new Anthropic();

  async function ask(system: string, messages: { role: "user" | "assistant"; content: string }[], effort: "low" | "medium", format?: Row) {
    const msg = await client.beta.messages.create({
      model: MODEL, max_tokens: format ? 16000 : 4000,
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort, ...(format ? { format: { type: "json_schema", schema: format } } : {}) },
      system, messages,
    });
    if (msg.stop_reason === "refusal") throw new Error("Claude declined this one. Try a different call.");
    if (msg.stop_reason === "max_tokens") throw new Error("The answer was cut off. Try again.");
    return msg.content.filter((c) => c.type === "text").map((c) => (c as { text: string }).text).join("").trim();
  }
  async function myCall(id: string) {
    const { data } = await db.from("practice_calls").select("*").eq("id", id).maybeSingle();
    return data && data.person_id === me ? data : null;
  }

  try {
    if (b.act === "start") {
      const { data: sc } = await user.from("practice_scenarios").select("*").eq("id", s(b.scenario_id)).maybeSingle();
      if (!sc) return json({ ok: false, error: "Pick a call." });
      const since = new Date(Date.now() - 864e5).toISOString();
      const { count } = await db.from("practice_calls").select("id", { count: "exact", head: true }).eq("person_id", me).gte("created_at", since);
      if ((count ?? 0) >= PER_DAY) return json({ ok: false, error: `That's ${PER_DAY} practice calls in a day. Have a break and come back tomorrow.` });
      // the school the call is for: the call's own school, or the one asked for (if the caller belongs to it), or their first school
      let school = sc.school_id as string | null;
      if (!school) {
        const { data: mine } = await user.from("school_people").select("school_id").eq("person_id", me);
        const ids = (mine ?? []).map((x) => x.school_id as string);
        school = ids.includes(s(b.school_id)) ? s(b.school_id) : ids[0] ?? null;
      }
      const level = ["easy", "hard"].includes(s(b.level)) ? s(b.level) : "normal";
      const { data: call, error } = await db.from("practice_calls").insert({
        person_id: me, school_id: school, scenario_id: sc.id, title: sc.title, level, turns: [{ r: "parent", t: sc.opener }],
      }).select().single();
      if (error) throw new Error(error.message);
      return json({ ok: true, call });
    }

    if (b.act === "say") {
      const call = await myCall(s(b.id));
      if (!call || call.status !== "open") return json({ ok: false, error: "That practice call has ended. Start a new one." });
      const text = s(b.text).trim().slice(0, 800);
      if (!text) return json({ ok: false, error: "Say something first." });
      const turns = call.turns as Turn[];
      if (turns.length > 60) return json({ ok: false, error: "That's a long call. Finish it to get your score." });
      turns.push({ r: "staff", t: text });
      const { data: sc } = await db.from("practice_scenarios").select("*").eq("id", call.scenario_id).maybeSingle();
      if (!sc) return json({ ok: false, error: "This call has been removed. Start another." });
      const { data: school } = call.school_id ? await db.from("schools").select("name").eq("id", call.school_id).maybeSingle() : { data: null };
      // The call is framed from the parent's side: the staff member's lines are the user's turns, the parent's are Claude's.
      const msgs = [{ role: "user" as const, content: "(The phone rings and you answer.)" },
        ...turns.map((t) => ({ role: (t.r === "parent" ? "assistant" : "user") as "user" | "assistant", content: t.t }))];
      const reply = (await ask(parentSystem(sc, s(school?.name), call.level), msgs, "low"))
        .replace(/\p{Extended_Pictographic}/gu, "").replace(/^\(.*?\)\s*/, "").trim() || "Sorry, you cut out there. What was that?";
      turns.push({ r: "parent", t: reply });
      await db.from("practice_calls").update({ turns }).eq("id", call.id);
      return json({ ok: true, parent: reply });
    }

    if (b.act === "end") {
      const call = await myCall(s(b.id));
      if (!call) return json({ ok: false, error: "That practice call has ended." });
      if (call.status === "scored") return json({ ok: true, call });
      const turns = call.turns as Turn[];
      if (turns.filter((t) => t.r === "staff").length < 2) return json({ ok: false, error: "Have a bit more of the call first." });
      const { data: sc } = await db.from("practice_scenarios").select("*").eq("id", call.scenario_id).maybeSingle();
      const { data: w } = call.school_id && sc ? await db.from("practice_wording").select("wording").eq("school_id", call.school_id).eq("scenario_id", sc.id).maybeSingle() : { data: null };
      const input = [
        `THE CALL: ${call.title}. ${s(sc?.situation)}`,
        `THE PARENT (hidden from the staff member): ${s(sc?.parent)}`,
        `DIFFICULTY: ${call.level}`,
        `CHECKLIST:\n${((sc?.checklist as string[]) ?? []).map((c) => "- " + c).join("\n") || "- (none: judge it as a good call with a parent)"}`,
        w?.wording ? `THE SCHOOL'S OWN WORDING FOR THIS CALL:\n${w.wording}` : "",
        `THE CALL AS IT HAPPENED:\n${turns.map((t) => (t.r === "staff" ? "STAFF: " : "PARENT: ") + t.t).join("\n")}`,
      ].filter(Boolean).join("\n\n");
      const r = JSON.parse(await ask(SCORE_SYSTEM, [{ role: "user", content: input }], "medium", SCORE_SCHEMA)) as Row;
      r.score = Math.max(0, Math.min(100, Math.round(Number(r.score) || 0)));
      const { data: done, error } = await db.from("practice_calls").update({ status: "scored", score: r.score, result: r, scored_at: new Date().toISOString() })
        .eq("id", call.id).select().single();
      if (error) throw new Error(error.message);
      return json({ ok: true, call: done });
    }
    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ ok: false, error: "Claude is busy. Try again in a minute." });
    if (e instanceof Anthropic.APIError) return json({ ok: false, error: `Claude answered ${e.status}: ${e.message}`.slice(0, 300) });
    if (e instanceof SyntaxError) return json({ ok: false, error: "The score couldn't be read. Press Finish again." });
    return json({ ok: false, error: "The practice call dropped out (" + String((e as Error).message ?? e).slice(0, 160) + "). Try again." });
  }
});
