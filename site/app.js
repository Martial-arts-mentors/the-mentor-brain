// The Mentor Brain: one file, no build step. Phase 0: sign-in, people and roles, client schools, programs, GHL connection, demo mode.
(() => {
'use strict';
// ---------- helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtD = s => { if (!s) return ''; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const PLAN = { platinum: 'Platinum', program: 'Program', trial: 'Trial' };
const STATUS = { active: 'Active', paused: 'Paused', ended: 'Ended' };
const CONN = { none: 'Not connected', native: 'School OS', ama_os: 'AMA OS', ada_hub: 'ADA Hub' };
const MAMROLE = { owner: 'MAM owner', admin: 'MAM admin', coach: 'MAM coach' };
const SROLE = { owner: 'Owner', admin: 'Admin', instructor: 'Instructor', desk: 'Front desk' };
const ICON = {
  clients: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.4"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14.5 20c0-2.6 1.1-4.7 3.5-4.7S21 17.4 21 20"/>',
  programs: '<path d="M4 5h7v14H4zM13 5h7v14h-7z"/><path d="M6.5 9h2M15.5 9h2"/>',
  connections: '<path d="M9 15l6-6"/><path d="M11 6l1.5-1.5a4 4 0 0 1 5.7 5.7L16.7 11.7M13 18l-1.5 1.5a4 4 0 0 1-5.7-5.7L7.3 12.3"/>',
  school: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/>'
};
const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ''}</svg>`;

// ---------- state ----------
const S = { me: null, view: '', filter: 'active', q: '', ghl: null };
const isMam = () => !!(S.me && S.me.mam_role);
const isMamAdmin = () => isMam() && ['owner', 'admin'].includes(S.me.mam_role);
async function load() {
  const [people, schools, sp, programs] = await Promise.all(['people', 'schools', 'school_people', 'programs'].map(t => DB.all(t)));
  Object.assign(S, { people, schools, sp, programs });
  S.settings = isMam() ? await DB.all('settings') : [];
  S._p = Object.fromEntries(people.map(p => [p.id, p]));
  S._s = Object.fromEntries(schools.map(s => [s.id, s]));
  S.schools.sort((a, b) => a.name.localeCompare(b.name));
  S.people.sort((a, b) => a.name.localeCompare(b.name));
  S.programs.sort((a, b) => a.sort - b.sort);
}
const teamOf = sid => S.sp.filter(x => x.school_id === sid).map(x => ({ ...x, p: S._p[x.person_id] })).filter(x => x.p)
  .sort((a, b) => Object.keys(SROLE).indexOf(a.role) - Object.keys(SROLE).indexOf(b.role) || a.p.name.localeCompare(b.p.name));
const schoolsOf = pid => S.sp.filter(x => x.person_id === pid).map(x => ({ ...x, s: S._s[x.school_id] })).filter(x => x.s);
const ownerOf = sid => (teamOf(sid).find(x => x.role === 'owner') || {}).p;
const setting = k => ((S.settings || []).find(s => s.key === k) || {}).value || {};

// ---------- UI primitives ----------
function toast(t) { const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 2600); }
function modal(title, html) {
  close();
  const el = document.createElement('div'); el.className = 'modal-back'; el.id = 'modal';
  el.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="row between"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Close">×</button></div>${html}</div>`;
  el.addEventListener('click', e => { if (e.target === el) close(); });
  document.body.appendChild(el);
  const f = el.querySelector('input,select,textarea'); if (f) f.focus();
}
function close() { const m = $('#modal'); if (m) m.remove(); }
const pill = (t, k = '') => `<span class="pill ${k}">${esc(t)}</span>`;
const opts = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
const formData = f => Object.fromEntries([...new FormData(f).entries()].map(([k, v]) => [k, String(v).trim()]));
const busy = async (btn, fn) => { if (btn) btn.disabled = true; try { await fn(); } catch (e) { toast(e.message || String(e)); } finally { if (btn) btn.disabled = false; } };

