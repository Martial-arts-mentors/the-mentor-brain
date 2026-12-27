// Writing one week's pack, shared by mb-curriculum (an owner presses the button) and mb-curriculum-hook (next month's
// weeks, written ahead each night). Every pack is checked before it is saved: the times add up to the class, groups fit
// the class and stay small, the core block is split by belt, no creed is invented, and no other school's named material
// appears. If a check fails, Claude gets one more go with the problems listed; anything still off is shown to the owner.
import Anthropic from "npm:@anthropic-ai/sdk@1";
import { PACK_SCHEMA, PACK_SYSTEM } from "./pack.ts";

// deno-lint-ignore no-explicit-any
type DB = any;
type Row = Record<string, unknown>;
const MODEL = "claude-sonnet-5-5";
const costOf = (m: { usage: { input_tokens: number; output_tokens: number } }) => (m.usage.input_tokens * 5 + m.usage.output_tokens * 25) / 1e6;

// Names and lines that belong to other schools' programs. A pack that uses one is never saved.
const NOT_OURS = ["wave master", "treasure run", "zone call freeze", "little dragon master", "might for right", "dragon goal", "goal zones", "oh so strong", "knowledge for my mind"];

const firstNum = (s: string) => { const m = String(s || "").match(/\d+/g); return m ? Number(m[m.length - 1]) : 0; };

export function checkPack(p: Row, inp: Record<string, string>): { problems: string[]; banned: string[] } {
  const problems: string[] = [];
  const blocks = ((p.blocks as Row[]) ?? []).slice().sort((a, z) => Number(a.start) - Number(z.start));
  const minutes = Number(p.minutes) || 0, length = firstNum(inp.length);
  if (!blocks.length) problems.push("There are no timed blocks.");
  else {
    if (Number(blocks[0].start) !== 0) problems.push("The first block must start at minute 0.");
    blocks.forEach((b, i) => { if (i && Number(b.start) !== Number(blocks[i - 1].end)) problems.push(`Block "${b.title}" doesn't start when the one before it ends.`); });
    if (Number(blocks[blocks.length - 1].end) !== minutes) problems.push(`The blocks end at minute ${blocks[blocks.length - 1].end}, not at the class length of ${minutes}.`);
    if (!blocks.some((b) => b.kind === "core" && ((b.tiers as Row[]) ?? []).length)) problems.push("The core learning block needs a part for each belt group.");
  }
  if (length && minutes && length !== minutes) problems.push(`The class is ${length} minutes but the plan is ${minutes}.`);
  const most = firstNum(inp.size);
  for (const l of ((p.setup as Row)?.layouts as Row[]) ?? []) {
    const gs = (l.groups as Row[]) ?? [], total = gs.reduce((n, g) => n + (Number(g.spots) || 0), 0);
    if (gs.some((g) => Number(g.spots) > 6)) problems.push(`In "${l.name}", a group has more than 6 children.`);
    if (most && total > most) problems.push(`In "${l.name}", the groups hold ${total} children but the class has at most ${most}.`);
  }
  const text = JSON.stringify(p).toLowerCase();
  const banned = NOT_OURS.filter((t) => text.includes(t));
  if (banned.length) problems.push(`Don't use these names, they belong to another school: ${banned.join(", ")}. Invent your own.`);
  return { problems, banned };
}

