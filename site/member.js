// The Member Hub app (member.html). See the note at the top of member.html.
(function () {
  'use strict';
  const qs = new URLSearchParams(location.search), DEMO = qs.has('demo'), VIEW = qs.get('view') || '';
  // Each school has its own address, /<slug>/member: one phone can be signed in to more than one school.
  const PM = /^\/([a-z0-9-]{1,40})\/member\/?$/.exec(location.pathname), SLUG = PM ? PM[1] : '', AT = SLUG ? ':' + SLUG : '';
  const cfg = window.MB_CONFIG || {}, TOK = (DEMO ? 'mh-demo-token' : 'mh-token') + AT, KEPT = (DEMO ? 'mh-demo-me' : 'mh-me') + AT;
  let BR = null;
  let token = VIEW ? '' : localStorage.getItem(TOK) || '', ME = null, tab = 'home', kidId = localStorage.getItem('mh-kid') || '', kp = null, game = null, F = {}, drafts = {}, at = '';
  const $ = id => document.getElementById(id), app = $('app');
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // A child's own grading page (0027), at the school's own address when it has one.
  const gradingLink = g => (/^[a-z0-9-]{1,40}$/.test(g.s) && !/^[0-9a-f]{8}-[0-9a-f]{4}-/.test(g.s) ? '/' + g.s + '/grading/' + g.t + (DEMO ? '?demo=1' : '') : '/grading.html?s=' + encodeURIComponent(g.s) + '&t=' + g.t + (DEMO ? '&demo=1' : ''));
  const first = n => String(n || '').replace(/\s*\(sample\)$/, '').split(' ')[0];
  const toast = t => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3000); };
  const nice = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const tm = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); if (!m) return t || ''; const h = +m[1]; return (h % 12 || 12) + (m[2] !== '00' ? ':' + m[2] : '') + (h < 12 ? 'am' : 'pm'); };
  const ago = d => { if (!d) return '–'; const n = Math.floor((Date.now() - new Date(String(d).slice(0, 10) + 'T00:00:00')) / 864e5); return n < 1 ? 'Today' : n === 1 ? 'Yesterday' : n < 60 ? n + ' days ago' : Math.round(n / 30.4) + ' months ago'; };
  const beltCol = b => window.DojoQuest.beltCol(b);
  const beltName = b => !b ? 'No belt yet' : /belt|stripe|tip/i.test(b) ? b : b + ' belt';
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  // ---------- talking to the school ----------
  function staffToken() { try { const k = Object.keys(localStorage).find(x => /^sb-.*-auth-token$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)).access_token : ''; } catch (_) { return ''; } }
  let dbReady = null;
  function demoDb() { return dbReady = dbReady || new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/db.js'; s.onload = () => ok(window.DB); s.onerror = no; document.head.appendChild(s); }); }
  async function api(act, body) {
    const b = Object.assign({ act }, body || {}); if (token) b.t = token; if (SLUG) b.slug = SLUG; if (VIEW) { b.view = VIEW; if (!DEMO) b.staff = staffToken(); }
    let j;
    if (DEMO) j = await (await demoDb()).fn('mb-member', b);
    else {
      const r = await fetch(cfg.supabaseUrl + '/functions/v1/mb-member', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey }, body: JSON.stringify(b) });
      j = await r.json().catch(() => ({ ok: false, error: 'No internet just now.' }));
    }
    if (j && j.noSchool) { noSchool(j.error); throw new Error(j.error); }
    if (j && j.signedOut && act !== 'redeem') { signedOut(j.error); throw new Error(j.error); }
    return j;
  }
  function noSchool(why) { $('nav').hidden = true; app.innerHTML = '<div class="card"><h2>School not found</h2><p class="sub">' + esc(why || 'Check the address, or ask the front desk for the link.') + '</p></div>'; }
  function signedOut(why) { localStorage.removeItem(TOK); localStorage.removeItem(KEPT); token = ''; ME = null; drafts = {}; at = ''; tab = 'home'; kp = null; signIn(why); }

  // ---------- the school's look ----------
  function brand(b) {
    const c = /^#[0-9a-f]{6}$/i.test(b.colour || '') ? b.colour : '#1f2937', [r, g, bl] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
    document.documentElement.style.setProperty('--brand', c);
    document.documentElement.style.setProperty('--on', 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.6 ? '#111827' : '#fff');
    document.querySelector('meta[name=theme-color]').content = c; document.title = b.name || 'Member Hub';
    $('sname').textContent = b.name || 'Member Hub';
    if (b.logo && /^https:\/\//.test(b.logo)) { $('logo').src = b.logo; $('logo').hidden = false; document.querySelector('link[rel=apple-touch-icon]').href = b.logo; }
  }

  // ---------- sign in ----------
  function signIn(why) {
    $('nav').hidden = true; $('fname').textContent = '';
    if (VIEW) { app.innerHTML = '<div class="card"><h2>Preview not available</h2><p class="sub">' + esc(why || 'Open the preview again from the Admin Hub.') + '</p></div>'; return; }
    app.innerHTML = '<div class="card"><h2>Welcome to ' + esc(BR ? BR.brand.name : 'your Member Hub') + '</h2><p class="sub">See your child’s belt, classes and moves, let us know about an absence, and play Dojo Quest.</p>' +
      (BR && !BR.open ? '<p class="err">' + esc(BR.brand.name) + ' hasn’t opened the app yet. You can sign in once they do.</p>' : '') +
      '<label for="code">Your 8-digit code from the front desk</label><input id="code" class="code" inputmode="numeric" maxlength="9" autocomplete="one-time-code" placeholder="00000000">' +
      '<p class="err" id="err">' + esc(why || '') + '</p><button class="btn w" id="go">Sign in</button>' +
      '<p class="sub mt">No code? Ask at the front desk next class. You only sign in once on this phone.</p></div>';
    const go = async () => {
      const code = $('code').value.replace(/\D/g, ''); if (code.length !== 8) { $('err').textContent = 'Type the 8 numbers from your code.'; return; }
      $('go').disabled = true; const dev = (navigator.userAgent.match(/iPhone|iPad|Android|Windows|Mac/) || ['Phone'])[0];
      const j = await api('redeem', { code, device: dev }).catch(() => ({ ok: false, error: 'No internet just now.' })); if (!$('err')) return; $('go').disabled = false;
      if (!j.ok) { $('err').textContent = j.error || 'That didn’t work.'; return; }
      token = j.token; localStorage.setItem(TOK, token); load();
    };
    $('go').onclick = go; $('code').onkeydown = e => { if (e.key === 'Enter') go(); };
  }

  // ---------- load: opens straight away from the copy on this phone, then refreshes ----------
  async function load() {
    if (!token && !VIEW) return signIn();
    if (!VIEW && !ME) { try { const k = JSON.parse(localStorage.getItem(KEPT) || 'null'); if (k && k.ok) { ME = k; ready(); } } catch (_) {} }
    if (!ME) app.innerHTML = '<p class="sub">Loading…</p>';
    const j = await api('me').catch(() => null);
    if (!j) { if (!ME) app.innerHTML = '<div class="card"><h2>No internet</h2><p class="sub">Connect, then try again.</p><button class="btn alt" id="rt">Try again</button></div>', $('rt').onclick = load; return; }
    if (!j.ok) { app.innerHTML = '<div class="card"><h2>Sorry</h2><p class="sub">' + esc(j.error || 'Something went wrong.') + '</p><button class="btn alt" id="rt">Try again</button></div>'; $('rt').onclick = load; return; }
    ME = j; if (!VIEW) try { localStorage.setItem(KEPT, JSON.stringify(j)); } catch (_) {}
    ready();
  }
  function ready() {
    brand(ME.brand); $('pv').hidden = !ME.view; $('fname').textContent = [ME.family.first_name, ME.family.last_name].filter(Boolean).join(' ');
    if (!ME.kids.find(k => k.id === kidId)) kidId = (ME.kids[0] || {}).id || '';
    $('nav').hidden = false; if (tab !== 'game') show(tab, true);
  }
  const kid = () => ME.kids.find(k => k.id === kidId) || ME.kids[0];

  // Back goes one screen at a time: each tab, and each page inside a child, is a step in the browser's history.
  // Anything half typed stays with its page (drafts) until it's sent.
  const grab = () => { if (at && app.querySelector('[data-f]')) { app.querySelectorAll('[data-f]').forEach(x => { F[x.dataset.f] = x.value; }); drafts[at] = F; } };
  function step(how) {
    const st = history.state, now = { tab, kp, kid: kidId };
    try { if (how === 'back' || !st || !st.tab || (st.tab === tab && st.kp === kp)) history.replaceState(Object.assign({}, st, now), ''); else history.pushState(Object.assign(now, { from: 1 }), ''); } catch (_) {}
  }
  function up(v) { if (history.state && history.state.from) history.back(); else { kp = null; show(v, true); } }
  addEventListener('popstate', () => { const st = history.state; if (!ME || !st || !st.tab) return; grab();
    kp = st.kp; if (ME.kids.some(k => k.id === st.kid)) kidId = st.kid; show(st.tab, true, 'back'); });
  function show(v, keep, how) {
    grab();
    if (game) { game.stop(); game = null; }
    if (!keep) kp = null;
    tab = v; at = v + '|' + (v === 'kids' ? kidId + '|' + (kp || '') : ''); F = drafts[at] || {}; step(how); document.body.classList.toggle('gm', v === 'game');
    document.querySelectorAll('nav [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (v === 'game') return play();
    const y = scrollY;
    app.innerHTML = ({ home, kids, times, more })[v]();
    if (keep) scrollTo(0, y); else scrollTo(0, 0);
  }
  document.querySelectorAll('nav [data-v]').forEach(b => { b.onclick = () => show(b.dataset.v); });

  // ---------- Home ----------
  function kidsBar() { return ME.kids.length < 2 ? '' : '<div class="kids">' + ME.kids.map(k => '<button class="' + (k.id === kidId ? 'on' : '') + '" data-kid="' + esc(k.id) + '">' + esc(first(k.name)) + '</button>').join('') + '</div>'; }
  function upcoming(n) {
    const out = [], d0 = new Date(ME.today + 'T12:00:00'), now = new Date();
    for (let i = 0; i < 7 && out.length < n; i++) { const d = new Date(d0); d.setDate(d.getDate() + i); const dn = DAYS[(d.getDay() + 6) % 7];
      (ME.classes || []).filter(c => c.day === dn).sort((a, b) => a.time.localeCompare(b.time)).forEach(c => { const at = new Date(d); const [h, m] = c.time.split(':'); at.setHours(+h, +m, 0, 0); if (at > now && out.length < n) out.push({ d: d.toISOString().slice(0, 10), c }); }); }
    return out;
  }
  function home() {
    if (!ME.kids.length) return '<div class="hero"><h2>Hi ' + esc(first(ME.family.first_name)) + '</h2><p>Welcome to your Member Hub.</p></div><div class="card"><p class="sub" style="margin:0">Your children will show here once they’re enrolled. Ask at the front desk if something looks wrong.</p></div>';
    let h = '<div class="hero"><h2>Hi ' + esc(first(ME.family.first_name)) + '!</h2><p>Welcome to your ' + esc(ME.brand.name) + ' Member Hub.</p></div>';
    (ME.notices || []).forEach(n => { h += '<div class="card"><b>' + esc(n.t || n) + '</b>' + (n.b ? '<p class="sub" style="white-space:pre-line">' + esc(n.b) + '</p>' : '') + '</div>'; });
    ME.kids.forEach(k => { if (k.hold) h += '<div class="card"><b>' + esc(first(k.name)) + ' is on hold</b><p class="sub">Back on ' + esc(nice(k.hold.back_on)) + '. See you then!</p></div>'; });
    const q = ME.quest || {};
    if (q.on !== false) h += '<button class="tile play" style="width:100%;margin:0 0 12px" data-go="game"><i>&#9654;</i><b>' + esc(q.name || 'Dojo Quest') + '</b><span>Every class opens ' + (q.per_class || 3) + ' new levels. A new belt opens a new world.</span></button>';
    ME.kids.forEach(k => {
      const c = k.curr, min = c && c.min_classes, n = k.since != null ? k.since : k.total, pct = min ? Math.min(100, Math.round(n / min * 100)) : null, g = k.grading;
      h += '<div class="card"><div class="row between"><b>' + esc(first(k.name)) + (k.belts.length > k.rank_i + 1 ? ': road to ' + esc(beltName(k.belts[k.rank_i + 1])) : '') + '</b><span><span class="belt" style="--bc:' + beltCol(k.rank) + '"></span>' + esc(k.rank || 'No belt yet') + '</span></div>' +
        (pct != null ? '<div class="bar mt"><i style="width:' + pct + '%"></i></div><p class="sub">' + n + ' of at least ' + min + ' classes</p>' : '<p class="sub">' + k.month + ' class' + (k.month === 1 ? '' : 'es') + ' this month · last class ' + esc(ago(k.last_seen).toLowerCase()) + '</p>') +
        (g ? '<p class="sub"><b>Grading for ' + esc(beltName(g.to_belt)) + ':</b> ' + esc(new Date(g.on_date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })) + (g.reply === 'yes' ? ', you’ve said yes' : '') + '. <a href="' + esc(gradingLink(g)) + '">' + (g.reply === 'yes' ? 'See the details' : 'Let us know if they can come') + '</a></p>' : '') +
        '<button class="btn alt sm mt" data-kid-go="' + esc(k.id) + '" data-p="moves">Moves for this belt &rarr;</button></div>';
    });
    const up = upcoming(4);
    h += '<div class="card"><b>Coming up</b>' + (up.length ? up.map(u => '<div class="li"><div class="w">' + esc(u.c.name || 'Class') + '</div><span class="r">' + esc(nice(u.d)) + ' · ' + esc(tm(u.c.time)) + '</span></div>').join('') : '<p class="sub">The timetable will show here.</p>') + '</div>';
    return h;
  }

  // ---------- My kids ----------
  const TILES = [['moves', 'M', 'Moves for this belt', 'What to practise', '#e3efff'], ['abs', 'A', 'Report an absence', 'Tell the instructor', '#fff0dc'], ['mk', 'C', 'Make-up class', 'Ask the front desk', '#efe6ff'], ['det', 'D', 'Update details', 'Medical, contacts, address', '#ffe4ea']];
  function kids() {
    if (!ME.kids.length) return home();
    const k = kid(); if (kp) return kidPage(k);
    return kidsBar() + '<div class="kh" style="--bc:' + beltCol(k.rank) + '"><div class="kh-top"><div class="av">' + esc(first(k.name).charAt(0)) + '</div><div class="kh-n"><b>' + esc(k.name.replace(/\s*\(sample\)$/, '')) + '</b><span>' + esc([k.program, beltName(k.rank)].filter(Boolean).join(' · ')) + '</span></div></div>' +
      '<div class="kh-band"></div><div class="stats"><div><b>' + k.month + '</b><span>this month</span></div><div><b>' + k.total + '</b><span>in total</span></div><div><b style="font-size:15px;line-height:1.9">' + esc(ago(k.last_seen)) + '</b><span>last class</span></div></div></div>' +
      (k.hold ? '<div class="card"><b>On hold</b><p class="sub">Back on ' + esc(nice(k.hold.back_on)) + '.</p></div>' : '') +
      '<div class="tiles">' + TILES.map(t => '<button class="tile" data-p="' + t[0] + '"><i style="--tc:' + t[4] + '">' + t[1] + '</i><b>' + t[2] + '</b><span>' + t[3] + '</span></button>').join('') +
      ((ME.quest || {}).on !== false ? '<button class="tile play" data-go="game" style="grid-column:1/-1"><i>&#9654;</i><b>Play ' + esc((ME.quest || {}).name || 'Dojo Quest') + ' as ' + esc(first(k.name)) + '</b><span>Level ' + Math.min((k.game.save.done || 0) + 1, k.game.open.levels) + ' of ' + k.game.open.levels + ' open</span></button>' : '') + '</div>' +
      (k.joined_on ? '<p class="sub" style="text-align:center">Training with us since ' + esc(nice(k.joined_on)) + '</p>' : '');
  }
  const backBtn = '<button class="back" data-p="">&larr; Back</button>';
  function chips(name, opts, multi) { const cur = F[name] || (multi ? [] : ''); return '<div class="chips" data-chip="' + name + '"' + (multi ? ' data-multi="1"' : '') + '>' + opts.map(o => '<button type="button" class="' + ((multi ? cur.includes(o) : cur === o) ? 'on' : '') + '" data-v="' + esc(o) + '">' + esc(o) + '</button>').join('') + '</div>'; }
  function kidPage(k) {
    const nm = esc(first(k.name));
    if (kp === 'moves') {
      const c = k.curr;
      return backBtn + '<div class="card"><h2>' + nm + ': ' + esc(beltName(k.rank)) + '</h2>' + (c ? '<p class="sub">' + [c.next_belt ? 'Working towards ' + esc(beltName(c.next_belt)) : '', c.min_classes ? 'At least ' + c.min_classes + ' classes' : ''].filter(Boolean).join('. ') + '</p>' : '') + '</div>' +
        (c && c.sections.length ? c.sections.map(s => '<div class="card"><h3>' + esc(s.name) + '</h3>' + s.moves.map(m => '<div class="mv"><div class="w">' + esc(m.name) + '</div>' + (m.video ? '<a class="btn alt sm" href="' + esc(m.video) + '" target="_blank" rel="noopener">Watch</a>' : '') + '</div>').join('') + '</div>').join('')
          : '<div class="card"><p class="sub" style="margin:0">Your instructor will show ' + nm + ' what to work on for the next belt.</p></div>');
    }
    if (kp === 'abs') return backBtn + '<div class="card"><h2>Report an absence</h2><p class="sub">For ' + nm + '. Their instructor will know.</p>' +
      '<label>Which day?</label><input type="date" data-f="date" min="' + ME.today + '" value="' + esc(F.date || ME.today) + '"><label>Back on (if more than one day)</label><input type="date" data-f="until" min="' + ME.today + '" value="' + esc(F.until || '') + '">' +
      '<label>Why?</label>' + chips('reason', ME.abs_reasons) + '<label>Anything else? (optional)</label><textarea data-f="note" rows="2">' + esc(F.note || '') + '</textarea>' +
      '<p class="err" id="err"></p><button class="btn w" data-send="absence">Send to ' + nm + '’s instructor</button></div>';
    if (kp === 'mk') return backBtn + '<div class="card"><h2>Ask for a make-up class</h2><p class="sub">The front desk books it and lets you know. Nothing is booked until they confirm.</p>' +
      '<label>When suits? (pick any)</label>' + chips('when', ['Weekday afternoon', 'Weekday evening', 'Saturday', 'Any time'], true) +
      '<label>Or a day and time</label><input data-f="whenx" placeholder="e.g. Thursday 4pm" value="' + esc(F.whenx || '') + '"><label>Class they missed (optional)</label><input data-f="missed" value="' + esc(F.missed || '') + '">' +
      '<p class="err" id="err"></p><button class="btn w" data-send="makeup">Ask for a make-up class</button></div>';
    if (kp === 'det') return backBtn + '<div class="card"><h2>Update ' + nm + '’s details</h2><p class="sub">Tell us what has changed and the office will update it.</p>' +
      '<label>What has changed?</label>' + chips('what', ['Medical or allergies', 'Emergency contact', 'Address', 'Phone or email', 'Name or date of birth', 'Something else']) +
      '<label>The new details</label><textarea data-f="details" rows="4">' + esc(F.details || '') + '</textarea>' +
      '<p class="err" id="err"></p><button class="btn w" data-send="details">Send to the office</button></div>';
    return '';
  }

  // ---------- Classes (the timetable) ----------
  function times() {
    const cl = ME.classes || []; if (!cl.length) return '<div class="card"><h2>Classes</h2><p class="sub">The timetable will show here soon.</p></div>';
    return '<div class="card"><h2>Timetable</h2><p class="sub">Every class at ' + esc(ME.brand.name) + '.</p>' + DAYS.filter(d => cl.some(c => c.day === d)).map(d => '<div class="day"><h3>' + d + '</h3>' +
      cl.filter(c => c.day === d).sort((a, b) => a.time.localeCompare(b.time)).map(c => '<div class="li"><div class="w">' + esc(c.name || 'Class') + '</div><span class="r">' + esc(tm(c.time)) + '</span></div>').join('') + '</div>').join('') + '</div>';
  }

  // ---------- More ----------
  const RQ = { absence: 'Absence', makeup: 'Make-up class', details: 'Details update', message: 'Message', prize: 'Prize' }, RST = { new: ['Sent', 'warn'], done: ['Done', 'ok'], declined: ['Not this time', ''] };
  function more() {
    const b = ME.brand, rq = ME.requests || [];
    return '<div class="card"><h2>Contact ' + esc(b.name) + '</h2>' + (b.phone || b.email ? '<div class="row mt">' + (b.phone ? '<a class="btn" href="tel:' + esc(b.phone) + '">Call ' + esc(b.phone) + '</a>' : '') + (b.email ? '<a class="btn alt" href="mailto:' + esc(b.email) + '">Email</a>' : '') + '</div>' : '<p class="sub">Ask at the front desk.</p>') +
      '<label>Send a message to the office</label><textarea data-f="msg" rows="3" placeholder="e.g. Can we change to Thursdays?">' + esc(F.msg || '') + '</textarea><p class="err" id="err"></p><button class="btn alt w" data-send="message">Send</button></div>' +
      '<div class="card"><h3>What you’ve sent</h3>' + (rq.length ? rq.map(r => { const k = ME.kids.find(x => x.id === r.student_id), [st, c] = RST[r.status] || ['Sent', 'warn'];
        return '<div class="li"><div class="w"><b>' + esc(RQ[r.kind] || r.kind) + '</b>' + (k ? ' · ' + esc(first(k.name)) : '') + '<div class="sub" style="margin:0">' + esc(nice(r.created_at)) + (r.kind === 'prize' ? ' · ' + esc(r.data.prize) : '') + '</div></div><span class="pill ' + c + '">' + st + '</span></div>'; }).join('') : '<p class="sub">Nothing yet.</p>') + '</div>' +
      '<div class="card"><h3>Put it on your home screen</h3><p class="sub">' + (/iPhone|iPad/.test(navigator.userAgent) ? 'In Safari, tap Share, then Add to Home Screen.' : 'In your browser menu, tap Install app or Add to Home screen.') + ' It opens like an app, with ' + esc((ME.quest || {}).name || 'Dojo Quest') + ' one tap away.</p></div>' +
      (VIEW ? '' : '<div class="card"><button class="btn alt w" id="out">Sign out of this phone</button></div>');
  }

  // ---------- Dojo Quest ----------
  function play() {
    if (!ME.kids.length) { app.innerHTML = '<div class="card">Nothing to play yet.</div>'; return; }
    const q = ME.quest || {}; if (q.on === false) { app.innerHTML = '<div class="card"><p>The game is switched off for now.</p></div>'; return; }
    const k = kid(); app.innerHTML = '<div id="dq"></div>'; scrollTo(0, 0);
    const pick = ME.kids.length > 1 ? '<div class="dq-info" style="margin:0">Playing as <b>' + esc(first(k.name)) + '</b>. ' + ME.kids.filter(x => x !== k).map(x => '<button class="dq-btn sm alt" data-kid="' + esc(x.id) + '" data-regame="1">Switch to ' + esc(first(x.name)) + '</button>').join(' ') + '</div>' : '';
    game = window.DojoQuest.mount($('dq'), { cfg: q, kid: { name: first(k.name), belts: k.belts, rank_i: k.rank_i }, save: k.game.save, open: k.game.open, preview: !!ME.view,
      onSave: s => { k.game.save = s; return api('save', { student: k.id, save: s }).then(r => { if (r && r.ok) { k.game.save = r.save; k.game.open = r.open; } return r; }); },
      onPrize: i => api('prize', { student: k.id, prize: i }).then(r => { if (r && r.ok) k.game.save = r.save; return r; }),
      onExit: () => { game = null; up('home'); } });
    if (pick) { const t = document.querySelector('.dq-tabs'); if (t) t.insertAdjacentHTML('afterend', '<div style="padding:8px 12px 0">' + pick + '</div>'); }
  }

  // ---------- taps ----------
  app.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.kid) { kidId = d.kid; localStorage.setItem('mh-kid', kidId); if (d.regame) { show('game'); return; } show(tab, true); return; }
    if (d.kidGo) { grab(); kidId = d.kidGo; kp = d.p; show('kids', true); scrollTo(0, 0); return; }
    if (d.go) { show(d.go); return; }
    if (d.p != null && !d.v) { if (!d.p) return up('kids'); grab(); kp = d.p; show('kids', true); scrollTo(0, 0); return; }
    if (b.parentElement && b.parentElement.dataset.chip) { const box = b.parentElement, n = box.dataset.chip;
      if (box.dataset.multi) { const a = F[n] || []; F[n] = a.includes(d.v) ? a.filter(x => x !== d.v) : [...a, d.v]; } else F[n] = d.v;
      box.querySelectorAll('button').forEach(x => x.classList.toggle('on', box.dataset.multi ? F[n].includes(x.dataset.v) : x.dataset.v === F[n])); return; }
    if (b.id === 'out') { if (!confirm('Sign out of the Member Hub on this phone?')) return; await api('signout').catch(() => {}); signedOut(); return; }
    if (d.send) {
      app.querySelectorAll('[data-f]').forEach(x => { F[x.dataset.f] = x.value.trim(); });
      const err = t => { const x = $('err'); if (x) x.textContent = t; };
      if (ME.view) return err('Staff preview: nothing is sent.');
      const kind = d.send, k = kid(); let data;
      if (kind === 'absence') { if (!F.reason) return err('Pick why.'); data = { date: F.date, until: F.until, reason: F.reason, note: F.note }; }
      if (kind === 'makeup') { const w = [...(F.when || []), F.whenx].filter(Boolean).join(', '); if (!w) return err('Pick when suits.'); data = { when: w, missed: F.missed }; }
      if (kind === 'details') { if (!F.what || !F.details) return err('Pick what has changed and add the new details.'); data = { what: F.what, details: F.details }; }
      if (kind === 'message') { if (!F.msg) return err('Type your message.'); data = { message: F.msg }; }
      b.disabled = true; const ask = { kind, student: kind === 'message' ? null : k.id, data }; const r = await api('request', Object.assign({ once: window.onceKey('ask', ask) }, ask)).catch(() => ({ ok: false, error: 'No internet just now.' })); b.disabled = false;
      if (!r.ok) return err(r.error || 'Not sent. Please try again.');
      toast(kind === 'absence' ? 'Sent. Thanks for letting us know.' : 'Sent to the office.'); delete drafts[at]; const sent = at; at = ''; F = {};
      const j = await api('me').catch(() => null); if (j && j.ok) ME = j; if (at && at !== sent) return; // they've moved on while it sent
      if (kind === 'message') show('more'); else up('kids');
    }
  });

  // On a school's own address: that school's app name and icon, and its look on the sign-in screen.
  if (SLUG) {
    document.querySelector('link[rel=manifest]').href = '/' + SLUG + '/member.webmanifest';
    if (!token && !VIEW) { api('brand').then(j => { if (j && j.ok) { BR = j; brand(j.brand); const m = document.querySelector('meta[name=apple-mobile-web-app-title]'); if (m) m.content = j.brand.name; signIn(); } }).catch(() => {}); }
  }
  if (!DEMO && 'serviceWorker' in navigator && !VIEW) navigator.serviceWorker.register('/sw.js').catch(() => {});
  load();
})();
