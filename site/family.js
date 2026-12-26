// The page families open from a link their school sends: enrolment (k=enrol), a hold (k=hold) or a cancellation (k=cancel),
// and the school's open joining form (k=join), for its website or the front desk tablet (&desk=1: nothing is kept on the tablet).
// Shows the school's own name and colours only. Talks to the mb-family edge function, which reads and writes only the one
// record the link's token is for. In the demo (?demo=1) it uses the demo data in this browser instead, and nothing is sent.
(function () {
  // From the school's own address (/<slug>/join, /<slug>/enrol/<token> ...) or an older family.html?k=...&t=... link.
  const P = /^\/([a-z0-9-]{1,40})\/(join|enrol|hold|cancel)(?:\/([0-9a-f-]{36}))?\/?$/i.exec(location.pathname);
  const q = new URLSearchParams(location.search), K = P ? P[2] : q.get('k'), T = P ? P[3] || '' : q.get('t'), SLUG = P ? P[1] : '', DEMO = q.has('demo'), JOIN = K === 'join', DESK = JOIN && q.has('desk');
  const DRAFT = 'join-draft-' + (SLUG || T);
  const cfg = window.MB_CONFIG || {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtD = d => (d ? new Date(d + (d.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const money = n => (n == null || n === '' ? '' : '$' + Number(n).toFixed(2).replace(/\.00$/, ''));
  let R = null, step = 0, D = {}, saveT = null;

  // ---------- talking to the school ----------
  const DEMOKEY = !DEMO ? '' : Object.keys(localStorage).filter(k => /^mentor-brain-demo-v\d+$/.test(k)).sort((a, b) => b.split('-v')[1] - a.split('-v')[1])[0] || 'mentor-brain-demo-none', TABLE = { enrol: 'fd_enrolments', hold: 'fd_holds', cancel: 'fd_cancels' };
  function demoCall(b) {
    const db = JSON.parse(localStorage.getItem(DEMOKEY) || 'null');
    if (!db) return { ok: false, error: 'Open the MAM Hub demo first, then this link.' };
    if (JOIN) return demoJoin(db, b);
    const r = (db[TABLE[K]] || []).find(x => x.token === T); if (!r) return { ok: false, error: 'This link has expired or been replaced. Ask the school to send a new one.' };
    const setup = (db.school_setup || []).find(x => x.school_id === r.school_id) || {}, sch = db.schools.find(x => x.id === r.school_id) || {};
    const conf = ((db.hub_config || []).find(x => x.school_id === r.school_id) || {}).cfg || {}, fam = db.fd_families.find(x => x.id === r.family_id) || {};
    const put = () => localStorage.setItem(DEMOKEY, JSON.stringify(db)), now = new Date().toISOString();
    const brand = { name: setup.brand_name || sch.name, logo: setup.logo_url || null, colour: setup.colour || '#1f2937', phone: conf.contact_phone || null, email: conf.contact_email || null };
    const billing = { name: conf.billing_name || null, link: conf.billing_link || null };
    if (b.act === 'get') {
      const ids = K === 'enrol' ? ((r.plan || {}).students || []).map(x => x.id) : r.student_ids;
      const kids = db.os_students.filter(x => ids.includes(x.id));
      if (K === 'enrol') { const terms = (db.fd_terms || []).find(x => x.id === r.terms_id);
        return { ok: true, brand, status: r.status, signed: !!r.signed_at, plan: r.plan, draft: r.draft || {}, family: fam, students: kids, terms, programs: (setup.programs || []).map(p => p.name), heard: conf.heard || ['Google search', 'Friend or family', 'Other'], billing: r.signed_at ? billing : null,
          form: conf.form || {}, rec: conf.rec || {}, journey: Object.fromEntries((setup.programs || []).filter(p => p.name).map(p => [p.name, (p.belts || []).filter(Boolean)])) }; }
      const common = { ok: true, brand, status: r.status, signed: !!r.signed_at, family: fam, students: kids.map(x => ({ name: x.name })), their_words: r.their_words };
      if (K === 'hold') return { ...common, reason: r.reason, start_on: r.start_on, back_on: r.back_on, needs_ok: !r.within_terms && r.status === 'pending' };
      return { ...common, notice_days: r.notice_days, notice_on: r.notice_on, last_class_on: r.last_class_on, last_payment_on: r.last_payment_on, uniform_balance: r.uniform_balance, early_stop: r.early_stop, can_sign: r.status === 'to_sign' };
    }
    if (r.signed_at) return { ok: false, error: 'This form is already signed. Thank you.' };
    if (b.act === 'draft') { r.draft = b.draft; if (r.status === 'sent') r.status = 'started'; put(); return { ok: true }; }
    if (b.act === 'submit') { Object.assign(r, { submitted: b.data, draft: b.data, status: 'signed', signed_name: b.signed_name, signature: b.signature, signed_at: now, photo_ok: !!b.photo_ok }); put(); return { ok: true, billing }; }
    if (b.act === 'sign' && K === 'hold') { if (!r.within_terms && r.status !== 'approved') return { ok: false, error: 'The school needs to approve this hold before you sign.' }; Object.assign(r, { status: 'signed', signed_name: b.signed_name, signature: b.signature, signed_at: now }); put(); return { ok: true }; }
    if (b.act === 'sign' && K === 'cancel') { if (r.status !== 'to_sign') return { ok: false, error: 'This can’t be signed now.' }; Object.assign(r, { status: r.early_stop ? 'pending' : 'notice', notice_on: r.notice_on || now.slice(0, 10), signed_name: b.signed_name, signature: b.signature, signed_at: now }); put(); return { ok: true }; }
    return { ok: false, error: 'Unknown request.' };
  }
  function demoJoin(db, b) {
    const slugOf = st => st.slug || String(st.brand_name || '').toLowerCase().replace(/\(sample\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const at = SLUG ? (db.school_setup || []).find(x => slugOf(x) === SLUG) : null;
    const hc = (db.hub_config || []).find(x => at ? x.school_id === at.school_id : (x.cfg || {}).join_key === T), conf = hc ? hc.cfg : {};
    if (!hc || conf.join_on !== true) return { ok: false, error: 'This joining form isn’t open right now. Please contact the school.' };
    const sid = hc.school_id, setup = (db.school_setup || []).find(x => x.school_id === sid) || {}, sch = db.schools.find(x => x.id === sid) || {};
    const terms = (db.fd_terms || []).filter(x => x.school_id === sid).sort((a, c) => c.version - a.version)[0];
    const brand = { name: setup.brand_name || sch.name, logo: setup.logo_url || null, colour: setup.colour || '#1f2937', phone: conf.contact_phone || null, email: conf.contact_email || null };
    if (b.act === 'get') return { ok: true, brand, terms, intro: conf.join_intro || null, programs: (setup.programs || []).map(p => p.name).filter(Boolean), heard: conf.heard || ['Google search', 'Friend or family', 'Other'],
      classes: conf.classes || [], memberships: (conf.memberships || []).filter(m => m.name).map(m => ({ name: m.name, weekly: m.weekly || null })), form: conf.form || {} };
    if (b.act !== 'submit') return { ok: false, error: 'Unknown request.' };
    const now = new Date().toISOString(), id = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2)), d = b.data;
    const fam = { id: id(), school_id: sid, first_name: d.first_name, last_name: d.last_name || null, mobile: d.mobile, email: d.email || null, address: d.address || null, emergency_name: d.emergency_name, emergency_phone: d.emergency_phone,
      heard: d.heard || null, factfind: {}, archived: false, notes: 'Came in through the online joining form.', created_at: now, updated_at: now };
    db.fd_families.push(fam); const plan = [];
    d.students.forEach(k => { const st = { id: id(), school_id: sid, family_id: fam.id, name: k.name, dob: k.dob || null, program: k.program || null, medical: k.medical || null, parent_name: [d.first_name, d.last_name].filter(Boolean).join(' '),
      phone: d.mobile, email: d.email || null, status: 'lead', source: 'Joining form', imported: false, created_at: now, updated_at: now };
      db.os_students.push(st); plan.push({ id: st.id, name: k.name, program: k.program || null, membership: k.membership || null, days: k.days || null }); });
    db.fd_enrolments = db.fd_enrolments || [];
    db.fd_enrolments.push({ id: id(), school_id: sid, family_id: fam.id, token: id(), plan: { students: plan, from_form: true }, status: 'signed', draft: d, submitted: d, terms_id: terms ? terms.id : null,
      signed_name: b.signed_name, signature: b.signature, signed_at: now, photo_ok: !!b.photo_ok, expires_at: now, created_at: now, updated_at: now });
    localStorage.setItem(DEMOKEY, JSON.stringify(db));
    return { ok: true, billing: { name: conf.billing_name || null, link: conf.billing_link || null } };
  }
  async function call(body) {
    body = { ...body, k: K, t: T }; if (JOIN && SLUG) body.s = SLUG;
    if (DEMO) return demoCall(body);
    if (body.act === 'submit') body = Object.assign({ once: window.onceKey('join', Object.assign({}, body, { signature: '' })) }, body); // a redrawn signature is still the same form
    try {
      const res = await fetch(cfg.supabaseUrl + '/functions/v1/mb-family', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey }, body: JSON.stringify(body) });
      return await res.json();
    } catch (_) { return { ok: false, error: 'Couldn’t reach the school. Check your connection and try again.' }; }
  }

  // ---------- page ----------
  function brand(b) {
    const c = /^#[0-9a-f]{6}$/i.test(b.colour || '') ? b.colour : '#1f2937', [r, g, bl] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
    document.documentElement.style.setProperty('--brand', c);
    document.documentElement.style.setProperty('--on', 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.6 ? '#111827' : '#fff'); // dark text on a light school colour
    document.title = (b.name || 'Your school') + (JOIN ? ': joining form' : K === 'enrol' ? ': enrolment' : K === 'hold' ? ': hold' : ': cancellation');
    $('#top').innerHTML = `${b.logo && /^https:\/\//.test(b.logo) ? `<img src="${esc(b.logo)}" alt="">` : ''}<b>${esc(b.name || '')}</b>`;
  }
  const contactLine = () => R && R.brand && (R.brand.phone || R.brand.email) ? `<p class="small muted">Questions? ${[R.brand.phone && `Call <a href="tel:${esc(R.brand.phone)}">${esc(R.brand.phone)}</a>`, R.brand.email && `email <a href="mailto:${esc(R.brand.email)}">${esc(R.brand.email)}</a>`].filter(Boolean).join(' or ')}.</p>` : '';
  const fail = msg => { $('#main').innerHTML = `<div class="card"><h1>Sorry</h1><p>${esc(msg)}</p>${contactLine()}</div>`; };
  function sigPad(id) {
    const c = document.getElementById(id), x = c.getContext('2d'); let down = false, drawn = false;
    const fit = () => { const r = c.getBoundingClientRect(); c.width = r.width * 2; c.height = r.height * 2; x.scale(2, 2); x.lineWidth = 2.2; x.lineCap = 'round'; x.strokeStyle = '#111827'; };
    fit();
    const pt = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => { down = true; c.setPointerCapture(e.pointerId); const [a, b] = pt(e); x.beginPath(); x.moveTo(a, b); });
    c.addEventListener('pointermove', e => { if (!down) return; const [a, b] = pt(e); x.lineTo(a, b); x.stroke(); drawn = true; });
    ['pointerup', 'pointercancel'].forEach(ev => c.addEventListener(ev, () => { down = false; }));
    return { clear() { x.clearRect(0, 0, c.width, c.height); drawn = false; }, get() { return drawn ? c.toDataURL('image/png') : null; } };
  }
  const signBlock = () => `<label>Type your full name<input id="sname" autocomplete="name" required></label>
    <label>Sign here<canvas id="sig" aria-label="Signature box"></canvas></label><button type="button" id="sclear" class="small">Clear signature</button>`;

  // ---------- enrolment ----------
  const STEPS = ['Welcome', 'Your details', 'Students', 'Classes and health', 'Terms and sign'];
  function enrolData() {
    const f = D;
    return { first_name: f.first_name || '', last_name: f.last_name || '', mobile: f.mobile || '', email: f.email || '', address: f.address || '', emergency_name: f.emergency_name || '', emergency_phone: f.emergency_phone || '', heard: f.heard || '', extra: f.extra || {}, students: (f.students || []).filter(k => k.name) };
  }
  function grab() {
    document.querySelectorAll('[data-f]').forEach(el => { D[el.dataset.f] = el.value.trim(); });
    document.querySelectorAll('[data-k]').forEach(el => { const [i, f] = el.dataset.k.split('.'); D.students[i] = D.students[i] || {}; D.students[i][f] = el.value.trim(); });
    document.querySelectorAll('[data-x]').forEach(el => { const [i, id] = el.dataset.x.split('.'), o = i === 'fam' ? (D.extra = D.extra || {}) : ((D.students[i] = D.students[i] || {}).extra = D.students[i].extra || {}); o[id] = el.value.trim(); });
  }
  // The school's own questions, built in its Admin Hub. at: 'fam' or the student's number.
  function qInput(q, at, val) {
    const a = `data-x="${at}.${esc(q.id)}"`, lab = `${esc(q.label)}${q.req ? '' : ' <span class="small muted">(optional)</span>'}${q.help ? `<br><span class="small muted" style="font-weight:400">${esc(q.help)}</span>` : ''}`;
    const sel = list => `<select ${a}><option value=""></option>${list.map(o => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    const box = q.type === 'long' ? `<textarea ${a} rows="3">${esc(val || '')}</textarea>` : q.type === 'yesno' ? sel(['Yes', 'No']) : q.type === 'choice' ? sel(q.options) : `<input ${a} type="${q.type === 'date' ? 'date' : 'text'}" value="${esc(val || '')}">`;
    return `<label>${lab}${box}</label>`;
  }
  const F = () => window.MHForms.form({ form: R.form }), on = k => F().fields[k] !== 'off', must = k => F().fields[k] === 'must';
  const opt = k => (must(k) ? '' : ' <span class="small muted">(optional)</span>');
  function missing() {
    const f = F(), d = D, kids = (d.students || []).filter(k => k.name);
    if (step === 1) { if (!d.first_name || !d.mobile) return 'Add your first name and mobile.'; for (const [k, l] of [['last_name', 'your last name'], ['email', 'your email'], ['address', 'your address']]) if (must(k) && !d[k]) return 'Add ' + l + '.'; }
    if (step === 2) { if (!kids.length) return 'Add at least one student.'; if (must('dob') && kids.some(k => !k.dob)) return 'Add each student’s date of birth.'; }
    if (step === 3) {
      for (const [k, l] of [['program', 'a program'], ['days', 'the days that suit'], ['medical', 'medical notes (write None if there aren’t any)']]) if (must(k) && kids.some(x => !x[k])) return 'Add ' + l + ' for each student.';
      if (JOIN && must('membership') && kids.some(x => !x.membership)) return 'Choose a membership for each student.';
      if (must('emergency') && (!d.emergency_name || !d.emergency_phone)) return 'Add an emergency contact.';
      if (must('heard') && !d.heard) return 'Tell us how you heard about us.';
      const q = f.qs.find(q => q.req && (q.who === 'fam' ? !(d.extra || {})[q.id] : kids.some(k => !(k.extra || {})[q.id]))); if (q) return 'Answer: ' + q.label;
    }
    return '';
  }
  // The joining form keeps what they've typed on their own device (never on the desk tablet); an enrolment link saves to the school.
  async function keep() { if (JOIN) { if (!DESK) try { localStorage.setItem(DRAFT, JSON.stringify(enrolData())); } catch (_) {} return { ok: !DESK }; } return call({ act: 'draft', draft: enrolData() }); }
  function autosave() { clearTimeout(saveT); saveT = setTimeout(async () => { grab(); const r = await keep(); const s = $('.saved'); if (s) s.textContent = r.ok ? 'Saved' : ''; }, 900); }
  // Each step of the form is a step in the browser's history, so Back goes to the step before with everything still filled in.
  let done = false, top = 0, begun = false;
  const markStep = how => { try { history[how + 'State']({ step, from: how === 'push' }, ''); } catch (_) {} };
  addEventListener('popstate', () => { const st = history.state; if (!STEPS || !R || !st || st.step == null) return;
    if (done || st.step > top) return history.back(); // signed: nothing to go back to
    grab(); step = st.step; keep(); enrol(); scrollTo(0, 0); });
  addEventListener('pagehide', () => { if (JOIN && R && !done && $('#f')) { grab(); keep(); } });
  function enrol() {
    if (R.signed) return enrolDone(R.billing);
    top = Math.max(top, step); if (!begun) { begun = true; markStep('replace'); }
    const p = R.plan || {}, fq = F().qs;
    const inp = (f, label, type = 'text', req = false, ac = '') => `<label>${label}<input data-f="${f}" type="${type}" value="${esc(D[f] || '')}"${req ? ' required' : ''}${ac ? ` autocomplete="${ac}"` : ''}></label>`;
    let body = '';
    if (step === 0 && JOIN) body = `<h1>Join ${esc(R.brand.name)}</h1><p>${esc(R.intro || 'Welcome! This form takes about 5 minutes. You’ll add your details, your students, any health notes, then read and sign the terms.')}</p>
      ${R.memberships && R.memberships.length ? `<table><tbody>${R.memberships.map(m => `<tr><td>${esc(m.name)}</td><td>${m.weekly ? money(m.weekly) + ' a week' : ''}</td></tr>`).join('')}</tbody></table>` : ''}
      ${DESK ? '<p class="small muted">On the front desk tablet: nothing you type is kept on this tablet.</p>' : '<p class="small muted">What you type is kept on this device as you go, so you can finish later.</p>'}`;
    else if (step === 0) body = window.MHForms.recHtml({ rec: window.MHForms.rec({ rec: R.rec }), plan: p, brand: R.brand, family: R.family, journey: R.journey }) +
      '<p class="small muted">Ready to join? Tap Start to fill in your details and sign. It takes about 5 minutes and saves as you go.</p>';
    if (step === 1) body = `<h2>Your details</h2><div class="two">${inp('first_name', 'First name', 'text', true, 'given-name')}${on('last_name') ? inp('last_name', 'Last name' + opt('last_name'), 'text', must('last_name'), 'family-name') : ''}</div>
      <div class="two">${inp('mobile', 'Mobile', 'tel', true, 'tel')}${on('email') ? inp('email', 'Email' + opt('email'), 'email', must('email'), 'email') : ''}</div>${on('address') ? inp('address', 'Address' + opt('address'), 'text', must('address'), 'street-address') : ''}`;
    if (step === 2) body = `<h2>Students</h2>${D.students.map((k, i) => `<div class="kid"><div class="two"><label>Name<input data-k="${i}.name" value="${esc(k.name || '')}"></label>${on('dob') ? `<label>Date of birth${opt('dob')}<input type="date" data-k="${i}.dob" value="${esc(k.dob || '')}"></label>` : ''}</div></div>`).join('')}
      ${D.students.length < 4 ? '<button type="button" id="addkid">Add another student</button>' : ''}`;
    if (step === 3) body = `<h2>Classes and health</h2>${D.students.filter(k => k.name).map(k => { const i = D.students.indexOf(k); return `<div class="kid"><h3>${esc(k.name)}</h3>
        <div class="two">${on('program') ? `<label>Program${opt('program')}<select data-k="${i}.program"><option value=""></option>${[...new Set([...(R.programs || []), k.program].filter(Boolean))].map(x => `<option${x === k.program ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
        ${on('days') ? `<label>Days that suit${opt('days')}<input data-k="${i}.days" value="${esc(k.days || '')}" placeholder="e.g. Mon and Wed after school"${R.classes && R.classes.length ? ' list="cls"' : ''}></label>` : ''}</div>
        ${JOIN && on('membership') && R.memberships && R.memberships.length ? `<label>Membership${opt('membership')}<select data-k="${i}.membership"><option value="">${must('membership') ? '' : 'Not sure yet: the school will help'}</option>${R.memberships.map(m => `<option${m.name === k.membership ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>` : ''}
        ${on('medical') ? `<label>Medical conditions, allergies or injuries the instructor should know${opt('medical')}<textarea data-k="${i}.medical" rows="2">${esc(k.medical || '')}</textarea></label>` : ''}
        ${fq.filter(q => q.who === 'kid').map(q => qInput(q, i, (k.extra || {})[q.id])).join('')}</div>`; }).join('')}
      ${on('emergency') ? `<h3>Emergency contact (not you)${opt('emergency')}</h3><div class="two">${inp('emergency_name', 'Name', 'text', must('emergency'))}${inp('emergency_phone', 'Phone', 'tel', must('emergency'))}</div>` : ''}
      ${R.classes && R.classes.length ? `<datalist id="cls">${R.classes.map(c => `<option value="${esc(c.day + ' ' + c.time + (c.name ? ' ' + c.name : ''))}">`).join('')}</datalist>` : ''}
      ${on('heard') ? `<label>How did you hear about us?${opt('heard')}<select data-f="heard"><option value=""></option>${R.heard.map(h => `<option${h === D.heard ? ' selected' : ''}>${esc(h)}</option>`).join('')}</select></label>` : ''}
      ${fq.some(q => q.who === 'fam') ? `<h3>A few more questions</h3>${fq.filter(q => q.who === 'fam').map(q => qInput(q, 'fam', (D.extra || {})[q.id])).join('')}` : ''}`;
    if (step === 4) body = `<h2>Terms${R.terms ? ` <span class="small muted">(version ${R.terms.version})</span>` : ''}</h2>
      <div class="terms">${esc(R.terms ? R.terms.body : 'The school will go through its terms with you.')}</div>
      <label class="check"><input type="checkbox" id="agree"> I’ve read and agree to these terms.</label>
      ${on('photo') ? '<label class="check"><input type="checkbox" id="photo"> The school may use photos or video of my child in its marketing. (Leave unticked to say no.)</label>' : ''}
      ${signBlock()}`;
    $('#main').innerHTML = `<form class="card" id="f" novalidate><ol class="steps">${STEPS.map((_, i) => `<li class="${i <= step ? 'on' : ''}"></li>`).join('')}</ol>
      <p class="small muted">Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}</p>${body}<p class="err" id="msg" role="alert"></p>
      <div class="row"><button class="pri" type="submit">${step === 4 ? 'Sign and finish' : step === 0 ? 'Start' : 'Next'}</button>${step ? '<button type="button" id="back">Back</button>' : ''}<span class="saved"></span></div></form>${contactLine()}`;
    const pad = step === 4 ? sigPad('sig') : null;
    if (pad) $('#sclear').onclick = () => pad.clear();
    if ($('#addkid')) $('#addkid').onclick = () => { grab(); D.students.push({}); enrol(); };
    if ($('#back')) $('#back').onclick = () => { if (history.state && history.state.from) return history.back(); grab(); step--; markStep('replace'); enrol(); };
    $('#f').addEventListener('input', autosave);
    $('#f').onsubmit = async e => {
      e.preventDefault(); grab(); const m = $('#msg'), say = t => { m.textContent = t; };
      const miss = missing(); if (miss) return say(miss);
      if (step < 4) { step++; top = Math.max(top, step); markStep('push'); await keep(); enrol(); window.scrollTo(0, 0); return; }
      if (!$('#agree').checked) return say('Tick that you agree to the terms first.');
      const sig = pad.get(), name = $('#sname').value.trim();
      if (name.length < 2) return say('Type your full name.'); if (!sig) return say('Sign in the box first.');
      e.submitter.disabled = true; say('');
      const r = await call({ act: 'submit', data: enrolData(), signed_name: name, signature: sig, photo_ok: !!($('#photo') && $('#photo').checked), agree: true });
      if (!r.ok) { e.submitter.disabled = false; return say(r.error || 'That didn’t work. Please try again.'); }
      if (JOIN) try { localStorage.removeItem(DRAFT); } catch (_) {}
      enrolDone(r.billing);
    };
  }
  function enrolDone(billing) {
    done = true; clearTimeout(saveT);
    const link = billing && billing.link && /^https:\/\//.test(billing.link) ? billing.link : null;
    if (DESK) { $('#main').innerHTML = `<div class="card"><h1>Thank you</h1><p>Your form is signed. Please hand the tablet back to the front desk.</p>
      ${link ? `<p class="small">We’ll set up your payments with you now, or send you ${esc(billing.name || 'our billing provider')}’s secure page.</p>` : ''}<p><button class="pri" id="again">Start a new form</button></p></div>`;
      $('#again').onclick = () => location.reload(); return; }
    $('#main').innerHTML = `<div class="card"><h1>Thank you</h1><p>${JOIN ? 'Your joining form is signed. Welcome!' : 'Your enrolment is signed.'}</p>
      ${link ? `<p><b>Last step:</b> set up your payments on ${esc(billing.name || 'our billing provider')}’s secure page. ${esc(R.brand.name)} never sees your card or bank details.</p>
        <p><a class="btn pri" href="${esc(link)}" target="_blank" rel="noopener">Set up payments</a></p>` : `<p>${esc(R.brand.name)} will be in touch to set up your payments.</p>`}</div>${contactLine()}`;
  }

  // ---------- hold and cancellation ----------
  function signForm(title, rows, extra, done) {
    if (R.signed) return void ($('#main').innerHTML = `<div class="card"><h1>Signed</h1><p>${esc(done)}</p></div>${contactLine()}`);
    $('#main').innerHTML = `<form class="card" id="f" novalidate><h1>${esc(title)}</h1>
      <table><tbody>${rows.filter(r => r[1]).map(([k, v]) => `<tr><td class="muted">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
      ${R.their_words ? `<h3>What you told us</h3><p>${esc(R.their_words)}</p>` : ''}${extra || ''}
      ${signBlock()}<p class="err" id="msg" role="alert"></p><div class="row"><button class="pri" type="submit">Sign</button></div></form>${contactLine()}`;
    const pad = sigPad('sig'); $('#sclear').onclick = () => pad.clear();
    $('#f').onsubmit = async e => {
      e.preventDefault(); const m = $('#msg'), sig = pad.get(), name = $('#sname').value.trim();
      if (name.length < 2) return void (m.textContent = 'Type your full name.'); if (!sig) return void (m.textContent = 'Sign in the box first.');
      e.submitter.disabled = true;
      const r = await call({ act: 'sign', signed_name: name, signature: sig });
      if (!r.ok) { e.submitter.disabled = false; m.textContent = r.error || 'That didn’t work.'; return; }
      R.signed = true; signForm(title, rows, extra, done);
    };
  }
  const names = () => (R.students || []).map(s => s.name).join(', ');
  function hold() {
    if (R.needs_ok) return fail(`${R.brand.name} is looking at this hold and will be in touch before you sign.`);
    const why = { medical: 'Sick or injured', away: 'Going away', other: 'Something else' }[R.reason] || R.reason;
    signForm('Membership hold', [['Who', names()], ['Why', why], ['From', fmtD(R.start_on)], ['Back on', fmtD(R.back_on)]],
      '<p class="small">Training and payments pause for these dates and start again on the day back, unless you let us know otherwise.</p>', 'Your hold is signed. See you when you’re back.');
  }
  function cancel() {
    if (!R.can_sign && !R.signed) return fail('There’s nothing to sign on this link right now.');
    signForm('Cancellation notice', [['Who', names()], ['Notice', R.notice_days ? R.notice_days + ' days' : ''], ['Last class', fmtD(R.last_class_on)], ['Last payment', fmtD(R.last_payment_on)],
      ['Uniform balance owing', R.uniform_balance ? money(R.uniform_balance) : '']],
      R.early_stop ? '<p class="small">You’ve asked to stop before the notice period ends. The school will confirm whether that’s approved.</p>' : '',
      'Your notice is signed. Thank you for training with us.');
  }

  (async () => {
    if (!(TABLE[K] || JOIN) || !(T || (JOIN && SLUG))) return fail('This link isn’t right. Ask the school to send it again.');
    R = await call({ act: 'get' });
    if (!R.ok) { $('#top').innerHTML = '<b>Your form</b>'; return fail(R.error || 'This link has expired.'); }
    brand(R.brand);
    if (JOIN) {
      let d = {}; if (!DESK) try { d = JSON.parse(localStorage.getItem(DRAFT) || '{}') || {}; } catch (_) {}
      D = { ...d }; if (!D.students || !D.students.length) D.students = [{}];
      if (d.first_name) step = 1;
      return enrol();
    }
    if (K === 'enrol') {
      const d = R.draft || {}, f = R.family || {};
      D = { first_name: f.first_name, last_name: f.last_name, mobile: f.mobile, email: f.email, address: f.address, emergency_name: f.emergency_name, emergency_phone: f.emergency_phone, heard: f.heard, ...d };
      if (!D.students || !D.students.length) D.students = (R.students || []).map(k => ({ id: k.id, name: k.name, dob: k.dob || '', program: k.program || '', medical: k.medical || '' }));
      if (!D.students.length) D.students = [{}];
      if (d.first_name) step = 1;
      return enrol();
    }
    return K === 'hold' ? hold() : cancel();
  })();
})();
