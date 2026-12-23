// The spending limits. Claude, GHL and Stripe are pretend, so this costs nothing.
import { id, db, as, fn, mock, ok, done, me, hooked } from './lib.mjs';
const A = `'${id(100)}'`, B = `'${id(200)}'`, ip = n => ({ 'cf-connecting-ip': '8.8.8.' + n }), clear = () => db('delete from ai_jobs; delete from practice_calls; delete from mh_tries; delete from mh_days');
const ai = async (f, q = '') => JSON.parse(await mock(f, '/_ai' + q)), sc = db("insert into practice_scenarios(title,situation,parent,opener,published) values ('T','S','P','Hi',true) returning id");
const start = (n = 4, h = {}) => fn('practice', { act: 'start', scenario_id: sc }, { ...me(n), ...ip(1), ...h }), say = (n, call, text = 'Hello', h = {}) => fn('practice', { act: 'say', id: call, text }, { ...me(n), ...ip(1), ...h });

// other sites, no sign-in
const n0 = (await ai('practice')).n;
ok('AI needs a sign-in, whatever site asks', (await fn('practice', { act: 'start', scenario_id: sc }, { origin: 'https://evil.example' })).s === 401 && (await fn('ai', { act: 'call_summary', call_id: id(1) }, { origin: 'https://evil.example' })).s === 403);
ok('and nothing reached Claude', (await ai('practice')).n === n0);

// a normal call works, and its cost is written down
let c = (await start()).call; let r = await say(4, c.id);
ok('a practice call works', r.ok && r.parent, r);
ok('its real cost is written down', db("select cost from ai_jobs where kind='reply'") === '0.0100', db('select cost from ai_jobs'));
await say(4, c.id, 'x'.repeat(50000)); ok('a huge message is cut to 800 characters', db(`select max(length(t->>'t')) from practice_calls, jsonb_array_elements(turns) t`) === '800');
ok('answers are capped: 1,500 for a reply', (await ai('practice')).last.max === 1500);
r = await fn('practice', { act: 'end', id: c.id }, { ...me(4), ...ip(1) }); ok('6,000 for a score, and scoring works', r.call?.score === 80 && (await ai('practice')).last.max === 6000, r);

// 100 at once
clear(); c = (await start()).call; await ai('practice', '?wait=400&most=0'); const many = await Promise.all(Array.from({ length: 20 }, () => say(4, c.id)));
ok('20 at once from one person: one runs', many.filter(x => x.ok).length === 1 && (await ai('practice')).most === 1, many.filter(x => x.ok).length);
ok('the others are told why', /still on your last one/.test(many.find(x => !x.ok).error));
await ai('practice', '?wait=30'); ok('and the next one works', (await say(4, c.id)).ok);
db(`insert into ai_jobs(person_id,kind,hold) select '${id(7)}','reply',0 from generate_series(1,10)`); r = await say(4, c.id); ok('10 at once for the whole app', !r.ok && /busy/.test(r.error)); db(`update ai_jobs set started_at=now()-interval '4 minutes' where person_id='${id(7)}'`);
ok('one that never came back lets go after 3 minutes', (await say(4, c.id)).ok);

// in a loop all night
clear(); c = (await start()).call; let went = 0; for (let i = 0; i < 28; i++) if ((await say(4, c.id, 'Hi', ip(10 + i))).ok) went++;
ok('25 replies in one call', went === 25, went);
clear(); await Promise.all(Array.from({ length: 15 }, () => start())); ok('10 practice calls a day, even 15 at once', db('select count(*) from practice_calls') === '10', db('select count(*) from practice_calls'));
r = await start(); ok('with when to come back', /tomorrow/.test(r.error), r);
clear(); c = (await start()).call; let refused = 0; for (let i = 0; i < 63; i++) { db(`update practice_calls set turns='[]'`); const x = await say(4, c.id, 'Hi', ip(2)); if (/hour/.test(x.error || '')) refused++; }
ok('60 AI requests an hour from one connection', refused === 3, refused);

