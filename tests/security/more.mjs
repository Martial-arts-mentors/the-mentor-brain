// S5 to S18 of the security review: each one fails before the fix and passes after. Made-up people, a pretend Stripe.
import { id, db, as, fn, mock, ok, done, me, signed } from './lib.mjs';
const A = `'${id(100)}'`, B = `'${id(200)}'`, bad = r => String(r).startsWith('ERROR'), uuid = () => crypto.randomUUID();
const add = (n, school, email, role = 'instructor', keep = true) => as(n, `select hub_add_staff(${school},'Typed name','${email}','','${role}')`, keep);
const perms = (n, list) => db(`update school_people set perms='{${list}}', role=perm_base('{${list}}') where person_id='${id(n)}' and school_id=${A}`);

// S5: adding someone who already has an account shares nothing until they say yes
db(`insert into practice_calls(person_id,title,school_id) values ('${id(6)}','Private call',${A})`);
add(5, B, 'u6@test.local');
ok('S5 a school can\'t read an existing person by typing their email', !/LimitedA|0400000006/.test(as(5, `select name,mobile from people where id='${id(6)}'`)), as(5, `select name,mobile from people where id='${id(6)}'`));
ok('S5 or their practice calls', as(5, `select count(*) from practice_calls where person_id='${id(6)}'`) === '0');
ok('S5 they get asked', as(6, 'select count(*) from my_invites()') === '1');
ok('S5 nobody else can answer for them', bad(as(7, `select hub_answer_invite((select id from school_invites limit 1),true)`)) && bad(as(7, `select hub_answer_invite('${db("select id from school_invites where status='pending' limit 1")}',true)`)));
as(6, `select hub_answer_invite('${db("select id from school_invites where status='pending' limit 1")}',true)`, true);
ok('S5 saying yes puts them on the team', db(`select role from school_people where school_id=${B} and person_id='${id(6)}'`) === 'instructor');
ok('S5 calls made at another school stay there', as(5, `select count(*) from practice_calls where person_id='${id(6)}'`) === '0');
ok('S5 a brand new person is still added at once', /^[0-9a-f-]{36}$/.test(add(5, B, 'new1@test.local')));
ok('S5 the list of invitations can\'t be read directly', bad(as(5, 'select * from school_invites')));
db(`delete from school_people where school_id=${B} and person_id='${id(6)}'`);

