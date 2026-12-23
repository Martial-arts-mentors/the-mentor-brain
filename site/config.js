// Public settings only. The publishable key is safe to ship: every table is locked by RLS.
// Supabase project "Martial Arts mentors". Add ?demo=1 to the address for the demo with sample data.
window.MB_CONFIG = {
  supabaseUrl: 'https://cicdhquuwkxwmkshtkzg.supabase.co',
  supabaseKey: 'sb_publishable_tksMK6WslKc7OJ9rqjwFcQ_ZPU4fgb6'
};
// Cloudflare's bot check on the sign-up form: add the site key here (it's public) once TURNSTILE_SECRET_KEY is set in Supabase.
//   window.MB_CONFIG.turnstileKey = '';

// A one-time key for a form, so sending the same thing twice (a double tap, going back, a slow phone) is one booking.
// The same answers give the same key for 30 minutes in this tab; anything different is a new one.
window.onceKey = function (what, body) {
  var text = JSON.stringify(body), h = 5381, i, id;
  for (i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  id = 'once:' + what + ':' + h + ':' + text.length;
  try { var was = JSON.parse(sessionStorage.getItem(id) || 'null'); if (was && Date.now() - was.at < 18e5) return was.k; } catch (_) { /* no storage: a new key each time */ }
  var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  var x = Array.prototype.map.call(b, function (n) { return ('0' + n.toString(16)).slice(-2); }).join('');
  var k = x.slice(0, 8) + '-' + x.slice(8, 12) + '-' + x.slice(12, 16) + '-' + x.slice(16, 20) + '-' + x.slice(20);
  try { sessionStorage.setItem(id, JSON.stringify({ k: k, at: Date.now() })); } catch (_) { /* fine */ }
  return k;
};
