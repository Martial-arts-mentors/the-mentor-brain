// MAM Hub: a school's logo. Called from the app (signed in; someone with the Manage permission at that school).
// POST {school, data}   data: the picture as base64 -> {ok, url}
// Looks at the first bytes to see what the file really is (PNG, JPG or WebP), up to 300 KB, 10 a day per school, and stores it
// in the school's own folder with a year's caching (each new logo gets a new address).
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX = 300 * 1024;
const starts = (f: Uint8Array, at: number, ...b: number[]) => b.every((x, i) => f[at + i] === x);
const kindOf = (f: Uint8Array) => starts(f, 0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? ["png", "image/png"] : starts(f, 0, 0xff, 0xd8, 0xff) ? ["jpg", "image/jpeg"]
  : starts(f, 0, 0x52, 0x49, 0x46, 0x46) && starts(f, 8, 0x57, 0x45, 0x42, 0x50) ? ["webp", "image/webp"] : null;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (Number(req.headers.get("content-length") ?? 0) > MAX * 1.5) return json({ ok: false, error: "That picture is too big. The most is 300 KB." }, 413);
  const url = Deno.env.get("SUPABASE_URL")!, user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>, sid = String(b.school ?? "").toLowerCase();
  if (!UUID.test(sid)) return json({ ok: false, error: "No school." }, 400);
  const { data: lead } = await user.rpc("hub_lead", { p_school: sid });
  if (lead !== true) return json({ ok: false, error: "Only someone who manages the school can change its logo." }, 403);
  const text = String(b.data ?? "");
  if (text.length > MAX * 1.4) return json({ ok: false, error: "That picture is too big. The most is 300 KB." }, 413);
  let file: Uint8Array;
  try { file = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)); } catch { return json({ ok: false, error: "That picture couldn't be read." }, 400); }
  if (file.length > MAX) return json({ ok: false, error: "That picture is too big. The most is 300 KB." }, 413);
  const kind = kindOf(file);
  if (!kind) return json({ ok: false, error: "Use a PNG, JPG or WebP picture." }, 400);
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if ((await db.rpc("take_day", { p_what: "logo", p_who: sid, p_limit: 10 })).data !== true) return json({ ok: false, error: "That's 10 logos today, the most for one day. Try again tomorrow." }, 429);
  const path = `${sid}/logo-${Date.now()}.${kind[0]}`;
  const { error } = await db.storage.from("logos").upload(path, file, { contentType: kind[1], cacheControl: "31536000" });
  if (error) { console.error(error.message); return json({ ok: false, error: "Couldn't save the logo. Please try again." }, 500); }
  return json({ ok: true, url: db.storage.from("logos").getPublicUrl(path).data.publicUrl });
});
