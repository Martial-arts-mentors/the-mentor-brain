// The school's private lesson booking page: /<slug>/lessons, and each family's own booking page: /<slug>/lessons/<token>.
// Shows the school's own name and colours only. Talks to the mb-lessons edge function, which books only a time that is
// still free with that instructor and shows a family only their own booking. No card details are taken here: families
// go to the school's own payment page. In the demo (?demo=1) it uses the demo data in this browser instead, and nothing is sent.
(function () {
  const P = /^\/([a-z0-9-]{1,40})\/lessons(?:\/([0-9a-f-]{36}))?\/?$/i.exec(location.pathname);
  const q = new URLSearchParams(location.search), SLUG = P ? P[1] : '', T = P ? P[2] || '' : q.get('t') || '', SID = P ? '' : q.get('s') || '', DEMO = q.has('demo');
  const cfg = window.MB_CONFIG || {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dt = d => new Date(d + 'T00:00:00');
  const fmtD = d => (d ? dt(d).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
  const fmtS = d => dt(d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  const hm = t => { const [h, m] = String(t || '').split(':').map(Number); return isNaN(h) ? t : `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
  const money = n => (n == null || n === '' ? '' : '$' + Number(n).toFixed(2).replace(/\.00$/, ''));
  let R = null, S = { type: null, who: '', date: '', slot: null, form: {} };

  // ---------- talking to the school ----------
  const DEMOKEY = !DEMO ? '' : Object.keys(localStorage).filter(k => /^mentor-brain-demo-v\d+$/.test(k)).sort((a, b) => b.split('-v')[1] - a.split('-v')[1])[0] || 'mentor-brain-demo-none';
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const p2 = n => String(n).padStart(2, '0'), toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); }, toHM = n => p2(Math.floor(n / 60)) + ':' + p2(n % 60);
  // The starter set, as app.js PL_DEFAULTS and mb-lessons, until the school saves its own.
  const DEF = { lead_days: 1, weeks_ahead: 4, step: 30, pay_link: '', types: [{ name: 'Private lesson', minutes: 30, price: 45 }, { name: 'Extended private lesson', minutes: 60, price: 80 }, { name: 'Grading preparation', minutes: 30, price: 50 }],
    rules: 'Please arrive five minutes early, in uniform.\nIf you need to change or cancel, let us know at least 24 hours before so we can offer the time to someone else.\nLessons missed without 24 hours notice are charged in full.\nPlease pay before the lesson.' };
  // Each instructor's weekly hours, in steps, where the lesson fits and doesn't clash. Mirrors mb-lessons.
  function freeTimes(p, teachers, busy, minutes) {
    const out = [], now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes(), step = Math.max(10, Number(p.step) || 30);
    for (let i = Number(p.lead_days) || 0; i <= (Number(p.weeks_ahead) || 4) * 7; i++) {
      const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), d = ymd(d0), day = DAYS[d0.getDay()];
      teachers.forEach(t => (t.hours || []).filter(h => h.day === day).forEach(h => {
        for (let a = toMin(h.from); a + minutes <= toMin(h.to); a += step) {
          if (i === 0 && a <= nowMin) continue;
          const s = toHM(a), e = toHM(a + minutes);
          if (!busy.some(l => l.person_id === t.person_id && l.on_date === d && l.start_time < e && l.end_time > s)) out.push({ date: d, time: s, end: e, who: t.person_id });
        }
      }));
    }
    return out.sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
  }
  function demoCall(b) {
    const db = JSON.parse(localStorage.getItem(DEMOKEY) || 'null');
    if (!db) return { ok: false, error: 'Open the MAM Hub demo first, then this link.' };
    const slugOf = st => st.slug || String(st.brand_name || '').toLowerCase().replace(/\(sample\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const st = (db.school_setup || []).find(x => (SLUG ? slugOf(x) === SLUG : x.school_id === SID)), sid = st && st.school_id;
    const off = { ok: false, error: 'Private lessons aren’t open for online booking right now. Please contact the school.' };
    if (!sid || !(db.school_systems || []).some(x => x.school_id === sid && x.system_key === 'private_lessons' && x.switched_on)) return off;
    const conf = ((db.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, sch = (db.schools || []).find(x => x.id === sid) || {}, p = { ...DEF, ...(conf.privates || {}) };
    const brand = { name: st.brand_name || sch.name, logo: st.logo_url || null, colour: st.colour || '#1f2937', phone: conf.contact_phone || null, email: conf.contact_email || null };
    const name = pid => String(((db.people || []).find(x => x.id === pid) || {}).name || '').replace(/\s*\(sample\)/, '').split(' ')[0];
    const lessons = db.pl_lessons || [], busy = lessons.filter(l => l.school_id === sid && ['booked', 'done'].includes(l.status) && !l.archived);
    const teachers = (db.pl_teachers || []).filter(t => t.school_id === sid && t.active && (t.hours || []).length);
    if (b.act === 'status') {
      const r = lessons.find(x => x.school_id === sid && x.token === b.t);
      if (!r) return { ok: false, error: 'We couldn’t find this booking. Please contact the school.' };
      return { ok: true, brand, rules: p.rules, pay_link: p.pay_link || null, booking: { status: r.status, lesson: r.lesson, on_date: r.on_date, start_time: r.start_time, end_time: r.end_time, student_name: r.student_name, instructor: name(r.person_id), paid: !!r.paid_at } };
    }
    if (p.on !== true || !teachers.length) return off;
    const T2 = teachers.map(t => ({ id: t.person_id, name: name(t.person_id), bio: t.bio || '' }));
    if (b.act === 'get') return { ok: true, brand, rules: p.rules, types: p.types, teachers: T2, free: p.types.map(x => freeTimes(p, teachers, busy, x.minutes)) };
    if (b.act !== 'book') return { ok: false, error: 'Unknown request.' };
    const ty = p.types[b.type]; if (!ty) return { ok: false, error: 'Choose a lesson.' };
    const s = freeTimes(p, teachers, busy, ty.minutes).find(x => x.date === b.date && x.time === b.time && x.who === b.who);
    if (!s) return { ok: false, error: 'Sorry, that time has just been taken. Please choose another.' };
    const now = new Date().toISOString(), id = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2)), token = id();
    lessons.push({ id: id(), school_id: sid, token, person_id: s.who, lesson: ty, on_date: s.date, start_time: s.time, end_time: s.end, status: 'booked', student_name: b.student_name, student_age: b.student_age || null,
      parent_name: b.parent_name, mobile: b.mobile, email: b.email || null, notes: b.notes || null, worked_on: null, staff_notes: null, paid_at: null, agreed_at: now, source: 'online', archived: false, created_at: now, created_by: null, updated_at: now, updated_by: null });
    db.pl_lessons = lessons; localStorage.setItem(DEMOKEY, JSON.stringify(db));
    return { ok: true, token, pay_link: p.pay_link || null };
  }
  async function call(body) {
    body = { ...body, s: SLUG }; if (T) body.t = T;
    if (DEMO) return demoCall(body);
    if (body.act === 'book') body = Object.assign({ once: window.onceKey('lessons', body) }, body);
    try {
      const res = await fetch(cfg.supabaseUrl + '/functions/v1/mb-lessons', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey }, body: JSON.stringify(body) });
      return await res.json();
    } catch (_) { return { ok: false, error: 'Couldn’t reach the school. Check your connection and try again.' }; }
  }

  // ---------- page ----------
  function brand(b, what) {
    const c = /^#[0-9a-f]{6}$/i.test(b.colour || '') ? b.colour : '#1f2937', [r, g, bl] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
    document.documentElement.style.setProperty('--brand', c);
    document.documentElement.style.setProperty('--on', 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.6 ? '#111827' : '#fff');
    document.title = (b.name || 'Your school') + ': ' + what;
    $('#top').innerHTML = `${b.logo && /^https:\/\//.test(b.logo) ? `<img src="${esc(b.logo)}" alt="">` : ''}<b>${esc(b.name || '')}</b>`;
  }
  const contactLine = () => R && R.brand && (R.brand.phone || R.brand.email) ? `<p class="small muted">Questions? ${[R.brand.phone && `Call <a href="tel:${esc(R.brand.phone)}">${esc(R.brand.phone)}</a>`, R.brand.email && `email <a href="mailto:${esc(R.brand.email)}">${esc(R.brand.email)}</a>`].filter(Boolean).join(' or ')}.</p>` : '';
  const fail = msg => { $('#main').innerHTML = `<div class="card"><h1>Sorry</h1><p>${esc(msg)}</p>${contactLine()}</div>`; };
  const myLink = t => (SLUG ? `/${SLUG}/lessons/${t}` : `lessons.html?s=${encodeURIComponent(SID)}&t=${t}`) + (DEMO ? (SLUG ? '?' : '&') + 'demo=1' : '');
  const tname = id => (R.teachers.find(t => t.id === id) || {}).name || '';

  function keep() { const f = $('#f'); if (!f) return; ['student_name', 'student_age', 'parent_name', 'mobile', 'email', 'notes'].forEach(k => { S.form[k] = f.elements[k].value; }); S.form.agree = f.elements.agree.checked; MBKeep.put(S); }
  function book() {
    const F = S.form, free = S.type == null ? [] : (R.free[S.type] || []).filter(x => !S.who || x.who === S.who);
    // With "anyone", one button per start time: the first instructor free then.
    const slots = []; free.forEach(x => { if (!slots.some(y => y.date === x.date && y.time === x.time)) slots.push(x); });
    const dates = [...new Set(slots.map(x => x.date))]; if (!dates.includes(S.date)) S.date = '';
    const times = slots.filter(x => x.date === S.date);
    $('#main').innerHTML = `<form id="f" class="card" novalidate><h1>Book a private lesson</h1><p class="muted">One-on-one time with one of our instructors.</p>
      <h2>1. Choose a lesson</h2>${R.types.map((t, i) => `<label class="pkg"><input type="radio" name="type" value="${i}"${S.type === i ? ' checked' : ''}><b>${esc(t.name)}</b><span class="price">${money(t.price)}</span><div class="small muted">${t.minutes} minutes</div></label>`).join('')}
      ${S.type != null ? `<h2>2. Choose an instructor</h2><label>Instructor<select id="who"><option value="">Anyone</option>${R.teachers.map(t => `<option value="${t.id}"${t.id === S.who ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
        ${S.who && (R.teachers.find(t => t.id === S.who) || {}).bio ? `<p class="small muted">${esc(R.teachers.find(t => t.id === S.who).bio)}</p>` : ''}
        <h2>3. Choose a day and time</h2>${dates.length ? `<label>Day<select id="day"><option value="">Choose a day</option>${dates.map(d => `<option value="${d}"${d === S.date ? ' selected' : ''}>${esc(fmtS(d))}</option>`).join('')}</select></label>
        ${S.date ? `<div class="times" role="group" aria-label="Start times">${times.map(x => `<button type="button" data-slot="${x.date}|${x.time}|${x.who}" aria-pressed="${!!S.slot && S.slot.time === x.time && S.slot.date === x.date}">${esc(hm(x.time))}${S.who ? '' : ` <span class="small">${esc(tname(x.who))}</span>`}</button>`).join('')}</div>` : ''}`
        : '<p class="muted">No free times for this lesson right now. Please contact the school.</p>'}` : ''}
      <h2>${S.type != null ? '4' : '2'}. About the lesson</h2>
      <div class="two"><label>Student’s name<input name="student_name" value="${esc(F.student_name || '')}" autocomplete="off"></label><label>Age<input name="student_age" type="number" min="1" max="99" inputmode="numeric" value="${esc(F.student_age || '')}"></label></div>
      <div class="two"><label>Your name<input name="parent_name" autocomplete="name" value="${esc(F.parent_name || '')}"></label><label>Mobile<input name="mobile" type="tel" autocomplete="tel" value="${esc(F.mobile || '')}"></label></div>
      <label>Email <span class="small muted">(optional)</span><input name="email" type="email" autocomplete="email" value="${esc(F.email || '')}"></label>
      <label>What would you like to work on? <span class="small muted">(optional)</span><textarea name="notes" rows="2">${esc(F.notes || '')}</textarea></label>
      ${R.rules ? `<h2>Rules</h2><div class="terms">${esc(R.rules)}</div>` : ''}
      <label class="check"><input type="checkbox" name="agree"${F.agree ? ' checked' : ''}> I’ve read and agree to the rules.</label>
      <p id="err" class="err" role="alert"></p><div class="row"><button class="pri" type="submit">Book the lesson</button></div>${contactLine()}</form>`;
    const f = $('#f'); MBKeep.put(S); f.addEventListener('input', keep);
    f.querySelectorAll('[name=type]').forEach(x => x.addEventListener('change', () => { keep(); S.type = Number(x.value); S.slot = null; book(); }));
    $('#who') && $('#who').addEventListener('change', e => { keep(); S.who = e.target.value; S.slot = null; book(); $('#who').focus(); });
    $('#day') && $('#day').addEventListener('change', e => { keep(); S.date = e.target.value; S.slot = null; book(); $('#day').focus(); });
    f.querySelectorAll('[data-slot]').forEach(b => b.addEventListener('click', () => { keep(); const [date, time, who] = b.dataset.slot.split('|'); S.slot = { date, time, who }; book(); }));
    f.addEventListener('submit', async e => {
      e.preventDefault(); keep(); const F2 = S.form, err = $('#err'), btn = f.querySelector('[type=submit]');
      const miss = S.type == null ? 'Choose a lesson.' : !S.slot ? 'Choose a day and a start time.' : !String(F2.student_name || '').trim() ? 'Add the student’s name.' : !String(F2.parent_name || '').trim() ? 'Add your name.'
        : String(F2.mobile || '').replace(/\D/g, '').length < 8 ? 'Add your mobile number.' : !F2.agree ? 'Tick the box to agree to the rules.' : '';
      if (miss) { err.textContent = miss; return; }
      err.textContent = ''; btn.disabled = true; btn.textContent = 'Booking…';
      const r = await call({ act: 'book', type: S.type, date: S.slot.date, time: S.slot.time, who: S.slot.who, student_name: F2.student_name.trim(), student_age: F2.student_age ? Number(F2.student_age) : null,
        parent_name: F2.parent_name.trim(), mobile: F2.mobile.trim(), email: (F2.email || '').trim(), notes: (F2.notes || '').trim(), agree: true });
      if (!r.ok) { btn.disabled = false; btn.textContent = 'Book the lesson'; if (/taken/.test(r.error || '')) { const g = await call({ act: 'get' }); if (g.ok) { R = { ...R, ...g }; S.slot = null; book(); $('#err').textContent = r.error; return; } } err.textContent = r.error || 'Something went wrong. Please try again.'; return; }
      MBKeep.clear();
      const t = R.types[S.type];
      $('#main').innerHTML = `<div class="card"><h1>You’re booked in.</h1><p>${esc(F2.student_name)}: ${esc(t.name)} with ${esc(tname(S.slot.who))}, ${esc(fmtD(S.slot.date))} at ${esc(hm(S.slot.time))}.</p>
        ${MBPay.can(r.pay_link) && t.price ? `<p>Please pay ${money(t.price)} before the lesson:</p>${MBPay.btn('lessons', r.token, 'Pay now', r.pay_link, myLink(r.token))}` : ''}
        <p class="small muted">Keep this page to see your booking any time: <a href="${esc(myLink(r.token))}">your booking</a>.</p>${contactLine()}</div>`;
      scrollTo(0, 0);
    });
  }
  function status() {
    const b = R.booking, l = b.lesson || {}, ST = { booked: 'Booked', done: 'Thanks for coming in', no_show: 'Missed', cancelled: 'This lesson was cancelled' };
    $('#main').innerHTML = `<div class="card">${MBPay.msg}<h1>${esc(b.student_name)}: ${esc(l.name || 'private lesson')}</h1><p class="${b.status === 'cancelled' ? 'err' : 'ok'}"><b>${esc(ST[b.status] || '')}</b></p>
      <dl class="facts"><dt>When</dt><dd>${esc(fmtD(b.on_date))}, ${esc(hm(b.start_time))} to ${esc(hm(b.end_time))}</dd><dt>With</dt><dd>${esc(b.instructor)}</dd>${l.price != null ? `<dt>Price</dt><dd>${money(l.price)}${b.paid ? ', paid' : ''}</dd>` : ''}</dl>
      ${!b.paid && b.status === 'booked' && MBPay.can(R.pay_link) && l.price ? MBPay.btn('lessons', T, 'Pay now', R.pay_link) : ''}
      ${R.rules && b.status === 'booked' ? `<h2>Rules</h2><div class="terms">${esc(R.rules)}</div>` : ''}${contactLine()}</div>`;
  }

  (async () => {
    if (!SLUG && !SID) return fail('This link isn’t right. Please contact the school.');
    await MBPay.init(SLUG || SID, 'lessons', T);
    R = await call({ act: T ? 'status' : 'get' });
    if (R.brand) brand(R.brand, T ? 'your lesson' : 'private lessons'); else $('#top').innerHTML = '<b>Private lessons</b>';
    if (!R.ok) return fail(R.error || 'This page isn’t available.');
    if (T) return status();
    const k = MBKeep.get(); if (k) { S = { ...S, ...k }; if (!R.types[S.type]) S.type = null; if (S.who && !R.teachers.some(t => t.id === S.who)) S.who = '';
      if (S.slot && !((R.free || [])[S.type] || []).some(x => x.date === S.slot.date && x.time === S.slot.time && x.who === S.slot.who)) S.slot = null; }
    if (R.types.length === 1) S.type = 0;
    return book();
  })();
})();
