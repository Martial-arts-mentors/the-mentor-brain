// Zoom webhook: when a 1:1 call's transcript is ready, Zoom sends it here, and the hub drafts the recap by itself.
//  1. Zoom checks the address once (endpoint.url_validation); every later message is signed with the app's secret token.
//  2. On recording.transcript_completed: download the transcript with the token Zoom sends alongside it,
//     find the school (its 1:1 meeting ID, set on the school in MAM Hub, or the school's name in the meeting topic),
//     attach it to that day's call (or open one), and have Claude draft the recap.
//  3. The coach gets a notification to check it. Nothing reaches the school until a coach approves it in the hub.
// A recording that matches no school is kept for MAM to match by hand (Connections). Meetings that aren't 1:1s
// (Business Mastery, Sales Lab) match no school and are ignored after that.
// Secret: ZOOM_WEBHOOK_SECRET, the "Secret Token" from the Zoom app's Event Subscriptions page (Mark adds it in Supabase).
import { admin, notify } from "../_shared/push.ts";
import { draftRecap, vttToText } from "../_shared/recap.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

async function hmac(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const same = (a: string, b: string) => a.length === b.length && [...a].reduce((n, c, i) => n | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
const fromZoom = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && /(^|\.)zoom\.us$/.test(x.hostname); } catch { return false; } };
const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");

type Row = Record<string, any>;

async function handle(body: Row) {
  const db = admin(), o: Row = body.payload?.object ?? {};
  const uuid = String(o.uuid ?? ""), meeting = digits(o.id);
  const { data: seen } = await db.from("call_recordings").select("id, status").eq("zoom_uuid", uuid).maybeSingle();
  if (seen && ["matched", "drafted"].includes(seen.status)) return;

  // The transcript
  const file = (o.recording_files ?? []).find((f: Row) => f.file_type === "TRANSCRIPT" || f.recording_type === "audio_transcript");
  let transcript = "", error = "";
  if (!file?.download_url) error = "Zoom sent no transcript file.";
  else if (!fromZoom(String(file.download_url))) error = "The transcript's address isn't Zoom's, so it wasn't opened.";
  else if (!body.download_token) error = "Zoom sent no download token. In the Zoom app, turn on “Include a download token” for recording events.";
  else {
    const r = await fetch(file.download_url, { headers: { Authorization: `Bearer ${body.download_token}` }, redirect: "follow" });
    if (r.ok) transcript = vttToText((await r.text()).slice(0, 2_000_000)); else error = `Zoom refused the transcript download (${r.status}).`;
  }

  // The school: its 1:1 meeting ID first, then its name in the meeting's topic (only if exactly one school fits,
  // and never a free trial: anyone can sign one up under any name)
  const { data: schools } = await db.from("schools").select("id, name, plan, coach_id, bm_week, zoom_meeting_id, status").neq("status", "ended");
  let school = (schools ?? []).find((s) => s.zoom_meeting_id && digits(s.zoom_meeting_id) === meeting);
  if (!school) {
    const topic = String(o.topic ?? "").toLowerCase();
    const hits = (schools ?? []).filter((s) => s.plan !== "trial" && String(s.name ?? "").trim().length >= 4 && topic.includes(String(s.name).toLowerCase()));
    if (hits.length === 1) school = hits[0];
  }
  const started = o.start_time ? new Date(o.start_time) : new Date();
  const day = started.toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
  const base = { zoom_meeting_id: meeting, zoom_uuid: uuid || null, topic: o.topic ?? null, host_email: o.host_email ?? null,
    started_at: started.toISOString(), minutes: o.duration ?? null, transcript: transcript || null };
  const { data: staff } = await db.from("people").select("id, email").not("mam_role", "is", null).eq("active", true);

  if (!school || !transcript) {
    const status = !transcript ? "failed" : "unmatched";
    const row = { ...base, status, error: error || (status === "unmatched" ? "No school has this meeting ID, and no school's name is in the topic." : null) };
    if (seen) await db.from("call_recordings").update(row).eq("id", seen.id); else await db.from("call_recordings").insert(row);
    await notify(db, (staff ?? []).map((x) => x.id), { topic: "recaps", title: status === "unmatched" ? "A Zoom recording needs a school" : "A Zoom transcript couldn't be read",
      body: String(o.topic ?? "Zoom meeting"), url: "#connections", tag: "z-" + uuid });
    return;
  }

  // That day's open call with the school, or a new one
  const host = (staff ?? []).find((x) => String(x.email).toLowerCase() === String(o.host_email ?? "").toLowerCase());
  const coach = host?.id ?? school.coach_id ?? null;
  let { data: call } = await db.from("calls").select("id, coach_id").eq("school_id", school.id).eq("call_date", day).eq("status", "open").limit(1).maybeSingle();
  if (!call) {
    const { data } = await db.from("calls").insert({ school_id: school.id, coach_id: coach, call_date: day, status: "open", notes: "", source: "zoom",
      minutes: o.duration ?? null, bm_week_before: school.bm_week ?? null, bm_week_after: school.bm_week ?? null, created_by: coach }).select("id, coach_id").single();
    call = data;
  }
  const row = { ...base, school_id: school.id, call_id: call!.id, status: "matched", error: null };
  let recId = seen?.id;
  if (recId) await db.from("call_recordings").update(row).eq("id", recId);
  else recId = (await db.from("call_recordings").insert(row).select("id").single()).data?.id;

  const who = (call!.coach_id ?? coach ?? (staff ?? [])[0]?.id) as string;
  const r = await draftRecap(db, call!.id, { person: who, ip: "zoom" });
  await db.from("call_recordings").update(r.ok ? { status: "drafted" } : { status: "failed", error: r.error }).eq("id", recId);
  await notify(db, [call!.coach_id ?? coach].filter(Boolean) as string[], r.ok
    ? { topic: "recaps", title: `Recap ready to check: ${school.name}`, body: String((r.recap as Row).one_sentence ?? "Read it, edit it, then share it with the school."), url: "#recap/" + call!.id, tag: "r-" + call!.id }
    : { topic: "recaps", title: `Recap not written: ${school.name}`, body: r.error, url: "#call/" + call!.id, tag: "r-" + call!.id });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: true });
  const secret = Deno.env.get("ZOOM_WEBHOOK_SECRET");
  if (!secret) return json({ ok: false, error: "ZOOM_WEBHOOK_SECRET not set" }, 503);
  const raw = await req.text();
  let body: Row; try { body = JSON.parse(raw); } catch { return json({ ok: false }, 400); }

  if (body.event === "endpoint.url_validation") {
    // Zoom's token is a short random word. Signing anything longer would let a stranger have a made-up message signed.
    const plainToken = String(body.payload?.plainToken ?? "");
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(plainToken)) return json({ ok: false }, 400);
    return json({ plainToken, encryptedToken: await hmac(secret, plainToken) });
  }
  const ts = req.headers.get("x-zm-request-timestamp") ?? "", sig = req.headers.get("x-zm-signature") ?? "";
  if (!ts || Math.abs(Date.now() / 1000 - Number(ts)) > 300 || !same(sig, "v0=" + (await hmac(secret, `v0:${ts}:${raw}`)))) return json({ ok: false }, 401);

  if (body.event === "recording.transcript_completed") EdgeRuntime.waitUntil(handle(body).catch((e) => console.error("zoom hook", e)));
  return json({ ok: true }); // Zoom wants an answer within 3 seconds; the recap is written after
});