// money
const spent = (n, who, school, amount) => { clear(); db(`insert into ai_jobs(person_id,school_id,kind,hold,cost,ended_at) values ('${id(who)}',${school},'reply',0,${amount},now())`); };
const over = async (name, who, school, amount, rx) => { spent(0, who, school, amount); c = (await start()).call; const b = (await ai('practice')).n, x = await say(4, c.id); ok(name, !x.ok && rx.test(x.error) && (await ai('practice')).n === b, x); };
await over('US$2 a day for one person', 4, 'null', 1.95, /You.ve reached today/); await over('US$6 a day for one school', 6, A, 5.95, /school has reached/); await over('US$20 a day for the whole app', 7, B, 19.95, /MAM Hub has reached/);
spent(0, 4, 'null', 1.5); c = (await start()).call; ok('under the limit it works', (await say(4, c.id)).ok);
db("update ai_jobs set cost=1.95, started_at=now()-interval '26 hours'"); ok('yesterday doesn\'t count', (await say(4, c.id)).ok);
clear(); await ai('practice', '?fail=1'); c = (await start()).call; await say(4, c.id); ok('a refused request costs nothing and lets go', db('select cost, ended_at is not null from ai_jobs') === '0.0000|t', db('select cost, ended_at is not null from ai_jobs')); await ai('practice', '?fail=0');

// free trial
clear(); db(`delete from subscriptions; update schools set plan='trial' where id=${B}`); for (let i = 0; i < 6; i++) r = await start(5);
ok('a free trial school gets 5 practice calls in total', db('select count(*) from practice_calls') === '5' && /free trial/.test(r.error), r);
db(`insert into subscriptions(provider,subscription_ref,school_id,status) values ('manual','m1',${B},'active')`); ok('a paying school carries on', (await start(5)).ok); db(`update schools set plan='program' where id=${B}`);

// summaries
clear(); const calls = Array.from({ length: 8 }, () => db(`insert into calls(school_id,notes) values (${A},'notes') returning id`)), sum = i => fn('ai', { act: 'call_summary', call_id: calls[i] }, { ...me(2), ...ip(3) });
for (let i = 0; i < 6; i++) r = await sum(0); ok('5 summaries for one call', /5 times/.test(r.error) && db("select count(*) from ai_jobs where kind='summary'") === '5', r);
await ai('ai', '?out=10'); for (let i = 1; i < 6; i++) for (let j = 0; j < 5; j++) r = await sum(i); ok('30 summaries a day', r.ok && /30 summaries/.test((await sum(7)).error), r);
ok('and the notes come from the private table', (await ai('ai')).last.size > 100);
ok('coaching notes stop at 20,000 characters', String(as(2, `update calls set notes=repeat('x',20001)`)).includes('20,000') && !String(as(2, `update calls set notes=repeat('x',20000)`)).includes('ERROR'));
ok('practice boxes stop at 2,000 characters', String(as(4, `insert into practice_scenarios(school_id,title,situation,parent,opener) values (${A},'t','s',repeat('x',2001),'o')`)).includes('2,000'));

// new schools
clear(); const up = (email, i) => fn('signup', { name: 'N', email, school: 'Trial ' + email }, { 'cf-connecting-ip': '6.6.6.' + i }); for (let i = 0; i < 4; i++) r = await up(`s${i}@test.local`, 1);
ok('3 sign-ups a day from one connection', r.s === 429 && /tomorrow/.test(r.error), r); ok('someone else can still sign up', (await up('s9@test.local', 2)).ok);
const join = (n, email) => { const u = db(`insert into auth.users(id,email) values ('${id(n)}','${email}') returning id`); return u.startsWith('ERROR') ? 'refused' : as(n, 'select email from link_me()', true, email); }, schools = () => Number(db("select count(*) from schools where plan='trial'"));
await up('bob.smith@gmail.com', 3); join(30, 'bob.smith@gmail.com'); const s1 = schools(); await up('b.o.b.smith+2@gmail.com', 4); r = join(31, 'b.o.b.smith+2@gmail.com');
ok('one free trial per inbox: Gmail dots and +tags don\'t make a new person', schools() === s1 && r === 'refused', [r, schools(), s1]);
db(`insert into pending_signups(email,norm,name,school) select 'm'||i||'@t.local','m'||i||'@t.local','M','Many' from generate_series(1,45) i`); const s2 = schools(), today = Number(db("select count(*) from pending_signups where school_id is not null")); for (let i = 1; i <= 45; i++) join(1000 + i, `m${i}@t.local`);
ok('40 new schools a day in total', schools() - s2 === 40 - today, schools() - s2);

