import { execFileSync } from 'child_process'; import { createHmac } from 'crypto';
const PORT = { member: 5701, camp: 5702, stripe: 5703, billing: 5704, family: 5705, party: 5706, lessons: 5707, grading: 5708, 'billing-hook': 5709, signup: 5710, practice: 5711, ai: 5712, 'email-hook': 5713, logo: 5714, curriculum: 5715, 'money-hook': 5716, push: 5717, 'zoom-hook': 5718 };
export const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const b64 = x => Buffer.from(JSON.stringify(x)).toString('base64url');
export const token = n => { const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ role: 'authenticated', sub: id(n), email: `u${n}@test.local` }); return h + '.' + createHmac('sha256', process.env.SECRET).update(h).digest('base64url'); };
const psql = (sql) => { try { return execFileSync('psql', ['-qtAX', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return 'ERROR: ' + String(e.stderr).trim(); } };
export const db = psql; // as the database itself
// as a signed-in person (u1 super, u2 coach, u3 MAM admin, u4 owner A, u5 owner B, u6 staff at A, u7 stranger); undone unless keep
export const as = (n, sql, keep = false, email = `u${n}@test.local`) => psql(`begin; set local role authenticated; set local request.jwt.claims = '${JSON.stringify({ sub: id(n), email, role: 'authenticated' })}'; ${sql}; ${keep ? 'commit' : 'rollback'};`);
export const fn = async (f, body, headers = {}, q = '') => { const r = await fetch(`http://127.0.0.1:${PORT[f]}/${q}`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + process.env.ANON, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) }; };
export const mock = async (f, path) => (await fetch(`http://127.0.0.1:${PORT[f]}${path}`)).text();
export const me = n => ({ Authorization: 'Bearer ' + token(n) }); // signed in as person n
export const signed = (body, secret, t = Math.floor(Date.now() / 1000)) => ({ 'stripe-signature': `t=${t},v1=${createHmac('sha256', secret).update(t + '.' + body).digest('hex')}` });
export const hooked = (body) => { const t = String(Math.floor(Date.now() / 1000)), m = 'msg_' + Math.random(); return { 'webhook-id': m, 'webhook-timestamp': t, 'webhook-signature': 'v1,' + createHmac('sha256', Buffer.from(process.env.SEND_EMAIL_HOOK_SECRET.replace('v1,whsec_', ''), 'base64')).update(`${m}.${t}.${body}`).digest('base64') }; };
let bad = 0; export const ok = (name, pass, got) => { if (!pass) bad++; console.log((pass ? 'pass  ' : 'FAIL  ') + name + (pass || got === undefined ? '' : '  -> ' + String(typeof got === 'object' ? JSON.stringify(got) : got).slice(0, 220))); };
export const done = () => { console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0); };
