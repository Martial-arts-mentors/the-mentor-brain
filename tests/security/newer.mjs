// The second review (0047): holes in the features added in 0034 to 0046. Each attack must fail, and the normal use beside it must still work.
import { id, as, db, fn, mock, ok, done, me, signed } from './lib.mjs'; import { createHmac, createECDH, randomBytes } from 'crypto';
const err = x => /^ERROR/.test(x); const J = async f => JSON.parse(await mock(f, '/_log'));
console.log('N1 zoom'); {
  const send = (b, h) => fn('zoom-hook', b, h);
  const body = JSON.stringify({ event: 'recording.transcript_completed', download_token: 'tok', payload: { object: { uuid: 'forged1', id: 999, topic: 'School A 1:1', start_time: new Date().toISOString(), recording_files: [{ file_type: 'TRANSCRIPT', download_url: 'https://attacker.test/x.vtt' }] } } });
  const ts = String(Math.floor(Date.now() / 1000)); ok('unsigned refused', (await send(body, {})).s === 401);
  const o = await send(JSON.stringify({ event: 'endpoint.url_validation', payload: { plainToken: `v0:${ts}:${body}` } }), {});
  const r = await send(body, { 'x-zm-request-timestamp': ts, 'x-zm-signature': 'v0=' + o.encryptedToken }); await new Promise(z => setTimeout(z, 2500));
  ok('a stranger can\'t forge a Zoom message', r.s === 401 || r.ok === false, r);
  ok('  no forged recap saved', db("select count(*) from call_recordings where zoom_uuid='forged1'") === '0', db("select status, left(transcript,60) from call_recordings") + ' | recap ' + db("select recap->>'one_sentence', recap_status from calls where source='zoom'")); ok('  server fetched no attacker address', !(await J('zoom-hook')).evil, (await J('zoom-hook')).evil);
  const good = (x, t = String(Math.floor(Date.now() / 1000))) => send(x, { 'x-zm-request-timestamp': t, 'x-zm-signature': 'v0=' + createHmac('sha256', 'zoomfake').update(`v0:${t}:${x}`).digest('hex') });
  const v = await send(JSON.stringify({ event: 'endpoint.url_validation', payload: { plainToken: 'qgg8vlvZRS6UYooatFL8Aw' } }), {}); ok('still works: Zoom\'s own set-up check', v.encryptedToken === createHmac('sha256', 'zoomfake').update('qgg8vlvZRS6UYooatFL8Aw').digest('hex'), v);
  await good(body); await new Promise(z => setTimeout(z, 900)); ok('a signed message still can\'t send the server to another address', !(await J('zoom-hook')).evil);
  db(`insert into schools(id,name,plan) values('${id(210)}','Sales Lab','trial')`);
  await good(body.replaceAll('forged1', 'trial1').replace('School A 1:1', 'Sales Lab Friday').replace('attacker.test', 'us02web.zoom.us')); await good(body.replaceAll('forged1', 'real1').replace('attacker.test', 'us02web.zoom.us')); await new Promise(z => setTimeout(z, 2000));
  ok('a free trial can\'t catch a call by its name', db("select status from call_recordings where zoom_uuid='trial1'") === 'unmatched', db("select status from call_recordings where zoom_uuid='trial1'"));
  ok('still works: a real Zoom transcript becomes a draft', db("select r.status, d.recap->>'one_sentence', c.recap is null from call_recordings r join calls c on c.id=r.call_id join call_drafts d on d.call_id=c.id where zoom_uuid='real1'") === 'drafted|Forged recap|t', db("select status,error from call_recordings where zoom_uuid='real1'"));
}
console.log('N2 stripe sync by typed email'); { db(`delete from school_systems where system_key='curriculum_builder'`); db("delete from school_invites");
  db("insert into programs(key,name,kind) values('platinum','P','tool') on conflict do nothing; insert into billing_products(provider,ref,label,program_key,active) values('stripe','price_cb','CB','curriculum_builder',true)");
  const a = as(5, `select hub_add_staff('${id(200)}','V','victim@test.local','','admin')`, true); ok('owner B adds the email (normal feature)', !err(a), a);
  ok('  before: B has no builder', db(`select has_system('${id(200)}','curriculum_builder')`) !== 't');
  as(5, `select hub_add_staff('${id(200)}','R','runs@test.local','','admin')`, true); db("update school_invites set status='accepted' where email='runs@test.local'");
  db(`insert into people(id,email,name) values('${id(220)}','two@test.local','Two'); insert into school_people(school_id,person_id,role) values('${id(100)}','${id(220)}','owner'),('${id(200)}','${id(220)}','owner')`);
  const r = await fn('money-hook', { act: 'sync' }, me(3)), at = n => db(`select school_id from subscriptions where subscription_ref='sub_${n}'`);
  ok('Money page: Stripe is copied, with product names', r.ok === true && db("select product_name from subscriptions where subscription_ref='sub_u5'") === 'Platinum prod_u5', r);
  ok('Money page: an unpaid invoice is copied to the right school', db("select school_id, amount_cents, attempts from mam_invoices where id='in_owing'") === `${id(200)}|99900|2`); ok('and a school can\'t see it', as(5, 'select count(*) from mam_invoices') === '0');
  ok('still works: an owner\'s own subscription links to their school', at('u5') === id(200), r); ok('still works: so does one from an admin who agreed to join', at('runs') === id(200)); ok('someone with two schools is left for MAM to link', at('two') === '');
  db(`delete from subscriptions where subscription_ref in ('sub_u5','sub_runs')`);
  ok('another client\'s subscription isn\'t given to school B', db("select school_id from subscriptions where subscription_ref='sub_victim'") === '', r); ok('  B can\'t read the client\'s billing', as(5, "select customer_email, amount_cents from subscriptions where subscription_ref='sub_victim'") === '', as(5, "select customer_name,customer_email, amount_cents from subscriptions where subscription_ref='sub_victim'"));
  ok('  B didn\'t get a paid add-on free', db(`select has_system('${id(200)}','curriculum_builder')`) !== 't');
  const c = JSON.stringify({ id: 'evt_c', type: 'checkout.session.completed', data: { object: { id: 'cs_1', mode: 'payment', payment_status: 'paid', customer_details: { email: 'victim@test.local', name: 'V' }, metadata: { program_key: 'curriculum_builder' } } } });
  await fn('billing-hook', c, signed(c, 'whsec_fake'), '?source=stripe'); const got = db("select school_id from subscriptions where subscription_ref='cs_1'"); ok('a client typed in as staff elsewhere pays: it goes to a school of their own', got !== '' && got !== id(200), got);
}
console.log('N3 recaps'); {
  db(`insert into calls(id,school_id,status,recap,recap_status) values('${id(600)}','${id(100)}','done','{"letter":"UNAPPROVED DRAFT"}','draft')`);
  ok('a draft recap can\'t be read by the owner', !/UNAPPROVED/.test(as(4, `select recap from calls where id='${id(600)}'`)));
  ok('still works: MAM reads the draft', /UNAPPROVED/.test(as(2, `select recap from call_drafts where call_id='${id(600)}'`))); ok('a school can\'t open the drafts', as(4, 'select count(*) from call_drafts') === '0');
  as(2, `update calls set recap_status='approved' where id='${id(600)}'`, true); ok('still works: approved, the owner reads it', /UNAPPROVED/.test(as(4, `select recap from calls where id='${id(600)}'`)));
  as(2, `update calls set recap='{"letter":"SECOND DRAFT"}', recap_status='draft' where id='${id(600)}'`, true); ok('written again: back with MAM until approved', !/SECOND/.test(as(4, `select recap from calls where id='${id(600)}'`)) && /SECOND/.test(as(2, 'select recap from call_drafts')));
  db(`update calls set recap='{"letter":"UNAPPROVED DRAFT"}', recap_status='approved' where id='${id(600)}'`);
  db(`update school_people set perms=array['instructor_hub'] where person_id='${id(6)}'`);
  ok('an instructor without "numbers and coaching" can\'t read the owner\'s recap', !/UNAPPROVED/.test(as(6, `select recap from calls where id='${id(600)}'`)), 'read it');
  db('delete from kpi_weekly'); db(`insert into kpi_weekly(school_id,week_start,revenue,active_students) values('${id(100)}',date_trunc('week',now())::date,12345,100)`);
  ok('an instructor can\'t read weekly revenue ("only MAM sees it")', !/12345/.test(as(6, 'select revenue from kpi_weekly')), as(6, 'select revenue from kpi_weekly'));
  ok('still works: the owner reads and saves the weekly numbers', /12345/.test(as(4, 'select revenue from kpi_weekly')) && !err(as(4, `insert into kpi_weekly(school_id,week_start,joined,source) values('${id(100)}',date_trunc('week',now())::date,3,'typed') on conflict(school_id,week_start) do update set joined=excluded.joined, source='typed'`)));
  db(`update school_people set perms=array['numbers'] where person_id='${id(6)}'`); ok('still works: staff given "numbers and coaching" can read them', /12345/.test(as(6, 'select revenue from kpi_weekly')) && /UNAPPROVED/.test(as(6, `select recap from calls where id='${id(600)}'`)));
}
console.log('N4 benchmarks'); {
  db("update kpi_weekly set trials_booked=10, trials_shown=7, joined=3, cancels=2 where school_id='" + id(100) + "'");
  for (const [k, v] of [[201, 0], [202, 10]]) db(`insert into schools(id,name,plan) values('${id(k)}','Fake ${k}','trial'); insert into kpi_weekly(school_id,week_start,trials_booked,trials_shown,active_students) values('${id(k)}',date_trunc('week',now())::date,10,${v},10)`);
  const b = as(5, "select median, schools from kpi_benchmarks() where metric='show_rate'"); ok('two made-up trial schools can\'t reveal one real school\'s rate (0.7)', !/^0.7/.test(b), b);
for (const k of [203, 204, 205, 206]) db(`insert into schools(id,name) values('${id(k)}','Client ${k}'); insert into kpi_weekly(school_id,week_start,trials_booked,trials_shown,active_students) values('${id(k)}',date_trunc('week',now())::date,10,6,10)`);
  const c = as(5, "select median, schools from kpi_benchmarks() where metric='show_rate'"); ok('still works: five client schools show, trials not counted', c === '0.6000|5', c); db(`delete from kpi_weekly where school_id in ('${id(201)}','${id(202)}')`);
}
console.log('N5 referrals'); {
  const r = as(4, `insert into referrals(school_id,referred_by,name,reward_days,reward_note) values('${id(100)}','${id(4)}','X',365,'MAM agreed') returning reward_days`, true); ok('a school can\'t set its own reward to 365 days', r !== '365', r);
  ok('still works: a referral is saved with 30 days', as(4, "select reward_days, reward_note is null from referrals") === '30|t'); ok('still works: MAM marks it joined, 30 days owed', as(3, "update referrals set status='joined' returning reward, reward_days") === 'owed|30');
  const u = as(4, `insert into referrals(school_id,referred_by,name) select '${id(100)}','${id(4)}','spam '||g from generate_series(1,500) g returning 1`); ok('500 referrals at once refused', err(u), 'all accepted');
}
console.log('N6 curriculum'); {
  db(`delete from school_systems where system_key='curriculum_builder'`); const setup = db(`insert into subscriptions(provider,subscription_ref,school_id,program_key,status) values('stripe','sub_a','${id(100)}','curriculum_builder','active')`); if (setup) console.log(setup);
  const call = b => fn('curriculum', { school_id: id(100), ...b }, me(4)); const ids = [];
  for (const p of ['P1', 'P2', 'P3']) { const r = await call({ act: 'build', program: p, inputs: {} }); ids.push(r.id); const a = await call({ act: 'add', build_id: r.id }); if (!a.ok) console.log('   add', p, r.error, a); }
  const r4 = await call({ act: 'build', program: 'P4', inputs: {} }); ok('4th program refused (limit works)', !r4.ok, r4.error || 'ok');
  as(4, `update curriculum_builds set status='draft'`, true); const r5 = await call({ act: 'build', program: 'P4', inputs: {} }); const a5 = r5.id && await call({ act: 'add', build_id: r5.id }); ok('the owner can\'t reset the count and build a 4th for free', !(a5 && a5.ok), a5);
  ok('still works: a week\'s pack is written', (await call({ act: 'pack', item_id: db(`select id from hub_items where fields->>'build'='${ids[1]}' order by sort limit 1`) })).ok === true);
  const big = as(4, `update curriculum_builds set inputs = inputs || jsonb_build_object('brief', repeat('word ',400000)) where id='${ids[0]}' returning length(inputs->>'brief')`, true);
  const it = db(`select id from hub_items where fields->>'build'='${ids[0]}' order by sort limit 1`); const pk = await call({ act: 'pack', item_id: it }); as(4, `update hub_items set body=repeat('x',1000000) where id='${it}'`, true); await call({ act: 'pack', item_id: it }); const len = Math.max(...(await J('curriculum')).bodies.map(x => x.len));
  ok('a planted 2 MB brief isn\'t sent to Claude', len < 200000, `${big} chars planted, ${len} characters sent, cost recorded US$${db("select max(cost) from ai_jobs")}, held 0.8`);
  // another school's build
  db(`insert into curriculum_builds(id,school_id,program,inputs,plan) values('${id(700)}','${id(200)}','Secret','{"creed":"SCHOOL B SECRET CREED"}','{}')`);
  as(4, `update hub_items set fields = (fields - 'pack') || '{"build":"${id(700)}"}' where id='${it}'`, true); db("delete from ai_jobs"); const pk2 = await call({ act: 'pack', item_id: it }); ok('school A can\'t pull school B\'s curriculum answers into its pack', !(await J('curriculum')).bodies.some(x => /SCHOOL B SECRET/.test(x.text)), pk2.error || 'B\'s creed sent for A\'s pack');
  // month at a time
  db(`update school_people set perms=array['instructor_hub'] where person_id='${id(6)}'`); const n = as(6, "select count(*) from hub_items where fields->>'builder'='1'"); ok('an instructor sees only this month\'s weeks', Number(n) < 40, n);
  ok('an instructor can\'t start a build', (await fn('curriculum', { school_id: id(100), act: 'build', program: 'Z' }, me(6))).s === 403); ok('school B can\'t build for A', (await fn('curriculum', { school_id: id(100), act: 'build', program: 'Z' }, me(5))).s === 403);
}
console.log('N7 push'); {
  const e = createECDH('prime256v1'); e.generateKeys(); const pub = e.getPublicKey('base64url'), au = randomBytes(16).toString('base64url'), put = (n, url, keep = true) => as(n, `insert into push_subscriptions(person_id,endpoint,p256dh,auth) values('${id(n)}','${url}','${pub}','${au}') returning 1`, keep);
  for (const x of ['https://127.0.0.1:5999/internal', 'https://evil.test/fcm.googleapis.com/', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://fcm.googleapis.com@evil.test/x', 'https://evilpush.apple.com/x']) ok(`made-up device address refused: ${x.slice(0, 44)}`, err(put(5, x, false)));
  for (const x of ['https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/a', 'https://wns2-sg2p.notify.windows.com/w/?token=a']) ok(`still works: ${x.split('/')[2]}`, put(5, x, false) === '1');
  as(5, `insert into push_subscriptions(person_id,endpoint,p256dh,auth) select '${id(5)}','https://fcm.googleapis.com/many/'||g,'${pub}','${au}' from generate_series(1,300) g`, true); const n = db('select count(*) from push_subscriptions'); ok('one person keeps at most 10 devices', Number(n) <= 10, n); db('delete from push_subscriptions');
  for (let i = 1; i <= 12; i++) put(5, 'https://fcm.googleapis.com/one/' + i); const kept = db("select count(*), bool_or(endpoint like '%/12'), bool_or(endpoint like '%/1') from push_subscriptions"); ok('and they are the newest 10', kept === '10|t|f', kept); db('delete from push_subscriptions');
  put(5, 'https://fcm.googleapis.com/slow'); put(5, 'https://fcm.googleapis.com/fine'); db(`insert into cm_posts(id,kind,title,author_id) values('${id(800)}','post','Hi','${id(5)}'); insert into cm_replies(id,post_id,author_id,body) values('${id(801)}','${id(800)}','${id(4)}','re')`);
  ok('someone else can\'t announce it', (await fn('push', { act: 'event', kind: 'cm_reply', id: id(801) }, me(5))).s === 403);
  const t = Date.now(), p = await Promise.race([fn('push', { act: 'event', kind: 'cm_reply', id: id(801) }, me(4)), new Promise(z => setTimeout(() => z('STUCK'), 9000))]); ok('a dead device doesn\'t hold up the rest', p.sent === 1, p === 'STUCK' ? 'stuck' : { ...p, ms: Date.now() - t });
  await Promise.all(Array.from({ length: 20 }, () => fn('push', { act: 'event', kind: 'cm_reply', id: id(801) }, me(4)))); const c = (await J('push')).pushed.length; ok('the same reply is announced once, not 20 times', c === 2, c);
  ok('still works: signing out removes the device', as(5, "delete from push_subscriptions where endpoint='https://fcm.googleapis.com/fine' returning 1") === '1');
}
console.log('N8 community'); {
  const f = as(4, `insert into cm_posts(kind,title,school_id,author_id,created_at,last_at) values('post','Ad','${id(100)}','${id(4)}','2099-01-01','2099-01-01') returning last_at::date`); ok('a post can\'t be dated 2099 to stay on top', !/2099/.test(f), f);
  const s = as(4, `insert into cm_posts(kind,title,body,school_id,author_id) select 'post','spam',repeat('x',5000),'${id(100)}','${id(4)}' from generate_series(1,1000) returning 1`); ok('1000 posts at once refused', err(s), 'all accepted');
  ok('still works: a member posts and replies', as(4, `insert into cm_posts(kind,title,school_id,author_id) values('win','W','${id(100)}','${id(4)}') returning 1`) === '1' && as(4, `insert into cm_replies(post_id,author_id,body) values('${id(800)}','${id(4)}','x') returning 1`) === '1'); ok('1000 replies at once refused', err(as(4, `insert into cm_replies(post_id,author_id,body) select '${id(800)}','${id(4)}','x' from generate_series(1,1000)`)));
  db(`insert into cm_posts(id,kind,title,school_id,author_id) values('${id(810)}','question','B PRIVATE Q','${id(200)}','${id(5)}')`); ok('an open question stays inside its school', !/PRIVATE/.test(as(4, 'select title from cm_posts'))); ok('a member can\'t mark themselves a mentor', err(as(4, `insert into cm_replies(post_id,author_id,body,is_mentor) values('${id(800)}','${id(4)}','x',true)`)));
  ok('a member can\'t edit posts', as(4, `update cm_posts set pinned=true returning 1`) === '');
  db(`update schools set status='ended' where id='${id(200)}'`); ok('a school that has left can\'t read the Vault', as(5, 'select count(*) from vault_items') === '0', as(5, 'select count(*) from vault_items') + ' items'); db(`update schools set status='active',plan='trial' where id='${id(200)}'`); ok('nor can a free trial', as(5, 'select count(*) from vault_items') === '0', as(5, 'select count(*) from vault_items') + ' items');
  db(`update schools set plan='platinum' where id='${id(200)}'`); ok('still works: a Business Mastery school can', Number(as(5, 'select count(*) from vault_items')) > 50); ok('still works: MAM can', Number(as(2, 'select count(*) from vault_items')) > 50);
  const a = as(6, `insert into activity(person_id,school_id,area,label,at) select '${id(6)}','${id(100)}','x','fake','2020-01-01' from generate_series(1,5000); select count(*), min(at)>now()-interval '1 day' from activity where person_id='${id(6)}'`); ok('visits can\'t be back-dated, and at most 500 a day are kept', a === '500|t', a);
}
console.log('N9 private to MAM'); for (const t of ['mam_invoices', 'money_alerts', 'nurture_sends', 'nurture_people', 'nurture_emails', 'call_recordings', 'push_keys', 'settings', 'call_notes']) { const n = as(4, `select count(*) from ${t}`); ok(`${t} closed to schools`, err(n) || n === '0', n); }
ok('school can\'t change its fee', (r => err(r) || r === '')(as(4, `insert into platform_fees(school_id,percent) values('${id(100)}',0) returning 1`)));
for (const f of ["cron_key_ok('daily','x')", `today_counts('${id(100)}')`, `ai_start('${id(4)}',null,'pack',null,0,'x')`, `ai_end('${id(4)}',0)`]) ok(`school can't call ${f.split('(')[0]}`, err(as(4, `select ${f}`)));
ok('school B can\'t ask A\'s fee', as(5, `select platform_fee_for('${id(100)}')`) === ''); ok('money sync: MAM only', (await fn('money-hook', { act: 'sync' }, me(4))).s === 403); ok('money daily: key only', (await fn('money-hook', { act: 'daily' }, me(1))).s === 401);
done();
