// Cloudflare Pages Function: each school's own web address.
//   /<slug>/member                  the Member Hub app (member.html)
//   /<slug>/member.webmanifest      that school's app name, colour and icon, so it installs as their own app
//   /<slug>/join                    the open joining form (family.html)
//   /<slug>/enrol|hold|cancel/<t>   the links staff send (family.html)
//   /<slug>/party, /<slug>/party/<t> birthday party booking, and each family's own booking (party.html)
//   /<slug>/camp, /<slug>/camp/<t>   holiday camp booking, and each family's own booking (camp.html)
//   /<slug>/lessons, /<slug>/lessons/<t> private lesson booking, and each family's own booking (lessons.html)
//   /<slug>/grading/<t>               each family's own grading page (grading.html)
// Anything else (the staff hub, images, scripts) is served as normal. The pages read the slug from the address;
// the mb-member and mb-family edge functions check the school and keep every family to their own school.
const PAGES = { member: '/member', join: '/family', enrol: '/family', hold: '/family', cancel: '/family', party: '/party', camp: '/camp', lessons: '/lessons', grading: '/grading' };
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

// The same as site/_headers, which Cloudflare doesn't add to pages that come through here.
const SAFE = { 'Content-Security-Policy': "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self'; connect-src 'self' https://cicdhquuwkxwmkshtkzg.supabase.co; frame-src https:; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Strict-Transport-Security': 'max-age=31536000' };

export async function onRequest(c) {
  const res = await serve(c), out = new Response(res.body, res);
  for (const k in SAFE) out.headers.set(k, SAFE[k]);
  return out;
}
async function serve({ request, params, env, next }) {
  const slug = String(params.slug || ''), rest = [].concat(params.rest || []).filter(Boolean);
  if (!SLUG.test(slug) || !rest.length || rest.length > 2 || request.method !== 'GET' && request.method !== 'HEAD') return next();
  const [page, token] = rest;
  if (page === 'member.webmanifest' && !token) return manifest(slug, env, request);
  if (!PAGES[page]) return next();
  if (token ? !(['enrol', 'hold', 'cancel', 'party', 'camp', 'lessons', 'grading'].includes(page) && TOKEN.test(token)) : ['enrol', 'hold', 'cancel', 'grading'].includes(page)) return next();
  const res = await env.ASSETS.fetch(new URL(PAGES[page], request.url));
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'no-cache');
  if (page !== 'member') out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return out;
}

// The school's name and colour come from the public mb-member function (the same the sign-in screen shows).
async function manifest(slug, env, request) {
  let brand = null;
  try {
    const conf = await (await env.ASSETS.fetch(new URL('/config.js', request.url))).text();
    const url = (conf.match(/supabaseUrl:\s*'([^']+)'/) || [])[1], key = (conf.match(/supabaseKey:\s*'([^']+)'/) || [])[1];
    const r = await fetch(url + '/functions/v1/mb-member', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key }, body: JSON.stringify({ act: 'brand', slug }) });
    const j = await r.json(); if (j && j.ok) brand = j.brand;
  } catch (_) { /* fall back to the plain app */ }
  const name = (brand && brand.name) || 'Member Hub', colour = brand && /^#[0-9a-f]{6}$/i.test(brand.colour || '') ? brand.colour : '#1f2937';
  const icons = brand && /^https:\/\//.test(brand.logo || '') ? [{ src: brand.logo, sizes: 'any', purpose: 'any' }] : [];
  icons.push({ src: '/img/member-192.png', sizes: '192x192', type: 'image/png' }, { src: '/img/member-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' });
  const body = { id: '/' + slug + '/member', name, short_name: name.length > 14 ? name.split(' ')[0] : name, description: name + ': your app for classes, belts and Dojo Quest.',
    start_url: '/' + slug + '/member', scope: '/' + slug + '/', display: 'standalone', background_color: colour, theme_color: colour, icons };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=600' } });
}
