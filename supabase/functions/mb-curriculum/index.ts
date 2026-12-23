// The Curriculum Builder: a paid add-on in the Instructor Hub's Lesson plans.
// act "build": the owner's answers about one program go to Claude, which drafts 52 weeks in four quarters at once
//   (weekly focus, warm-up, drills, game, mat chat; a character theme each month; review weeks before gradings).
//   The draft is saved in curriculum_builds and shown to the owner. Nothing reaches their lesson plans yet.
// act "pack": writes one week's full pack (class plan, teaching tools, set-up, family talk, take-home) into that lesson plan.
// act "add": puts a draft's 52 weeks into the school's lesson plans (hub_items, kind lesson), where they can be edited.
// Who: that school's owner or admin, and the school must have the add-on. One paid subscription is one program
// (each subscription covers 3; MAM switching it on by hand, or Platinum, allows any number). Limits and costs go through ai_start/ai_end like the others.
import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk@1";
import { PACK_SCHEMA, PACK_SYSTEM } from "../_shared/pack.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const ipOf = (req: Request) => String(req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "").slice(0, 60) || "unknown";
const MODEL = "claude-sonnet-5-5", HOLD = 1.2; // reading the documents, then four quarters; the most a build could cost, held before it starts
type Used = { usage: { input_tokens: number; output_tokens: number } };
const costOf = (m: Used) => (m.usage.input_tokens * 5 + m.usage.output_tokens * 25) / 1e6; // counted high on purpose
const txt = (v: unknown, n = 600) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const SYSTEM = `You are Martial Arts Mentors' curriculum builder. You write a martial arts school's own weekly lesson plans for one program.
Write in plain Australian English for the instructor on the mat. Short, practical, no emoji, no jargon a new instructor wouldn't know.
Every week has: title (a few words), focus (one line), warmup, drills (2 to 4 drills in one line, separated by semicolons), game, matchat (one or two sentences the instructor says to the class about the month's character theme).
Build on what the school already teaches, its style, belts and grading cycle. Progress through the year: each week builds on the last and techniques come back to be refined.
The week before a grading is a review week (title starts "Review:"). Keep everything safe for the ages given and workable in the floor space and with the class size given.
Use the month's character theme in every mat chat that month. Never invent the school's own facts (names, prices, results).`;

const WEEK = { type: "object", additionalProperties: false, required: ["week", "title", "focus", "warmup", "drills", "game", "matchat"],
  properties: { week: { type: "integer" }, title: { type: "string" }, focus: { type: "string" }, warmup: { type: "string" }, drills: { type: "string" }, game: { type: "string" }, matchat: { type: "string" } } };
// Step 1 (only when the owner talked it through or added documents): read it all and write a plain brief for one program.
const BRIEF = `You read what a martial arts school owner said about one of their programs (often spoken, so loose) and any documents they added
(syllabus, grading sheets, class plans, photos of notes). Write a brief that another writer will use to plan 52 weeks of classes.
Plain text, no emoji. Cover only what is there: style and terminology they use; belts in order and what each belt must know;
grading cycle; class format and length; the techniques, forms and drills they already teach; games they use; anything they want changed or added; anything to avoid.
From photos of their room: its shape and rough size in metres, where the door, windows, mirrors and parents' seating are, anything in the way.
From photos of their equipment: each kind of gear and how many you can count. Their creed or motto word for word, if given. Keep their own names for techniques and forms. If documents cover several programs, keep only the one named. Do not invent anything.`;
type FileIn = { name?: string; kind?: string; media?: string; data?: string; text?: string };
const IMG = ["image/jpeg", "image/png", "image/gif", "image/webp"];