// S6: the ticks are enforced by the database
db(`insert into fd_holds(id,school_id,family_id,student_ids,reason,start_on,back_on,within_terms,status) values ('${id(600)}',${A},'${id(300)}','{${id(400)}}','Going away',current_date,current_date+90,false,'pending')`);
db(`insert into ih_staff(school_id,person_id,wwcc_number) values (${A},'${id(4)}','WWC1')`);
db(`update schools set connection='native' where id=${A}`);
perms(6, 'birthday_party');
ok('S6 parties only: no medical notes', as(6, 'select medical from os_students') === '');
ok('S6 parties only: can\'t change a student', as(6, `update os_students set medical='none' where id='${id(400)}' returning id`) === '');
ok('S6 parties only: can\'t see families or approve a hold', as(6, 'select count(*) from fd_families') === '0' && as(6, `update fd_holds set status='approved' where id='${id(600)}' returning id`) === '');
ok('S6 parties only: can still add a guest as an enquiry', !bad(as(6, `select party_lead(${A},'Guest','P','0400','')`)));
perms(6, 'admin_hub');
ok('S6 front desk can\'t approve a hold', bad(as(6, `update fd_holds set status='approved' where id='${id(600)}' returning id`)));
ok('S6 or log one outside the terms as approved', bad(as(6, `insert into fd_holds(school_id,family_id,student_ids,reason,start_on,back_on,within_terms,status) values (${A},'${id(300)}','{${id(400)}}','Going away',current_date,current_date+90,true,'approved')`)));
ok('S6 front desk can still log one inside the terms', !bad(as(6, `insert into fd_holds(school_id,family_id,student_ids,reason,start_on,back_on,within_terms,status) values (${A},'${id(300)}','{${id(400)}}','Sick or injured',current_date,current_date+28,true,'approved') returning id`)));
const cancel = (last, st = 'to_sign', early = false) => `insert into fd_cancels(school_id,family_id,student_ids,reason,outcome,notice_on,last_class_on,early_stop,status) values (${A},'${id(300)}','{${id(400)}}','Moving','cancelling',current_date,${last},${early},'${st}') returning early_stop`;
ok('S6 an early stop is always marked as one', as(6, cancel('current_date+3')) === 't');
ok('S6 a normal cancellation still works', as(6, cancel('current_date+30')) === 'f');
ok('S6 front desk can\'t approve an early stop', bad(as(6, cancel('current_date+3', 'approved_early', true))));
db(`update hub_config set cfg=cfg||'{"memberships":[{"name":"Gold","weekly":45,"startup":99}]}' where school_id=${A}`);
const enrol = (w, st = 99) => `insert into fd_enrolments(school_id,family_id,plan) values (${A},'${id(300)}','{"students":[{"name":"Kid","membership":"Gold","weekly":${w}}],"startup":${st}}') returning id`;
ok('S6 front desk can\'t change the price', bad(as(6, enrol(1))) && bad(as(6, enrol(45, 0))));
ok('S6 the normal price still works', !bad(as(6, enrol(45))));
perms(6, 'admin_hub,fees'); ok('S6 with the Fees tick the price can change', !bad(as(6, enrol(1))));
perms(6, 'admin_hub,approve'); ok('S6 with the Approve tick a hold can be approved', as(6, `update fd_holds set status='approved' where id='${id(600)}' returning status`) === 'approved');
perms(6, 'manage,instructor_hub');
ok('S6 without the Records tick, no staff records', as(6, 'select count(*) from ih_staff') === '0' && as(6, `select count(*) from practice_calls where person_id<>'${id(6)}'`) === '0');
perms(6, 'grading');
ok('S6 grading only: names yes, medical no', as(6, 'select medical from os_students') === '' && /Kid A/.test(as(6, `select name from staff_kids(${A})`)));
db(`insert into gr_events(id,school_id,name,on_date,start_time) values ('${id(700)}',${A},'G',current_date,'10:00')`);
db(`insert into gr_entries(id,school_id,event_id,student_id,student_name,to_belt) values ('${id(701)}',${A},'${id(700)}','${id(400)}','Kid A','Yellow')`);
ok('S6 grading: no new belt before a pass', bad(as(6, `select grade_up('${id(701)}')`)));
db(`update gr_entries set result='pass' where id='${id(701)}'`); as(6, `select grade_up('${id(701)}')`, true);
ok('S6 grading: a pass moves the belt', db(`select rank from os_students where id='${id(400)}'`) === 'Yellow');
ok('S6 the owner still sees and does everything', as(4, 'select medical from os_students') === 'Asthma' && as(4, 'select count(*) from ih_staff') === '1' && !bad(as(4, enrol(1))));
db(`update school_people set perms=null, role='instructor' where person_id='${id(6)}'`);
ok('S6 ordinary instructors still have the roll and students', as(6, 'select count(*) from os_students') === '1' && as(6, 'select count(*) from ih_staff') === '0');

db(`insert into fd_trials(school_id,family_id,student_id,at,class_label) values (${A},'${id(300)}','${id(400)}',now(),'Kids')`);
ok('S6 instructors still see who\'s trialling today: first name and class only', as(6, `select student_name,class_label from staff_trials(${A})`) === 'Kid|Kids' && as(5, `select count(*) from staff_trials(${A})`) === '0' && as(6, 'select count(*) from fd_trials') === '0');

// S7: nobody gives more than they have
perms(6, 'manage');
ok('S7 a manager can\'t add an admin with everything', bad(add(6, A, 'pal@test.local', 'admin', false)));
ok('S7 or a front desk person with more than they have', bad(add(6, A, 'pal@test.local', 'desk', false)));
db(`insert into school_people(school_id,person_id,role) values (${A},'${id(7)}','admin')`);
ok('S7 or take off someone with more', bad(as(6, `select hub_remove_staff(${A},'${id(7)}')`)));
ok('S7 the owner can do all three', !bad(add(4, A, 'pal@test.local', 'admin', false)) && !bad(as(4, `select hub_remove_staff(${A},'${id(7)}')`)));
db(`delete from school_people where person_id='${id(7)}'; update school_people set perms=null, role='instructor' where person_id='${id(6)}'`);