// staff
db('delete from school_invites');
for (let i = 0; i < 21; i++) r = as(5, `select hub_add_staff(${B},'S','st${i}@test.local','','desk')`, true); ok('20 new staff a day', /20 people/.test(r) && db("select count(*) from people where email like 'st%'") === '20', r);
as(4, `select hub_add_staff(${A},'S','u7@test.local','','desk')`, true); db("update school_invites set status='declined' where email='u7@test.local'"); ok('the same address once a week', /7 days/.test(as(4, `select hub_add_staff(${A},'S','u7@test.local','','desk')`)));
db("update school_invites set created_at=now()-interval '8 days' where email='u7@test.local'"); ok('and again after a week', !/ERROR/.test(as(4, `select hub_add_staff(${A},'S','u7@test.local','','desk')`)));

// logos
const png = (n) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.alloc(n)]).toString('base64'), logo = (n = 50) => fn('logo', { school: id(100), data: png(n) }, me(4));
ok('logos up to 300 KB', (await logo(310000)).s === 413 && (await logo(290000)).ok); for (let i = 0; i < 9; i++) await logo(); r = await logo(); ok('10 logos a day', r.s === 429 && /tomorrow/.test(r.error), r);

// sign-in links
const mail = async (email) => { const b = JSON.stringify({ user: { email }, email_data: { email_action_type: 'magiclink', token_hash: 'x', redirect_to: 'https://hub.martialartsmentors.com/' } }); return fn('email-hook', b, hooked(b)); };
const back = m => db(`update mail_sends set at=at-interval '${m} minutes'`); r = await mail('u4@test.local'); ok('a sign-in link is sent', r.s === 200, r);
r = await mail('U4@test.local'); ok('one a minute', /minute/.test(r.error?.message), r); for (let i = 0; i < 4; i++) { back(2); await mail('u4@test.local'); } back(2); r = await mail('u4@test.local'); ok('five an hour', /hour/.test(r.error?.message), r);
db("insert into mail_sends(email) select 'x'||i from generate_series(1,200) i"); r = await mail('u5@test.local'); ok('200 a day in total', /tomorrow/.test(r.error?.message), r);
ok('only as many emails went out as allowed', JSON.parse(await mock('email-hook', '/_log')).mail === 5, JSON.parse(await mock('email-hook', '/_log')).mail);
ok('links only go to people in the hub', db("insert into auth.users(email) values ('nobody@else.com')").startsWith('ERROR'));

// off switches
clear(); ok('only a super admin can use the off switches', as(3, "update off_switches set off=true returning key") === '' && as(4, 'select count(*) from off_switches') === '0');
c = (await start()).call; as(1, "update off_switches set off=true where key='ai'", true); ok('AI off', /switched off/.test((await say(4, c.id)).error) && /switched off/.test((await start()).error) && /switched off/.test((await sum(6)).error));
db("update off_switches set off=(key='practice')"); ok('practice off, summaries still on', /switched off/.test((await say(4, c.id)).error) && (await sum(6)).ok);
db("update off_switches set off=(key='signup')"); ok('sign-up off', (await up('late@test.local', 9)).s === 503); db("update off_switches set off=(key='emails'); delete from mail_sends"); r = await mail('u5@test.local'); ok('sign-in emails off, but the super admin can still get in', /paused/.test(r.error?.message) && (await mail('u1@test.local')).s === 200, r);
done();
