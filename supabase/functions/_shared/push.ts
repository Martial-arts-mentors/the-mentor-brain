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

// The browsers' own notification services (the database refuses any other address too, 0047).
const SERVICES = /^https:\/\/(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)\//;

export type Note = { title: string; body: string; url: string; tag?: string; topic: string };

// Sends one notification to each device of these people that has the topic turned on. Dead devices are removed.
export async function notify(db: SupabaseClient, personIds: string[], note: Note): Promise<number> {
  const ids = [...new Set(personIds.filter(Boolean))];
  if (!ids.length) return 0;
  const k = await pushKeys(db);
  webpush.setVapidDetails("mailto:hello@martialartsmentors.com", k.public_key, k.private_key);
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth, topics").in("person_id", ids);
  let sent = 0;
  const one = async (s: { id: string; endpoint: string; p256dh: string; auth: string }) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: note.title, body: note.body.slice(0, 180), url: note.url, tag: note.tag || note.topic }), { TTL: 60 * 60 * 24, timeout: 5000 }),
        new Promise((_, no) => { timer = setTimeout(() => no(new Error("too slow")), 5000); }),
      ]);
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
    } finally { clearTimeout(timer); }
  };
  // Together, 50 at a time, each with 5 seconds: one slow device never holds up the others.
  const list = (subs ?? []).filter((s) => SERVICES.test(s.endpoint) && (!Array.isArray(s.topics) || s.topics.includes(note.topic)));
  for (let i = 0; i < list.length; i += 50) await Promise.all(list.slice(i, i + 50).map(one));
  return sent;
}