// S8: Stripe tells us when a payment comes through
const kids = [{ name: 'K', age: 8 }], day = db('select current_date+30');
const book = (extra = {}, ip = '9.9.9.1') => fn('camp', { act: 'book', s: 'school-a', camp: id(500), days: [day], kids, parent_name: 'P', mobile: '0400000000', agree: true, ...extra }, { 'cf-connecting-ip': ip });
const b1 = await book(), pay = await fn('stripe', { act: 'pay', s: 'school-a', kind: 'camp', t: b1.token, back: 'https://hub.martialartsmentors.com/x' }), cs = String(pay.url).split('/').pop();
const evt = (type, o = {}, account = 'acct_x') => JSON.stringify({ id: 'evt_' + Math.random(), type, account, data: { object: { id: cs, ...o } } });
const paid = () => db(`select paid_at is not null from hc_bookings where token='${b1.token}'`), hook = (b, h) => fn('stripe', b, h, '?hook=1');
let e = evt('checkout.session.completed', { payment_status: 'paid' });
ok('S8 a made-up message is refused', (await hook(e, signed(e, 'wrong'))).s === 400 && paid() === 'f');
await hook(e, signed(e, 'whsec_connect_fake')); ok('S8 a signed message for an unpaid page changes nothing', paid() === 'f');
await mock('stripe', '/_pay?id=' + cs);
e = evt('checkout.session.completed', {}, 'acct_other'); await hook(e, signed(e, 'whsec_connect_fake')); ok('S8 another school\'s account can\'t mark it paid', paid() === 'f');
e = evt('checkout.session.completed'); await hook(e, signed(e, 'whsec_connect_fake')); ok('S8 paid without the family coming back', paid() === 't', paid());

// S9: MAM's private notes
ok('S9 a school can\'t read the coach\'s notes', !/PRIVATE/.test(as(4, 'select notes from calls') + as(6, 'select notes from calls')));
ok('S9 or MAM\'s notes on the school', !/PRIVATE/.test(as(4, 'select notes from schools')));
ok('S9 or the private tables', !/PRIVATE/.test(as(4, 'select notes from call_notes') + as(4, 'select notes from school_private')));
ok('S9 the school still sees the summary', as(4, 'select summary from calls') === 'Public summary');
ok('S9 MAM still reads both', /PRIVATE COACH/.test(as(2, 'select notes from call_notes')) && /PRIVATE MAM/.test(as(2, 'select notes from school_private')));
as(2, `update calls set notes='PRIVATE new'`, true); ok('S9 saving the old way still lands in the private table', db('select notes from call_notes') === 'PRIVATE new' && db('select notes from calls') === '');

// S10: the same form twice
const k1 = uuid(), n0 = db('select count(*) from hc_bookings'), two = await Promise.all([book({ once: k1 }, '9.9.9.2'), book({ once: k1 }, '9.9.9.2')]);
ok('S10 a camp sent twice at once is one booking', db('select count(*) from hc_bookings') - n0 === 1, db('select count(*) from hc_bookings') - n0);
ok('S10 both taps get the same answer', two[0].token && two[0].token === two[1].token);
const sig = 'data:image/png;base64,' + 'A'.repeat(400), join = once => fn('family', { act: 'submit', k: 'join', s: 'school-a', once, signed_name: 'Pat Test', signature: sig, agree: true, data: { first_name: 'Pat', last_name: 'T', mobile: '0411222333', emergency_name: 'E', emergency_phone: '1', students: [{ name: 'Kid J' }] } }, { 'cf-connecting-ip': '9.9.9.3' });
const k2 = uuid(), f0 = db('select count(*) from fd_families'), jr = await join(k2); await join(k2);
ok('S10 a joining form sent twice is one family', jr.ok && db('select count(*) from fd_families') - f0 === 1, [jr, db('select count(*) from fd_families') - f0]);
const ask = once => fn('member', { act: 'request', t: 'a'.repeat(64), kind: 'message', once, data: { message: 'Hi' } }), k3 = uuid(); await ask(k3); await ask(k3);
ok('S10 a member message sent twice is one message', db("select count(*) from mh_requests where kind='message'") === '1');
await ask(uuid()); ok('S10 a second real message still goes', db("select count(*) from mh_requests where kind='message'") === '2');
const badBook = uuid(); await book({ once: badBook, kids: [] }, '9.9.9.4'); ok('S10 a form that failed can be fixed and sent again', (await book({ once: badBook }, '9.9.9.4')).ok);