// ---------- screens ----------
const NAV_MAM = [['clients', 'Clients'], ['people', 'People'], ['programs', 'Programs'], ['connections', 'Connections']];
function shell(inner) {
  const nav = isMam() ? NAV_MAM : [['school', 'My school']];
  const demoBar = DB.demo ? `<div class="demo">Demo: sample schools and people, stored in this browser only. Nothing is sent.
    <label>View as <select data-act="view-as">${opts({ mam: 'MAM owner', owner: 'School owner' }, DB.viewingAs())}</select></label>
    <button data-act="demo-reset">Reset demo</button></div>` : '';
  return `<div class="shell"><nav class="side" aria-label="Main">
    <div class="logo">${'<img src="img/icon.svg" alt="">'}<div><b>The Mentor Brain</b><div class="tiny muted">Martial Arts Mentors</div></div></div>
    <div class="nav">${nav.map(([k, t]) => `<a href="#${k}" class="${S.view === k ? 'on' : ''}">${icon(k)}<span>${t}</span></a>`).join('')}</div>
    <div class="me"><div class="b">${esc(S.me.name)}</div><div class="muted tiny">${esc(MAMROLE[S.me.mam_role] || 'School team')}</div>
      ${DB.demo ? '' : '<button class="link" data-act="sign-out">Sign out</button>'}</div>
  </nav><main class="main">${demoBar}${inner}</main></div>`;
}
function head(t, sub, right = '') { return `<div class="head"><div><h1>${esc(t)}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="row">${right}</div></div>`; }

