// Push notifications (Web Push) to the people's phones and computers where they turned them on in the hub.
// The signing keys (VAPID) are made the first time they are needed and kept in push_keys, which only the
// service role can read. Nobody has to create or paste a key.
import webpush from "npm:web-push@3.6.7";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

export const admin = (): SupabaseClient =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

let keys: { public_key: string; private_key: string } | null = null;
export async function pushKeys(db: SupabaseClient) {
  if (keys) return keys;
  const { data } = await db.from("push_keys").select("public_key, private_key").eq("id", 1).maybeSingle();
  if (data) return (keys = data);
  const k = webpush.generateVAPIDKeys();
  await db.from("push_keys").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
  const { data: again } = await db.from("push_keys").select("public_key, private_key").eq("id", 1).single(); // whoever wrote first wins
  return (keys = again!);
}

export type Note = { title: string; body: string; url: string; tag?: string; topic: string };

// Sends one notification to each device of these people that has the topic turned on. Dead devices are removed.
export async function notify(db: SupabaseClient, personIds: string[], note: Note): Promise<number> {
  const ids = [...new Set(personIds.filter(Boolean))];
  if (!ids.length) return 0;
  const k = await pushKeys(db);
  webpush.setVapidDetails("mailto:hello@martialartsmentors.com", k.public_key, k.private_key);
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth, topics").in("person_id", ids);
  let sent = 0;
  for (const s of subs ?? []) {
    if (Array.isArray(s.topics) && !s.topics.includes(note.topic)) continue;
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: note.title, body: note.body.slice(0, 180), url: note.url, tag: note.tag || note.topic }), { TTL: 60 * 60 * 24 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
    }
  }
  return sent;
}