// S11: MAM's billing waits for the money
const bill = async (type, o) => { const b = JSON.stringify({ id: 'evt_' + Math.random(), type, data: { object: o } }); return fn('billing-hook', b, signed(b, 'whsec_fake'), '?source=stripe'); };
const stat = r => db(`select status from subscriptions where subscription_ref='${r}'`), sess = (o = {}) => ({ id: 'cs_b1', mode: 'payment', customer: 'cus_1', metadata: { school_id: id(200), program_key: 'platinum' }, amount_total: 5000, currency: 'aud', ...o });
await bill('checkout.session.completed', sess({ payment_status: 'unpaid' })); ok('S11 checkout finished but not paid: nothing opens', stat('cs_b1') === 'incomplete', stat('cs_b1'));
await bill('checkout.session.async_payment_succeeded', sess({ payment_status: 'paid' })); ok('S11 the money arrives: it opens', stat('cs_b1') === 'active', stat('cs_b1'));
await bill('checkout.session.completed', sess({ id: 'cs_b2', payment_status: 'unpaid' })); await bill('checkout.session.async_payment_failed', sess({ id: 'cs_b2', payment_status: 'unpaid' })); ok('S11 the money doesn\'t arrive: it stays shut', stat('cs_b2') === 'cancelled', stat('cs_b2'));
const s0 = db('select count(*) from schools'); await bill('checkout.session.completed', sess({ id: 'cs_b3', payment_status: 'unpaid', metadata: { program_key: 'platinum' }, customer_details: { email: 'x@test.local', name: 'X' } })); ok('S11 no school is made for an unpaid buyer', db('select count(*) from schools') === s0);
await bill('checkout.session.completed', sess({ id: 'cs_b4', mode: 'subscription', subscription: 'sub_t', payment_status: 'no_payment_required' })); ok('S11 a free trial still opens', stat('sub_t') === 'active');
await bill('checkout.session.completed', sess({ id: 'cs_b5', mode: 'subscription', subscription: 'sub_t', payment_status: 'unpaid' })); ok('S11 a late message doesn\'t shut an active one', stat('sub_t') === 'active');

