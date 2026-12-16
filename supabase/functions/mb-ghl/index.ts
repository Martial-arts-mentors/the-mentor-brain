// The Mentor Brain: bridge to Martial Arts Mentors' GoHighLevel (LeadConnector) account.
// Phase 0: read-only connection check. Nothing is written to GHL and nothing is sent.
// The token lives only in the Supabase secret GHL_TOKEN; the location ID comes from the secret GHL_LOCATION_ID or settings 'ghl'.
// Callers must be signed-in MAM staff.
import { createClient } from "jsr:@supabase/supabase-js@2";

const BASE = "https://services.leadconnectorhq.com", VERSION = "2021-07-28";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Row = Record<string, unknown>;

async function ghlSearch(token: string, location: string) {
  const r = await fetch(BASE + "/contacts/search", {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + token, Version: VERSION, Accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ locationId: location, page: 1, pageLimit: 1 }),
  });
  const text = await r.text();
  let body: Row | null = null; try { body = JSON.parse(text); } catch { /* not json */ }
  return { code: r.status, body, text: text.slice(0, 200) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: mam } = await user.rpc("is_mam");
  if (!mam) return json({ ok: false, error: "MAM staff only." }, 403);

  const body = (await req.json().catch(() => ({}))) as { act?: string };
  const token = Deno.env.get("GHL_TOKEN") ?? "";
  if (!token) return json({ ok: false, connected: false, error: "No GHL token yet. Add GHL_TOKEN in Supabase: Edge Functions, Secrets." });
  const { data: set } = await user.from("settings").select("value").eq("key", "ghl").maybeSingle();
  const location = String(Deno.env.get("GHL_LOCATION_ID") || (set?.value as Row | null)?.location_id || "");
  if (!location) return json({ ok: false, connected: false, error: "No GHL location ID yet. Add it in Connections, GHL." });

  if (body.act === "check" || !body.act) {
    const r = await ghlSearch(token, location);
    if (r.code !== 200) return json({ ok: false, connected: false, error: `GHL did not accept the token for this location (answer ${r.code}: ${r.text}).` });
    return json({ ok: true, connected: true, contacts: Number(r.body?.total ?? 0) });
  }
  return json({ ok: false, error: "Unknown action." }, 400);
});