const SCHEMA = { type: "object", additionalProperties: false, required: ["weeks"], properties: { weeks: { type: "array", items: WEEK } } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: me } = await user.rpc("my_person_id");
  if (!me) return json({ ok: false, error: "Sign in first." }, 401);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const school = txt(b.school_id, 60);
  const { data: lead } = await user.rpc("leads_school", { p_school: school });
  if (lead !== true) return json({ ok: false, error: "Only the school's owner or admin can build its curriculum." }, 403);
  const { data: has } = await db.rpc("has_system", { p_school: school, p_key: "curriculum_builder" });
  if (has !== true) return json({ ok: false, error: "Your school doesn't have the Curriculum Builder yet." }, 402);

  // How many programs this school may build: one per paid subscription; any number if MAM switched it on or it's Platinum.
  const allowed = async () => {
    const [{ data: ss }, { data: sc }, { count }] = await Promise.all([
      db.from("school_systems").select("switched_on").eq("school_id", school).eq("system_key", "curriculum_builder").maybeSingle(),
      db.from("schools").select("plan").eq("id", school).maybeSingle(),
      db.from("subscriptions").select("id", { count: "exact", head: true }).eq("school_id", school).eq("program_key", "curriculum_builder").in("status", ["active", "trialing", "past_due"]),
    ]);
    if (ss?.switched_on || sc?.plan === "platinum") return 99;
    return Math.max(1, count ?? 0) * 3; // $49 a month covers up to 3 programs
  };
  const builtPrograms = async () => {
    const { data } = await db.from("curriculum_builds").select("program").eq("school_id", school).eq("status", "added");
    return new Set((data ?? []).map((r) => String(r.program).toLowerCase()));
  };

  if (b.act === "build") {
    const program = txt(b.program, 80);
    if (!program) return json({ ok: false, error: "Choose the program first." });
    const built = await builtPrograms();
    if (!built.has(program.toLowerCase()) && built.size >= await allowed())
      return json({ ok: false, error: `Your plan covers ${built.size} programs, all built. Ask MAM about more programs to build ${program}.`, more: true });
    if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ ok: false, error: "Claude isn't connected yet. MAM needs to add the key." });
    const i = (b.inputs ?? {}) as Record<string, unknown>;
    const inputs = { ages: txt(i.ages, 60), style: txt(i.style, 120), belts: txt(i.belts, 400), grading: txt(i.grading, 200), length: txt(i.length, 40),
      size: txt(i.size, 80), space: txt(i.space, 120), now: txt(i.now, 3000), goals: txt(i.goals, 1000), start: Math.min(12, Math.max(1, Number(i.start) || 1)),
      room: txt(i.room, 300), gear: txt(i.gear, 1500), creed: String(i.creed ?? "").trim().slice(0, 1200), family: txt(i.family, 300),
      talk: String(i.talk ?? "").trim().slice(0, 8000), docs: [] as string[], brief: "" };
    // The owner's documents: up to 5, about 10 MB of PDFs and pictures, 80,000 characters of text. Read once, never stored.
    const files = (Array.isArray(b.files) ? b.files : []).slice(0, 5) as FileIn[];
    let bytes = 0, chars = 0; const blocks: Record<string, unknown>[] = [];
    for (const f of files) {
      const name = txt(f.name, 120) || "document";
      if (f.kind === "text") { const t = String(f.text ?? "").slice(0, 80_000 - chars); chars += t.length; if (t.trim()) blocks.push({ type: "text", text: `Document "${name}":\n${t}` }); }
      else if (f.kind === "pdf" || (f.kind === "image" && IMG.includes(String(f.media)))) {
        const d = String(f.data ?? "").replace(/\s/g, ""); bytes += d.length * 0.75;
        if (bytes > 10.5e6) return json({ ok: false, error: "Those documents are too big together. Keep it under 10 MB." });
        blocks.push(f.kind === "pdf" ? { type: "document", title: name, source: { type: "base64", media_type: "application/pdf", data: d } }
          : { type: "image", source: { type: "base64", media_type: f.media, data: d } }, { type: "text", text: `(That was "${name}".)` });
      } else continue;
      inputs.docs.push(name);
    }
    // The school's monthly character themes (Settings), or the hub's defaults.
    const { data: hc } = await db.from("hub_config").select("cfg").eq("school_id", school).maybeSingle();
    const DEF = ["Respect", "Focus", "Confidence", "Discipline", "Perseverance", "Self-control", "Courage", "Kindness", "Teamwork", "Goal setting", "Gratitude", "Leadership"];
    const mine = (hc?.cfg as { themes?: unknown } | null)?.themes;
    const themes = Array.isArray(mine) && mine.length === 12 ? mine.map((t) => txt(t, 40)) : DEF;
    // Week 1 is the first Monday of the start month (this year, or next year if that month has passed); each week is dated.
    const now = new Date(), y = inputs.start - 1 >= now.getUTCMonth() ? now.getUTCFullYear() : now.getUTCFullYear() + 1;
    const first = new Date(Date.UTC(y, inputs.start - 1, 1)); first.setUTCDate(1 + ((8 - first.getUTCDay()) % 7));
    const startsOf = (w: number) => new Date(first.getTime() + (w - 1) * 7 * 864e5);
    const monthOf = (w: number) => MONTHS[startsOf(w).getUTCMonth()];
    const themeOf = (w: number) => themes[MONTHS.indexOf(monthOf(w))] || "";
    const about = [`Program: ${program}`, `Ages: ${inputs.ages || "not given"}`, `Style: ${inputs.style || "not given"}`, `Belts: ${inputs.belts || "not given"}`,
      `Gradings: ${inputs.grading || "not given"}`, `Class length: ${inputs.length || "45 minutes"}`, `Students in a class: ${inputs.size || "not given"}`,
      `Floor space and gear: ${inputs.space || "not given"}`, `Room: ${inputs.room || "not given"}`, `Equipment they have: ${inputs.gear || "not given"}`,
      `Their creed or motto: ${inputs.creed || "none given"}`, `Talk with families at the end of class: ${inputs.family || "not said"}`, `What they teach now:\n${inputs.now || "not given"}`, `What the owner wants from it:\n${inputs.goals || "not given"}`];

    const { data: go, error: ge } = await db.rpc("ai_start", { p_person: me, p_school: school, p_kind: "curriculum", p_ref: null, p_hold: HOLD, p_ip: ipOf(req) });
    if (ge || !go) return json({ ok: false, error: "Something went wrong on our side. Try again in a minute." });
    if (!go.ok) return json({ ok: false, limit: true, error: go.error });
    let cost = 0, known = true;
    const client = new Anthropic({ maxRetries: 1, timeout: 140_000 });
    try {
      if (inputs.talk || blocks.length) {
        const m = await client.messages.create({ model: MODEL, max_tokens: 5000, output_config: { effort: "low" }, system: BRIEF,
          messages: [{ role: "user", content: [...blocks, { type: "text", text: `Program: ${program}\n\nWhat the owner said:\n${inputs.talk || "(nothing said, documents only)"}` }] }],
        } as never) as unknown as Used & { stop_reason: string; content: { type: string; text?: string }[] };
        cost += costOf(m);
        inputs.brief = m.content.filter((c) => c.type === "text").map((c) => c.text).join("").trim().slice(0, 12_000);
        if (inputs.brief) about.push(`The owner's own brief for this program, from what they said and their documents (follow it closely):\n${inputs.brief}`);
      }
      const quarters = [0, 1, 2, 3].map(async (q) => {
        const from = q * 13 + 1, to = from + 12;
        const months = Array.from({ length: 13 }, (_, k) => from + k).map((w) => `Week ${w}: ${monthOf(w)}${themeOf(w) ? `, theme ${themeOf(w)}` : ""}`).join("\n");
        const msg = await client.messages.create({
          model: MODEL, max_tokens: 9000,
          output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
          system: SYSTEM,
          messages: [{ role: "user", content: `${about.join("\n")}\n\nWrite weeks ${from} to ${to} of 52 (quarter ${q + 1} of 4). ${q ? "Earlier quarters covered the basics; build on them." : "Start from the basics for this program."}\nThe month and character theme of each week:\n${months}` }],
        } as never) as unknown as Used & { stop_reason: string; content: { type: string; text?: string }[] };
        cost += costOf(msg);
        if (msg.stop_reason !== "end_turn") throw new Error("cut");
        const out = JSON.parse(msg.content.filter((c) => c.type === "text").map((c) => c.text).join("")) as { weeks: Record<string, unknown>[] };
        return out.weeks.slice(0, 13).map((w, k) => ({ week: from + k, title: txt(w.title, 80), focus: txt(w.focus, 200), warmup: txt(w.warmup, 300),
          drills: txt(w.drills, 500), game: txt(w.game, 200), matchat: txt(w.matchat, 500), month: monthOf(from + k), theme: themeOf(from + k), starts: startsOf(from + k).toISOString().slice(0, 10) }));
      });
      const weeks = (await Promise.all(quarters)).flat();
      const { data: row, error } = await db.from("curriculum_builds").insert({ school_id: school, program, inputs, plan: { weeks }, created_by: me }).select("id").single();
      if (error) throw error;
      return json({ ok: true, id: row.id, weeks });
    } catch (e) {
      if (!(e instanceof Anthropic.APIError)) known = false;
      if (e instanceof Anthropic.RateLimitError) return json({ ok: false, error: "Claude is busy. Try again in a minute." });
      return json({ ok: false, error: "The curriculum didn't come through in full. Try again." });
    } finally { await db.rpc("ai_end", { p_id: go.id, p_cost: known ? cost : null }); }
  }

  if (b.act === "pack") {
    const { data: it } = await db.from("hub_items").select("*").eq("id", txt(b.item_id, 60)).eq("school_id", school).eq("kind", "lesson").maybeSingle();
    const f = (it?.fields ?? {}) as Record<string, unknown>;
    if (!it || f.builder !== "1") return json({ ok: false, error: "That isn't a Curriculum Builder week." });
    if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ ok: false, error: "Claude isn't connected yet. MAM needs to add the key." });
    const { data: bd } = await db.from("curriculum_builds").select("program, inputs").eq("id", String(f.build ?? "")).maybeSingle();
    const inp = (bd?.inputs ?? {}) as Record<string, string>;
    const { data: sib } = await db.from("hub_items").select("sort, title, fields").eq("school_id", school).eq("kind", "lesson").eq("section", it.section).in("sort", [it.sort - 1, it.sort + 1]);
    const near = (n: number) => { const x = (sib ?? []).find((r) => r.sort === n); return x ? `${x.title}: ${(x.fields as Record<string, string>)?.focus ?? ""}` : "none"; };
    const { data: setup } = await db.from("school_setup").select("brand_name").eq("school_id", school).maybeSingle();
    const about = [`School: ${setup?.brand_name || "the school"}`, `Program: ${it.section}`, `Ages: ${inp.ages || "not given"}`, `Style: ${inp.style || "not given"}`,
      `Belts: ${inp.belts || "not given"}`, `Gradings: ${inp.grading || "not given"}`, `Class length: ${inp.length || "45 minutes"}`, `Students in a class: ${inp.size || "not given"}`,
      `Room: ${inp.room || inp.space || "not given"}`, `Equipment they have: ${inp.gear || inp.space || "not given"}`, `Their creed or motto: ${inp.creed || "none given"}`,
      `Talk with families at the end of class: ${inp.family || "not said"}`,
      inp.brief ? `The owner's brief (from what they said, their documents and photos; follow it closely):\n${inp.brief}` : `What they teach now:\n${inp.now || "not given"}`,
      `Last week: ${near(it.sort - 1)}`, `Next week: ${near(it.sort + 1)}`,
      `THIS WEEK: ${it.title} (week starting ${f.starts || "not set"}). Focus: ${f.focus || ""}. Warm-up idea: ${f.warmup || ""}. Drills: ${f.drills || ""}. Game idea: ${f.game || ""}.\n${it.body || ""}`].join("\n");
    const { data: go, error: ge } = await db.rpc("ai_start", { p_person: me, p_school: school, p_kind: "pack", p_ref: it.id, p_hold: 0.4, p_ip: ipOf(req) });
    if (ge || !go) return json({ ok: false, error: "Something went wrong on our side. Try again in a minute." });
    if (!go.ok) return json({ ok: false, limit: true, error: go.error });
    let cost: number | null = 0;
    try {
      const client = new Anthropic({ maxRetries: 1, timeout: 140_000 });
      const msg = await client.messages.create({ model: MODEL, max_tokens: 12000, output_config: { effort: "low", format: { type: "json_schema", schema: PACK_SCHEMA } },
        system: PACK_SYSTEM, messages: [{ role: "user", content: about }] } as never) as unknown as Used & { stop_reason: string; content: { type: string; text?: string }[] };
      cost = costOf(msg);
      if (msg.stop_reason !== "end_turn") return json({ ok: false, error: "The week didn't come through in full. Try again." });
      const pack = JSON.parse(msg.content.filter((c) => c.type === "text").map((c) => c.text).join("")) as Record<string, unknown>;
      const blocks = ((pack.blocks as { start: number; end: number }[]) ?? []).sort((a, z) => a.start - z.start);
      if (!blocks.length) return json({ ok: false, error: "The week didn't come through in full. Try again." });
      pack.blocks = blocks;
      const { error } = await db.from("hub_items").update({ fields: { ...f, pack, pack_at: new Date().toISOString() } }).eq("id", it.id);
      if (error) throw error;
      return json({ ok: true, pack });
    } catch (e) {
      if (!(e instanceof Anthropic.APIError)) cost = null;
      if (e instanceof Anthropic.RateLimitError) return json({ ok: false, error: "Claude is busy. Try again in a minute." });
      return json({ ok: false, error: "The week didn't come through in full. Try again." });
    } finally { await db.rpc("ai_end", { p_id: go.id, p_cost: cost }); }
  }

  if (b.act === "add") {
    const { data: bd } = await db.from("curriculum_builds").select("*").eq("id", txt(b.build_id, 60)).eq("school_id", school).maybeSingle();
    if (!bd || !bd.plan) return json({ ok: false, error: "That draft isn't there any more." });
    if (bd.status === "added") return json({ ok: false, error: "This one is already in your lesson plans." });
    const built = await builtPrograms();
    if (!built.has(String(bd.program).toLowerCase()) && built.size >= await allowed())
      return json({ ok: false, error: "Your plan is used up. Add another program first.", more: true });
    // Replacing: the program's earlier builder weeks go; anything the school wrote itself stays.
    if (b.replace === true) await db.from("hub_items").delete().eq("school_id", school).eq("kind", "lesson").eq("section", bd.program).eq("fields->>builder", "1");
    const rows = (bd.plan.weeks as Record<string, string | number>[]).map((w) => ({
      school_id: school, kind: "lesson", section: bd.program, title: `Week ${w.week}: ${w.title}`.slice(0, 200), sort: Number(w.week), published: true,
      body: w.matchat ? `Mat chat${w.theme ? ` (${w.theme})` : ""}: ${w.matchat}` : "",
      fields: { week: String(w.week), starts: String(w.starts ?? ""), focus: w.focus, warmup: w.warmup, drills: w.drills, game: w.game, builder: "1", build: bd.id },
    }));
    const { error } = await db.from("hub_items").insert(rows);
    if (error) return json({ ok: false, error: "They couldn't be added. Try again." });
    await db.from("curriculum_builds").update({ status: "added", added_at: new Date().toISOString() }).eq("id", bd.id);
    return json({ ok: true, added: rows.length });
  }
  return json({ ok: false, error: "Unknown request." }, 400);
});