// S12: only back to the hub
await fn('billing', { act: 'checkout', school_id: id(200), price_ref: 'price_1', return_url: 'https://evil.example/' }, me(5));
await fn('billing', { act: 'portal', school_id: id(200), return_url: 'https://evil.example/' }, { ...me(5), origin: 'https://evil.example' });
ok('S12 Stripe never sends anyone to another site', !/evil/.test(await mock('billing', '/_log')));
await fn('billing', { act: 'checkout', school_id: id(200), price_ref: 'price_1', return_url: 'https://hub.martialartsmentors.com/#plans' }, me(5));
ok('S12 the hub\'s own address still works', /hub\.martialartsmentors\.com\/#plans/.test(await mock('billing', '/_log')));

// S14: coins
const game = (act, o) => fn('member', { act, t: 'a'.repeat(64), student: id(400), ...o }), coins = () => Number(db(`select save->>'coins' from mh_game where student_id='${id(400)}'`));
const got = await Promise.all(Array.from({ length: 8 }, () => game('prize', { prize: 0 })));
ok('S14 100 coins buy one 100-coin prize, even asked 8 times at once', got.filter(x => x.ok).length === 1 && db("select count(*) from mh_requests where kind='prize'") === '1', got.filter(x => x.ok).length);
for (let i = 0; i < 5; i++) await game('save', { save: { coins: 1e6 } });
ok('S14 made-up coins stop at a day\'s worth (300)', coins() === 300, coins());
await game('save', { save: { coins: 250, own: ['Red gi'] } }); ok('S14 spending in the game still works', coins() === 250);

// S15: sign-up
const up = (email, ip, x = {}) => fn('signup', { name: 'N', email, school: 'My Dojo', ...x }, { 'cf-connecting-ip': ip });
const known = await up('u4@test.local', '7.7.7.1'), fresh = await up('fresh@test.local', '7.7.7.2');
ok('S15 the same answer for a known and a new email', JSON.stringify(known) === JSON.stringify(fresh) && fresh.ok, [known, fresh]);
ok('S15 no school until the email is opened', db("select count(*) from schools where name='My Dojo'") === '0');
db(`insert into auth.users(id,email) values ('${id(20)}','fresh@test.local')`);
ok('S15 opening the link makes the school', as(20, 'select email from link_me()', true, 'fresh@test.local') === 'fresh@test.local' && db("select count(*) from schools where name='My Dojo' and plan='trial'") === '1');
as(20, 'select link_me()', true, 'fresh@test.local'); ok('S15 only once', db("select count(*) from schools where name='My Dojo'") === '1');
db(`insert into people(email,name) values ('unproven@test.local','V'); insert into auth.users(id,email,email_confirmed_at) values ('${id(21)}','unproven@test.local',null)`);
ok('S15 an email that hasn\'t been proven gets nothing', as(21, 'select id from link_me()', true, 'unproven@test.local') === '');

// S16, S17, S18
ok('S16 signed-out visitors have no rights on any table', db("select count(*) from information_schema.role_table_grants where grantee='anon' and table_schema='public'") === '0');
ok('S16 or on our own functions', db("select count(*) from pg_proc p where pronamespace='public'::regnamespace and has_function_privilege('anon',p.oid,'execute') and p.proname<>'u' and not exists(select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')") === '0', db("select string_agg(proname,',') from pg_proc p where pronamespace='public'::regnamespace and has_function_privilege('anon',p.oid,'execute') and p.proname<>'u' and not exists(select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')"));
ok('S16 steps meant for the server can\'t be called from a browser', ["ai_end(null,0)", "game_save(null,null,'{}',1)", "once_start('x')", "mail_take('x')", "take_day('a','b',1)", "practice_start(null,null,null,'x')", "is_off('ai')", "signup_ask('a','b','c','d','e','f')"].every(x => /permission denied/.test(as(7, 'select ' + x))));
const logo = (n, data, school = 100) => fn('logo', { school: id(school), data: Buffer.from(data).toString('base64') }, me(n)).catch(() => ({ s: 0 })), png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.alloc(50)]);
ok('S17 a real picture goes through', (await logo(4, png)).ok === true);
ok('S17 a web page named as a picture doesn\'t', (await logo(4, '<html><script>1</script>')).s === 400);
ok('S17 another school\'s owner can\'t', (await logo(5, png)).s === 403 && (await logo(6, png)).s === 403);
ok('S17 nobody can upload around the check', bad(as(4, `insert into storage.objects(bucket_id,name) values ('logos','${id(100)}/x.png')`)));
const order = JSON.stringify({ email: 'z@test.local', order: { id: 'o1' } });
ok('S17 GHL can send its key in a header', (await fn('billing-hook', order, { 'x-mam-key': 'ghlfake' }, '?source=ghl')).s === 200 && (await fn('billing-hook', order, { 'x-mam-key': 'no' }, '?source=ghl')).s === 401);
const { readFileSync, existsSync } = await import('fs'), yml = readFileSync(process.env.REPO + '/.github/workflows/supabase.yml', 'utf8'), list = (yml.match(/case "\$n" in ([^)]*)\)/) || [])[1] || '';
ok('S18 the deploy list keeps families\' pages open', ['member', 'camp', 'party', 'lessons', 'grading', 'stripe', 'family', 'signup', 'billing-hook', 'email-hook'].every(x => list.split('|').includes('mb-' + x)), list);
const hd = existsSync(process.env.REPO + '/site/_headers') ? readFileSync(process.env.REPO + '/site/_headers', 'utf8') : '';
ok('S13 headers: no framing, a script policy, HTTPS only', /frame-ancestors 'none'/.test(hd) && /script-src 'self'(?![^;]*unsafe)/.test(hd) && /Strict-Transport-Security/.test(hd));
done();
