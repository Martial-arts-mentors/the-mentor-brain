// The four critical holes: each attack must fail, and the normal use beside it must still work.
import { id, as, db, fn, mock, ok, done } from './lib.mjs';
const err = x => /^ERROR/.test(x);

console.log('S1 the super admin\'s login');
const grab = as(3, `update people set email='u9@test.local', user_id=null where id='${id(1)}' returning 1`, true);
as(9, 'select link_me()', true); ok('a MAM admin can\'t take over the super admin', as(9, 'select is_super()') !== 't' && db(`select email from people where id='${id(1)}'`) === 'u1@test.local', grab);
db(`update people set email='u1@test.local', user_id='${id(1)}' where id='${id(1)}'`);
ok('a MAM admin can\'t turn the super admin off', err(as(3, `update people set active=false where id='${id(1)}'`)));
as(3, `delete from people where id='${id(1)}'`, false); ok('a MAM admin can\'t delete anyone', as(3, `delete from people where id='${id(7)}' returning 1`) === '');
ok('a MAM admin can\'t make themselves owner', err(as(3, `update people set mam_role='owner' where id='${id(3)}'`)));
ok('a MAM admin can\'t add another MAM owner', err(as(3, `insert into people(email,name,mam_role) values('x@test.local','X','owner')`)));
ok('a MAM admin can\'t point a school owner\'s login at another email', err(as(3, `update people set email='evil@test.local', user_id=null where id='${id(4)}'`)));
ok('still works: a MAM admin adds a person and a coach', !err(as(3, `insert into people(email,name) values('n@test.local','N'); insert into people(email,name,mam_role) values('c@test.local','C','coach')`)));
ok('still works: a MAM admin fixes a name and mobile', as(3, `update people set name='New', mobile='1' where id='${id(4)}' returning 1`) === '1');
ok('still works: the super admin changes a role and an email', as(1, `update people set mam_role='owner', email='new@test.local' where id='${id(3)}' returning 1`) === '1');
db(`insert into people(id,email,name) values('${id(8)}','u8@test.local','New person')`);
ok('still works: first sign-in links by email', as(8, 'select (link_me()).id') === id(8));
ok('first sign-in can\'t link to someone else\'s email', as(9, 'select (link_me()).id', false, 'u9@test.local') === '');

console.log('S2 MAM staff and schools');
for (const [n, who] of [[2, 'coach'], [3, 'MAM admin']]) {
  as(n, `insert into school_people(school_id,person_id,role) values('${id(100)}','${id(n)}','owner')`, true);
  ok(`a ${who} can't add themselves to a school`, as(n, 'select count(*) from os_students') === '0'); db(`delete from school_people where person_id='${id(n)}'`);
  as(n, `select hub_add_staff('${id(100)}','Me','u${n}@test.local','','admin')`, true);
  ok(`a ${who} can't get in through "add staff"`, as(n, 'select count(*) from os_students') === '0'); db(`delete from school_people where person_id='${id(n)}'`);
}
ok('a MAM admin can\'t let in a second login of their own', err(as(3, `select hub_add_staff('${id(100)}','Alt','alt@test.local','','admin')`)));
ok('a MAM admin can\'t change what a school\'s people can do', err(as(3, `select hub_set_access('${id(100)}','${id(6)}','admin',null,null)`)));
as(2, `update school_people set role='owner' where person_id='${id(6)}'`, true); ok('a coach can\'t make someone an owner', db(`select role from school_people where person_id='${id(6)}'`) === 'instructor'); db(`update school_people set role='instructor' where person_id='${id(6)}'`);
as(2, `delete from schools where id='${id(200)}'`, true); ok('a coach can\'t delete a school', db(`select count(*) from schools where id='${id(200)}'`) === '1');
ok('still works: the super admin adds a school owner', !err(as(1, `insert into school_people(school_id,person_id,role) values('${id(200)}','${id(7)}','owner')`)));
ok('still works: the super admin takes someone off', as(1, `delete from school_people where person_id='${id(6)}' returning 1`) === '1');
ok('still works: a school owner adds new staff', !err(as(4, `select hub_add_staff('${id(100)}','Sam','sam@test.local','','desk')`)));
ok('still works: a coach edits a school\'s details', as(2, `update schools set city='Sydney' where id='${id(100)}' returning 1`) === '1');