export async function writePack(db: DB, o: { school: string; itemId: string; person: string; ip: string; change?: string }): Promise<Row> {
  const { data: row } = await db.from("hub_items").select("*").eq("id", o.itemId).eq("school_id", o.school).eq("kind", "lesson").maybeSingle();
  // What goes to Claude is trimmed: a lesson plan can be edited by hand to any length.
  const cut = (v: unknown, n: number) => String(v ?? "").slice(0, n);
  const it = row && { ...row, section: cut(row.section, 120), title: cut(row.title, 200), body: cut(row.body, 3000) };
  const f = (row?.fields ?? {}) as Row;
  if (!it || f.builder !== "1") return { ok: false, error: "That isn't a Curriculum Builder week." };
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return { ok: false, error: "Claude isn't connected yet. MAM needs to add the key." };
  const { data: bd } = await db.from("curriculum_builds").select("program, inputs").eq("id", String(f.build ?? "")).eq("school_id", o.school).maybeSingle();
  const inp = Object.fromEntries(Object.entries((bd?.inputs ?? {}) as Row).map(([k, v]) => [k, cut(v, k === "brief" ? 12000 : 3000)])) as Record<string, string>;
  const { data: sib } = await db.from("hub_items").select("sort, title, fields").eq("school_id", o.school).eq("kind", "lesson").eq("section", row.section).in("sort", [it.sort - 1, it.sort + 1]);
  const near = (n: number) => { const x = (sib ?? []).find((r: Row) => r.sort === n); return x ? cut(`${x.title}: ${(x.fields as Record<string, string>)?.focus ?? ""}`, 600) : "none"; };
  const { data: setup } = await db.from("school_setup").select("brand_name").eq("school_id", o.school).maybeSingle();
  const about = [`School: ${setup?.brand_name || "the school"}`, `Program: ${it.section}`, `Ages: ${inp.ages || "not given"}`, `Style: ${inp.style || "not given"}`,
    `Belts: ${inp.belts || "not given"}`, `Gradings: ${inp.grading || "not given"}`, `Class length: ${inp.length || "45 minutes"}`, `Students in a class: ${inp.size || "not given"}`,
    `Room: ${inp.room || inp.space || "not given"}`, `Equipment they have: ${inp.gear || inp.space || "not given"}`, `Their creed or motto: ${inp.creed || "none given"}`,
    `Talk with families at the end of class: ${inp.family || "not said"}`,
    inp.brief ? `The owner's brief (from what they said, their documents and photos; follow it closely):\n${inp.brief}` : `What they teach now:\n${inp.now || "not given"}`,
    `Last week: ${near(it.sort - 1)}`, `Next week: ${near(it.sort + 1)}`,
    `THIS WEEK: ${it.title} (week starting ${cut(f.starts, 10) || "not set"}). Focus: ${cut(f.focus, 1000)}. Warm-up idea: ${cut(f.warmup, 1000)}. Drills: ${cut(f.drills, 2000)}. Game idea: ${cut(f.game, 1000)}.\n${it.body || ""}`].join("\n");
  const ask = o.change && f.pack
    ? `${about}\n\nThis week's pack as it is now:\n${JSON.stringify(f.pack).slice(0, 30000)}\n\nThe owner asked for this change. Make it, keep everything else that still works, and return the whole pack:\n${String(o.change).slice(0, 2000)}`
    : about;

  const { data: go, error: ge } = await db.rpc("ai_start", { p_person: o.person, p_school: o.school, p_kind: "pack", p_ref: it.id, p_hold: 0.8, p_ip: o.ip });
  if (ge || !go) return { ok: false, error: "Something went wrong on our side. Try again in a minute." };
  if (!go.ok) return { ok: false, limit: true, error: go.error };
  let cost: number | null = 0;
  const client = new Anthropic({ maxRetries: 1, timeout: 140_000 });
  const once = async (content: string) => {
    const msg = await client.messages.create({ model: MODEL, max_tokens: 12000, output_config: { effort: "low", format: { type: "json_schema", schema: PACK_SCHEMA } },
      system: PACK_SYSTEM, messages: [{ role: "user", content }] } as never) as unknown as { usage: { input_tokens: number; output_tokens: number }; stop_reason: string; content: { type: string; text?: string }[] };
    cost = (cost ?? 0) + costOf(msg);
    if (msg.stop_reason !== "end_turn") return null;
    return JSON.parse(msg.content.filter((c) => c.type === "text").map((c) => c.text).join("")) as Row;
  };
  try {
    let pack = await once(ask);
    if (!pack) return { ok: false, error: "The week didn't come through in full. Try again." };
    let c = checkPack(pack, inp);
    if (c.problems.length) {
      const again = await once(`${ask}\n\nYour last version had these problems. Fix every one and return the whole pack:\n- ${c.problems.join("\n- ")}\n\nYour last version:\n${JSON.stringify(pack).slice(0, 30000)}`);
      if (again) { pack = again; c = checkPack(pack, inp); }
    }
    if (c.banned.length) return { ok: false, error: "The week used names from another school's program, so it wasn't saved. Try again." };
    pack.blocks = ((pack.blocks as Row[]) ?? []).sort((a, z) => Number(a.start) - Number(z.start));
    if (!inp.creed && pack.family) (pack.family as Row).creed = ""; // never a creed the school didn't give
    pack.checks = c.problems;
    const { error } = await db.from("hub_items").update({ fields: { ...f, pack, pack_at: new Date().toISOString() } }).eq("id", it.id);
    if (error) throw error;
    return { ok: true, pack };
  } catch (e) {
    if (!(e instanceof Anthropic.APIError)) cost = null;
    if (e instanceof Anthropic.RateLimitError) return { ok: false, error: "Claude is busy. Try again in a minute." };
    return { ok: false, error: "The week didn't come through in full. Try again." };
  } finally { await db.rpc("ai_end", { p_id: go.id, p_cost: cost }); }
}
