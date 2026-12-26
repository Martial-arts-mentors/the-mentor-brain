// The school's holiday camp booking page: /<slug>/camp, and each family's own booking page: /<slug>/camp/<token>.
// Shows the school's own name and colours only. Talks to the mb-camp edge function, which books only days with places
// left and shows a family only their own booking. No card details are taken here: after booking, families go to the
// school's own payment page. In the demo (?demo=1) it uses the demo data in this browser instead, and nothing is sent.
(function () {
  const P = /^\/([a-z0-9-]{1,40})\/camp(?:\/([0-9a-f-]{36}))?\/?$/i.exec(location.pathname);
  const q = new URLSearchParams(location.search), SLUG = P ? P[1] : '', T = P ? P[2] || '' : q.get('t') || '', SID = P ? '' : q.get('s') || '', DEMO = q.has('demo');
  const cfg = window.MB_CONFIG || {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dt = d => new Date(d + 'T00:00:00');
  const fmtD = d => (d ? dt(d).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
  const fmtS = d => dt(d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  const range = ds => (ds.length === 1 ? fmtD(ds[0]) : `${fmtS(ds[0])} to ${fmtS(ds[ds.length - 1])}`);
  const hm = t => { const [h, m] = String(t || '').split(':').map(Number); return isNaN(h) ? t : `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
  const money = n => (n == null || n === '' ? '' : '$' + Number(n).toFixed(2).replace(/\.00$/, ''));
  // What one child costs: the whole-camp price when every day is booked, otherwise the day price for each day. As mb-camp.
  const each = (c, n) => (c.price_all != null && n === c.all_days ? Number(c.price_all) : (Number(c.price_day) || 0) * n);
  let R = null, S = { camp: null, days: [], kids: [{}], form: {} };

  // ---------- talking to the school ----------
  const DEMOKEY = !DEMO ? '' : Object.keys(localStorage).filter(k => /^mentor-brain-demo-v\d+$/.test(k)).sort((a, b) => b.split('-v')[1] - a.split('-v')[1])[0] || 'mentor-brain-demo-none';
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const RULES = 'Drop off from 15 minutes before the start, and pick up by 15 minutes after the finish.\nPack a lunch, two snacks and a water bottle. We are a nut-free space.\nWear comfortable clothes. No shoes on the mats.\nOnly you and the people you list can collect your child. We will ask for ID if we do not know them.\nTell us about any medical needs or allergies before the first day.\nPlease pay in full before the camp starts.';
  function demoCall(b) {
    const db = JSON.parse(localStorage.getItem(DEMOKEY) || 'null');
    if (!db) return { ok: false, error: 'Open the MAM Hub demo first, then this link.' };
    const slugOf = st => st.slug || String(st.brand_name || '').toLowerCase().replace(/\(sample\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const st = (db.school_setup || []).find(x => (SLUG ? slugOf(x) === SLUG : x.school_id === SID)), sid = st && st.school_id;
    const off = { ok: false, error: 'Holiday camp bookings aren’t open online right now. Please contact the school.' };
    if (!sid || !(db.school_systems || []).some(x => x.school_id === sid && x.system_key === 'holiday_camp' && x.switched_on)) return off;
    const conf = ((db.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, sch = (db.schools || []).find(x => x.id === sid) || {}, rules = (conf.camp || {}).rules || RULES;
    const brand = { name: st.brand_name || sch.name, logo: st.logo_url || null, colour: st.colour || '#1f2937', phone: conf.contact_phone || null, email: conf.contact_email || null };
    const camps = (db.hc_camps || []).filter(c => c.school_id === sid && !c.archived), bks = db.hc_bookings || [], today = ymd(new Date());
    const on = (cid, d) => bks.filter(x => x.camp_id === cid && x.status === 'booked' && !x.archived && x.days.includes(d)).reduce((n, x) => n + x.kids.length, 0);
    const show = c => ({ id: c.id, name: c.name, about: c.about, ages: c.ages, start_time: c.start_time, end_time: c.end_time, price_day: c.price_day, price_all: c.price_all, all_days: c.days.length,
      days: c.days.filter(d => d >= today).map(d => ({ date: d, left: Math.max(0, c.places - on(c.id, d)) })) });
    if (b.act === 'status') {
      const r = bks.find(x => x.school_id === sid && x.token === b.t), c = r && camps.concat(db.hc_camps || []).find(x => x.id === r.camp_id);
      if (!r || !c) return { ok: false, error: 'We couldn’t find this booking. Please contact the school.' };
      return { ok: true, brand, rules, pay_link: c.pay_link || null, camp: { name: c.name, start_time: c.start_time, end_time: c.end_time },
        booking: { status: r.status, kids: r.kids.map(k => k.name), days: r.days, whole: r.whole, total: r.total, paid: !!r.paid_at } };
    }
    const open = camps.filter(c => c.open).map(show).filter(c => c.days.length);
    if (b.act === 'get') return open.length ? { ok: true, brand, rules, camps: open } : { ...off, brand };
    if (b.act !== 'book') return { ok: false, error: 'Unknown request.' };
    const c = camps.find(x => x.id === b.camp && x.open), sc = c && show(c);
    if (!c) return { ok: false, error: 'This camp isn’t taking bookings now.' };
    const days = [...new Set(b.days)].sort(), kids = b.kids;
    if (!days.length || days.some(d => !sc.days.some(x => x.date === d))) return { ok: false, error: 'Choose the days again.' };
    const full = days.find(d => sc.days.find(x => x.date === d).left < kids.length);
    if (full) return { ok: false, error: `Sorry, ${fmtS(full)} has just filled up. Please choose other days.` };
    const now = new Date().toISOString(), id = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2)), token = id(), total = each(sc, days.length) * kids.length;
    bks.push({ id: id(), school_id: sid, camp_id: c.id, token, status: 'booked', kids, days, whole: days.length === c.days.length, total, parent_name: b.parent_name, mobile: b.mobile, email: b.email || null,
      pickup: b.pickup || null, photo_ok: !!b.photo_ok, notes: b.notes || null, staff_notes: null, attendance: {}, paid_at: null, agreed_at: now, source: 'online', archived: false, created_at: now, created_by: null, updated_at: now, updated_by: null });
    db.hc_bookings = bks; localStorage.setItem(DEMOKEY, JSON.stringify(db));
    return { ok: true, token, total, pay_link: c.pay_link || null };
  }
  async function call(body) {
    body = { ...body, s: SLUG }; if (T) body.t = T;
    if (DEMO) return demoCall(body);
    if (body.act === 'book') body = Object.assign({ once: window.onceKey('camp', body) }, body);
    try {
      const res = await fetch(cfg.supabaseUrl + '/functions/v1/mb-camp', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey }, body: JSON.stringify(body) });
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
  const myLink = t => (SLUG ? `/${SLUG}/camp/${t}` : `camp.html?s=${encodeURIComponent(SID)}&t=${t}`) + (DEMO ? (SLUG ? '?' : '&') + 'demo=1' : '');
  const camp = () => R.camps.find(c => c.id === S.camp);

  function keep() {
    const f = $('#f'); if (!f) return;
    S.days = [...f.querySelectorAll('[name=day]:checked')].map(x => x.value);
    S.kids = [...f.querySelectorAll('.kid')].map(k => ({ name: k.querySelector('[data-k=name]').value, age: k.querySelector('[data-k=age]').value, medical: k.querySelector('[data-k=medical]').value }));
    ['parent_name', 'mobile', 'email', 'pickup', 'notes'].forEach(k => { S.form[k] = f.elements[k].value; }); S.form.photo_ok = f.elements.photo_ok.checked; S.form.agree = f.elements.agree.checked; MBKeep.put(S);
  }
  function totalLine() {
    const c = camp(), kids = S.kids.filter(k => String(k.name || '').trim()).length || 1, n = S.days.length;
    if (!n) return 'Choose the days to see the price.';
    return `<span class="total">${money(each(c, n) * kids)}</span> <span class="muted small">for ${kids} child${kids === 1 ? '' : 'ren'}, ${n} day${n === 1 ? '' : 's'}${c.price_all != null && n === c.all_days ? ' (whole camp price)' : ''}</span>`;
  }
  function pickCamp() {
    $('#main').innerHTML = `<div class="card"><h1>Holiday camps</h1><p class="muted">Choose a camp to see the days and book.</p>${R.camps.map(c => { const left = c.days.reduce((n, d) => n + d.left, 0);
      return `<div class="kid"><h2>${esc(c.name)}</h2><p class="small"><b>${esc(range(c.days.map(d => d.date)))}</b>, ${esc(hm(c.start_time))} to ${esc(hm(c.end_time))}${c.ages ? ', ages ' + esc(c.ages) : ''}</p>
        ${c.about ? `<p class="small">${esc(c.about)}</p>` : ''}<p class="small muted">${[c.price_day != null && money(c.price_day) + ' a day', c.price_all != null && money(c.price_all) + ' for the whole camp'].filter(Boolean).join(' or ')}</p>
        <div class="row">${left ? `<button class="pri" data-camp="${c.id}">Book this camp</button>` : '<b>Full</b>'}</div></div>`; }).join('')}${contactLine()}</div>`;
    document.querySelectorAll('[data-camp]').forEach(b => b.addEventListener('click', () => { if (S.camp !== b.dataset.camp) S.days = []; S.camp = b.dataset.camp; history.pushState({ camp: S.camp, from: true }, ''); book(); scrollTo(0, 0); }));
  }
  function book() {
    const c = camp(), F = S.form;
    $('#main').innerHTML = `<form id="f" class="card" novalidate>${R.camps.length > 1 ? '<p><a href="#" id="back">← All camps</a></p>' : ''}<h1>${esc(c.name)}</h1>
      <p class="muted">${esc(hm(c.start_time))} to ${esc(hm(c.end_time))}${c.ages ? ', ages ' + esc(c.ages) : ''}. ${c.about ? esc(c.about) : ''}</p>
      <h2>1. Choose the days</h2>${c.days.every(d => d.left) ? '<button type="button" id="all">Every day</button>' : ''}
      <div class="days">${c.days.map(d => `<label class="${d.left ? '' : 'full'}"><input type="checkbox" name="day" value="${d.date}"${S.days.includes(d.date) ? ' checked' : ''}${d.left ? '' : ' disabled'}><span>${esc(fmtS(d.date))}<small>${d.left ? (d.left <= 5 ? d.left + ' places left' : 'Places left') : 'Full'}</small></span></label>`).join('')}</div>
      <h2>2. Your children</h2>${S.kids.map((k, i) => `<div class="kid"><div class="two"><label>Child’s name<input data-k="name" value="${esc(k.name || '')}" autocomplete="off"></label><label>Age<input data-k="age" type="number" min="1" max="18" inputmode="numeric" value="${esc(k.age || '')}"></label></div>
        <label>Medical needs or allergies <span class="small muted">(leave blank if none)</span><input data-k="medical" value="${esc(k.medical || '')}"></label>${i ? `<button type="button" class="small" data-rm="${i}">Remove</button>` : ''}</div>`).join('')}
      ${S.kids.length < 6 ? '<button type="button" id="addkid">Add another child</button>' : ''}
      <h2>3. Your details</h2><div class="two"><label>Your name<input name="parent_name" autocomplete="name" value="${esc(F.parent_name || '')}"></label><label>Mobile<input name="mobile" type="tel" autocomplete="tel" value="${esc(F.mobile || '')}"></label></div>
      <label>Email <span class="small muted">(optional)</span><input name="email" type="email" autocomplete="email" value="${esc(F.email || '')}"></label>
      <label>Who else can collect them <span class="small muted">(names and how they’re related)</span><input name="pickup" value="${esc(F.pickup || '')}"></label>
      <label>Anything else we should know<textarea name="notes" rows="2">${esc(F.notes || '')}</textarea></label>
      <label class="check"><input type="checkbox" name="photo_ok"${F.photo_ok ? ' checked' : ''}> We can take photos of my children at camp to share with families and on our pages.</label>
      ${R.rules ? `<h2>Camp rules</h2><div class="terms">${esc(R.rules)}</div>` : ''}
      <label class="check"><input type="checkbox" name="agree"${F.agree ? ' checked' : ''}> I’ve read and agree to the camp rules.</label>
      <p id="tot">${totalLine()}</p><p id="err" class="err" role="alert"></p><div class="row"><button class="pri" type="submit">Book</button></div>${contactLine()}</form>`;
    const f = $('#f');
    if ($('#back')) $('#back').addEventListener('click', e => { e.preventDefault(); if (history.state && history.state.from) return history.back(); keep(); history.replaceState(null, ''); pickCamp(); });
    if ($('#all')) $('#all').addEventListener('click', () => { f.querySelectorAll('[name=day]').forEach(x => { x.checked = true; }); keep(); $('#tot').innerHTML = totalLine(); });
    $('#addkid') && $('#addkid').addEventListener('click', () => { keep(); S.kids.push({}); book(); f.querySelectorAll('.kid [data-k=name]'); const n = document.querySelectorAll('.kid [data-k=name]'); n[n.length - 1].focus(); });
    f.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { keep(); S.kids.splice(Number(b.dataset.rm), 1); book(); }));
    f.addEventListener('input', () => { keep(); $('#tot').innerHTML = totalLine(); });
    f.addEventListener('change', () => { keep(); $('#tot').innerHTML = totalLine(); });
    f.addEventListener('submit', async e => {
      e.preventDefault(); keep(); const err = $('#err'), btn = f.querySelector('[type=submit]'), kids = S.kids.map(k => ({ name: String(k.name || '').trim(), age: k.age ? Number(k.age) : null, medical: String(k.medical || '').trim() })).filter(k => k.name);
      const miss = !S.days.length ? 'Choose at least one day.' : !kids.length ? 'Add your child’s name.' : !String(S.form.parent_name || '').trim() ? 'Add your name.'
        : String(S.form.mobile || '').replace(/\D/g, '').length < 8 ? 'Add your mobile number.' : !S.form.agree ? 'Tick the box to agree to the camp rules.' : '';
      if (miss) { err.textContent = miss; return; }
      err.textContent = ''; btn.disabled = true; btn.textContent = 'Booking…';
      const r = await call({ act: 'book', camp: c.id, days: S.days, kids, parent_name: S.form.parent_name.trim(), mobile: S.form.mobile.trim(), email: (S.form.email || '').trim(), pickup: (S.form.pickup || '').trim(),
        notes: (S.form.notes || '').trim(), photo_ok: !!S.form.photo_ok, agree: true });
      if (!r.ok) { btn.disabled = false; btn.textContent = 'Book'; if (/filled up/.test(r.error || '')) { const g = await call({ act: 'get' }); if (g.ok) { R = { ...R, ...g }; if (camp()) { book(); $('#err').textContent = r.error; return; } } } err.textContent = r.error || 'Something went wrong. Please try again.'; return; }
      MBKeep.clear(); const got = S.days; S = { camp: null, days: [], kids: [{}], form: {} };
      $('#main').innerHTML = `<div class="card"><h1>You’re booked in.</h1>
        <p>${esc(kids.map(k => k.name).join(' and '))}: ${esc(c.name)}, ${esc(got.length === c.all_days ? 'every day, ' + range(got) : got.map(fmtS).join(', '))}. The total is <b>${money(r.total)}</b>.</p>
        ${MBPay.can(r.pay_link) ? `<p>Please pay before the camp starts:</p>${MBPay.btn('camp', r.token, 'Pay now', r.pay_link, myLink(r.token))}` : '<p>The school will be in touch about payment.</p>'}
        <p class="small muted">Keep this page to see your booking any time: <a href="${esc(myLink(r.token))}">your booking</a>.</p>${contactLine()}</div>`;
      scrollTo(0, 0);
    });
  }
  function status() {
    const b = R.booking, c = R.camp;
    $('#main').innerHTML = `<div class="card">${MBPay.msg}<h1>${esc(c.name)}</h1><p class="${b.status === 'cancelled' ? 'err' : 'ok'}"><b>${b.status === 'cancelled' ? 'This booking was cancelled' : 'Booked'}</b></p>
      <dl class="facts"><dt>Who</dt><dd>${esc(b.kids.join(', '))}</dd><dt>Days</dt><dd>${esc(b.whole ? 'Every day, ' + range(b.days) : b.days.map(fmtS).join(', '))}</dd><dt>Times</dt><dd>${esc(hm(c.start_time))} to ${esc(hm(c.end_time))}</dd>
        <dt>Total</dt><dd>${money(b.total)}${b.paid ? ', paid' : ''}</dd></dl>
      ${!b.paid && b.status !== 'cancelled' && MBPay.can(R.pay_link) ? MBPay.btn('camp', T, 'Pay now', R.pay_link) : ''}
      ${R.rules && b.status !== 'cancelled' ? `<h2>Camp rules</h2><div class="terms">${esc(R.rules)}</div>` : ''}${contactLine()}</div>`;
  }

  (async () => {
    if (!SLUG && !SID) return fail('This link isn’t right. Please contact the school.');
    await MBPay.init(SLUG || SID, 'camp', T);
    R = await call({ act: T ? 'status' : 'get' });
    if (R.brand) brand(R.brand, T ? 'your camp booking' : 'holiday camps'); else $('#top').innerHTML = '<b>Holiday camps</b>';
    if (!R.ok) return fail(R.error || 'This page isn’t available.');
    if (T) return status();
    const k = MBKeep.get(); if (k) { S = { ...S, ...k }; const c = camp(); S.days = c ? S.days.filter(d => c.days.some(x => x.date === d && x.left)) : []; }
    // Back from a camp goes to the list of camps, with anything typed kept.
    if (R.camps.length > 1) { addEventListener('popstate', () => { keep(); const st = history.state; if (st && st.camp && R.camps.some(c => c.id === st.camp)) { S.camp = st.camp; book(); } else pickCamp(); scrollTo(0, 0); });
      if (history.state && history.state.camp && camp()) return book(); }
    if (R.camps.length === 1) { S.camp = R.camps[0].id; return book(); }
    return pickCamp();
  })();
})();