console.log('S3 paying twice');
const day = db(`select days[1] from hc_camps where id='${id(500)}'`);
const book = async ip => (await fn('camp', { act: 'book', s: 'school-a', camp: id(500), days: [day], kids: [{ name: 'Kid', age: 7 }], parent_name: 'Pat', mobile: '0411111111', email: 'p@test.local', agree: true }, { 'cf-connecting-ip': ip, 'x-forwarded-for': ip })).token;
const pay = t => fn('stripe', { act: 'pay', s: 'school-a', kind: 'camp', t, back: 'https://hub.martialartsmentors.com/school-a/camp/' + t });
const sid = r => String(r.url ?? '').split('/').pop(), card = r => r.url ? mock('stripe', '/_pay?id=' + sid(r)) : Promise.resolve('no page');
const T1 = await book('2.2.2.2'), p1 = await pay(T1), p2 = await pay(T1);
let paid = [await card(p1), await card(p2)].filter(x => x === 'paid').length; ok('pay, back, pay again charges once', paid === 1, `charged ${paid} times`);
const back = await pay(T1); ok('paid but never came back: paying again says it\'s paid', back.paid === true && !back.url, back);
ok('and the booking is marked paid', db(`select paid_at is not null from hc_bookings where token='${T1}'`) === 't');
const T2 = await book('2.2.2.3'), many = await Promise.all(Array.from({ length: 8 }, () => pay(T2))), pages = [...new Set(many.filter(r => r.url).map(sid))];
paid = 0; for (const x of pages) if (await mock('stripe', '/_pay?id=' + x) === 'paid') paid++; ok('8 taps at once charge once', paid === 1, `${pages.length} payment pages, charged ${paid} times`);
const T3 = await book('2.2.2.4'), a = await pay(T3); db(`update hc_bookings set total=total+10 where token='${T3}'`); const b = await pay(T3);
const r3 = [await card(a), await card(b)]; ok('price changed: the old page can\'t be paid, the new one can', r3[0] !== 'paid' && r3[1] === 'paid', r3);
const T4 = await book('2.2.2.5'), c4 = await pay(T4); await card(c4); db(`update hc_bookings set paid_at=now() where token='${T4}'`); const chk = () => fn('stripe', { act: 'check', s: 'school-a', kind: 'camp', t: T4, cs: sid(c4) });
db(`select pay_settle('${sid(c4)}')`); ok('paid by card after the desk took cash: flagged as an extra payment', db(`select extra from pay_sessions where session_id='${sid(c4)}'`) === 't'); await chk();
const T5 = await book('2.2.2.6'), c5 = await pay(T5); await card(c5); await Promise.all(Array.from({ length: 6 }, () => fn('stripe', { act: 'check', s: 'school-a', kind: 'camp', t: T5, cs: sid(c5) })));
ok('one payment confirmed 6 times at once is not flagged', db(`select status||extra from pay_sessions where session_id='${sid(c5)}'`) === 'paidfalse');
r3.length = 0; for (let i = 0; i < 8; i++) r3.push(await fn('camp', { act: 'book', s: 'school-a', camp: id(500), days: [day], kids: [{ name: 'Kid', age: 7 }], parent_name: '', mobile: '0411111111', agree: true }, { 'cf-connecting-ip': '2.2.2.9' }));
ok('still works: a family that gets the form wrong 8 times can still book', !!(await book('2.2.2.9')));

console.log('S4 guessing member codes');
const guess = (i, h, slug) => fn('member', { act: 'redeem', code: String(i), ...(slug ? { slug } : {}) }, h), past = r => r.filter(x => x.s !== 429).length;
let n = past(await Promise.all(Array.from({ length: 60 }, (_, i) => guess(10000000 + i, { 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '1.1.1.1' })))); ok('60 guesses at once: only 12 get through', n === 12, n);
let r = []; for (let i = 0; i < 40; i++) r.push(await guess(20000000 + i, { 'cf-connecting-ip': '1.1.1.2', 'x-forwarded-for': `9.9.9.${i}, 1.1.1.2` })); n = past(r); ok('40 guesses with made-up addresses: only 12 get through', n === 12, n);
r = []; for (let i = 0; i < 100; i++) r.push(await guess(30000000 + i, { 'cf-connecting-ip': `2001:db8:0:${i.toString(16)}::1`, 'x-forwarded-for': `4.4.4.${i}` }, 'school-a')); n = past(r); ok('100 different connections at one school: 60 an hour in all', n === 60, n);
r = []; for (let i = 0; i < 20; i++) r.push(await guess(40000000 + i, { 'cf-connecting-ip': `2001:db8:1:1::${i + 1}`, 'x-forwarded-for': `6.6.6.${i}` }, 'school-b')); n = past(r); ok('one home connection swapping IPv6 addresses counts as one', n === 12, n);
db(`delete from mh_tries; insert into mh_codes(school_id,family_id,code_hash,expires_at) select '${id(100)}','${id(300)}',encode(sha256(('mh:'||(50000000+i))::bytea),'hex'),now()+interval '1 day' from generate_series(1,20) i`);
r = []; for (let i = 1; i <= 20; i++) r.push(await guess(50000000 + i, { 'cf-connecting-ip': '7.7.7.7', 'x-forwarded-for': '7.7.7.7' }, 'school-a')); ok('still works: 20 families sign in on the school\'s wifi', r.every(x => x.token), r.find(x => !x.token));
ok('a code works once', !(await guess(50000001, { 'cf-connecting-ip': '7.7.7.8', 'x-forwarded-for': '7.7.7.8' }, 'school-a')).token);
done();
