// Each family's own grading page: /<slug>/grading/<token>. Shows the school's own name and colours only.
// Before the grading: when and where, the fee, what to bring, and "yes, we'll be there" or "we can't make it".
// After the school finishes the grading: the result, the note from the instructor and how each part of the syllabus went.
// Talks to the mb-grading edge function, which shows a family only their own child's entry. No card details are taken here:
// families go to the school's own payment page. In the demo (?demo=1) it uses the demo data in this browser, and nothing is sent.
(function () {
  const P = /^\/([a-z0-9-]{1,40})\/grading\/([0-9a-f-]{36})\/?$/i.exec(location.pathname);
  const q = new URLSearchParams(location.search), SLUG = P ? P[1] : '', T = P ? P[2] : q.get('t') || '', SID = P ? '' : q.get('s') || '', DEMO = q.has('demo');
  const cfg = window.MB_CONFIG || {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dt = d => new Date(d + 'T00:00:00');
  const fmtD = d => (d ? dt(d).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const hm = t => { const [h, m] = String(t || '').split(':').map(Number); return isNaN(h) ? t : `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
  const money = n => (n == null || n === '' ? '' : '$' + Number(n).toFixed(2).replace(/\.00$/, ''));
  const belt = b => (!b ? '' : /belt|stripe|tip|dan|kyu|grade/i.test(b) ? b : b + ' belt');
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let R = null;

  // ---------- talking to the school ----------
  const DEMOKEY = !DEMO ? '' : Object.keys(localStorage).filter(k => /^mentor-brain-demo-v\d+$/.test(k)).sort((a, b) => b.split('-v')[1] - a.split('-v')[1])[0] || 'mentor-brain-demo-none';
  // What mb-grading sends back, from one entry and its grading.
  const slotOf = (ev, x) => (ev.slots || []).find(v => x.slot && v.id === x.slot) || (ev.slots || []).find(v => (v.belts || []).includes((x.program || '') + '|' + (x.from_belt || '')));
  const shape = (e, x, ev, brand, pay, sl = slotOf(ev, x)) => ({ ok: true, brand, pay_link: pay || null, grading: { name: ev.name, on_date: ev.on_date, start_time: sl ? sl.start : ev.start_time, end_time: sl ? sl.end || null : ev.end_time, place: ev.place, fee: ev.fee, notes: ev.notes, done: ev.status === 'done' },
    entry: { student: x.student_name, from_belt: x.from_belt, to_belt: x.to_belt, reply: x.reply, paid: !!x.paid_at, can_reply: ev.status === 'planned' && !x.result && ev.on_date >= e,
      result: ev.status === 'done' ? x.result : null, note: ev.status === 'done' ? x.result_note : null, scores: ev.status === 'done' ? x.scores || {} : {} } });
  function demoCall(b) {
    const db = JSON.parse(localStorage.getItem(DEMOKEY) || 'null');
    if (!db) return { ok: false, error: 'Open the MAM Hub demo first, then this link.' };
    const slugOf = st => st.slug || String(st.brand_name || '').toLowerCase().replace(/\(sample\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const st = (db.school_setup || []).find(x => (SLUG ? slugOf(x) === SLUG : x.school_id === SID)), sid = st && st.school_id;
    const off = { ok: false, error: 'This link isn’t right. Please contact the school.' };
    if (!sid || !(db.school_systems || []).some(x => x.school_id === sid && x.system_key === 'grading' && x.switched_on)) return off;
    const conf = ((db.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, sch = (db.schools || []).find(x => x.id === sid) || {};
    const brand = { name: st.brand_name || sch.name, logo: st.logo_url || null, colour: st.colour || '#1f2937', phone: conf.contact_phone || null, email: conf.contact_email || null };
    const x = (db.gr_entries || []).find(r => r.school_id === sid && r.token === b.t && !r.archived), ev = x && (db.gr_events || []).find(v => v.id === x.event_id && !v.archived);
    if (!x || !ev) return { ok: false, error: 'We couldn’t find this grading. Please contact the school.', brand };
    const pay = (conf.grading || {}).pay_link, now = ymd(new Date());
    if (b.act === 'reply') {
      if (!(ev.status === 'planned' && !x.result && ev.on_date >= now)) return { ok: false, error: 'It’s too late to change your reply here. Please contact the school.' };
      x.reply = b.yes ? 'yes' : 'no'; x.replied_at = new Date().toISOString(); localStorage.setItem(DEMOKEY, JSON.stringify(db));
    }
    return shape(now, x, ev, brand, pay);
  }
  async function call(body) {
    body = { ...body, s: SLUG || SID, t: T };
    if (DEMO) return demoCall(body);
    try {
      const res = await fetch(cfg.supabaseUrl + '/functions/v1/mb-grading', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey }, body: JSON.stringify(body) });
      return await res.json();
    } catch (_) { return { ok: false, error: 'Couldn’t reach the school. Check your connection and try again.' }; }
  }

  // ---------- page ----------
  function brand(b) {
    const c = /^#[0-9a-f]{6}$/i.test(b.colour || '') ? b.colour : '#1f2937', [r, g, bl] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
    document.documentElement.style.setProperty('--brand', c);
    document.documentElement.style.setProperty('--on', 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.6 ? '#111827' : '#fff');
    document.title = (b.name || 'Your school') + ': grading';
    $('#top').innerHTML = `${b.logo && /^https:\/\//.test(b.logo) ? `<img src="${esc(b.logo)}" alt="">` : ''}<b>${esc(b.name || '')}</b>`;
  }
  const contactLine = () => R && R.brand && (R.brand.phone || R.brand.email) ? `<p class="small muted">Questions? ${[R.brand.phone && `Call <a href="tel:${esc(R.brand.phone)}">${esc(R.brand.phone)}</a>`, R.brand.email && `email <a href="mailto:${esc(R.brand.email)}">${esc(R.brand.email)}</a>`].filter(Boolean).join(' or ')}.</p>` : '';
  const fail = msg => { $('#main').innerHTML = `<div class="card"><h1>Sorry</h1><p>${esc(msg)}</p>${contactLine()}</div>`; };
  const SC = { ok: 'Good', work: 'Keep working on it' };

  function page(msg) {
    const g = R.grading, x = R.entry, fee = Number(g.fee) > 0;
    if (x.result) {
      const head = x.result === 'pass' ? `Congratulations: ${esc(x.student)} has earned their ${esc(belt(x.to_belt))}.` : x.result === 'not_yet' ? `${esc(x.student)} isn’t quite ready for ${esc(belt(x.to_belt))} yet.` : `${esc(x.student)} missed this grading.`;
      const sc = Object.entries(x.scores || {}).filter(([, v]) => SC[v]);
      $('#main').innerHTML = `<div class="card"><h1>${head}</h1><p class="muted">${esc(g.name)}, ${esc(fmtD(g.on_date))}</p>
        ${x.note ? `<h2>From the instructor</h2><p>${esc(x.note)}</p>` : ''}
        ${sc.length ? `<h2>How each part went</h2><table>${sc.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="${v === 'ok' ? 'ok' : ''}"><b>${SC[v]}</b></td></tr>`).join('')}</table>` : ''}
        ${x.result === 'not_yet' ? '<p>We’ll help them get ready for the next grading.</p>' : ''}${contactLine()}</div>`;
      return;
    }
    const RP = { yes: ['ok', 'You’ve told us they’ll be there.'], no: ['err', 'You’ve told us they can’t make it.'], waiting: ['', 'Please let us know if they can make it.'] }[x.reply];
    $('#main').innerHTML = `<div class="card">${MBPay.msg}<h1>${esc(x.student)} is invited to grade for ${esc(belt(x.to_belt))}</h1>
      <dl class="facts"><dt>When</dt><dd>${esc(fmtD(g.on_date))}, ${esc(hm(g.start_time))}${g.end_time ? ' to ' + esc(hm(g.end_time)) : ''}</dd>${g.place ? `<dt>Where</dt><dd>${esc(g.place)}</dd>` : ''}
        ${x.from_belt ? `<dt>From</dt><dd>${esc(belt(x.from_belt))}</dd>` : ''}${fee ? `<dt>Fee</dt><dd>${money(g.fee)}${x.paid ? ', paid' : ''}</dd>` : ''}</dl>
      ${g.notes ? `<h2>Before the day</h2><p style="white-space:pre-wrap">${esc(g.notes)}</p>` : ''}
      <p class="${RP[0]}"><b>${RP[1]}</b></p>
      ${x.can_reply ? `<div class="row"><button class="${x.reply === 'yes' ? '' : 'pri'}" data-r="yes"${x.reply === 'yes' ? ' disabled' : ''}>Yes, they’ll be there</button><button data-r="no"${x.reply === 'no' ? ' disabled' : ''}>We can’t make it</button></div>` : ''}
      ${fee && !x.paid && x.reply !== 'no' && !g.done && MBPay.can(R.pay_link) ? `<p>Please pay the ${money(g.fee)} grading fee before the day:</p>${MBPay.btn('grading', T, 'Pay now', R.pay_link)}` : ''}
      <p class="err small" id="err" role="alert">${esc(msg || '')}</p><p class="small muted">Keep this page: the result shows here after the grading.</p>${contactLine()}</div>`;
    document.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', async () => {
      if (b.dataset.r === 'no' && !confirm('Let the school know they can’t make this grading?')) return;
      document.querySelectorAll('[data-r]').forEach(x => { x.disabled = true; });
      const r = await call({ act: 'reply', yes: b.dataset.r === 'yes' });
      if (r.ok) { R = r; page(); } else page(r.error || 'Couldn’t save. Please try again.');
    }));
  }

  (async () => {
    if ((!SLUG && !SID) || !/^[0-9a-f-]{36}$/i.test(T)) return fail('This link isn’t right. Please contact the school.');
    await MBPay.init(SLUG || SID, 'grading', T);
    R = await call({ act: 'get' });
    if (R.brand) brand(R.brand); else $('#top').innerHTML = '<b>Grading</b>';
    if (!R.ok) return fail(R.error || 'This page isn’t available.');
    page();
  })();
})();