function vClients() {
  const all = S.schools, act = all.filter(s => s.status === 'active');
  const kpis = [[act.length, 'Active schools'], [act.filter(s => s.plan === 'platinum').length, 'Platinum'],
    [all.filter(s => s.status === 'paused').length, 'Paused'], [act.filter(s => s.plan === 'trial').length, 'On a trial']];
  const q = S.q.toLowerCase();
  const list = all.filter(s => (S.filter === 'all' || s.status === S.filter) && (!q || (s.name + ' ' + (s.city || '') + ' ' + ((ownerOf(s.id) || {}).name || '')).toLowerCase().includes(q)));
  const rows = list.map(s => {
    const o = ownerOf(s.id), c = S._p[s.coach_id];
    return `<button class="item tap" data-act="school" data-id="${s.id}">
      <span class="bar ${s.plan}"></span>
      <span class="grow"><span class="t">${esc(s.name)}</span>
        <span class="s">${esc([s.city, o && 'Owner: ' + o.name, c ? 'Coach: ' + c.name : 'No coach yet'].filter(Boolean).join(' · '))}</span></span>
      <span class="row">${s.bm_week ? pill('Week ' + s.bm_week) : ''}${pill(PLAN[s.plan], s.plan)}${s.status !== 'active' ? pill(STATUS[s.status], 'warn') : ''}</span>
    </button>`;
  }).join('');
  return head('Clients', 'Every client school, its plan, its coach and where it is up to in Business Mastery.', isMam() ? '<button class="btn pri" data-act="school-new">Add a school</button>' : '') +
    `<div class="kpis">${kpis.map(([n, t]) => `<div class="kpi"><b>${n}</b><span>${t}</span></div>`).join('')}</div>
    <div class="card"><div class="row between filters">
      <div class="seg" role="group" aria-label="Show">${Object.entries({ active: 'Active', paused: 'Paused', ended: 'Ended', all: 'All' }).map(([k, t]) => `<button data-act="filter" data-v="${k}" class="${S.filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <input type="search" placeholder="Search schools, owners, cities" value="${esc(S.q)}" data-act="search" aria-label="Search">
    </div><div class="list">${rows || '<div class="empty">No schools here yet.</div>'}</div></div>
    <p class="muted small">Coming next (Phase 1): coaching call notes, actions and a health score on each school.</p>`;
}

function schoolForm(s = {}) {
  const coaches = S.people.filter(p => p.mam_role && p.active);
  return `<form data-form="school" data-id="${s.id || ''}" class="stack">
    <label>School name<input name="name" required value="${esc(s.name)}"></label>
    <div class="two"><label>City<input name="city" value="${esc(s.city)}"></label>
      <label>Started with MAM<input type="date" name="started" value="${esc(s.started || '')}"></label></div>
    <div class="two"><label>Plan<select name="plan">${opts(PLAN, s.plan || 'program')}</select></label>
      <label>Status<select name="status">${opts(STATUS, s.status || 'active')}</select></label></div>
    <div class="two"><label>Coach<select name="coach_id"><option value="">No coach yet</option>${coaches.map(p => `<option value="${p.id}"${p.id === s.coach_id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <label>Business Mastery week<input type="number" min="1" name="bm_week" value="${esc(s.bm_week || '')}"></label></div>
    <label>Connected system<select name="connection">${opts(CONN, s.connection || 'none')}</select></label>
    <label>Notes<textarea name="notes" rows="3">${esc(s.notes)}</textarea></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div>
  </form>`;
}

function schoolCard(id) {
  const s = S._s[id]; if (!s) return;
  const team = teamOf(id), c = S._p[s.coach_id];
  const facts = [['Plan', PLAN[s.plan]], ['Status', STATUS[s.status]], ['Coach', c ? c.name : 'No coach yet'], ['Started', fmtD(s.started) || '–'],
    ['Business Mastery', s.bm_week ? 'Week ' + s.bm_week : '–'], ['Connected system', CONN[s.connection]]];
  modal(s.name, `<p class="muted">${esc(s.city || '')}</p>
    <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${s.notes ? `<p class="note">${esc(s.notes)}</p>` : ''}
    <h3>Team</h3><div class="list">${team.map(x => `<div class="item"><span class="grow"><span class="t">${esc(x.p.name)}</span><span class="s">${esc(x.p.email)}</span></span>${pill(SROLE[x.role])}
      ${isMam() ? `<button class="link" data-act="sp-remove" data-school="${id}" data-person="${x.p.id}">Remove</button>` : ''}</div>`).join('') || '<div class="empty">Nobody added yet.</div>'}</div>
    ${isMam() ? `<div class="row gap-top"><button class="btn" data-act="sp-add" data-id="${id}">Add someone to this school</button><button class="btn" data-act="school-edit" data-id="${id}">Edit school</button></div>` : ''}`);
}

function spAddForm(sid) {
  const at = new Set(teamOf(sid).map(x => x.p.id));
  const pick = S.people.filter(p => p.active && !at.has(p.id));
  modal('Add to ' + S._s[sid].name, `<form data-form="sp" data-id="${sid}" class="stack">
    <label>Person<select name="person_id"><option value="">Someone new…</option>${pick.map(p => `<option value="${p.id}">${esc(p.name)} (${esc(p.email)})</option>`).join('')}</select></label>
    <div class="new-person stack">${isMamAdmin() ? `<div class="two"><label>Name<input name="name"></label><label>Email<input type="email" name="email"></label></div>` : '<p class="muted small">Only a MAM owner or admin can add someone new. Pick someone from the list.</p>'}</div>
    <label>Role at this school<select name="role">${opts(SROLE, 'owner')}</select></label>
    <p class="muted small">They sign in with this email. Nothing is sent to them from here.</p>
    <div class="row"><button class="btn pri" type="submit">Add</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}

function vPeople() {
  const rows = S.people.map(p => {
    const at = schoolsOf(p.id).map(x => x.s.name + ' (' + SROLE[x.role] + ')');
    return `<button class="item tap" data-act="person" data-id="${p.id}"><span class="grow"><span class="t">${esc(p.name)}</span>
      <span class="s">${esc([p.email, at.join(', ')].filter(Boolean).join(' · '))}</span></span>
      <span class="row">${p.mam_role ? pill(MAMROLE[p.mam_role], 'mam') : ''}${p.active ? '' : pill('Turned off', 'warn')}${p.user_id ? '' : pill('Not signed in yet')}</span></button>`;
  }).join('');
  return head('People', 'MAM staff and everyone at client schools. People sign in with the email here.', isMamAdmin() ? '<button class="btn pri" data-act="person-new">Add a person</button>' : '') +
    `<div class="card"><div class="list">${rows || '<div class="empty">Nobody yet.</div>'}</div></div>`;
}
function personForm(p = {}) {
  const self = S.me && p.id === S.me.id;
  modal(p.id ? p.name : 'Add a person', `<form data-form="person" data-id="${p.id || ''}" class="stack">
    <div class="two"><label>Name<input name="name" required value="${esc(p.name)}"></label><label>Email<input type="email" name="email" required value="${esc(p.email)}"${p.user_id ? ' readonly' : ''}></label></div>
    <label>Mobile<input name="mobile" value="${esc(p.mobile)}"></label>
    <label>MAM role<select name="mam_role"${self ? ' disabled' : ''}><option value="">Not MAM staff</option>${opts(MAMROLE, p.mam_role || '')}</select></label>
    ${p.id && !self ? `<label class="check"><input type="checkbox" name="active"${p.active ? ' checked' : ''}> Can sign in</label>` : ''}
    ${self ? '<p class="muted small">You can’t change your own role or turn yourself off.</p>' : ''}
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}

function vPrograms() {
  const kind = { coaching: 'Coaching', course: 'Course', tool: 'Tool' };
  return head('Programs', 'What Martial Arts Mentors offers. Enrolments, courses and access come in later phases.') +
    `<div class="card"><div class="list">${S.programs.map(p => `<div class="item"><span class="grow"><span class="t">${esc(p.name)}</span></span>${pill(kind[p.kind])}${p.active ? '' : pill('Off', 'warn')}</div>`).join('')}</div></div>`;
}

function vConnections() {
  const g = setting('ghl'), st = S.ghl;
  const status = !st ? '<span class="muted">Not checked yet.</span>' : st.ok ? `<span class="ok">Connected. ${Number(st.contacts || 0).toLocaleString()} contacts in MAM’s GHL.</span>` : `<span class="err">${esc(st.error || 'Not connected.')}</span>`;
  return head('Connections', 'The systems The Mentor Brain reads from.') +
    `<div class="card stack"><div class="row between"><h2>GoHighLevel (MAM’s account)</h2>${st && st.ok ? pill('Connected', 'ok') : pill('Not connected')}</div>
      <p class="muted small">Read-only for now: The Mentor Brain checks it can reach MAM’s GHL. It writes nothing and sends nothing.
      The key is never typed here: it is the Supabase secret <code>GHL_TOKEN</code> (Edge Functions, Secrets).</p>
      <form data-form="ghl" class="row"><label class="grow">Location ID<input name="location_id" value="${esc(g.location_id || '')}" ${isMamAdmin() ? '' : 'readonly'} placeholder="From GHL: Settings, Business Profile"></label>
        ${isMamAdmin() ? '<button class="btn" type="submit">Save</button>' : ''}</form>
      <div class="row"><button class="btn pri" data-act="ghl-check">Check connection</button><span>${status}</span></div>
      <p class="muted small">Next: pull MAM’s contacts and link each client school to its owner’s contact; then orders and payments
      start enrolments, and course access follows (see the build plan).</p></div>`;
}

function vSchool() {
  const mine = schoolsOf(S.me.id);
  if (!mine.length) return head('My school') + '<div class="card"><p>You’re not linked to a school yet. Your Martial Arts Mentors coach will add you.</p></div>';
  return head(mine.length > 1 ? 'My schools' : 'My school', 'Your Business Mastery week, numbers, courses and coaching notes will appear here as they are built.') +
    `<div class="grid">${mine.map(({ s, role }) => {
      const c = S._p[s.coach_id];
      return `<div class="card stack"><div class="row between"><h2>${esc(s.name)}</h2>${pill(SROLE[role])}</div>
        <dl class="facts"><div><dt>Plan</dt><dd>${esc(PLAN[s.plan])}</dd></div><div><dt>Your coach</dt><dd>${esc(c ? c.name : 'Not set yet')}</dd></div>
        <div><dt>Business Mastery</dt><dd>${s.bm_week ? 'Week ' + s.bm_week : '–'}</dd></div><div><dt>With MAM since</dt><dd>${esc(fmtD(s.started) || '–')}</dd></div></dl>
        <h3>Team</h3><div class="list">${teamOf(s.id).map(x => `<div class="item"><span class="grow t">${esc(x.p.name)}</span>${pill(SROLE[x.role])}</div>`).join('')}</div></div>`;
    }).join('')}</div>`;
}

// ---------- draw ----------
function draw() {
  const views = isMam() ? { clients: vClients, people: vPeople, programs: vPrograms, connections: vConnections } : { school: vSchool };
  const want = location.hash.slice(1);
  S.view = views[want] ? want : Object.keys(views)[0];
  $('#app').innerHTML = shell(views[S.view]());
}

// ---------- actions ----------
const ACT = {
  close,
  'sign-out': async () => { await DB.auth.out(); location.hash = ''; location.reload(); },
  'demo-reset': async () => { DB.reset(); await boot(); toast('Demo reset'); },
  filter: el => { S.filter = el.dataset.v; draw(); },
  school: el => schoolCard(el.dataset.id),
  'school-new': () => modal('Add a school', schoolForm()),
  'school-edit': el => modal('Edit school', schoolForm(S._s[el.dataset.id])),
  'sp-add': el => spAddForm(el.dataset.id),
  'sp-remove': async el => {
    const p = S._p[el.dataset.person], s = S._s[el.dataset.school];
    if (!confirm(`Take ${p.name} off ${s.name}? They keep their sign-in; they just stop seeing this school.`)) return;
    await busy(el, async () => { await DB.del('school_people', { school_id: s.id, person_id: p.id }); await load(); draw(); schoolCard(s.id); toast('Removed'); });
  },
  'person-new': () => personForm(),
  person: el => { if (isMamAdmin()) personForm(S._p[el.dataset.id]); },
  'ghl-check': async el => busy(el, async () => {
    try { S.ghl = await DB.fn('mb-ghl', { act: 'check' }); } catch (e) { S.ghl = { ok: false, error: e.message }; }
    draw();
  })
};
const FORMS = {
  async school(f, d) {
    const row = { name: d.name, city: d.city || null, started: d.started || null, plan: d.plan, status: d.status, coach_id: d.coach_id || null,
      bm_week: d.bm_week ? Number(d.bm_week) : null, connection: d.connection, notes: d.notes || null };
    if (f.dataset.id) await DB.update('schools', { id: f.dataset.id }, row); else await DB.insert('schools', row);
    await load(); close(); draw(); toast('Saved');
  },
  async sp(f, d) {
    let pid = d.person_id;
    if (!pid) {
      if (!isMamAdmin()) throw new Error('Pick someone from the list.');
      if (!d.name || !d.email) throw new Error('Add their name and email.');
      pid = (await DB.insert('people', { name: d.name, email: d.email.toLowerCase() })).id;
    }
    await DB.insert('school_people', { school_id: f.dataset.id, person_id: pid, role: d.role });
    await load(); schoolCard(f.dataset.id); draw(); toast('Added');
  },
  async person(f, d) {
    const row = { name: d.name, email: d.email.toLowerCase(), mobile: d.mobile || null };
    const self = S.me && f.dataset.id === S.me.id;
    if (!self) { row.mam_role = d.mam_role || null; if (f.dataset.id) row.active = !!d.active; }
    if (f.dataset.id) await DB.update('people', { id: f.dataset.id }, row); else await DB.insert('people', row);
    await load(); close(); draw(); toast('Saved');
  },
  async ghl(f, d) {
    await DB.upsert('settings', { key: 'ghl', value: { ...setting('ghl'), location_id: d.location_id } }, 'key');
    S.ghl = null; await load(); draw(); toast('Saved');
  }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.act === 'view-as') { DB.viewAs(el.value); location.hash = ''; boot(); }
  if (el.name === 'person_id') { const np = el.form.querySelector('.new-person'); if (np) np.hidden = !!el.value; }
});
document.addEventListener('input', e => {
  if (e.target.dataset.act === 'search') { S.q = e.target.value; const pos = e.target.selectionStart; draw(); const s = $('[data-act=search]'); s.focus(); s.setSelectionRange(pos, pos); }
});
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault();
  if (f.dataset.form === 'signin') return signIn(f);
  const btn = f.querySelector('[type=submit]');
  await busy(btn, () => FORMS[f.dataset.form](f, formData(f)));
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
window.addEventListener('hashchange', () => { if (S.me) draw(); });

// ---------- sign-in ----------
function authScreen(msg = '') {
  $('#app').innerHTML = `<div class="auth"><div class="card stack auth-card">
    <div class="logo"><img src="img/icon.svg" alt=""><div><b>The Mentor Brain</b><div class="tiny muted">Martial Arts Mentors</div></div></div>
    ${msg ? `<p class="note">${msg}</p>` : ''}
    <form data-form="signin" class="stack"><label>Your email<input type="email" name="email" required autocomplete="email"></label>
      <button class="btn pri" type="submit">Email me a sign-in link</button></form>
    <p class="muted small">Only people Martial Arts Mentors has added can get in.</p></div></div>`;
}
async function signIn(f) {
  const btn = f.querySelector('button');
  await busy(btn, async () => { await DB.auth.link(formData(f).email.toLowerCase()); authScreen('Check your email for the sign-in link. You can close this tab.'); });
}
async function boot() {
  try {
    const session = await DB.auth.session();
    if (!session) return authScreen();
    S.me = await DB.rpc('link_me');
    if (!S.me) {
      await DB.auth.out();
      return authScreen(`${esc(session.user.email)} isn’t set up in The Mentor Brain. Ask Martial Arts Mentors to add you, then sign in again.`);
    }
    await load(); draw();
  } catch (e) { $('#app').innerHTML = `<div class="auth"><div class="card"><p class="err">Something went wrong: ${esc(e.message)}</p><button class="btn" onclick="location.reload()">Try again</button></div></div>`; }
}
DB.auth.on(ev => { if (ev === 'SIGNED_IN' && !S.me) boot(); });
boot();
})();
