// The school's birthday party booking page: /<slug>/party, and each family's own booking page: /<slug>/party/<token>.
// Shows the school's own name and colours only. Talks to the mb-party edge function, which only adds a request
// (the school confirms it) and shows a family only their own booking. No card details are taken here: after booking,
// families go to the school's own payment page for the deposit. In the demo (?demo=1) it uses the demo data in this
// browser instead, and nothing is sent.
(function () {
  const P = /^\/([a-z0-9-]{1,40})\/party(?:\/([0-9a-f-]{36}))?\/?$/i.exec(location.pathname);
  const q = new URLSearchParams(location.search), SLUG = P ? P[1] : '', T = P ? P[2] || '' : q.get('t') || '', SID = P ? '' : q.get('s') || '', DEMO = q.has('demo');
  const cfg = window.MB_CONFIG || {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dt = d => new Date(d + 'T00:00:00');
  const fmtD = d => (d ? dt(d).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const fmtS = d => dt(d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  const hm = t => { const [h, m] = String(t || '').split(':').map(Number); return isNaN(h) ? t : `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
  const money = n => (n == null || n === '' ? '' : '$' + Number(n).toFixed(2).replace(/\.00$/, ''));
  let R = null, pick = { pkg: null, date: '', time: '' };

  // ---------- talking to the school ----------
  const DEMOKEY = !DEMO ? '' : Object.keys(localStorage).filter(k => /^mentor-brain-demo-v\d+$/.test(k)).sort((a, b) => b.split('-v')[1] - a.split('-v')[1])[0] || 'mentor-brain-demo-none';
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // The starter set, as app.js PARTY_DEFAULTS and mb-party, until the school saves its own.
  const DEF = {
    on: false, lead_days: 7, weeks_ahead: 12, deposit_link: '', blackouts: [],
    packages: [
      { name: 'Party Starter', minutes: 60, kids: 12, price: 249, deposit: 100, about: 'An hour of martial arts games and drills led by our instructors, then time in the party area for food and cake.' },
      { name: 'Black Belt Party', minutes: 90, kids: 20, price: 349, deposit: 100, about: 'Ninety minutes with two instructors: games, board breaking for the birthday child, a certificate, and time in the party area.' }],
    slots: [{ day: 'Sat', time: '11:00' }, { day: 'Sat', time: '13:30' }, { day: 'Sun', time: '10:00' }, { day: 'Sun', time: '12:30' }],
    rules: 'Your booking is held once the deposit is paid. The balance is due on the day.\nPlease tell us the final number of children and any allergies three days before.\nAn adult stays with the group for the whole party.\nYou bring the food and cake; we look after the activities and clean up the mats.\nIf you need to move the date, let us know at least seven days before and we will move your deposit.'
  };
  // Mirrors mb-party: each weekly time from lead_days ahead to weeks_ahead out, less closed days and times already taken.
  function freeTimes(p, taken) {
    const out = [], now = new Date();
    for (let i = Number(p.lead_days) || 0; i <= (Number(p.weeks_ahead) || 12) * 7; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), s = ymd(d);
      if ((p.blackouts || []).includes(s)) continue;
      (p.slots || []).filter(x => x.day === DAYS[d.getDay()]).forEach(x => { if (!taken.has(s + ' ' + x.time)) out.push({ date: s, time: x.time }); });
    }
    return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }
  function demoCall(b) {
    const db = JSON.parse(localStorage.getItem(DEMOKEY) || 'null');
    if (!db) return { ok: false, error: 'Open the MAM Hub demo first, then this link.' };
    const slugOf = st => st.slug || String(st.brand_name || '').toLowerCase().replace(/\(sample\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const st = (db.school_setup || []).find(x => (SLUG ? slugOf(x) === SLUG : x.school_id === SID)), sid = st && st.school_id;
    const has = sid && (db.school_systems || []).some(x => x.school_id === sid && x.system_key === 'birthday_party' && x.switched_on);
    const conf = ((db.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, p = { ...DEF, ...(conf.party || {}) };
    const off = { ok: false, error: 'Party bookings aren’t open online right now. Please contact the school.' };
    if (!has) return off;
    const sch = (db.schools || []).find(x => x.id === sid) || {};
    const brand = { name: st.brand_name || sch.name, logo: st.logo_url || null, colour: st.colour || '#1f2937', phone: conf.contact_phone || null, email: conf.contact_email || null };
    db.bp_bookings = db.bp_bookings || [];
    const live = db.bp_bookings.filter(x => x.school_id === sid && x.status !== 'cancelled' && !x.archived), taken = new Set(live.map(x => x.party_on + ' ' + x.start_time));
    if (b.act === 'status') {
      const r = db.bp_bookings.find(x => x.school_id === sid && x.token === b.t);
      if (!r) return { ok: false, error: 'We couldn’t find this booking. Please contact the school.' };
      return { ok: true, brand, deposit_link: p.deposit_link || null, rules: p.rules || '', booking: { status: r.status, package: r.package, party_on: r.party_on, start_time: r.start_time, child_name: r.child_name, kids: r.kids, deposit_paid: !!r.deposit_paid_at, paid: !!r.paid_at } };
    }
    if (p.on !== true) return off;
    if (b.act === 'get') return { ok: true, brand, packages: p.packages, free: freeTimes(p, taken), rules: p.rules || '', deposit: !!p.deposit_link };
    if (b.act !== 'book') return { ok: false, error: 'Unknown request.' };
    const pkg = p.packages[b.pkg];
    if (!pkg) return { ok: false, error: 'Choose a package.' };
    if (!freeTimes(p, taken).some(x => x.date === b.date && x.time === b.time)) return { ok: false, error: 'Sorry, that time has just been taken. Please choose another.' };
    const now = new Date().toISOString(), id = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2)), token = id();
    db.bp_bookings.push({ id: id(), school_id: sid, token, status: 'requested', package: pkg, party_on: b.date, start_time: b.time, child_name: b.child_name, child_age: b.child_age || null, kids: b.kids || null,
      parent_name: b.parent_name, mobile: b.mobile, email: b.email || null, notes: b.notes || null, staff_notes: null, staff_ids: [], checklist: {}, deposit_paid_at: null, paid_at: null, agreed_at: now,
      family_id: null, source: 'online', archived: false, created_at: now, created_by: null, updated_at: now, updated_by: null });
    localStorage.setItem(DEMOKEY, JSON.stringify(db));
    return { ok: true, token, deposit_link: p.deposit_link || null };
  }
  async function call(body) {
    body = { ...body, s: SLUG, sid: SID }; if (T) body.t = T;
    if (DEMO) return demoCall(body);
    if (body.act === 'book') body = Object.assign({ once: window.onceKey('party', body) }, body);
    try {
      const res = await fetch(cfg.supabaseUrl + '/functions/v1/mb-party', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey }, body: JSON.stringify(body) });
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
  const myLink = t => (SLUG ? `/${SLUG}/party/${t}` : `party.html?s=${encodeURIComponent(SID)}&t=${t}`) + (DEMO ? (SLUG ? '?' : '&') + 'demo=1' : '');

  function book() {
    const pk = R.packages || [], free = R.free || [], dates = [...new Set(free.map(x => x.date))];
    if (!pk.length || !free.length) return fail('There are no party times free online right now. Please contact the school and they will find you a time.');
    if (pick.date && !dates.includes(pick.date)) pick.date = '';
    const times = free.filter(x => x.date === pick.date);
    $('#main').innerHTML = `<form id="f" class="card" novalidate><h1>Book a birthday party</h1><p class="muted">Choose a package and a time, tell us about the birthday child, and we’ll be in touch to confirm.</p>
      <h2>1. Choose a package</h2>${pk.map((p, i) => `<label class="pkg"><input type="radio" name="pkg" value="${i}"${pick.pkg === i ? ' checked' : ''}><b>${esc(p.name)}</b><span class="price">${money(p.price)}</span>
        <div class="small muted">${esc([p.minutes && p.minutes + ' minutes', p.kids && 'up to ' + p.kids + ' kids', p.deposit && money(p.deposit) + ' deposit'].filter(Boolean).join(' · '))}</div>${p.about ? `<div class="small">${esc(p.about)}</div>` : ''}</label>`).join('')}
      <h2>2. Choose a day and time</h2><label>Day<select id="day"><option value="">Choose a day</option>${dates.map(d => `<option value="${d}"${d === pick.date ? ' selected' : ''}>${esc(fmtS(d))}</option>`).join('')}</select></label>
      ${pick.date ? `<div class="times" role="group" aria-label="Start times">${times.map(x => `<button type="button" data-time="${x.time}" aria-pressed="${x.time === pick.time}">${esc(hm(x.time))}</button>`).join('')}</div>` : ''}
      <h2>3. About the party</h2>
      <div class="two"><label>Birthday child’s name<input name="child_name" required autocomplete="off"></label><label>Turning<input name="child_age" type="number" min="1" max="18" inputmode="numeric"></label></div>
      <label>How many kids are coming (about)<input name="kids" type="number" min="1" max="60" inputmode="numeric"></label>
      <div class="two"><label>Your name<input name="parent_name" required autocomplete="name"></label><label>Mobile<input name="mobile" type="tel" required autocomplete="tel"></label></div>
      <label>Email <span class="small muted">(optional)</span><input name="email" type="email" autocomplete="email"></label>
      <label>Anything we should know <span class="small muted">(allergies, a theme, questions)</span><textarea name="notes" rows="3"></textarea></label>
      ${R.rules ? `<h2>Party rules</h2><div class="terms">${esc(R.rules)}</div>` : ''}
      <label class="check"><input type="checkbox" name="agree"> ${R.rules ? 'I’ve read and agree to the party rules.' : 'I understand the school will contact me to confirm this booking.'}</label>
      <p id="err" class="err" role="alert"></p>
      <div class="row"><button class="pri" type="submit">Request this party</button></div>${contactLine()}</form>`;
    const f = $('#f'), keep = () => { const d = Object.fromEntries(new FormData(f)); pick.form = d; MBKeep.put(pick); };
    if (pick.form) Object.entries(pick.form).forEach(([k, v]) => { const el = f.elements[k]; if (el && el.type !== 'radio' && el.type !== 'checkbox') el.value = v; else if (el && el.type === 'checkbox') el.checked = v === 'on'; });
    f.addEventListener('change', e => { if (e.target.name === 'pkg') pick.pkg = Number(e.target.value); if (e.target.id === 'day') { keep(); pick.date = e.target.value; pick.time = ''; book(); $('#day').focus(); } });
    f.addEventListener('input', keep); f.addEventListener('change', () => { if (f.isConnected) keep(); });
    f.querySelectorAll('[data-time]').forEach(b => b.addEventListener('click', () => { keep(); pick.time = b.dataset.time; MBKeep.put(pick); book(); const x = $(`[data-time="${pick.time}"]`); if (x) x.focus(); }));
    f.addEventListener('submit', async e => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(f)), err = $('#err'), btn = f.querySelector('[type=submit]');
      const miss = pick.pkg == null ? 'Choose a package.' : !pick.date || !pick.time ? 'Choose a day and a start time.' : !String(d.child_name || '').trim() ? 'Add the birthday child’s name.'
        : !String(d.parent_name || '').trim() ? 'Add your name.' : String(d.mobile || '').replace(/\D/g, '').length < 8 ? 'Add your mobile number.' : !d.agree ? 'Tick the box to agree first.' : '';
      if (miss) { err.textContent = miss; return; }
      err.textContent = ''; btn.disabled = true; btn.textContent = 'Sending…';
      const r = await call({ act: 'book', pkg: pick.pkg, date: pick.date, time: pick.time, child_name: d.child_name.trim(), child_age: d.child_age ? Number(d.child_age) : null, kids: d.kids ? Number(d.kids) : null,
        parent_name: d.parent_name.trim(), mobile: d.mobile.trim(), email: (d.email || '').trim(), notes: (d.notes || '').trim(), agree: true });
      if (!r.ok) { err.textContent = r.error || 'Something went wrong. Please try again.'; btn.disabled = false; btn.textContent = 'Request this party'; if (/taken/.test(r.error || '')) { const g = await call({ act: 'get' }); if (g.ok) { R = { ...R, ...g }; pick.time = ''; keep(); book(); $('#err').textContent = r.error; } } return; }
      MBKeep.clear();
      const p = R.packages[pick.pkg];
      $('#main').innerHTML = `<div class="card"><h1>Thank you. Your request is in.</h1>
        <p>${esc(d.child_name)}’s party, ${esc(fmtD(pick.date))} at ${esc(hm(pick.time))} (${esc(p.name)}). We’ll hold this time for you and be in touch to confirm.</p>
        ${MBPay.can(r.deposit_link) && p.deposit ? `<p>Pay the ${money(p.deposit)} deposit now to lock it in:</p>${MBPay.btn('party', r.token, 'Pay the deposit', r.deposit_link, myLink(r.token))}` : ''}
        <p class="small muted">Keep this page to see your booking any time: <a href="${esc(myLink(r.token))}">your booking</a>.</p>${contactLine()}</div>`;
      scrollTo(0, 0);
    });
  }
  function status() {
    const b = R.booking, p = b.package || {}, ST = { requested: 'Waiting for the school to confirm', confirmed: 'Booked', done: 'Thank you for celebrating with us', cancelled: 'Cancelled' };
    const owe = b.paid ? 'Paid in full' : b.deposit_paid ? `Deposit paid${p.price ? ', ' + money(Math.max(0, p.price - (p.deposit || 0))) + ' due on the day' : ''}` : p.deposit ? `${money(p.deposit)} deposit to pay` : '';
    $('#main').innerHTML = `<div class="card">${MBPay.msg}<h1>${esc(b.child_name)}’s party</h1><p class="${b.status === 'cancelled' ? 'err' : b.status === 'confirmed' ? 'ok' : 'muted'}"><b>${esc(ST[b.status] || '')}</b></p>
      <dl class="facts"><dt>When</dt><dd>${esc(fmtD(b.party_on))}, ${esc(hm(b.start_time))}</dd><dt>Package</dt><dd>${esc(p.name || '')}${p.minutes ? `, ${p.minutes} minutes` : ''}</dd>
        ${b.kids ? `<dt>Kids</dt><dd>About ${esc(b.kids)}</dd>` : ''}${p.price != null ? `<dt>Price</dt><dd>${money(p.price)}</dd>` : ''}${owe ? `<dt>Payment</dt><dd>${esc(owe)}</dd>` : ''}</dl>
      ${!b.deposit_paid && !b.paid && p.deposit && MBPay.can(R.deposit_link) && b.status !== 'cancelled' && b.status !== 'done' ? MBPay.btn('party', T, 'Pay the deposit', R.deposit_link) : ''}
      ${R.rules && b.status !== 'cancelled' ? `<h2>Party rules</h2><div class="terms">${esc(R.rules)}</div>` : ''}${contactLine()}</div>`;
  }

  (async () => {
    if (!SLUG && !SID) return fail('This link isn’t right. Please contact the school.');
    await MBPay.init(SLUG || SID, 'party', T);
    R = await call({ act: T ? 'status' : 'get' });
    if (!R.ok) { $('#top').innerHTML = '<b>Birthday parties</b>'; return fail(R.error || 'This page isn’t available.'); }
    brand(R.brand, T ? 'your party' : 'birthday parties');
    if (T) return status();
    const k = MBKeep.get(); if (k) { pick = { ...pick, ...k }; if (!(R.packages || [])[pick.pkg]) pick.pkg = null; if (!(R.free || []).some(x => x.date === pick.date && x.time === pick.time)) pick.time = ''; }
    return book();
  })();
})();
