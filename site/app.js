// MAM Hub: one file, no build step.
// Phase 0: sign-in, people and roles, client schools, programs, GHL connection, demo mode.
// Phase 1: school pages with a health check, coaching calls (notes, Claude summary, actions), the actions list, weekly numbers.
// Phase 3: Business Mastery weeks and the owner portal. Phase 4: courses (modules, lessons, quizzes, access, certificates).
// Phase 5: Sales Lab call practice (Claude plays the parent, the call is scored against a checklist).
// Phase 6: the School OS for client schools (trials, absent follow-up, class roll, members; numbers flow to MAM).
// Phase 7: the template library (message flows and event kits a school installs switched off and approves).
// Phase 8: MAM's own billing (Stripe Checkout and portal, Stripe and GHL webhooks, billing status next to each client).
(() => {
'use strict';
// ---------- helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const parse = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const monday = (s = today()) => addDays(s, -((parse(s).getDay() + 6) % 7));
const fmtD = s => { if (!s) return ''; const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const fmtShort = s => { if (!s) return ''; const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const ago = s => { const n = daysBetween(s.slice(0, 10), today()); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? n + ' days ago' : fmtShort(s); };
const PLAN = { platinum: 'Platinum', program: 'Program', trial: 'Trial' };
const STATUS = { active: 'Active', paused: 'Paused', ended: 'Ended' };
const CONN = { none: 'Typed in by MAM', native: 'From their School OS', ama_os: 'Typed in by MAM', ada_hub: 'Typed in by MAM' }; // ama_os/ada_hub: old values, no longer offered
const MAMROLE = { owner: 'MAM owner', admin: 'MAM admin', coach: 'MAM coach' };
const SROLE = { owner: 'Owner', admin: 'Admin', instructor: 'Instructor', desk: 'Front desk' };
const SIDE = { school: 'School', mam: 'MAM' };
const HEALTH = { good: 'On track', watch: 'Keep an eye on', risk: 'Needs attention', na: 'Not tracked' };
const NUMS = [['active_students', 'Active students'], ['joined', 'Starts (joined)'], ['cancels', 'Stops (cancelled)'], ['holds', 'Holds'],
  ['trials_booked', 'Trials booked'], ['trials_shown', 'Trials that came'], ['absent_2w', 'Absent 2+ weeks']];
const ICON = {
  mat: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  dash: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  nums: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  clients: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/>',
  actions: '<path d="M4 6l2 2 3-3M4 13l2 2 3-3M4 20l2 2 3-3"/><path d="M12 7h8M12 14h8M12 21h8"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.4"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14.5 20c0-2.6 1.1-4.7 3.5-4.7S21 17.4 21 20"/>',
  programs: '<path d="M4 5h7v14H4zM13 5h7v14h-7z"/><path d="M6.5 9h2M15.5 9h2"/>',
  connections: '<path d="M9 15l6-6"/><path d="M11 6l1.5-1.5a4 4 0 0 1 5.7 5.7L16.7 11.7M13 18l-1.5 1.5a4 4 0 0 1-5.7-5.7L7.3 12.3"/>',
  hub: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="3.5" r="1.5"/><circle cx="12" cy="20.5" r="1.5"/><circle cx="3.5" cy="12" r="1.5"/><circle cx="20.5" cy="12" r="1.5"/><path d="M12 5v4M12 15v4M5 12h4M15 12h4"/>',
  ihub: '<circle cx="9" cy="6" r="2.5"/><path d="M4 21v-5a5 5 0 0 1 10 0v5"/><path d="M17 8h4M19 6v4"/>',
  ahub: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 3v3h6V3"/><path d="M8 11l2 2 4-4M8 17h8"/>',
  hubadmin: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14v7M14 17.5h7"/>',
  school: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/>',
  courses: '<path d="M3 8l9-4 9 4-9 4z"/><path d="M7 10v5c0 1.5 2.2 3 5 3s5-1.5 5-3v-5"/><path d="M21 8v6"/>',
  learn: '<path d="M3 8l9-4 9 4-9 4z"/><path d="M7 10v5c0 1.5 2.2 3 5 3s5-1.5 5-3v-5"/><path d="M21 8v6"/>',
  templates: '<path d="M4 4h10l6 6v10H4z"/><path d="M14 4v6h6"/><path d="M8 14h8M8 17h5"/>',
  os: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5M16 4v5"/><path d="M8 14l2 2 4-4"/>',
  practice: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  addons: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14.5v6M14.5 17.5h6"/>',
  party: '<path d="M4 21h16v-8H4z"/><path d="M4 16h16"/><path d="M12 13V9"/><path d="M12 9c-1.2-1-1.2-2.6 0-4 1.2 1.4 1.2 3 0 4z"/>',
  camp: '<path d="M3 20h18"/><path d="M12 4L4 20M12 4l8 16"/><path d="M12 13l-3 7h6z"/>',
  lessons: '<circle cx="8" cy="7" r="2.5"/><circle cx="16" cy="7" r="2.5"/><path d="M3.5 20v-3a4.5 4.5 0 0 1 9 0v3M11.5 20v-3a4.5 4.5 0 0 1 9 0v3"/>',
  kc: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7M8 11h5"/>',
  grading: '<circle cx="12" cy="9" r="5"/><path d="M8.5 12.5L7 21l5-2.5 5 2.5-1.5-8.5"/>',
  money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
  referrals: '<path d="M16 11l2 2 4-4"/><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/>',
  refer: '<path d="M16 11l2 2 4-4"/><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/>',
  vault: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5V7M15.5 12H17M12 15.5V17M8.5 12H7"/>',
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  nurture: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  bm: '<path d="M4 5.5C6.5 4.3 9.5 4.3 12 6c2.5-1.7 5.5-1.7 8-.5V19c-2.5-1.2-5.5-1.2-8 .5-2.5-1.7-5.5-1.7-8-.5z"/><path d="M12 6v13.5"/>'
};
const BMSTATUS = { none: 'Not started', started: 'Working on it', implemented: 'Implemented' };
const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ''}</svg>`;

// ---------- state ----------
const S = { me: null, view: '', arg: '', filter: 'active', q: '', ghl: null, actFilter: 'open', ghlQ: '', bmTab: 'schools' };
// A super admin (people.super, a MAM owner) can open any school as its owner. While they do, the app shows that school's own
// screens, and the database lets them in (0018). Everything they change is written to MAM's super admin log.
const isSuper = () => !!(S.me && S.me.super && S.me.mam_role === 'owner');
const actAs = () => (isSuper() && S.actAs && S._s && S._s[S.actAs] ? S.actAs : null);
S.actAs = sessionStorage.getItem('mam-act-as') || null;
const isMam = () => !!(S.me && S.me.mam_role) && !actAs();
const isMamAdmin = () => isMam() && ['owner', 'admin'].includes(S.me.mam_role);
async function load() {
  const base = ['people', 'schools', 'school_people', 'programs', 'calls', 'actions', 'kpi_weekly', 'bm_weeks', 'bm_progress',
    'courses', 'course_modules', 'lessons', 'quiz_questions', 'enrolments', 'access_requests', 'lesson_progress', 'quiz_results', 'certificates', 'practice_scenarios', 'practice_wording', 'practice_calls'];
  const got = await Promise.all(base.map(t => DB.all(t)));
  [S.people, S.schools, S.sp, S.programs, S.calls, S.actions, S.kpis, S.bmWeeks, S.bmProg,
    S.courses, S.modules, S.lessons, S.questions, S.enrol, S.requests, S.lp, S.qr, S.certs, S.scen, S.pword, S.pcalls] = got;
  S._s = Object.fromEntries(S.schools.map(s => [s.id, s]));
  S.snum = await DB.all('school_numbers').catch(() => []);
  S.recs = isMam() ? await DB.all('call_recordings').catch(() => []) : [];
  pushCheck().then(todayPushCheck).then(() => { if (S.view === 'mat' || S.view === 'today') draw(); });
  S.actBy = {};
  [S.cm, S.cmr] = await Promise.all([DB.all('cm_posts').catch(() => []), DB.all('cm_replies').catch(() => [])]);
  S.bench = isMam() || DB.demo ? null : await DB.rpc('kpi_benchmarks').then(r => Object.fromEntries((r || []).map(x => [x.metric, { median: Number(x.median), top: Number(x.top), schools: x.schools }]))).catch(() => null);
  S.roles = await DB.all('school_roles').catch(() => []);
  if (actAs()) S.sp = S.sp.filter(x => x.person_id !== S.me.id).concat({ school_id: S.actAs, person_id: S.me.id, role: 'owner', super: true });
  else if (S.actAs && S.me) { S.actAs = null; sessionStorage.removeItem('mam-act-as'); }
  S.superLog = isSuper() ? await DB.all('super_log', { order: 'at.desc', gte: { at: addDays(today(), -60) } }).catch(() => []) : [];
  // MAM's private notes sit in tables only MAM can read (0033); the demo keeps them on the row
  if (isMam() && !DB.demo) { const [cn, sn, cd] = await Promise.all([DB.all('call_notes'), DB.all('school_private'), DB.all('call_drafts').catch(() => [])]), byCall = Object.fromEntries(cn.map(n => [n.call_id, n.notes])), bySchool = Object.fromEntries(sn.map(n => [n.school_id, n.notes]));
    const drafts = Object.fromEntries(cd.map(n => [n.call_id, n.recap])); // a recap stays with MAM until it's approved
    S.calls.forEach(c => { c.notes = byCall[c.id] || ''; if (!c.recap && drafts[c.id]) c.recap = drafts[c.id]; }); S.schools.forEach(s => { s.notes = bySchool[s.id] || ''; }); }
  S.myInvites = isMam() ? [] : await DB.rpc('my_invites', {}).catch(() => []) || [];
  S.invites = isMam() ? [] : await DB.rpc('team_invites', {}).catch(() => []) || [];
  [S.offs, S.aiToday] = isSuper() ? await Promise.all([DB.all('off_switches').catch(() => []), DB.all('ai_jobs', { gte: { started_at: new Date(Date.now() - 864e5).toISOString() } }).catch(() => [])]) : [[], []];
  S.pcalls.sort((a, b) => b.created_at.localeCompare(a.created_at));
  S.keys = isMam() ? await DB.all('quiz_keys') : [];
  await loadOS();
  if (!isMam()) S.courses = S.courses.filter(c => c.published); // the database already does this; the demo doesn't
  S.courses.sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
  S._c = Object.fromEntries(S.courses.map(c => [c.id, c]));
  if (!isMam()) S.bmWeeks = S.bmWeeks.filter(w => w.published); // the database already does this; the demo doesn't
  S.bmWeeks.sort((a, b) => a.week - b.week);
  S._w = Object.fromEntries(S.bmWeeks.map(w => [w.week, w]));
  [S.settings, S.ghlContacts] = isMam() ? await Promise.all([DB.all('settings'), DB.all('ghl_contacts')]) : [[], []];
  S.refs = await DB.all('referrals').catch(() => []);
  S.vault = await DB.all('vault_items').catch(() => []);
  S.mInv = isMam() ? await DB.all('mam_invoices').catch(() => []) : [];
  S.pfees = isMam() ? await DB.all('platform_fees').catch(() => []) : [];
  [S.nEmails, S.nSends, S.nPeople] = isMam() ? await Promise.all(['nurture_emails', 'nurture_sends', 'nurture_people'].map(t => DB.all(t).catch(() => []))) : [[], [], []];
  S._p = Object.fromEntries(S.people.map(p => [p.id, p]));
  S._s = Object.fromEntries(S.schools.map(s => [s.id, s]));
  S._g = Object.fromEntries(S.ghlContacts.map(c => [c.id, c]));
  S.schools.sort((a, b) => a.name.localeCompare(b.name));
  S.people.sort((a, b) => a.name.localeCompare(b.name));
  S.programs.sort((a, b) => a.sort - b.sort);
  S.calls.sort((a, b) => b.call_date.localeCompare(a.call_date) || String(b.created_at).localeCompare(String(a.created_at)));
  S.kpis.sort((a, b) => b.week_start.localeCompare(a.week_start));
  await loadHub();
  await loadDesk();
}
// The School OS: only the signed-in person's own schools (the database allows no more; the demo is filtered here).
async function loadOS() {
  const mine = new Set(S.sp.filter(x => x.person_id === S.me.id).map(x => x.school_id));
  const since = addDays(today(), -120);
  const [st, set, ev, ck, fu] = await Promise.all([DB.all('os_students'), DB.all('os_settings'), DB.all('os_events', { gte: { at: since } }),
    DB.all('os_checkins', { gte: { day: since } }), DB.all('os_followups', { order: 'at.desc' })]);
  const own = r => mine.has(r.school_id);
  const [tp, ins] = await Promise.all([DB.all('tpl_templates'), DB.all('tpl_installs')]);
  S.templates = isMam() ? tp : tp.filter(t => t.published); S.installs = isMam() ? ins : ins.filter(own);
  const lead = new Set(S.sp.filter(x => x.person_id === S.me.id && can(x.school_id, 'payments')).map(x => x.school_id));
  const subs = await DB.all('subscriptions');
  S.subs = subs.filter(x => isMam() || lead.has(x.school_id));
  S.subsAll = DB.demo ? subs : null; // the demo works out every team member's modules here; live, the database does (school_systems_now)
  [S.billProducts, S.billEvents] = isMam() ? await Promise.all([DB.all('billing_products'), DB.all('billing_events', { order: 'received_at.desc', gte: { received_at: addDays(today(), -90) } })]) : [[], []];
  S.osStudents = st.filter(own); S.osSettings = set.filter(r => own(r) || isMam()); S.osEvents = ev.filter(own); S.osCheck = ck.filter(own); S.osFollow = fu.filter(own);
  // staff who run gradings but can't open the student list get names and belts only (no medical notes)
  if (!DB.demo) for (const sid of mine) if (can(sid, 'grading') && !can(sid, 'admin_hub') && !can(sid, 'school_os')) S.osStudents = S.osStudents.concat(await DB.rpc('staff_kids', { p_school: sid }).catch(() => []) || []);
}
async function cmReload() { [S.cm, S.cmr] = await Promise.all([DB.all('cm_posts'), DB.all('cm_replies')]); draw(); }
async function refreshOS() { await Promise.all([loadOS(), DB.all('kpi_weekly').then(k => { S.kpis = k.sort((a, b) => b.week_start.localeCompare(a.week_start)); })]); draw(); }
const teamOf = sid => S.sp.filter(x => x.school_id === sid).map(x => ({ ...x, p: S._p[x.person_id] })).filter(x => x.p)
  .sort((a, b) => Object.keys(SROLE).indexOf(a.role) - Object.keys(SROLE).indexOf(b.role) || a.p.name.localeCompare(b.p.name));
const schoolsOf = pid => S.sp.filter(x => x.person_id === pid).map(x => ({ ...x, s: S._s[x.school_id] })).filter(x => x.s);
const ownerOf = sid => (teamOf(sid).find(x => x.role === 'owner') || {}).p;
const setting = k => ((S.settings || []).find(s => s.key === k) || {}).value || {};
const callsOf = sid => S.calls.filter(c => c.school_id === sid);
const lastCall = sid => callsOf(sid).find(c => c.status === 'done');
const openCall = sid => callsOf(sid).find(c => c.status === 'open');
const kpisOf = sid => S.kpis.filter(k => k.school_id === sid);
const isOverdue = a => a.status === 'open' && a.due && a.due < today();
const sortActions = list => list.slice().sort((a, b) => (isOverdue(b) - isOverdue(a)) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || a.title.localeCompare(b.title));
const actionsOf = (sid, status = 'open') => sortActions(S.actions.filter(a => a.school_id === sid && a.status === status));
const bmProg = (sid, week) => S.bmProg.find(p => p.school_id === sid && p.week === Number(week));
const bmOf = sid => S.bmProg.filter(p => p.school_id === sid).sort((a, b) => b.week - a.week);
// Where a school is in Business Mastery: its week, that week's content and work, and how long since it last did anything there.
function bmInfo(sid) {
  const s = S._s[sid]; if (!s || !s.bm_week) return null;
  const w = S._w[s.bm_week], p = bmProg(sid, s.bm_week), mine = bmOf(sid);
  const last = mine.reduce((m, x) => (x.updated_at > m ? x.updated_at : m), '');
  const since = last ? daysBetween(last.slice(0, 10), today()) : null;
  const status = p ? p.status : 'none';
  const stuck = s.status === 'active' && !!(w && w.published) && status !== 'implemented' && (since === null || since > 14);
  return { week: s.bm_week, w, p, status, last, since, stuck };
}
const canWorkOn = sid => isMam() || can(sid, 'numbers');
const schoolRole = sid => (S.sp.find(x => x.school_id === sid && x.person_id === S.me.id) || {}).role;
// ---------- permissions: what each person can do at a school. The owner has everything; the owner sets the rest. ----------
// Areas match the hubs and add-ons; the database checks the same list (0031_permissions.sql).
const PERMS = [
  ['Areas', [['admin_hub', 'Admin Hub', 'Trials, enrolments, families, holds and cancellations'], ['instructor_hub', 'Instructor Hub', 'Curriculum, training, safety and incident reports'],
    ['school_os', 'School OS', 'The roll and member list'], ['birthday_party', 'Birthday parties', ''], ['holiday_camp', 'Holiday camps', ''], ['private_lessons', 'Private lessons', ''],
    ['grading', 'Gradings', ''], ['kids_curriculum', 'Kids curriculum', '']]],
  ['Management', [['manage', 'Change the school', 'Settings, prices, terms, forms, timetable, scripts and content'], ['approve', 'Approve holds and cancellations', 'The ones outside your terms'],
    ['fees', 'Adjust fees', 'Change prices on an enrolment'], ['records', 'See everyone’s records', 'All instructor records and incident reports, not just their own'],
    ['numbers', 'Weekly numbers and coaching', 'Numbers, coaching calls and actions with MAM'], ['payments', 'Payments and billing', 'Card payments (Stripe) and the MAM plan'],
    ['curriculum_year', 'Full year of lesson plans', 'For head instructors and program directors. Everyone else sees one month at a time.']]]];
const PERM_KEYS = PERMS.flatMap(([, xs]) => xs.map(x => x[0]));
const PERM_NAME = Object.fromEntries(PERMS.flatMap(([, xs]) => xs.map(x => [x[0], x[1]])));
const ROLE_DEF = { desk: ['admin_hub', 'school_os', 'birthday_party', 'holiday_camp', 'private_lessons', 'grading', 'kids_curriculum'],
  instructor: ['instructor_hub', 'school_os', 'birthday_party', 'holiday_camp', 'private_lessons', 'grading', 'kids_curriculum'] };
const rolesOf = sid => (S.roles || []).filter(r => r.school_id === sid && !r.archived).sort((a, b) => a.name.localeCompare(b.name));
// null means everything
function permsOfRow(x) {
  if (!x || x.super || x.role === 'owner') return null;
  if (x.role_id) { const r = (S.roles || []).find(r => r.id === x.role_id); return r ? r.perms || [] : []; }
  if (x.perms) return x.perms;
  return x.role === 'admin' ? null : ROLE_DEF[x.role] || ROLE_DEF.instructor;
}
const can = (sid, perm) => { if (isMam()) return true; const x = S.sp.find(x => x.school_id === sid && x.person_id === S.me.id); if (!x) return false; const p = permsOfRow(x); return !p || p.includes(perm); };
const roleLabel = x => x.role === 'owner' ? 'Owner' : x.role_id ? ((S.roles || []).find(r => r.id === x.role_id) || {}).name || 'Custom' : x.perms ? 'Custom' : SROLE[x.role];

// Health: plain rules, every reason shown. The worst reason sets the colour.
function health(sid) {
  const s = S._s[sid];
  if (!s || s.status !== 'active') return { level: 'na', reasons: [] };
  const R = [], add = (level, text) => R.push({ level, text });
  const lc = lastCall(sid), since = lc ? daysBetween(lc.call_date, today()) : null;
  if (!lc) add(s.started && daysBetween(s.started, today()) > 14 ? 'risk' : 'watch', 'No coaching call recorded yet');
  else if (since > 21) add('risk', `No call for ${since} days`);
  else if (since > 14) add('watch', `Last call ${since} days ago`);
  const overdue = S.actions.filter(a => a.school_id === sid && a.side === 'school' && isOverdue(a)).length;
  if (overdue >= 3) add('risk', `${overdue} school actions overdue`); else if (overdue) add('watch', `${overdue} school action${overdue > 1 ? 's' : ''} overdue`);
  const k = kpisOf(sid);
  if (!k.length) add('watch', 'No weekly numbers yet');
  else {
    const gap = daysBetween(k[0].week_start, monday());
    if (gap >= 14) add('watch', `No numbers for ${gap / 7} weeks`);
    const now = k[0].active_students, then = (k.find(x => daysBetween(x.week_start, k[0].week_start) >= 28) || {}).active_students;
    if (now != null && then) {
      const ch = (now - then) / then;
      if (ch <= -0.10) add('risk', `Active students down ${Math.round(-ch * 100)}% in 4 weeks (${then} to ${now})`);
      else if (ch <= -0.05) add('watch', `Active students down ${Math.round(-ch * 100)}% in 4 weeks (${then} to ${now})`);
    }
    const last4 = k.filter(x => daysBetween(x.week_start, k[0].week_start) < 28);
    const shown = last4.reduce((n, x) => n + (x.trials_shown || 0), 0), joined = last4.reduce((n, x) => n + (x.joined || 0), 0);
    if (shown >= 4 && joined / shown < 0.5) add('watch', `${joined} of ${shown} trials joined in the last 4 weeks`);
  }
  const bill = billOf(sid);
  if (bill && ['past_due', 'unpaid'].includes(bill.status)) add('risk', `${progName(bill.program_key)} payment ${bill.status === 'past_due' ? 'past due' : 'unpaid'}`);
  const bm = bmInfo(sid);
  if (bm && bm.stuck) add('watch', bm.since === null ? `Hasn’t started Business Mastery week ${bm.week} in the portal` : `No Business Mastery progress for ${bm.since} days`);
  const level = R.some(r => r.level === 'risk') ? 'risk' : R.some(r => r.level === 'watch') ? 'watch' : 'good';
  return { level, reasons: R };
}

// ---------- UI primitives ----------
function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 2600); }
function modal(title, html, wide) {
  close();
  const el = document.createElement('div'); el.className = 'modal-back'; el.id = 'modal';
  el.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="row between"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Close">×</button></div>${html}</div>`;
  el.addEventListener('click', e => { if (e.target === el) close(true); });
  el._title = title; el._src = html;
  const kept = KEPT.get('modal|' + title); KEPT.delete('modal|' + title);
  openStep();
  if (kept && kept.src === html) { document.body.appendChild(kept.el); toastDo('We kept what you’d typed.', 'Start again', () => modal(title, html, wide)); }
  else document.body.appendChild(el);
  const f = $('#modal').querySelector('input:not([type=checkbox]),select,textarea'); if (f) f.focus();
}
// keep: closed by Back, Escape, a tap outside or a link, so anything half typed is put aside. The × and Save don't keep it.
function close(keep) {
  const m = $('#modal'); if (!m) return;
  m.remove();
  if (keep !== true || !m._dirty) return;
  putAside('modal|' + m._title, { src: m._src, el: m });
  toastDo('We kept what you’d typed.', 'Open it again', () => { if (!KEPT.delete('modal|' + m._title)) return; close(true); openStep(); document.body.appendChild(m); });
}

// ---------- the Back button ----------
// Every place has its own step in the browser's history: a page (its #address), a tab or an opened item (the UI keys
// below), and an open pop-up or the More menu. history.state = { ui, over, from }: the tabs and opened items here;
// over: this step only holds a pop-up, or shows the same thing as the one before it; from: what the step before showed.
// A pop-up closed any other way leaves its step behind. The next pop-up, tab or page uses it up, and Back skips past it.
const UI = ['ahubTab', 'ihubTab', 'partyTab', 'plTab', 'campTab', 'campOpen', 'grTab', 'grOpen', 'kcTab', 'osTab', 'osGroup', 'bmTab', 'haTab', 'guideOpen'];
const NAVS = { over: false, popped: false, skipping: false, hash: null, place: null };
const uiNow = () => { const u = {}; UI.forEach(k => { if (S[k] !== undefined) u[k] = S[k]; }); if (S.desk) { const { q, ...d } = S.desk; u.desk = d; }
  if (!u.campOpen) delete u.campOpen; if (!u.grOpen) delete u.grOpen; return u; };
const uiSet = u => { UI.forEach(k => { S[k] = u[k]; }); if (JSON.stringify(uiNow().desk) !== JSON.stringify(u.desk)) { S.desk = u.desk ? { ...u.desk, q: '' } : null; S.chk = null; } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const setStep = (st, how, url) => { try { history[how + 'State'](st, '', url); } catch (_) {} NAVS.over = !!st.over; };
const overOpen = () => !!($('#modal') || $('.shell.more-open'));
function openStep() { if (!NAVS.over) { const ui = (history.state && history.state.ui) || uiNow(); setStep({ ui, over: true, from: ui }, 'push'); } }
// After each draw: note where we are, or add a step when a tab or an opened item changed on the same page.
function drawStep() {
  const ui = uiNow(), st = history.state;
  if (!location.hash.slice(1)) { setStep({ ui }, 'replace', '#' + S.view); }
  else if (!st || !st.ui || NAVS.popped || NAVS.hash !== location.hash) { if (!st || !same(st.ui, ui)) setStep({ ...(st || {}), ui, over: NAVS.over }, 'replace'); }
  else if (!same(st.ui, ui)) {
    if (st.from && same(st.from, ui)) setStep({ ui, over: true, from: st.from }, 'replace'); // back where the step before was
    else if ((NAVS.over && !overOpen()) || (st.ui.desk && !ui.desk)) setStep({ ui, from: st.from }, 'replace');
    else if (NAVS.over) setStep({ ...st, ui }, 'replace');
    else setStep({ ui, from: st.ui }, 'push');
  }
  NAVS.hash = location.hash; NAVS.popped = false;
}
window.addEventListener('popstate', () => {
  const st = history.state, was = NAVS.over, open = overOpen(), skipping = NAVS.skipping;
  NAVS.over = !!(st && st.over); NAVS.skipping = false;
  if (!S.me || !st) return; // no state: a new page, which hashchange draws
  if (open) { if ($('#modal')) close(true); if ($('.shell.more-open')) ACT.more(); }
  if (st.ui) { const moved = !same(st.ui, uiNow()); uiSet(st.ui); NAVS.popped = location.hash !== NAVS.hash; if (moved && !NAVS.popped) { NAVS.popped = true; draw(); } }
  if (NAVS.over || (was && !open && !skipping && location.hash === NAVS.hash)) { NAVS.skipping = true; history.back(); }
});
// A link tapped in a pop-up or the More menu takes over that pop-up's step, so Back goes to the page it was opened from.
const goOver = h => { NAVS.over = false; location.replace(h); };
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a || !S.me || !NAVS.over || a.dataset.act || a.target || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.getAttribute('href').length < 2) return;
  e.preventDefault();
  if (a.getAttribute('href') === location.hash) { close(true); draw(); } else goOver(a.getAttribute('href'));
});

// ---------- half-filled forms ----------
// Leaving a form that has something typed in it puts the form aside in this tab's memory; opening the same form again
// brings it back, as long as what's behind it hasn't changed. Saving, Cancel and signing out forget it.
const KEPT = new Map();
const putAside = (k, v) => { KEPT.delete(k); KEPT.set(k, v); if (KEPT.size > 20) KEPT.delete(KEPT.keys().next().value); };
const typedIn = e => { const el = e.target; if (!el.closest || !S.me || el.type === 'search' || /search|-q$/.test(el.dataset.act || '')) return;
  const f = el.closest('form[data-form]'), m = el.closest('#modal'); if (f) f._dirty = true; if (m) m._dirty = true; };
document.addEventListener('input', typedIn, true); document.addEventListener('change', typedIn, true);
const pageForms = () => [...document.querySelectorAll('#app main form[data-form]')];
const keepForms = place => pageForms().forEach(f => { if (f._dirty) putAside(place + '|' + f._src, f); });
function bringBack(place) {
  let n = 0, keys = [];
  pageForms().forEach(f => { f._src = f.outerHTML; const k = place + '|' + f._src, old = KEPT.get(k); if (old) { KEPT.delete(k); f.replaceWith(old); keys.push(old); n++; } });
  if (n) toastDo('We kept what you’d typed.', 'Start again', () => { keys.forEach(f => { f._dirty = false; }); draw(); });
}
function toastDo(t, label, fn) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const el = document.createElement('div'), b = document.createElement('button'); el.className = 'toast'; el.textContent = t; el.setAttribute('role', 'status');
  b.type = 'button'; b.className = 'toast-do'; b.textContent = label; b.onclick = () => { el.remove(); fn(); }; el.append(b);
  document.body.appendChild(el); setTimeout(() => el.remove(), 9000);
}
const pill = (t, k = '') => `<span class="pill ${k}">${esc(t)}</span>`;
const dot = l => `<span class="dot ${l}" title="${esc(HEALTH[l])}"></span>`;
const opts = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
const formData = f => Object.fromEntries([...new FormData(f).entries()].map(([k, v]) => [k, String(v).trim()]));
const busy = async (btn, fn) => { if (btn) btn.disabled = true; try { await fn(); } catch (e) { toast(e.message || String(e)); } finally { if (btn) btn.disabled = false; } };
const go = h => { if (location.hash === '#' + h) draw(); else if (NAVS.over) goOver('#' + h); else location.hash = h; };

// ---------- install as an app (PWA: manifest.webmanifest and sw.js) ----------
// Android and desktop Chrome/Edge offer their own install prompt; iPhones and iPads add it from Safari's Share menu.
let installEvt = null;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installBtn = cls => (installed() || (!installEvt && !isIOS()) ? '' : `<button class="${cls}" data-act="install">Install the app</button>`);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (S.me) draw(); });
addEventListener('appinstalled', () => { installEvt = null; if (S.me) { draw(); toast('MAM Hub is on your home screen'); } });

// ---------- shell ----------
const NAV_MAM = [['clients', 'Clients'], ['dash', 'Numbers'], ['actions', 'Actions'], ['mat', 'Community'], ['bm', 'Business Mastery'], ['vault', 'Vault'], ['courses', 'Courses'], ['addons', 'Add-ons'], ['hubadmin', 'Hub content'], ['practice', 'Practice'], ['templates', 'Templates'], ['money', 'Money'], ['nurture', 'Nurture'], ['referrals', 'Referrals'], ['people', 'People'], ['programs', 'Programs'], ['connections', 'Connections']];
const PARENT = { recap: 'clients', team: 'clients', cpost: 'mat', setup: 'clients', school: 'clients', call: 'clients', week: 'bm', course: 'courses', learn: 'courses', lesson: 'courses', quiz: 'courses', cert: 'courses', pcall: 'practice', tpl: 'clients' };
// Each add-on a school has switched on gets its own place in the menu (built ones only), after "Add-ons".
const ADDON_NAV = [['birthday_party', 'party', 'Birthday parties'], ['holiday_camp', 'camp', 'Holiday camps'], ['private_lessons', 'lessons', 'Private lessons'], ['grading', 'grading', 'Gradings'], ['kids_curriculum', 'kc', 'Kids curriculum']];
const addonNav = () => ADDON_NAV.filter(([key]) => schoolsOf(S.me.id).some(x => x.s.status !== 'ended' && hasSys(x.s.id, key) && can(x.s.id, key))).map(([, k, t]) => [k, t]);
const PARENT_SCHOOL = { recap: 'school', team: 'school', cpost: 'mat', fam: 'ahub', setup: 'hub', plans: 'hub', quick: 'hub', tpl: 'os', week: 'school', lesson: 'learn', quiz: 'learn', cert: 'learn', pcall: 'practice' };
// Passkeys: offered once after an email sign-in, on a device that can hold one. Remembered per device.
// Passkeys belong to martialartsmentors.com (Supabase > Authentication > Passkeys), so they only work on hub.martialartsmentors.com.
const canPasskey = () => !DB.demo && 'PublicKeyCredential' in window && /(^|\.)martialartsmentors\.com$/.test(location.hostname);
const pkSeen = () => { try { return !!localStorage.getItem('mam-passkey'); } catch (e) { return true; } };
const pkMark = v => { try { localStorage.setItem('mam-passkey', v); } catch (e) {} };
const pkBar = () => (canPasskey() && !pkSeen() ? `<div class="nudge row between"><span><b>Sign in with Face ID next time.</b> Add a passkey to this device and you won’t need an email to sign in.</span><span class="row"><button class="btn pri" data-act="pk-add">Add a passkey</button><button class="btn" data-act="pk-skip">Not now</button></span></div>` : '');
// On a phone, people who use the Admin Hub get it in the bottom bar; the Vault moves to the top of More.
const PHONE_FIRST = ['today', 'hub', 'ahub', 'ihub'];
function shell(inner) {
  const nav = isMam() ? NAV_MAM.concat(isSuper() ? [['super', 'Super admin']] : []) : [['today', 'Today'], ['hub', 'My Hub'], ...((S.vault || []).length ? [['vault', 'Vault']] : []), ...(hubSchools('instructor_hub').length ? [['ihub', 'Instructor Hub']] : []), ...(hubSchools('admin_hub').length ? [['ahub', 'Admin Hub']] : []),
    ...addonNav(), ['addons', 'Add-ons'], ['school', 'My school'], ...(schoolsOf(S.me.id).some(x => x.s.status !== 'ended' && leads(x.s.id)) ? [['refer', 'Refer a school']] : []), ['mat', 'Community'], ...(schoolsOf(S.me.id).some(x => x.s.status !== 'ended' && can(x.s.id, 'numbers')) ? [['nums', 'My numbers']] : []), ...(osSchools().length ? [['os', 'School OS']] : []), ['learn', 'Courses'], ['practice', 'Practice']];
  const on = isMam() ? (PARENT[S.view] || S.view) : (PARENT_SCHOOL[S.view] || S.view);
  const overdue = isMam() ? S.actions.filter(isOverdue).length : 0, asking = isMam() ? S.requests.filter(r => r.status === 'pending').length : 0;
  const demoBar = DB.demo ? `<div class="demo">Demo: sample schools and people, stored in this browser only. Nothing is sent.
    <label>View as <select data-act="view-as">${opts({ mam: 'MAM owner', owner: 'School owner' }, DB.viewingAs())}</select></label>
    <button data-act="demo-reset">Reset demo</button><button data-tour="start" class="tour-go">Take the tour</button></div>` : '';
  // Phones: a top bar with the page name, a tab bar with the main pages, and "More" for the rest and the account.
  const cmN = cmUnread(), refN = isMam() ? (S.refs || []).filter(r => r.status === 'new' || r.reward === 'owed').length : 0, badge = k => k === 'referrals' && refN ? refN : k === 'actions' && overdue ? overdue : k === 'courses' && asking ? asking : k === 'mat' && cmN ? cmN : 0;
  const SHORT = { party: 'Parties', camp: 'Camps', lessons: 'Privates', bm: 'Mastery', connections: 'Connect', ihub: 'Instructors', hubadmin: 'Hub' };
  const byPhone = nav.some(([k]) => k === 'ahub') ? [...nav.filter(([k]) => PHONE_FIRST.includes(k)), ...nav.filter(([k]) => !PHONE_FIRST.includes(k))] : nav,
    tabs = byPhone.slice(0, 4), rest = byPhone.slice(4), restBadge = rest.some(([k]) => badge(k));
  const here = (nav.find(([k]) => k === on) || [, 'MAM Hub'])[1];
  const mobile = `<header class="mtop"><img src="img/mam-logo.png" alt=""><b>${esc(here)}</b></header>
    <nav class="mbar" aria-label="Main">${tabs.map(([k, t]) => `<a href="#${k}" class="${on === k ? 'on' : ''}"${on === k ? ' aria-current="page"' : ''}>${icon(k)}<span>${esc(SHORT[k] || t)}</span>${badge(k) ? `<b class="count">${badge(k)}</b>` : ''}</a>`).join('')}
      <button type="button" data-act="more" class="${rest.some(([k]) => k === on) ? 'on' : ''}" aria-expanded="false" aria-controls="msheet"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span>More</span>${restBadge ? '<b class="count dot"></b>' : ''}</button></nav>
    <div class="mshade" data-act="more"></div>
    <div class="msheet" id="msheet" role="dialog" aria-label="More">
      <div class="grab"></div>
      ${rest.length ? `<div class="mlist">${rest.map(([k, t]) => `<a href="#${k}" class="${on === k ? 'on' : ''}">${icon(k)}<span>${esc(t)}</span>${badge(k) ? `<b class="count">${badge(k)}</b>` : ''}</a>`).join('')}</div>` : ''}
      <div class="mme"><div><div class="b">${esc(S.me.name)}</div><div class="muted tiny">${esc(MAMROLE[S.me.mam_role] || 'School team')}</div></div>
        ${DB.demo ? '' : '<button class="btn" data-act="sign-out">Sign out</button>'}</div>
      ${installBtn('btn install')}
    </div>`;
  return `<div class="shell">${mobile}<nav class="side" aria-label="Main">
    <div class="logo"><img src="img/mam-logo.png" alt=""><div><b>MAM Hub</b><div class="tiny">Martial Arts Mentors</div></div></div>
    <div class="nav">${nav.map(([k, t]) => `<a href="#${k}" class="${on === k ? 'on' : ''}">${icon(k)}<span>${t}</span>${badge(k) ? `<b class="count" title="${k === 'actions' ? 'Overdue' : k === 'courses' ? 'Asking for access' : k === 'referrals' ? 'New referrals and rewards to add' : isMam() ? 'Open questions' : 'New replies'}">${badge(k)}</b>` : ''}</a>`).join('')}</div>
    <div class="me"><div class="b">${esc(S.me.name)}</div><div class="muted tiny">${esc(MAMROLE[S.me.mam_role] || 'School team')}</div>
      ${DB.demo ? '' : '<button class="link" data-act="sign-out">Sign out</button>'}${installBtn('link install')}</div>
  </nav><main class="main">${demoBar}${superBar()}${pkBar()}${inner}</main></div>`;
}
// While a super admin is inside a school: whose screens these are, and the way back.
function superBar() {
  const sid = actAs(); if (!sid) return '';
  return `<div class="superbar"><span><b>Super admin</b> · You're inside ${esc(brandOf(sid) || S._s[sid].name)} as its owner. Changes you make here are real and are logged.</span>
    <span class="row"><select data-act="act-as" aria-label="Open another school">${S.schools.map(s => `<option value="${s.id}"${s.id === sid ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
    <button class="btn sm" data-act="act-end">Back to MAM</button></span></div>`;
}
function head(t, sub, right = '', back = '') {
  return `${back ? `<a class="back" href="#${back[0]}">← ${esc(back[1])}</a>` : ''}<div class="head"><div><h1>${esc(t)}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="row">${right}</div></div>`;
}

// ---------- Clients ----------
function vClients() {
  const all = S.schools, act = all.filter(s => s.status === 'active');
  const H = Object.fromEntries(all.map(s => [s.id, health(s.id)]));
  const kpis = [[act.length, 'Active schools'], [act.filter(s => s.plan === 'platinum').length, 'Platinum'],
    [act.filter(s => H[s.id].level === 'risk').length, 'Need attention'], [S.actions.filter(isOverdue).length, 'Overdue actions', '#actions']];
  const q = S.q.toLowerCase();
  const list = all.filter(s => (S.filter === 'all' || s.status === S.filter) && (!q || (s.name + ' ' + (s.city || '') + ' ' + ((ownerOf(s.id) || {}).name || '')).toLowerCase().includes(q)));
  const rank = { risk: 0, watch: 1, good: 2, na: 3 };
  list.sort((a, b) => rank[H[a.id].level] - rank[H[b.id].level] || a.name.localeCompare(b.name));
  const rows = list.map(s => {
    const o = ownerOf(s.id), c = S._p[s.coach_id], lc = lastCall(s.id), h = H[s.id];
    const open = S.actions.filter(a => a.school_id === s.id && a.status === 'open'), od = open.filter(isOverdue).length;
    return `<a class="item tap" href="#school/${s.id}">
      ${dot(h.level)}
      <span class="grow"><span class="t">${esc(s.name)}</span>
        <span class="s">${esc([s.city, o && 'Owner: ' + o.name, c ? 'Coach: ' + c.name : 'No coach yet'].filter(Boolean).join(' · '))}</span>
        ${h.reasons.length ? `<span class="s why">${esc(h.reasons.map(r => r.text).join(' · '))}</span>` : ''}</span>
      <span class="cols"><span><small>Last call</small>${lc ? esc(ago(lc.call_date)) : '–'}</span>
        <span><small>Open actions</small>${open.length}${od ? ` <em class="err">(${od} late)</em>` : ''}</span></span>
      <span class="row">${(b => (b ? pill((BSTAT[b.status] || [b.status])[0], (BSTAT[b.status] || [])[1]) : ''))(billOf(s.id))}${s.bm_week ? pill('Week ' + s.bm_week) : ''}${pill(PLAN[s.plan], s.plan)}${s.status !== 'active' ? pill(STATUS[s.status], 'warn') : ''}</span>
    </a>`;
  }).join('');
  return head('Clients', 'Every client school, its health, its last call and its open actions. Schools that need attention come first.', '<button class="btn pri" data-act="school-new">Add a school</button>') +
    `<div class="kpis">${kpis.map(([n, t, h]) => `<${h ? `a href="${h}"` : 'div'} class="kpi"><b>${n}</b><span>${t}</span></${h ? 'a' : 'div'}>`).join('')}</div>${monthCard()}
    <div class="card"><div class="row between filters">
      <div class="seg" role="group" aria-label="Show">${Object.entries({ active: 'Active', paused: 'Paused', ended: 'Ended', all: 'All' }).map(([k, t]) => `<button data-act="filter" data-v="${k}" class="${S.filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <input type="search" placeholder="Search schools, owners, cities" value="${esc(S.q)}" data-act="search" aria-label="Search">
    </div><div class="list">${rows || '<div class="empty">No schools here yet.</div>'}</div></div>
    <p class="muted small">Health uses simple rules: days since the last call, overdue school actions, weeks without numbers, active students over 4 weeks, trials that joined, Business Mastery progress, and payments past due. The reasons show under each school.</p>`;
}

// ---------- one school ----------
function numbersTable(sid, n = 8) {
  const k = kpisOf(sid).slice(0, n);
  if (!k.length) return '<div class="empty">No numbers yet.</div>';
  return `<div class="tablewrap"><table class="nums"><thead><tr><th>Week of</th>${NUMS.map(([, t]) => `<th>${t}</th>`).join('')}</tr></thead>
    <tbody>${k.map(r => `<tr><td>${esc(fmtShort(r.week_start))}${r.source !== 'typed' ? ` <small class="muted">${esc(CONN[r.source] || r.source)}</small>` : ''}</td>${NUMS.map(([f]) => `<td>${r[f] ?? '–'}</td>`).join('')}</tr>${r.note ? `<tr class="note-row"><td></td><td colspan="${NUMS.length}">${esc(r.note)}</td></tr>` : ''}`).join('')}</tbody></table></div>`;
}
function actionRow(a, { school = false, tick = true, drop = false } = {}) {
  const o = S._p[a.owner_id], late = isOverdue(a);
  const canTick = tick && (isMam() || a.side === 'school');
  return `<div class="item act ${a.status}">
    ${canTick ? `<input type="checkbox" data-act="tick" data-id="${a.id}" ${a.status === 'done' ? 'checked' : ''} aria-label="Done: ${esc(a.title)}">` : ''}
    <span class="grow"><span class="t">${esc(a.title)}</span>
      <span class="s">${[school ? `<a href="#school/${a.school_id}">${esc((S._s[a.school_id] || {}).name)}</a>` : '', o ? esc(o.name) : '',
        a.status === 'done' ? 'Done ' + esc(ago(a.done_at || a.created_at)) : a.status === 'dropped' ? 'Dropped' : a.due ? (late ? `<b class="err">Due ${esc(fmtShort(a.due))}</b>` : 'Due ' + esc(fmtShort(a.due))) : 'No due date'].filter(Boolean).join(' · ')}</span></span>
    ${pill(SIDE[a.side], a.side === 'mam' ? 'mam' : '')}
    ${isMam() && a.status === 'open' ? `<button class="link" data-act="action-edit" data-id="${a.id}">Edit</button>` : ''}
    ${drop && a.status === 'open' ? `<button class="link" data-act="action-drop" data-id="${a.id}">Drop</button>` : ''}
  </div>`;
}
function vSchool(id) {
  const s = S._s[id]; if (!s) return head('School not found', '', '', ['clients', 'Clients']);
  const h = health(id), team = teamOf(id), c = S._p[s.coach_id], oc = openCall(id), g = S._g[s.ghl_contact_id];
  const facts = [['Plan', PLAN[s.plan]], ['Status', STATUS[s.status]], ['Coach', c ? c.name : 'No coach yet'], ['With MAM since', fmtD(s.started) || '–'],
    ['Business Mastery', s.bm_week ? 'Week ' + s.bm_week : '–'], ['Weekly numbers', CONN[s.connection] || CONN.none]];
  const done = actionsOf(id, 'done').slice(0, 5);
  return head(s.name, esc([s.city, ownerOf(id) && 'Owner: ' + ownerOf(id).name].filter(Boolean).join(' · ')),
    `${isSuper() ? `<button class="btn" data-act="act-as" data-id="${id}">Open as owner</button>` : ''}<button class="btn" data-act="school-edit" data-id="${id}">Edit school</button>${oc ? `<a class="btn pri" href="#call/${oc.id}">Back to the open call</a>` : `<button class="btn pri" data-act="call-start" data-id="${id}">Start a coaching call</button>`}`, ['clients', 'Clients']) +
    `${nextCard(id) ? nextCard(id).replace('<section class="card stack next">', '<section class="card stack next" style="margin-bottom:16px">') : ''}<div class="grid two">
      <div class="card stack"><div class="row between"><h2>Health</h2>${dot(h.level)}<span class="grow b">${HEALTH[h.level]}</span></div>
        ${h.reasons.length ? `<ul class="reasons">${h.reasons.map(r => `<li class="${r.level}">${esc(r.text)}</li>`).join('')}</ul>` : `<p class="muted">${h.level === 'na' ? 'This school isn’t active.' : 'Nothing to flag.'}</p>`}
        <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${s.notes ? `<p class="note">${esc(s.notes)}</p>` : ''}</div>
      <div class="card stack"><div class="row between"><h2>Open actions</h2><button class="btn sm" data-act="action-new" data-id="${id}">Add an action</button></div>
        <div class="list">${actionsOf(id).map(a => actionRow(a)).join('') || '<div class="empty">Nothing open.</div>'}</div>
        ${done.length ? `<details><summary class="muted small">Recently done</summary><div class="list">${done.map(a => actionRow(a)).join('')}</div></details>` : ''}</div>
    </div>
    <div class="card stack gap-top"><div class="row between"><h2>Weekly numbers</h2>${s.connection === 'native' ? '<span class="muted small">Filled in by the School OS</span>' : `<button class="btn sm" data-act="kpi-new" data-id="${id}">Add a week</button>`}</div>${numbersTable(id)}</div>
    ${s.connection === 'native' ? osMamCard(id) : ''}
    <div class="grid two gap-top">${bmCard(id)}${trainingCard(id)}</div>
    <div class="gap-top">${billingCard(id, true)}</div>
    <div class="gap-top">${sysCard(id)}</div>
    <div class="grid two gap-top">
      <div class="card stack"><h2>Coaching calls</h2><div class="list">${callsOf(id).map(cl => `<a class="item tap" href="#call/${cl.id}">
          <span class="grow"><span class="t">${esc(fmtD(cl.call_date))}</span><span class="s">${esc((S._p[cl.coach_id] || {}).name || '')}${cl.summary ? ' · ' + esc(cl.summary.split('\n')[0]).slice(0, 110) : ''}</span></span>
          ${cl.recap_status === 'draft' ? pill('Recap to check', 'warn') : cl.recap_status === 'approved' ? pill('Recap shared', 'ok') : ''}${cl.status === 'open' ? pill('Open', 'warn') : pill('Done')}</a>`).join('') || '<div class="empty">No calls yet.</div>'}</div></div>
      <div class="card stack"><div class="row between"><h2>Team</h2><a class="btn sm" href="#team/${id}">What everyone’s doing</a></div><div class="list">${team.map(x => `<div class="item"><span class="grow"><a class="t" href="#team/${id}/${x.p.id}">${esc(x.p.name)}</a><span class="s">${esc(x.p.email)}</span></span>${pill(SROLE[x.role])}
          ${isSuper() ? `<button class="link" data-act="sp-remove" data-school="${id}" data-person="${x.p.id}">Remove</button>` : ''}</div>`).join('') || '<div class="empty">Nobody added yet.</div>'}</div>
        ${isSuper() ? `<div><button class="btn sm" data-act="sp-add" data-id="${id}">Add someone to this school</button></div>` : '<p class="muted small">The school’s owner adds their own staff. Only a super admin can add or change an owner.</p>'}
        <h3>In MAM’s GHL</h3>
        ${g ? `<div class="item"><span class="grow"><span class="t">${esc(g.name || g.email || g.id)}</span><span class="s">${esc([g.email, g.phone].filter(Boolean).join(' · '))}</span>
            ${g.tags.length ? `<span class="row tags">${g.tags.slice(0, 8).map(t => pill(t)).join('')}</span>` : ''}</span><button class="link" data-act="ghl-unlink" data-id="${id}">Unlink</button></div>`
          : `<p class="muted small">${s.ghl_contact_id ? 'Linked to a contact that isn’t in the last pull.' : 'Not linked.'} ${S.ghlContacts.length ? `<button class="link" data-act="ghl-link" data-id="${id}">Link a contact</button>` : 'Pull MAM’s contacts in Connections first.'}</p>`}
      </div>
    </div>`;
}

// ---------- coaching call ----------
let saveTimer = null;
function vCall(id) {
  const cl = S.calls.find(c => c.id === id); if (!cl) return head('Call not found', '', '', ['clients', 'Clients']);
  const s = S._s[cl.school_id] || {}, open = cl.status === 'open';
  const acts = actionsOf(s.id).filter(a => a.call_id !== id), fromCall = S.actions.filter(a => a.call_id === id);
  const lc = callsOf(s.id).find(c => c.status === 'done' && c.id !== id);
  return head(`Call with ${s.name}`, `${esc(fmtD(cl.call_date))} · ${esc((S._p[cl.coach_id] || {}).name || '')}${open ? ' · <b>open</b>' : ''}`,
    open ? `<button class="btn" data-act="call-ai" data-id="${id}">Suggest summary and actions</button><button class="btn pri" data-act="call-finish" data-id="${id}">Finish call</button>`
      : `<button class="btn" data-act="call-reopen" data-id="${id}">Reopen</button>`, ['school/' + s.id, s.name]) +
    `<div class="callgrid">
      <div class="stack">
        <div class="card stack"><h2>1. Open actions</h2><p class="muted small">Tick what’s done. Drop what no longer matters.</p>
          <div class="list">${acts.map(a => actionRow(a, { drop: open })).join('') || '<div class="empty">Nothing open.</div>'}</div></div>
        <div class="card stack"><h2>2. Numbers</h2>${numbersTable(s.id, 4)}<div><button class="btn sm" data-act="kpi-new" data-id="${s.id}">Add a week</button></div></div>
        <div class="card stack"><h2>3. Business Mastery</h2>
          <label class="inline">Week after this call <input type="number" min="1" value="${esc(cl.bm_week_after ?? s.bm_week ?? '')}" data-act="bm-week" data-id="${id}" ${open ? '' : 'disabled'}></label>
          <p class="muted small">Was week ${esc(cl.bm_week_before ?? '–')} when the call started.${(() => { const b = bmInfo(s.id); if (!b) return ''; return ` In the portal: ${esc(weekTitle(b.week))}, ${esc(BMSTATUS[b.status].toLowerCase())}${b.last ? ', last activity ' + esc(ago(b.last)) : ''}. <a href="#week/${s.id}/${b.week}">Open it</a>`; })()}</p>
          ${(() => { const b = bmInfo(s.id), p = b && (b.p && b.p.note ? b.p : bmOf(s.id).find(x => x.note)); return p ? `<p class="note small"><b>Owner’s note on week ${p.week}:</b> ${esc(p.note)}</p>` : ''; })()}</div>
        ${lc && lc.summary ? `<div class="card stack"><h2>Last call (${esc(fmtShort(lc.call_date))})</h2><p class="pre">${esc(lc.summary)}</p></div>` : ''}
      </div>
      <div class="stack">
        <div class="card stack"><div class="row between"><h2>4. Notes</h2><span class="muted tiny" id="saved"></span></div>
          <textarea rows="14" data-act="notes" data-id="${id}" placeholder="What came up, what was decided, who does what by when." ${open ? '' : 'readonly'}>${esc(cl.notes)}</textarea></div>
        <div class="card stack"><h2>5. New actions from this call</h2>
          <div class="list">${fromCall.map(a => actionRow(a)).join('') || '<div class="empty">None yet.</div>'}</div>
          ${open ? `<form data-form="quick-action" data-id="${id}" class="quick"><input name="title" placeholder="What needs doing" required aria-label="Action">
            <select name="side" aria-label="Who">${opts(SIDE, 'school')}</select><input type="date" name="due" value="${addDays(cl.call_date, 7)}" aria-label="Due">
            <button class="btn" type="submit">Add</button></form>` : ''}</div>
        ${recapCard(cl)}
        <div class="card stack"><h2>Summary for the school</h2>
          <textarea rows="6" data-act="summary" data-id="${id}" placeholder="What the owner sees on their page once the call is finished." ${open ? '' : 'readonly'}>${esc(cl.summary || '')}</textarea>
          <p class="muted small">Only finished calls and their summary are visible to the school. Notes stay with MAM.</p></div>
      </div>
    </div>`;
}
function saveField(id, field, value) {
  const c = S.calls.find(x => x.id === id); if (c) c[field] = value;
  const el = $('#saved'); if (el) el.textContent = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try { await DB.update('calls', { id }, { [field]: value }); const e = $('#saved'); if (e) e.textContent = 'Saved'; }
    catch (err) { toast('Not saved: ' + err.message); }
  }, 700);
}
function aiReview(id, r) {
  const cl = S.calls.find(c => c.id === id);
  modal('Suggested from your notes', `<form data-form="ai-apply" data-id="${id}" class="stack">
    ${r.demo ? '<p class="note small">Demo: this suggestion is made from your note lines, not by Claude.</p>' : ''}
    <label>Summary for the school<textarea name="summary" rows="6">${esc(r.summary || '')}</textarea></label>
    <h3>New actions</h3>${(r.new_actions || []).map((a, i) => `<label class="check"><input type="checkbox" name="n${i}" checked>
      <span><b>${esc(a.title)}</b> <span class="muted small">${esc(SIDE[a.side] || a.side)} · due ${esc(fmtShort(addDays(cl.call_date, a.due_in_days || 7)))}</span></span></label>`).join('') || '<p class="muted small">None suggested.</p>'}
    <h3>Changes to open actions</h3>${(r.action_updates || []).map((u, i) => { const a = S.actions.find(x => x.id === u.id) || {}; return `<label class="check"><input type="checkbox" name="u${i}" checked>
      <span>Mark <b>${esc(a.title)}</b> ${u.status === 'done' ? 'done' : 'dropped'} <span class="muted small">${esc(u.why || '')}</span></span></label>`; }).join('') || '<p class="muted small">None suggested.</p>'}
    <p class="muted small">Nothing is saved until you press Add ticked. You can still edit everything after.</p>
    <div class="row"><button class="btn pri" type="submit">Add ticked</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
  S.aiResult = r;
}

// ---------- actions list ----------
function vActions() {
  const f = S.actFilter, mine = a => a.side === 'mam' || (S._s[a.school_id] || {}).coach_id === S.me.id;
  let list = S.actions.filter(a => (S._s[a.school_id] || {}).status !== 'ended');
  if (f === 'open') list = list.filter(a => a.status === 'open');
  if (f === 'mine') list = list.filter(a => a.status === 'open' && mine(a));
  if (f === 'mam') list = list.filter(a => a.status === 'open' && a.side === 'mam');
  if (f === 'done') list = list.filter(a => a.status === 'done' && a.done_at && daysBetween(a.done_at.slice(0, 10), today()) <= 14).sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)));
  else list = sortActions(list);
  const od = list.filter(isOverdue);
  return head('Actions', 'Everything agreed on calls, across every school. Overdue first.') +
    `<div class="card"><div class="row between filters"><div class="seg" role="group" aria-label="Show">${Object.entries({ open: 'All open', mine: 'My schools and MAM', mam: 'MAM’s to do', done: 'Done (14 days)' })
      .map(([k, t]) => `<button data-act="act-filter" data-v="${k}" class="${f === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      ${od.length ? `<span class="err b">${od.length} overdue</span>` : ''}</div>
    <div class="list">${list.map(a => actionRow(a, { school: true })).join('') || '<div class="empty">Nothing here.</div>'}</div></div>`;
}
function actionForm(a) {
  const sid = a.school_id, people = teamOf(sid).map(x => x.p).concat(S.people.filter(p => p.mam_role && p.active));
  modal(a.id ? 'Edit action' : 'Add an action', `<form data-form="action" data-id="${a.id || ''}" data-school="${sid}" class="stack">
    <label>What needs doing<input name="title" required value="${esc(a.title)}"></label>
    <div class="two"><label>Who does it<select name="side">${opts(SIDE, a.side || 'school')}</select></label>
      <label>Due<input type="date" name="due" value="${esc(a.due || addDays(today(), 7))}"></label></div>
    <label>Person (optional)<select name="owner_id"><option value="">Nobody in particular</option>${people.map(p => `<option value="${p.id}"${p.id === a.owner_id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button>
      ${a.id ? `<button class="btn" type="button" data-act="action-drop" data-id="${a.id}">Drop it</button>` : ''}</div></form>`);
}

// ---------- 2027 numbers: each school's starting point, its stage, benchmarks across MAM schools and what's off track ----------
// Weekly numbers are part of the program: starts, stops and holds every week, active students on 1 January, the
// membership fee, and revenue only if the school chooses to share it. Benchmarks never show another school's figures.
const curYear = () => Number(today().slice(0, 4));
const STAGES = [[0, 100], [100, 200], [200, 500], [500, null]];
const stageOf = n => { const i = STAGES.findIndex(([, b]) => b == null || n < b); return { i, from: STAGES[i][0], to: STAGES[i][1] }; };
const stageName = i => `Stage ${i + 1}: ${STAGES[i][1] == null ? STAGES[i][0] + '+' : STAGES[i][0] + ' to ' + STAGES[i][1]} students`;
const baseOf = (sid, y = curYear()) => (S.snum || []).find(x => x.school_id === sid && Number(x.year) === y);
const lastWeek = () => monday(addDays(today(), -7));
const pct = v => (v == null ? '–' : Math.round(v * 100) + '%');
const wholeDollars = n => '$' + Math.round(n).toLocaleString();
const nowStudents = sid => { const r = kpisOf(sid).find(x => x.active_students != null); return r ? r.active_students : null; };
const numsDue = sid => { const s = S._s[sid]; return !!s && s.connection !== 'native' && !kpisOf(sid).some(x => x.week_start === lastWeek()); };
// One school's sums over the last few weeks: the same sums the database's kpi_benchmarks() uses (8 weeks = 2 months).
function kpiSums(sid, weeks = 8) {
  const from = addDays(monday(), -7 * weeks), k = kpisOf(sid).filter(x => x.week_start >= from && x.week_start < monday());
  const sum = f => k.reduce((t, x) => t + (x[f] || 0), 0), act = k.filter(x => x.active_students != null);
  const a = act.length ? act.reduce((t, x) => t + x.active_students, 0) / act.length : null;
  const b = sum('trials_booked'), sh = sum('trials_shown'), j = sum('joined'), c = sum('cancels');
  return { weeks: k.length, b, sh, j, c, a, show_rate: b ? sh / b : null, join_rate: sh ? j / sh : null,
    net_month: a ? (j - c) / a / (weeks / 4) : null, stops_month: a ? c / a / (weeks / 4) : null, netWeek: k.length ? (j - c) / k.length : null };
}
// The same sums for MAM and the demo; schools get theirs from kpi_benchmarks(), which needs 5 client schools (0047).
function benchFrom() {
  const rows = S.schools.filter(s => s.status === 'active').map(s => kpiSums(s.id)).filter(r => r.weeks);
  const q = (xs, p) => { const v = xs.slice().sort((a, b) => a - b), i = (v.length - 1) * p, lo = Math.floor(i); return v[lo] + (v[Math.ceil(i)] - v[lo]) * (i - lo); };
  return Object.fromEntries(['show_rate', 'join_rate', 'net_month', 'stops_month'].map(m => {
    const xs = rows.map(r => r[m]).filter(v => v != null);
    return [m, xs.length >= 3 ? { median: q(xs, 0.5), top: q(xs, m === 'stops_month' ? 0.25 : 0.75), schools: xs.length } : null];
  }));
}
const bench = () => (isMam() || DB.demo || !S.bench ? benchFrom() : S.bench);
// What's off track, each with where help is. The 80/80/80 marks are the benchmarks MAM teaches.
function flagsOf(sid) {
  const f = [], s = kpiSums(sid), s4 = kpiSums(sid, 4), k = kpisOf(sid).filter(x => x.active_students != null);
  if (numsDue(sid)) f.push({ t: 'Last week’s numbers aren’t in yet', help: 'Add them: about 2 minutes', act: 'kpi-new' });
  if (s.b >= 3 && s.show_rate < 0.8) f.push({ t: `Trials that came: ${pct(s.show_rate)} (benchmark 80%)`, help: 'Sales Lab practice: the booking call', href: '#practice' });
  if (s.sh >= 3 && s.join_rate < 0.8) f.push({ t: `Joined after a trial: ${pct(s.join_rate)} (benchmark 80%)`, help: 'Sales Lab practice: closing after the trial', href: '#practice' });
  const B = bench().stops_month;
  if (B && s.stops_month != null && s.weeks >= 4 && s.stops_month > B.median * 1.5) f.push({ t: `Stops running higher than most MAM schools (${(s.stops_month * 100).toFixed(1)}% a month, middle ${(B.median * 100).toFixed(1)}%)`, help: 'Retention: hold and cancel saves', href: '#addons' });
  if (s4.weeks >= 3 && s4.c > s4.j) f.push({ t: `More stops than starts in the last 4 weeks (${s4.j} in, ${s4.c} out)`, help: 'Retention: hold and cancel saves', href: '#addons' });
  const now = k[0], then = k.find(x => x.week_start <= addDays(now ? now.week_start : today(), -28));
  if (now && then && now.active_students < then.active_students) f.push({ t: `Active students down ${then.active_students - now.active_students} in 4 weeks`, help: 'Talk it through on your next call', href: '#school' });
  return f;
}
// Small charts: a line of active students and starts against stops, week by week.
function numsChart(sid, weeks = 12) {
  const k = kpisOf(sid).filter(x => x.week_start < monday()).slice(0, weeks).reverse();
  if (k.length < 2) return '<p class="muted small">The chart starts once there are two weeks of numbers.</p>';
  const W = 560, H = 150, P = 28, xs = i => P + (i * (W - 2 * P)) / (k.length - 1);
  const a = k.map(x => x.active_students).filter(v => v != null), lo = Math.min(...a), hi = Math.max(...a), span = hi - lo || 1;
  const ya = v => 18 + (1 - (v - lo) / span) * 70;
  const line = k.map((x, i) => (x.active_students == null ? null : `${xs(i).toFixed(1)},${ya(x.active_students).toFixed(1)}`)).filter(Boolean).join(' ');
  const mx = Math.max(1, ...k.map(x => Math.max(x.joined || 0, x.cancels || 0))), bh = v => (v / mx) * 34;
  const bars = k.map((x, i) => `<rect x="${xs(i) - 7}" y="${H - 8 - bh(x.joined || 0)}" width="6" height="${bh(x.joined || 0)}" class="in"/><rect x="${xs(i) + 1}" y="${H - 8 - bh(x.cancels || 0)}" width="6" height="${bh(x.cancels || 0)}" class="out"/>`).join('');
  const last = k[k.length - 1], first = k[0];
  return `<svg class="nchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Active students went from ${first.active_students ?? '–'} to ${last.active_students ?? '–'} over ${k.length} weeks">
    <polyline points="${line}" class="act"/>${bars}
    <text x="${P}" y="12">${first.active_students ?? ''}</text><text x="${W - P}" y="12" text-anchor="end">${last.active_students ?? ''} active</text>
    <text x="${P}" y="${H}" class="lab">${esc(fmtShort(first.week_start))}</text><text x="${W - P}" y="${H}" class="lab" text-anchor="end">${esc(fmtShort(last.week_start))}</text></svg>
    <p class="muted small"><span class="key in"></span>Starts <span class="key out"></span>Stops, each week</p>`;
}
// Where the school is, the next milestone, and when it gets there at its current pace.
function stageCard(sid, compact = false) {
  const n = nowStudents(sid);
  if (n == null) return compact ? '' : '<div class="card"><h2>Your stage</h2><p class="muted">Add your weekly numbers to see your stage and your next milestone.</p></div>';
  const st = stageOf(n), b = baseOf(sid), s = kpiSums(sid), to = st.to;
  const done = to ? Math.max(0, Math.min(1, (n - st.from) / (to - st.from))) : 1;
  let pace = '';
  if (to && s.netWeek > 0) { const wks = Math.ceil((to - n) / s.netWeek), when = addDays(today(), wks * 7); pace = `At your pace (+${s.netWeek.toFixed(1)} a week) you reach ${to} around ${MONTHS[parse(when).getMonth()]} ${when.slice(0, 4)}.`; }
  else if (to && s.weeks >= 3) pace = `You need more starts than stops each week to move toward ${to}.`;
  const money = to && b && b.fee_weekly ? ` At ${to} students and ${wholeDollars(b.fee_weekly)} a week, that’s about ${wholeDollars(to * b.fee_weekly * 52 / 12)} a month.` : '';
  if (compact) return `<a class="stagebar" href="#nums/${sid}"><span><b>${esc(stageName(st.i))}</b> · ${n} active now${to ? ` · next milestone ${to}` : ''}</span><span class="sbar"><i style="width:${(done * 100).toFixed(0)}%"></i></span><span class="muted small">${esc(pace)}</span></a>`;
  return `<div class="card stack stagecard"><p class="hkick">Your stage</p><h2 class="big">${esc(stageName(st.i))}</h2>
    <div class="sbar big"><i style="width:${(done * 100).toFixed(0)}%"></i></div>
    <div class="row between small"><span>${st.from}</span><b>${n} active now</b><span>${to ?? ''}</span></div>
    <p>${to ? `Next milestone: <b>${to} students</b>. ` : 'You’re in the top stage. '}${esc(pace)}${esc(money)}</p>
    <p class="muted small">Stages: ${STAGES.map((_, i) => stageName(i).replace(/^Stage \d+: /, '')).join(' → ')}.</p></div>`;
}
function sinceJan(sid) {
  const b = baseOf(sid), n = nowStudents(sid);
  if (!b || b.students_1jan == null) return '';
  const d = n == null ? null : n - b.students_1jan, p = d != null && b.students_1jan ? d / b.students_1jan : null;
  return `<div class="card stack"><p class="hkick">Since 1 January ${b.year}</p><div class="bignum">${d == null ? '–' : (d > 0 ? '+' : '') + d}</div>
    <p class="muted small">${b.students_1jan} on 1 January → ${n ?? '–'} now${p != null ? ` (${p > 0 ? '+' : ''}${Math.round(p * 100)}%)` : ''}</p></div>`;
}
function benchTable(sid) {
  const B = bench(), s = sid ? kpiSums(sid) : null;
  const rows = [['show_rate', 'Trials that came', 0.8], ['join_rate', 'Joined after a trial', 0.8], ['net_month', 'Growth a month (starts less stops)', null], ['stops_month', 'Stops a month', null]];
  const fmt = (m, v) => (v == null ? '–' : m.endsWith('month') ? (v * 100).toFixed(1) + '%' : pct(v));
  const off = (m, v, b) => v != null && (m === 'show_rate' || m === 'join_rate' ? v < 0.8 : m === 'stops_month' ? !!b && v > b.median * 1.5 : false);
  return `<div class="tablewrap"><table class="nums bench"><thead><tr><th>Last 8 weeks</th>${sid ? '<th>You</th>' : ''}<th>MAM schools (middle)</th><th>Top quarter</th><th>Benchmark</th></tr></thead><tbody>
    ${rows.map(([m, t, target]) => { const b = B[m], v = s && s[m]; return `<tr><td>${t}</td>${sid ? `<td class="${off(m, v, b) ? 'err b' : 'b'}">${fmt(m, v)}</td>` : ''}<td>${b ? fmt(m, b.median) : '–'}</td><td>${b ? fmt(m, b.top) : '–'}</td><td>${target ? pct(target) : '–'}</td></tr>`; }).join('')}
  </tbody></table></div><p class="muted small">Shown as the middle and the top quarter of MAM’s schools, never any one school’s numbers. A measure shows once enough schools have it.</p>`;
}
// The weekly nudge: part of Business Mastery, so it stays until the week is in.
function numsNudge(sid) {
  if (isMam() || !can(sid, 'numbers')) return '';
  const b = baseOf(sid), out = [];
  if (!b || b.students_1jan == null) out.push(`<div class="nudge must row between"><span><b>Your starting point for ${curYear()}.</b> How many active students on 1 January, and your weekly membership fee. 1 minute.</span><button class="btn pri" data-act="base-new" data-id="${sid}">Add my starting point</button></div>`);
  if (numsDue(sid)) out.push(`<div class="nudge must row between"><span><b>Last week’s numbers aren’t in yet</b> (week of ${esc(fmtShort(lastWeek()))}). Starts, stops and holds: about 2 minutes. Every Business Mastery school does this each week.</span><button class="btn pri" data-act="kpi-new" data-id="${sid}">Add last week</button></div>`);
  else if (b && b.fee_weekly == null) out.push(`<div class="nudge row between"><span>Add your weekly membership fee to see what each milestone is worth.</span><button class="btn" data-act="base-new" data-id="${sid}">Add the fee</button></div>`);
  return out.join('');
}
function baseForm(sid) {
  const b = baseOf(sid) || {};
  modal(`Your starting point for ${curYear()}`, `<form data-form="baseline" data-id="${sid}" class="stack">
    <label>Active students on 1 January ${curYear()}<input type="number" min="0" inputmode="numeric" name="students_1jan" required value="${esc(b.students_1jan ?? '')}"></label>
    <label>Your weekly membership fee ($)<input type="number" min="0" step="0.01" inputmode="decimal" name="fee_weekly" value="${esc(b.fee_weekly ?? '')}"><small class="muted">Your main membership, per week. Used to show what each milestone is worth to you.</small></label>
    <label class="check"><input type="checkbox" name="share_revenue"${b.share_revenue ? ' checked' : ''}> Add my weekly revenue too (only MAM sees it, and never with your name to other schools)</label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}
// A school's own numbers page.
function vNums(arg) {
  const list = schoolsOf(S.me.id).map(x => x.s).filter(s => s.status !== 'ended' && can(s.id, 'numbers'));
  if (!list.length) return head('My numbers') + '<div class="card"><p>Your school’s owner keeps the weekly numbers.</p></div>';
  const s = pickSchool(list, arg), sid = s.id, fl = flagsOf(sid);
  return head('My numbers', esc(brandOf(sid)), `${schoolSwitch(list, sid, 'nums')}${s.connection !== 'native' ? `<button class="btn" data-act="kpi-new" data-id="${sid}">Add a week</button>` : ''}<button class="btn" data-act="base-new" data-id="${sid}">Starting point and fee</button>`) +
    numsNudge(sid) +
    `<div class="grid two">${stageCard(sid)}<div class="stack">${sinceJan(sid)}<div class="card stack"><h2>Last 12 weeks</h2>${numsChart(sid)}</div></div></div>
    <div class="card stack gap-top"><h2>You against MAM’s schools</h2>${benchTable(sid)}</div>
    <div class="card stack gap-top"><h2>${fl.length ? 'Worth a look' : 'On track'}</h2>${fl.length ? `<div class="list">${fl.map(x => `<div class="item"><span class="grow"><b>${esc(x.t)}</b><br><span class="muted small">${esc(x.help)}</span></span>${x.act ? `<button class="btn sm" data-act="${x.act}" data-id="${sid}">Add</button>` : `<a class="btn sm" href="${x.href}">Open</a>`}</div>`).join('')}</div>` : '<p class="muted">Nothing off track in the last 8 weeks. Keep the numbers coming.</p>'}</div>
    <div class="card stack gap-top"><h2>Every week</h2>${numbersTable(sid, 12)}</div>`;
}
// MAM's view: every school's numbers, what's off track first.
function vDash() {
  const act = S.schools.filter(s => s.status === 'active'), lw = lastWeek();
  const rows = act.map(s => ({ s, n: nowStudents(s.id), b: baseOf(s.id), k4: kpiSums(s.id, 4), k8: kpiSums(s.id), fl: flagsOf(s.id), inLast: !numsDue(s.id) }))
    .sort((a, b) => b.fl.length - a.fl.length || (b.n || 0) - (a.n || 0));
  const inCount = rows.filter(r => r.inLast).length, stages = STAGES.map((_, i) => rows.filter(r => r.n != null && stageOf(r.n).i === i).length);
  const share = r => (r.b && r.b.share_revenue ? kpisOf(r.s.id).filter(x => x.revenue != null).slice(0, 4).reduce((t, x) => t + Number(x.revenue), 0) : null);
  return head('Numbers', 'Every school’s weekly numbers, stage and benchmarks. What’s off track comes first.') +
    `<div class="kpis">${[[`${inCount} of ${act.length}`, `Schools with last week in (${fmtShort(lw)})`], ...stages.map((c, i) => [c, stageName(i)])].map(([v, t]) => `<div class="kpi"><b>${v}</b><span>${esc(t)}</span></div>`).join('')}</div>
    <div class="card stack gap-top"><h2>Benchmarks across MAM schools</h2>${benchTable(null)}</div>
    <div class="card gap-top"><div class="tablewrap"><table class="nums dasht"><thead><tr><th>School</th><th>Stage</th><th>Active</th><th>Since 1 Jan</th><th>Starts / stops (4 wks)</th><th>Came / joined (8 wks)</th><th>Revenue (4 wks)</th><th>Last week</th><th>Off track</th></tr></thead><tbody>
    ${rows.map(r => { const d = r.b && r.b.students_1jan != null && r.n != null ? r.n - r.b.students_1jan : null, rev = share(r);
      return `<tr><td><a href="#school/${r.s.id}">${esc(r.s.name)}</a></td><td>${r.n == null ? '–' : 'Stage ' + (stageOf(r.n).i + 1)}</td><td>${r.n ?? '–'}</td>
      <td>${d == null ? '–' : (d > 0 ? '+' : '') + d}</td><td>${r.k4.weeks ? `${r.k4.j} / ${r.k4.c}` : '–'}</td><td>${pct(r.k8.show_rate)} / ${pct(r.k8.join_rate)}</td>
      <td>${rev == null ? '<span class="muted">Not shared</span>' : wholeDollars(rev)}</td><td>${r.inLast ? pill('In') : pill('Missing', 'warn')}</td>
      <td>${r.fl.length ? r.fl.map(x => `<div class="small">${esc(x.t)}</div>`).join('') : '<span class="muted small">On track</span>'}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
}

// ---------- Community: The Mat (members help members), Ask the Mentors (questions MAM answers in a batch), Wins ----------
// The Mat is openly peer to peer, so nobody waits on MAM there; mentors tick the best answers ("Mentor approved").
// Questions for MAM go to Ask the Mentors and are answered on a rhythm (Thursdays, or on the call), marked "Mentor answer"
// and kept as a library by topic. A school's numbers are never shown here, and nothing is deleted: posts are hidden.
const CM_SPACE = { sales: 'Sales and marketing', ops: 'Operations', retention: 'Retention', team: 'Team and scale', general: 'General' };
const CM_STATUS = { open: ['Waiting: answered Thursday', 'warn'], call: ['On Thursday’s call', ''], answered: ['Mentor answered', 'ok'] };
const cmPosts = () => (S.cm || []).filter(p => !p.hidden || isMam());
const cmReplies = id => (S.cmr || []).filter(r => r.post_id === id && (!r.hidden || isMam())).sort((a, b) => a.created_at.localeCompare(b.created_at));
const cmWho = pid => {
  const p = S._p[pid] || S.people.find(x => x.id === pid) || {}; if (p.mam_role) return `${esc(p.name || 'MAM')} ${pill('Mentor', 'ok')}`;
  const sp = S.sp.find(x => x.person_id === pid), s = sp && S._s[sp.school_id];
  return `${esc(p.name || 'A member')}${s ? ` <span class="muted">· ${esc(brandOf(s.id) || s.name)}</span>` : ''}`;
};
const cmWords = t => String(t || '').toLowerCase().match(/[a-z]{4,}/g) || [];
// What MAM already has on a question: Business Mastery weeks, answered questions and approved Mat threads.
function cmMatches(text, max = 4) {
  const w = new Set(cmWords(text)); if (!w.size) return [];
  const score = t => cmWords(t).filter(x => w.has(x)).length;
  const items = [...(S.bmWeeks || []).filter(x => x.published !== false).map(x => ({ t: `Business Mastery week ${x.week}: ${x.title}`, href: '#week/' + ((schoolsOf(S.me.id)[0] || {}).s || {}).id + '/' + x.week, s: score(x.title + ' ' + (x.summary || '')) })),
    ...cmPosts().filter(p => (p.kind === 'question' && p.status === 'answered') || (p.kind === 'post' && cmReplies(p.id).some(r => r.approved))).map(p => ({ t: (p.kind === 'question' ? 'Mentor answer: ' : 'Mentor approved: ') + p.title, href: '#cpost/' + p.id, s: score(p.title + ' ' + p.body) }))];
  return items.filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, max);
}
const cmItem = p => {
  const rs = cmReplies(p.id), ok = rs.filter(r => r.approved || r.is_mentor).length;
  return `<a class="item cm-item${p.pinned ? ' pinned' : ''}" href="#cpost/${p.id}"><span class="grow"><b>${esc(p.title)}</b><br>
    <span class="muted small">${cmWho(p.author_id)} · ${esc(ago(p.last_at || p.created_at))}</span></span>
    <span class="row">${p.pinned ? pill('This week', 'ok') : ''}${p.kind === 'question' ? pill(...CM_STATUS[p.status || 'open']) : ''}${p.featured ? pill('Case study', 'ok') : ''}${ok ? pill(`Mentor ${p.kind === 'question' ? 'answer' : 'approved'}`, 'ok') : ''}${p.space ? pill(CM_SPACE[p.space] || p.space) : ''}<span class="muted small">${plural(rs.length, 'reply', 'replies')}</span>${p.hidden ? pill('Hidden', 'warn') : ''}</span></a>`;
};
function vMat(tab) {
  const t = ['mat', 'ask', 'wins', ...(isMam() ? ['queue'] : [])].includes(tab) ? tab : (isMam() ? 'queue' : 'mat');
  const open = cmPosts().filter(p => p.kind === 'question' && p.status !== 'answered');
  const tabs = [...(isMam() ? [['queue', `Mentor queue${open.length ? ` (${open.length})` : ''}`]] : []), ['mat', 'The Mat'], ['ask', 'Ask the Mentors'], ['wins', 'Wins']];
  const nav = `<nav class="ih-tabs" role="tablist">${tabs.map(([k, n]) => `<a role="tab" aria-selected="${k === t}" class="tablink" href="#mat/${k}">${esc(n)}</a>`).join('')}</nav>`;
  let body = '';
  if (t === 'mat') {
    const f = S.cmSpace || '', list = cmPosts().filter(p => ['post', 'week'].includes(p.kind) && (!f || p.space === f || p.kind === 'week'))
      .sort((a, b) => (b.pinned - a.pinned) || String(b.last_at || b.created_at).localeCompare(String(a.last_at || a.created_at)));
    body = `<div class="nudge row between"><span><b>Peer support from other Business Mastery schools.</b> Ask each other, share what’s working. The mentors read along and tick the best answers; questions for the mentors go in Ask the Mentors.</span><button class="btn pri" data-act="cm-new" data-k="post">New post</button></div>
      <div class="row gap-top">${[['', 'Everything'], ...Object.entries(CM_SPACE)].map(([k, n]) => `<button class="chip${f === k ? ' on' : ''}" data-act="cm-space" data-v="${k}">${esc(n)}</button>`).join('')}</div>
      <div class="list gap-top">${list.map(cmItem).join('') || '<div class="empty">Nothing here yet. Start the conversation.</div>'}</div>`;
  } else if (t === 'ask') {
    const q = (S.cmQ || '').toLowerCase(), mine = cmPosts().filter(p => p.kind === 'question' && !isMam() && schoolsOf(S.me.id).some(x => x.s.id === p.school_id) && p.status !== 'answered');
    const lib = cmPosts().filter(p => p.kind === 'question' && p.status === 'answered' && (!q || (p.title + ' ' + p.body).toLowerCase().includes(q)));
    body = `<div class="card stack"><h2>Ask the mentors</h2><p class="muted">Mark and Hakan answer every question each Thursday, or on the live call when it needs a conversation. Answers go into the library below for every school.</p>
        ${isMam() ? '' : `<button class="btn pri" data-act="cm-new" data-k="question">Ask a question</button>`}</div>
      ${mine.length ? `<div class="card stack gap-top"><h2>Your school’s questions</h2><div class="list">${mine.map(cmItem).join('')}</div></div>` : ''}
      <div class="card stack gap-top"><div class="row between"><h2>Answered by the mentors</h2><input class="cm-search" placeholder="Search answers" value="${esc(S.cmQ || '')}" data-act="cm-search"></div>
        <div class="list">${lib.map(cmItem).join('') || '<div class="empty">No answers match.</div>'}</div></div>`;
  } else if (t === 'wins') {
    const wins = cmPosts().filter(p => p.kind === 'win').sort((a, b) => b.created_at.localeCompare(a.created_at));
    body = `<div class="nudge row between"><span><b>Friday Wins.</b> A new member, a record month, a team member stepping up: share it here.</span>${isMam() ? '' : '<button class="btn pri" data-act="cm-new" data-k="win">Share a win</button>'}</div>
      <div class="list gap-top">${wins.map(cmItem).join('') || '<div class="empty">No wins yet this week.</div>'}</div>`;
  } else {
    const ticks = (S.cmr || []).filter(r => !r.approved && !r.is_mentor && !r.hidden && (S.cm.find(p => p.id === r.post_id) || {}).kind === 'post' && r.created_at >= addDays(today(), -14));
    body = `<div class="nudge row between"><span><b>About 15 minutes, twice a week.</b> Answer the queue in one go, and tick the best member answers on The Mat.</span><a class="btn" href="#mat/mat">${plural(ticks.length, 'answer', 'answers')} to look at on The Mat</a></div>
      <div class="list gap-top">${open.sort((a, b) => a.created_at.localeCompare(b.created_at)).map(p => `<div class="card stack cm-q">
        <div class="row between"><b>${esc(p.title)}</b>${pill(...CM_STATUS[p.status])}</div><p class="pre">${esc(p.body || '')}</p><p class="muted small">${cmWho(p.author_id)} · ${esc(ago(p.created_at))}</p>
        <form data-form="cm-answer" data-id="${p.id}" class="stack"><textarea name="body" rows="5" placeholder="Your answer. Draft from MAM’s material fills this in for you to edit."></textarea>
          <div class="row"><button class="btn" type="button" data-act="cm-draft" data-id="${p.id}">Draft from MAM’s material</button><button class="btn pri" type="submit">Post the answer</button><button class="btn" type="button" data-act="cm-call" data-id="${p.id}">Bring to Thursday’s call</button></div></form></div>`).join('') || '<div class="empty">The queue is clear.</div>'}</div>`;
  }
  return head('Community', 'Business Mastery schools, helping each other. Mentor answers are marked.') + pushBanner() + nav + `<div class="gap-top">${body}</div>`;
}
function vCPost(id) {
  const p = (S.cm || []).find(x => x.id === id);
  if (!p || (p.hidden && !isMam())) return head('Community', '', '', ['mat', 'Community']) + '<div class="card"><p>That post isn’t here any more.</p></div>';
  const rs = cmReplies(id), canReply = isMam() || p.kind !== 'question';
  const back = ['mat/' + (p.kind === 'question' ? 'ask' : p.kind === 'win' ? 'wins' : 'mat'), 'Community'];
  return head(p.title, `${cmWho(p.author_id)} · ${esc(ago(p.created_at))}${p.space ? ' · ' + esc(CM_SPACE[p.space] || '') : ''}`, isMam() ? `${p.kind === 'win' ? `<button class="btn" data-act="cm-feature" data-id="${p.id}">${p.featured ? 'Not a case study' : 'Use as a case study'}</button>` : ''}<button class="btn" data-act="cm-hide" data-id="${p.id}">${p.hidden ? 'Show it' : 'Hide it'}</button>` : '', back) +
    `${p.kind === 'question' ? `<p>${pill(...CM_STATUS[p.status || 'open'])}</p>` : ''}<div class="card"><p class="pre">${esc(p.body || '')}</p></div>
    <div class="list gap-top">${rs.map(r => `<div class="card stack cm-r${r.is_mentor ? ' mentor' : r.approved ? ' approved' : ''}">
      <div class="row between"><span class="small">${cmWho(r.author_id)} · ${esc(ago(r.created_at))}</span><span class="row">${r.is_mentor ? pill('Mentor answer', 'ok') : r.approved ? pill('Mentor approved', 'ok') : ''}
        ${isMam() && !r.is_mentor ? `<button class="btn sm" data-act="cm-approve" data-id="${r.id}">${r.approved ? 'Untick' : 'Mentor approve'}</button>` : ''}</span></div><p class="pre">${esc(r.body)}</p></div>`).join('')}</div>
    ${canReply ? `<form data-form="cm-reply" data-id="${p.id}" class="card stack gap-top"><label>${isMam() && p.kind === 'question' ? 'Your answer' : 'Your reply'}<textarea name="body" rows="4" required></textarea></label><div class="row"><button class="btn pri" type="submit">Post</button></div></form>`
      : '<p class="muted small gap-top">The mentors answer questions here. To talk it through with other schools, post it on The Mat.</p>'}`;
}
function cmForm(kind) {
  const titles = { post: 'New post on The Mat', question: 'Ask the mentors', win: 'Share a win' };
  const mine = schoolsOf(S.me.id).map(x => x.s);
  modal(titles[kind], `<form data-form="cm-post" data-k="${kind}" class="stack">
    ${kind !== 'win' ? `<label>Topic<select name="space">${opts(CM_SPACE, 'general')}</select></label>` : ''}
    <label>${kind === 'question' ? 'Your question' : kind === 'win' ? 'The win, in a line' : 'Title'}<input name="title" required maxlength="160" data-act="cm-suggest"></label>
    <div id="cm-sugg"></div>
    <label>${kind === 'win' ? 'What happened (optional)' : 'Details'}<textarea name="body" rows="5"${kind === 'win' ? '' : ' required'}></textarea></label>
    ${mine.length > 1 ? `<label>School<select name="school_id">${mine.map(s => `<option value="${s.id}">${esc(brandOf(s.id) || s.name)}</option>`).join('')}</select></label>` : ''}
    <p class="muted small">${kind === 'question' ? 'Answered by the mentors each Thursday, then saved for every school.' : 'Seen by Business Mastery schools and the mentors. Keep your school’s numbers to yourself here.'}</p>
    <div class="row"><button class="btn pri" type="submit">Post</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}
// A first draft for a mentor answer, from what MAM already has. The mentor writes the substance.
function cmDraft(p) {
  const m = cmMatches(p.title + ' ' + p.body, 3), first = (S._p[p.author_id] || {}).name || '';
  return `Thanks${first ? ' ' + first.split(' ')[0] : ''}, good question.\n\n[Your answer]\n\n${m.length ? 'This is covered in more depth here:\n' + m.map(x => '- ' + x.t).join('\n') + '\n\n' : ''}If you’d like to go deeper, bring it to Thursday’s call.`;
}

// ---------- weekly numbers form ----------
function kpiForm(sid) {
  const wk = monday(addDays(today(), -7)), cur = kpisOf(sid).find(k => k.week_start === wk) || {};
  modal('Weekly numbers', `<form data-form="kpi" data-id="${sid}" class="stack">
    <label>Week starting (Monday)<input type="date" name="week_start" value="${wk}" step="7" required data-act="kpi-week"></label>
    <div class="numgrid">${NUMS.map(([f, t]) => `<label>${t}<input type="number" min="0" inputmode="numeric" name="${f}" value="${esc(cur[f] ?? '')}"></label>`).join('')}</div>
    ${(baseOf(sid) || {}).share_revenue ? `<label>Revenue this week ($, only MAM sees it)<input type="number" min="0" step="0.01" inputmode="decimal" name="revenue" value="${esc(cur.revenue ?? '')}"></label>` : ''}
    <label>Anything worth knowing about this week (optional)<input name="note" value="${esc(cur.note || '')}"></label>
    <p class="muted small">Counts for that Monday to Sunday. Leave a box empty if you don’t know it. Saving the same week again replaces it.</p>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}

// ---------- school form, team ----------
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
    <label>Weekly numbers<select name="connection">${opts({ none: CONN.none, native: CONN.native }, s.connection === 'native' ? 'native' : 'none')}</select><small class="muted">From their School OS fills them in from the roll each week.</small></label>
    <label>1:1 Zoom meeting ID<input name="zoom_meeting_id" inputmode="numeric" value="${esc(s.zoom_meeting_id || '')}" placeholder="e.g. 812 3456 7890"><small class="muted">The school’s recurring 1:1 meeting, so its recordings come to this school and the recap is drafted.</small></label>
    <label>Notes<textarea name="notes" rows="3">${esc(s.notes)}</textarea></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div>
  </form>`;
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
function ghlLinkForm(sid) {
  const s = S._s[sid], o = ownerOf(sid), q = (S.ghlQ || (o && o.email) || s.name).toLowerCase();
  const hits = S.ghlContacts.filter(c => [c.name, c.email, c.phone].join(' ').toLowerCase().includes(q)).slice(0, 20);
  modal('Link to a GHL contact', `<div class="stack"><input type="search" data-act="ghl-search" data-id="${sid}" value="${esc(q)}" placeholder="Name, email or phone" aria-label="Search contacts">
    <div class="list">${hits.map(c => `<button class="item tap" data-act="ghl-pick" data-id="${sid}" data-c="${esc(c.id)}"><span class="grow"><span class="t">${esc(c.name || '(no name)')}</span>
      <span class="s">${esc([c.email, c.phone].filter(Boolean).join(' · '))}</span></span>${c.tags.slice(0, 3).map(t => pill(t)).join('')}</button>`).join('') || '<div class="empty">No contact matches.</div>'}</div></div>`);
}

// ---------- Business Mastery ----------
const bmPill = st => pill(BMSTATUS[st], st === 'implemented' ? 'ok' : st === 'started' ? 'platinum' : '');
const weekTitle = n => { const w = S._w[n]; return `Week ${n}${w ? ': ' + w.title : ''}`; };
function vBM() {
  const tab = S.bmTab;
  const seg = `<div class="seg" role="group" aria-label="Show">${Object.entries({ schools: 'Schools', weeks: 'The weeks' }).map(([k, t]) => `<button data-act="bm-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  if (tab === 'weeks') {
    const on = n => S.schools.filter(s => s.status === 'active' && s.bm_week === n).length;
    return head('Business Mastery', 'The weeks school owners work through. Owners see a week only once it’s published.', isMamAdmin() ? '<button class="btn pri" data-act="bmw-new">Add a week</button>' : '') +
      `<div class="card"><div class="row between filters">${seg}<span class="muted small">${S.bmWeeks.length} weeks, ${S.bmWeeks.filter(w => w.published).length} published</span></div>
      <div class="list">${S.bmWeeks.map(w => `<button class="item tap" data-act="bmw-edit" data-id="${w.week}"><span class="wk">${w.week}</span>
        <span class="grow"><span class="t">${esc(w.title)}</span><span class="s">${esc([w.video_url ? 'Video' : 'No video', `${w.worksheet.length} worksheet question${w.worksheet.length === 1 ? '' : 's'}`, `${w.todo.length} to-do`, w.module && 'Switches on: ' + w.module].filter(Boolean).join(' · '))}</span></span>
        ${on(w.week) ? `<span class="muted small">${on(w.week)} school${on(w.week) === 1 ? '' : 's'} on it</span>` : ''}${w.published ? pill('Published', 'ok') : pill('Draft', 'warn')}</button>`).join('') || `<div class="empty">No weeks yet. ${isMamAdmin() ? 'Add the first one.' : 'A MAM owner or admin adds them.'}</div>`}</div></div>`;
  }
  const act = S.schools.filter(s => s.status === 'active' && s.bm_week).map(s => ({ s, b: bmInfo(s.id) }));
  act.sort((x, y) => (y.b.stuck - x.b.stuck) || ((y.b.since ?? 999) - (x.b.since ?? 999)) || x.s.name.localeCompare(y.s.name));
  const recent = S.bmProg.filter(p => p.status === 'implemented' && p.implemented_at && daysBetween(p.implemented_at.slice(0, 10), today()) <= 14 && S._s[p.school_id])
    .sort((a, b) => b.implemented_at.localeCompare(a.implemented_at));
  const kpis = [[act.length, 'Schools in Business Mastery'], [recent.length, 'Weeks implemented (14 days)'], [act.filter(x => x.b.stuck).length, 'Stuck (no progress 14+ days)'], [recent.filter(p => !p.coach_note).length, 'Waiting for a coach’s note']];
  return head('Business Mastery', 'Where every school is up to, who is stuck, and what owners have implemented.') +
    `<div class="kpis">${kpis.map(([n, t]) => `<div class="kpi"><b>${n}</b><span>${t}</span></div>`).join('')}</div>
    <div class="card"><div class="row between filters">${seg}</div>
    <div class="list">${act.map(({ s, b }) => `<a class="item tap" href="#week/${s.id}/${b.week}">${dot(b.stuck ? 'watch' : b.status === 'implemented' ? 'good' : 'na')}
      <span class="grow"><span class="t">${esc(s.name)}</span><span class="s">${esc(weekTitle(b.week))}${b.w && !b.w.published ? ' (not published yet)' : ''}</span>
        ${b.stuck ? `<span class="s why">${b.since === null ? 'Hasn’t started in the portal' : `No progress for ${b.since} days`}</span>` : ''}</span>
      <span class="cols"><span><small>Last activity</small>${b.last ? esc(ago(b.last)) : '–'}</span></span>${bmPill(b.status)}</a>`).join('') || '<div class="empty">No active school has a Business Mastery week set. Set it on the school (Edit school).</div>'}</div></div>
    <div class="card stack gap-top"><h2>Implemented in the last 14 days</h2><div class="list">${recent.map(p => `<a class="item tap" href="#week/${p.school_id}/${p.week}">
      <span class="grow"><span class="t">${esc(S._s[p.school_id].name)}: ${esc(weekTitle(p.week))}</span><span class="s">${esc(ago(p.implemented_at))}${p.note ? ' · “' + esc(p.note) + '”' : ''}</span></span>
      ${p.coach_note ? pill('Coach replied', 'ok') : pill('Needs a coach’s note', 'warn')}</a>`).join('') || '<div class="empty">Nothing yet.</div>'}</div></div>`;
}
function videoEmbed(url, mark) {
  if (!url) return '';
  let m, src = null;
  if ((m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/))) src = 'https://www.youtube-nocookie.com/embed/' + m[1];
  else if ((m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/))) src = 'https://player.vimeo.com/video/' + m[1];
  else if ((m = url.match(/loom\.com\/(?:share|embed)\/(\w+)/))) src = 'https://www.loom.com/embed/' + m[1];
  const wm = mark ? `<div class="wm" aria-hidden="true">${esc(S.me.name)} · ${esc(S.me.email)} · ${esc(fmtD(today()))}</div>` : '';
  if (src) return `<div class="video"><iframe src="${esc(src)}" title="Lesson video" allow="fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>${wm}</div>`;
  return /^https:\/\//.test(url) ? `<p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Watch the lesson</a></p>` : '';
}
function vWeek(sid, n) {
  n = Number(n); const s = S._s[sid];
  const back = isMam() ? ['school/' + sid, s ? s.name : 'School'] : ['school', 'My school'];
  if (!s || !n) return head('Week not found', '', '', back);
  const w = S._w[n], p = bmProg(sid, n) || {}, edit = canWorkOn(sid) && !isMam(), st = p.status || 'none';
  const answers = p.answers || {}, done = new Set(p.todo_done || []);
  const prev = S.bmWeeks.filter(x => x.week < n).pop(), next = S.bmWeeks.find(x => x.week > n && (isMam() || x.week <= (s.bm_week || 0)));
  const nav = `<div class="row">${prev ? `<a class="btn sm" href="#week/${sid}/${prev.week}">← Week ${prev.week}</a>` : ''}${next ? `<a class="btn sm" href="#week/${sid}/${next.week}">Week ${next.week} →</a>` : ''}</div>`;
  const sub = esc(s.name) + (n === s.bm_week ? (isMam() ? ' · the week they’re on' : ' · the week you’re on') : '');
  const by = x => (S._p[x] || {}).name;
  return head(weekTitle(n), sub, `${bmPill(st)}${nav}`, back) +
    (!w ? `<div class="card"><p class="muted">${isMam() ? 'This week has no content yet. Add it under Business Mastery, The weeks.' : 'Your coach hasn’t added this week yet.'}</p></div>` :
    `<div class="weekgrid"><div class="stack">
      ${isMam() && !w.published ? '<p class="note small">Draft: school owners can’t see this week yet.</p>' : ''}
      <div class="card stack">${videoEmbed(w.video_url)}<h2>The lesson</h2>${w.lesson ? `<p class="pre">${esc(w.lesson)}</p>` : '<p class="muted">No lesson notes for this week.</p>'}
        ${w.module ? `<p class="muted small">This week goes with the <b>${esc(w.module)}</b> module in the School OS (coming later).</p>` : ''}</div>
      ${w.worksheet.length ? `<div class="card stack"><div class="row between"><h2>Worksheet</h2><span class="muted tiny" id="saved"></span></div>
        ${w.worksheet.map((q, i) => `<label>${esc(q)}<textarea rows="3" data-act="bm-answer" data-school="${sid}" data-week="${n}" data-q="${i}" ${edit ? '' : 'readonly'} placeholder="${edit ? 'Your answer' : ''}">${esc(answers[q] || '')}</textarea></label>`).join('')}
        ${edit ? '<p class="muted small">Saved as you type. Your coach can read your answers.</p>' : ''}</div>` : ''}
    </div><div class="stack">
      <div class="card stack"><h2>What to do this week</h2>${w.todo.length ? `<div class="list">${w.todo.map((t, i) => `<label class="item check todo${done.has(t) ? ' done' : ''}"><input type="checkbox" data-act="bm-todo" data-school="${sid}" data-week="${n}" data-i="${i}" ${done.has(t) ? 'checked' : ''} ${edit ? '' : 'disabled'}><span>${esc(t)}</span></label>`).join('')}</div>` : '<p class="muted">Nothing listed.</p>'}</div>
      <div class="card stack"><h2>Implemented</h2>
        ${st === 'implemented' ? `<p class="ok b">Implemented ${esc(ago(p.implemented_at || p.updated_at))}${by(p.implemented_by) ? ' by ' + esc(by(p.implemented_by)) : ''}.</p>${p.note ? `<p class="note">${esc(p.note)}</p>` : ''}
            ${edit ? `<button class="link" data-act="bm-reopen" data-school="${sid}" data-week="${n}">Not done after all? Reopen this week</button>` : ''}`
          : edit ? `<form data-form="bm-done" data-school="${sid}" data-week="${n}" class="stack"><label>How did it go? (optional)<textarea name="note" rows="3" placeholder="What you put in place, what you'd change, anything for your coach"></textarea></label>
            <button class="btn pri" type="submit">Mark implemented</button><p class="muted small">Your coach sees this${n === s.bm_week ? ', and you move on to the next week' : ''}.</p></form>`
          : `<p class="muted">${isMam() ? 'Not implemented yet.' : 'Not implemented yet. The school’s owner marks it implemented.'}</p>`}</div>
      <div class="card stack"><h2>Coach’s note</h2>
        ${isMam() ? `<form data-form="bm-coach" data-school="${sid}" data-week="${n}" class="stack"><textarea name="coach_note" rows="4" placeholder="What the owner sees from you about this week">${esc(p.coach_note || '')}</textarea>
            <div class="row"><button class="btn" type="submit">Save note</button>${p.coach_note_at ? `<span class="muted small">Saved ${esc(ago(p.coach_note_at))}</span>` : ''}</div><p class="muted small">The school’s owner sees this on this week. Nothing is sent to them.</p></form>`
          : p.coach_note ? `<p class="pre">${esc(p.coach_note)}</p>` : '<p class="muted">Nothing yet.</p>'}</div>
    </div></div>`);
}
function bmWeekForm(w = {}) {
  const lines = a => (a || []).join('\n');
  modal(w.week ? 'Week ' + w.week : 'Add a week', `<form data-form="bmw" data-id="${w.week || ''}" class="stack">
    <div class="two"><label>Week number<input type="number" min="1" name="week" required value="${esc(w.week || ((S.bmWeeks.at(-1) || {}).week || 0) + 1)}" ${w.week ? 'readonly' : ''}></label>
      <label>Title<input name="title" required value="${esc(w.title)}"></label></div>
    <label>Video link (YouTube, Vimeo or Loom; optional)<input name="video_url" value="${esc(w.video_url || '')}" placeholder="https://"></label>
    <label>The lesson<textarea name="lesson" rows="6">${esc(w.lesson || '')}</textarea></label>
    <label>Worksheet questions (one per line)<textarea name="worksheet" rows="4">${esc(lines(w.worksheet))}</textarea></label>
    <label>What to do this week (one per line)<textarea name="todo" rows="4">${esc(lines(w.todo))}</textarea></label>
    <label>School OS module it goes with (optional)<input name="module" value="${esc(w.module || '')}" placeholder="for example holiday_camp"></label>
    <label class="check"><input type="checkbox" name="published" ${w.published ? 'checked' : ''}> Published: school owners can see it</label>
    <p class="muted small">Changing a worksheet question’s wording hides answers already given to the old wording.</p>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}
function bmCard(sid, { title = 'Business Mastery', open = true } = {}) {
  const b = bmInfo(sid), past = bmOf(sid).filter(p => !b || p.week !== b.week).slice(0, 6);
  if (!b) return `<div class="card stack"><h2>${title}</h2><p class="muted">${isMam() ? 'No week set. Set it with Edit school.' : 'Not started yet.'}</p></div>`;
  return `<div class="card stack"><div class="row between"><h2>${title}</h2>${bmPill(b.status)}</div>
    <div class="row between"><span class="grow"><span class="b">${esc(weekTitle(b.week))}</span>${b.w && b.w.published ? '' : `<br><span class="muted small">${isMam() ? 'This week isn’t published yet.' : 'Your coach is still adding this week.'}</span>`}
      ${isMam() && b.stuck ? `<br><span class="why small">${b.since === null ? 'Hasn’t started in the portal' : `No progress for ${b.since} days`}</span>` : ''}</span>
      ${open ? `<a class="btn pri" href="#week/${sid}/${b.week}">Open week ${b.week}</a>` : ''}</div>
    ${b.p && b.p.coach_note && !isMam() ? `<p class="note small"><b>From your coach:</b> ${esc(b.p.coach_note)}</p>` : ''}
    ${past.length ? `<div class="list">${past.map(p => `<a class="item tap" href="#week/${sid}/${p.week}"><span class="grow"><span class="t">${esc(weekTitle(p.week))}</span>
      <span class="s">${p.status === 'implemented' ? 'Implemented ' + esc(ago(p.implemented_at || p.updated_at)) : 'Last worked on ' + esc(ago(p.updated_at))}${p.coach_note ? ' · coach replied' : ''}</span></span>${bmPill(p.status)}</a>`).join('')}</div>` : ''}</div>`;
}

// ---------- Courses ----------
const SOURCE = { given: 'Given by MAM', request: 'Approved request', order: 'Bought', platinum: 'Included with Platinum' };
const byName = (a, b) => a.name.localeCompare(b.name);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const modulesOf = cid => S.modules.filter(m => m.course_id === cid).sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
const lessonsIn = mid => S.lessons.filter(l => l.module_id === mid).sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
const questionsIn = mid => S.questions.filter(q => q.module_id === mid).sort((a, b) => a.sort - b.sort || String(a.id).localeCompare(String(b.id)));
const lessonsOf = cid => modulesOf(cid).flatMap(m => lessonsIn(m.id));
const quizModules = cid => modulesOf(cid).filter(m => questionsIn(m.id).length);
const enrolOf = (pid, cid) => S.enrol.find(e => e.person_id === pid && e.course_id === cid);
const liveEnrol = e => e && e.status === 'active' && (!e.ends || e.ends >= today());
const atPlatinum = pid => schoolsOf(pid).some(x => x.s.plan === 'platinum' && x.s.status === 'active');
// How a person gets a course (null = no access). Mirrors can_take() in the database, which is what really decides.
function accessOf(pid, cid) {
  const c = S._c[cid]; if (!c) return null;
  const p = S._p[pid];
  if (p && p.mam_role) return 'mam';
  if (!c.published) return null;
  const e = enrolOf(pid, cid); if (liveEnrol(e)) return e.source;
  if (c.hub && schoolsOf(pid).some(x => x.s.status !== 'ended' && hasSys(x.s.id, c.hub + '_hub'))) return 'hub'; // as can_take() in 0011
  return c.included_platinum && atPlatinum(pid) ? 'platinum' : null;
}
function progressOf(pid, cid) {
  const ls = lessonsOf(cid), qm = quizModules(cid);
  const lp = S.lp.filter(x => x.person_id === pid && x.course_id === cid);
  const done = ls.filter(l => lp.some(x => x.lesson_id === l.id && x.done_at)).length;
  const passed = qm.filter(m => S.qr.some(r => r.person_id === pid && r.module_id === m.id && r.passed)).length;
  const steps = ls.length + qm.length, pct = steps ? Math.round(((done + passed) / steps) * 100) : 0;
  const last = lp.reduce((m, x) => (x.last_viewed_at > m ? x.last_viewed_at : m), '');
  const cert = S.certs.find(x => x.person_id === pid && x.course_id === cid);
  return { done, total: ls.length, passed, quizzes: qm.length, pct, started: lp.length > 0, last, views: lp.reduce((n, x) => n + (x.views || 0), 0), cert, complete: steps > 0 && done === ls.length && passed === qm.length };
}
const bar = pct => `<span class="bar-wrap" role="img" aria-label="${pct}% done"><span class="bar-fill" style="width:${pct}%"></span></span>`;
const lessonDone = (lid) => S.lp.some(x => x.person_id === S.me.id && x.lesson_id === lid && x.done_at);

// MAM: the course list and requests
function vCourses() {
  const pend = S.requests.filter(r => r.status === 'pending').sort((a, b) => a.created_at.localeCompare(b.created_at));
  const learners = cid => new Set(S.enrol.filter(e => e.course_id === cid && liveEnrol(e)).map(e => e.person_id)
    .concat(S._c[cid].included_platinum ? S.people.filter(p => !p.mam_role && atPlatinum(p.id)).map(p => p.id) : [])).size;
  return head('Courses', 'MAM’s courses for school owners and their staff. Who can take each one, and how far they’ve got.', isMamAdmin() ? '<button class="btn pri" data-act="course-new">Add a course</button>' : '') +
    (pend.length ? `<div class="card stack"><h2>Asking for access (${pend.length})</h2><div class="list">${pend.map(r => { const p = S._p[r.person_id] || {}, s = S._s[r.school_id]; return `<div class="item">
      <span class="grow"><span class="t">${esc(p.name)} wants ${esc((S._c[r.course_id] || {}).title)}</span><span class="s">${esc([s && s.name, ago(r.created_at)].filter(Boolean).join(' · '))}${r.note ? ' · “' + esc(r.note) + '”' : ''}</span></span>
      <button class="btn sm pri" data-act="req-approve" data-id="${r.id}">Give access</button><button class="btn sm" data-act="req-decline" data-id="${r.id}">Decline</button></div>`; }).join('')}</div></div>` : '') +
    `<div class="card gap-top"><div class="list">${S.courses.map(c => { const certs = S.certs.filter(x => x.course_id === c.id).length; return `<a class="item tap" href="#course/${c.id}">
      <span class="grow"><span class="t">${esc(c.title)}</span><span class="s">${esc([plural(modulesOf(c.id).length, 'module'), plural(lessonsOf(c.id).length, 'lesson'), plural(quizModules(c.id).length, 'quiz', 'quizzes')].join(' · '))}</span></span>
      <span class="cols"><span><small>Can take it</small>${learners(c.id)}</span><span><small>Certificates</small>${certs}</span></span>
      <span class="row">${c.included_platinum ? pill('With Platinum', 'platinum') : ''}${c.published ? pill('Published', 'ok') : pill('Draft', 'warn')}</span></a>`; }).join('') || `<div class="empty">No courses yet.${isMamAdmin() ? ' Add the first one.' : ''}</div>`}</div></div>
    <p class="muted small">Videos show the viewer’s name over them and every view is logged. For videos that can’t be downloaded, host them privately (for example Vimeo with privacy set to this site only).</p>`;
}
// MAM: one course, its content and its learners
function vCourse(id) {
  const c = S._c[id]; if (!c) return head('Course not found', '', '', ['courses', 'Courses']);
  const adm = isMamAdmin(), mods = modulesOf(id);
  const people = S.people.filter(p => !p.mam_role && (accessOf(p.id, id) || enrolOf(p.id, id) || progressOf(p.id, id).started)).sort(byName);
  const facts = [['Program', ((S.programs.find(p => p.key === c.program_key) || {}).name) || '–'], ['Pass mark', c.pass_mark + '%'], ['Certificate', c.certificate ? 'Yes' : 'No'], ['Included with Platinum', c.included_platinum ? 'Yes' : 'No']];
  return head(c.title, c.published ? 'Published' : 'Draft: only MAM can see it', `<a class="btn" href="#learn/${id}">See it as a learner</a>${adm ? `<button class="btn" data-act="course-edit" data-id="${id}">Edit details</button>` : ''}`, ['courses', 'Courses']) +
    `<div class="card stack">${c.summary ? `<p class="pre">${esc(c.summary)}</p>` : ''}<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>
    <div class="card stack gap-top"><div class="row between"><h2>Content</h2>${adm ? `<button class="btn sm" data-act="module-new" data-id="${id}">Add a module</button>` : ''}</div>
      ${mods.map((m, i) => `<div class="module"><div class="row between"><h3 class="mtitle">${i + 1}. ${esc(m.title)}</h3>
          ${adm ? `<span class="row"><button class="link" data-act="module-edit" data-id="${m.id}">Rename</button><button class="link" data-act="lesson-new" data-id="${m.id}">Add a lesson</button><button class="link" data-act="quiz-edit" data-id="${m.id}">${questionsIn(m.id).length ? 'Edit quiz' : 'Add a quiz'}</button></span>` : ''}</div>
        <div class="list">${lessonsIn(m.id).map(l => `<div class="item"><span class="grow"><span class="t">${esc(l.title)}</span><span class="s">${l.video_url ? 'Video' : 'No video'}${l.body ? ' · notes' : ''}</span></span>
          <a class="link" href="#lesson/${l.id}">Open</a>${adm ? `<button class="link" data-act="lesson-edit" data-id="${l.id}">Edit</button>` : ''}</div>`).join('') || '<div class="empty">No lessons yet.</div>'}
          ${questionsIn(m.id).length ? `<div class="item"><span class="grow"><span class="t">Quiz</span><span class="s">${questionsIn(m.id).length} question${questionsIn(m.id).length === 1 ? '' : 's'} · pass mark ${c.pass_mark}%</span></span><a class="link" href="#quiz/${m.id}">Open</a></div>` : ''}</div></div>`).join('') || '<div class="empty">No modules yet.</div>'}</div>
    <div class="card stack gap-top"><div class="row between"><h2>Learners</h2><button class="btn sm" data-act="enrol-new" data-id="${id}">Give someone access</button></div>
      ${people.length ? `<div class="tablewrap"><table class="nums learners"><thead><tr><th>Person</th><th>School</th><th>Access</th><th>Progress</th><th>Quizzes</th><th>Views</th><th>Last opened</th><th>Certificate</th><th></th></tr></thead><tbody>
      ${people.map(p => { const a = accessOf(p.id, id), pr = progressOf(p.id, id), e = enrolOf(p.id, id); return `<tr><td>${esc(p.name)}</td><td>${esc(schoolsOf(p.id).map(x => x.s.name).join(', '))}</td>
        <td>${a ? esc(SOURCE[a] || a) : `<span class="muted">${e ? 'Ended' : 'None'}</span>`}</td><td>${bar(pr.pct)} ${pr.done}/${pr.total}</td><td>${pr.passed}/${pr.quizzes}</td><td>${pr.views}</td>
        <td>${pr.last ? esc(ago(pr.last)) : '–'}</td><td>${pr.cert ? `<a href="#cert/${pr.cert.id}">${esc(fmtShort(pr.cert.issued_at.slice(0, 10)))}</a>` : '–'}</td>
        <td>${liveEnrol(e) ? `<button class="link" data-act="enrol-end" data-id="${e.id}">End access</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">Nobody has access yet.</div>'}
      ${c.included_platinum ? '<p class="muted small">Everyone at an active Platinum school can take this course without being given access.</p>' : ''}</div>`;
}
function courseForm(c = {}) {
  modal(c.id ? 'Edit course' : 'Add a course', `<form data-form="course" data-id="${c.id || ''}" class="stack">
    <label>Title<input name="title" required value="${esc(c.title)}"></label>
    <label>What it’s about<textarea name="summary" rows="3">${esc(c.summary || '')}</textarea></label>
    <div class="two"><label>Program<select name="program_key"><option value="">None</option>${S.programs.map(p => `<option value="${p.key}"${p.key === c.program_key ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <label>Quiz pass mark (%)<input type="number" min="1" max="100" name="pass_mark" value="${esc(c.pass_mark || 80)}"></label></div>
    <div class="two"><label>Training path in<select name="hub">${opts({ '': 'Neither hub', instructor: 'Instructor Hub', admin: 'Admin Hub' }, c.hub || '')}</select></label>
      <label>Level<select name="level">${opts({ '': '–', 1: 'Level 1', 2: 'Level 2', 3: 'Level 3', 4: 'Level 4', 5: 'Level 5' }, String(c.level || ''))}</select></label></div>
    <p class="muted small">A course in a hub’s training path can be taken by everyone at a school with that hub.</p>
    <label class="check"><input type="checkbox" name="certificate" ${c.certificate !== false ? 'checked' : ''}> Certificate when finished</label>
    <label class="check"><input type="checkbox" name="included_platinum" ${c.included_platinum ? 'checked' : ''}> Included with Platinum: everyone at an active Platinum school can take it</label>
    <label class="check"><input type="checkbox" name="published" ${c.published ? 'checked' : ''}> Published: people with access can take it</label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}
function moduleForm(m) {
  modal(m.id ? 'Rename module' : 'Add a module', `<form data-form="module" data-id="${m.id || ''}" data-course="${m.course_id}" class="stack">
    <label>Title<input name="title" required value="${esc(m.title)}"></label>
    <label>Position<input type="number" name="sort" value="${esc(m.sort ?? (Math.max(0, ...modulesOf(m.course_id).map(x => x.sort)) + 10))}"></label>
    <p class="muted small">Modules show in order of position, lowest first.</p>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button>
      ${m.id && !lessonsIn(m.id).length && !questionsIn(m.id).length ? `<button class="btn" type="button" data-act="module-del" data-id="${m.id}">Remove (it’s empty)</button>` : ''}</div></form>`);
}
function lessonForm(l) {
  const mods = modulesOf(l.course_id), used = l.id && S.lp.some(x => x.lesson_id === l.id);
  modal(l.id ? 'Edit lesson' : 'Add a lesson', `<form data-form="lesson" data-id="${l.id || ''}" data-course="${l.course_id}" class="stack">
    <label>Title<input name="title" required value="${esc(l.title)}"></label>
    <div class="two"><label>Module<select name="module_id">${mods.map(m => `<option value="${m.id}"${m.id === l.module_id ? ' selected' : ''}>${esc(m.title)}</option>`).join('')}</select></label>
      <label>Position<input type="number" name="sort" value="${esc(l.sort ?? (Math.max(0, ...lessonsIn(l.module_id).map(x => x.sort)) + 10))}"></label></div>
    <label>Video link (YouTube, Vimeo or Loom; optional)<input name="video_url" value="${esc(l.video_url || '')}" placeholder="https://"></label>
    <label>Lesson notes<textarea name="body" rows="8">${esc(l.body || '')}</textarea></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button>
      ${l.id && !used ? `<button class="btn" type="button" data-act="lesson-del" data-id="${l.id}">Remove</button>` : ''}</div>
    ${used ? '<p class="muted small">People have opened this lesson, so it can’t be removed (their progress would go with it).</p>' : ''}</form>`, true);
}
function quizForm(mid) {
  const m = S.modules.find(x => x.id === mid), qs = questionsIn(mid);
  const key = q => (S.keys.find(k => k.question_id === q.id) || {}).answer;
  const block = (q, i) => `<fieldset class="qedit"><legend>Question ${i + 1}</legend>
    <input type="hidden" name="id${i}" value="${esc(q.id || '')}">
    <label>Question<input name="q${i}" value="${esc(q.question || '')}"></label>
    <label>Options, one per line (2 to 6)<textarea name="o${i}" rows="4">${esc((q.options || []).join('\n'))}</textarea></label>
    <label class="inline">Right answer is option number <input type="number" min="1" max="6" name="a${i}" value="${key(q) != null ? key(q) + 1 : 1}"></label></fieldset>`;
  modal('Quiz: ' + m.title, `<form data-form="quiz" data-id="${mid}" class="stack">
    ${qs.map(block).join('')}${block({}, qs.length)}
    <p class="muted small">Fill in the last box to add a question. Clear a question’s text to remove it. Learners never see the right answers.</p>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}
function enrolForm(cid) {
  const pick = S.people.filter(p => p.active && !p.mam_role && !liveEnrol(enrolOf(p.id, cid))).sort(byName);
  modal('Give access to ' + S._c[cid].title, `<form data-form="enrol" data-id="${cid}" class="stack">
    <label>Person<select name="person_id" required><option value="">Pick someone</option>${pick.map(p => `<option value="${p.id}">${esc(p.name)}${schoolsOf(p.id).length ? ' (' + esc(schoolsOf(p.id).map(x => x.s.name).join(', ')) + ')' : ''}</option>`).join('')}</select></label>
    <label>Access ends (optional)<input type="date" name="ends"></label>
    <p class="muted small">They see the course next time they open Courses. Nothing is sent to them.</p>
    <div class="row"><button class="btn pri" type="submit">Give access</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}

// Learners: their courses
function vLearn() {
  const pub = S.courses.filter(c => c.published || isMam());
  const mine = pub.filter(c => accessOf(S.me.id, c.id)), rest = pub.filter(c => !accessOf(S.me.id, c.id));
  const req = cid => S.requests.filter(r => r.person_id === S.me.id && r.course_id === cid).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return head('Courses', isMam() ? 'What learners see. As MAM staff you can open every course, drafts included.' : 'Your courses from Martial Arts Mentors.') +
    `<div class="card stack"><h2>Your courses</h2><div class="list">${mine.map(c => { const pr = progressOf(S.me.id, c.id); return `<a class="item tap" href="#learn/${c.id}">
      <span class="grow"><span class="t">${esc(c.title)}</span><span class="s">${pr.cert ? 'Finished · certificate' : pr.started ? `${pr.done} of ${pr.total} lessons${pr.quizzes ? `, ${pr.passed} of ${pr.quizzes} quizzes` : ''}` : 'Not started'}</span></span>
      ${bar(pr.pct)}${c.published ? '' : pill('Draft', 'warn')}</a>`; }).join('') || '<div class="empty">None yet.</div>'}</div></div>
    ${rest.length ? `<div class="card stack gap-top"><h2>More from MAM</h2><div class="list">${rest.map(c => { const r = req(c.id); return `<div class="item"><span class="grow"><span class="t">${esc(c.title)}</span>${c.summary ? `<span class="s">${esc(c.summary)}</span>` : ''}</span>
      ${r && r.status === 'pending' ? pill('Asked ' + ago(r.created_at)) : `<button class="btn sm" data-act="req-new" data-id="${c.id}">${r && r.status === 'declined' ? 'Ask again' : 'Ask for access'}</button>`}</div>`; }).join('')}</div></div>` : ''}`;
}
function noAccess(cid) {
  return head('Courses', '', '', ['learn', 'Courses']) + `<div class="card"><p>You don’t have access to ${esc((S._c[cid] || {}).title || 'this course')} yet.</p><a class="btn" href="#learn">Back to courses</a></div>`;
}
function vLearnCourse(cid) {
  const c = S._c[cid]; if (!c || !accessOf(S.me.id, cid)) return noAccess(cid);
  const pr = progressOf(S.me.id, cid);
  return head(c.title, c.summary ? esc(c.summary) : '', isMam() ? `<a class="btn" href="#course/${cid}">Course settings</a>` : '', ['learn', 'Courses']) +
    `<div class="card stack"><div class="row between"><span>${bar(pr.pct)} <b>${pr.pct}%</b> · ${pr.done} of ${pr.total} lessons${pr.quizzes ? `, ${pr.passed} of ${pr.quizzes} quizzes passed` : ''}</span>
      ${pr.cert ? `<a class="btn pri" href="#cert/${pr.cert.id}">Your certificate</a>` : c.certificate && pr.complete ? `<button class="btn pri" data-act="cert-claim" data-id="${cid}">Get your certificate</button>` : ''}</div></div>
    ${modulesOf(cid).map((m, i) => { const qs = questionsIn(m.id), best = S.qr.filter(r => r.person_id === S.me.id && r.module_id === m.id).sort((a, b) => (b.passed - a.passed) || (b.score / b.total - a.score / a.total))[0];
      return `<div class="card stack gap-top"><h2>${i + 1}. ${esc(m.title)}</h2><div class="list">
        ${lessonsIn(m.id).map(l => `<a class="item tap" href="#lesson/${l.id}">${lessonDone(l.id) ? '<span class="tick" aria-label="Done">✓</span>' : '<span class="tick todo" aria-hidden="true"></span>'}<span class="grow"><span class="t">${esc(l.title)}</span>${l.video_url ? '<span class="s">Video</span>' : ''}</span></a>`).join('') || '<div class="empty">No lessons yet.</div>'}
        ${qs.length ? `<a class="item tap" href="#quiz/${m.id}">${best && best.passed ? '<span class="tick" aria-label="Passed">✓</span>' : '<span class="tick todo" aria-hidden="true"></span>'}<span class="grow"><span class="t">Quiz</span><span class="s">${qs.length} question${qs.length === 1 ? '' : 's'}${best ? ` · best ${best.score} of ${best.total}${best.passed ? ', passed' : ''}` : ''}</span></span></a>` : ''}</div></div>`; }).join('')}`;
}
function vLesson(lid) {
  const l = S.lessons.find(x => x.id === lid); if (!l || !accessOf(S.me.id, l.course_id)) return noAccess(l && l.course_id);
  const all = lessonsOf(l.course_id), i = all.findIndex(x => x.id === lid), prev = all[i - 1], next = all[i + 1];
  const m = S.modules.find(x => x.id === l.module_id), done = lessonDone(lid);
  const quizAfter = !next || next.module_id !== l.module_id ? (questionsIn(l.module_id).length ? m : null) : null;
  return head(l.title, `${esc(S._c[l.course_id].title)} · ${esc(m.title)}`, `<span class="muted small">Lesson ${i + 1} of ${all.length}</span>`, ['learn/' + l.course_id, S._c[l.course_id].title]) +
    `<div class="card stack">${videoEmbed(l.video_url, true)}${l.body ? `<div class="pre lessonbody">${esc(l.body)}</div>` : ''}
      <div class="row between"><span class="row">${prev ? `<a class="btn" href="#lesson/${prev.id}">← Back</a>` : ''}</span>
        <span class="row">${done ? `<span class="ok b">Done ✓</span><button class="link" data-act="lesson-undone" data-id="${lid}">Not done</button>` : ''}
          ${!done ? `<button class="btn pri" data-act="lesson-done" data-id="${lid}" data-next="${quizAfter ? 'quiz/' + quizAfter.id : next ? 'lesson/' + next.id : 'learn/' + l.course_id}">Done${quizAfter ? ', on to the quiz' : next ? ', next lesson' : ''}</button>`
            : quizAfter ? `<a class="btn pri" href="#quiz/${quizAfter.id}">On to the quiz</a>` : next ? `<a class="btn pri" href="#lesson/${next.id}">Next lesson →</a>` : `<a class="btn pri" href="#learn/${l.course_id}">Back to the course</a>`}</span></div></div>`;
}
function vQuiz(mid) {
  const m = S.modules.find(x => x.id === mid); if (!m || !accessOf(S.me.id, m.course_id)) return noAccess(m && m.course_id);
  const qs = questionsIn(mid), c = S._c[m.course_id], r = S.quizShown && S.quizShown.module_id === mid ? S.quizShown : null;
  const tries = S.qr.filter(x => x.person_id === S.me.id && x.module_id === mid).sort((a, b) => b.taken_at.localeCompare(a.taken_at));
  return head('Quiz: ' + m.title, `${esc(c.title)} · pass mark ${c.pass_mark}%`, '', ['learn/' + c.id, c.title]) +
    (r ? `<div class="card stack ${r.passed ? 'passed' : ''}"><h2>${r.passed ? 'Passed' : 'Not passed yet'}: ${r.score} of ${r.total}</h2>
        <p>${r.passed ? 'Nice work.' : `You need ${Math.ceil(r.total * c.pass_mark / 100)} right to pass. Have another look at the lessons and try again.`}</p>
        <div class="row">${r.passed ? `<a class="btn pri" href="#learn/${c.id}">Back to the course</a>` : `<button class="btn pri" data-act="quiz-again">Try again</button>`}</div></div>`
    : `<form data-form="take-quiz" data-id="${mid}" class="stack">${qs.map((q, i) => `<fieldset class="card q"><legend><b>${i + 1}.</b> ${esc(q.question)}</legend>
        ${q.options.map((o, j) => `<label class="check opt"><input type="radio" name="${q.id}" value="${j}" required> <span>${esc(o)}</span></label>`).join('')}</fieldset>`).join('')}
        <div class="row"><button class="btn pri" type="submit">Check my answers</button></div></form>`) +
    (tries.length ? `<p class="muted small gap-top">Tries: ${tries.map(t => `${t.score}/${t.total}${t.passed ? ' passed' : ''} (${esc(ago(t.taken_at))})`).join(', ')}</p>` : '');
}
function vCert(id) {
  const x = S.certs.find(c => c.id === id); if (!x) return head('Certificate not found', '', '', ['learn', 'Courses']);
  const p = S._p[x.person_id] || {}, c = S._c[x.course_id] || {};
  return `<div class="noprint">${head('Certificate', '', '<button class="btn pri" data-act="print">Print or save as PDF</button>', isMam() ? ['course/' + x.course_id, c.title] : ['learn/' + x.course_id, c.title])}</div>
    <div class="cert"><img src="img/mam-logo.png" alt="" class="cert-logo"><div class="cert-small">Martial Arts Mentors</div><div class="cert-small">This certifies that</div>
      <div class="cert-name">${esc(p.name)}</div><div class="cert-small">has completed</div><div class="cert-course">${esc(c.title)}</div>
      <div class="cert-small">on ${esc(fmtD(x.issued_at.slice(0, 10)))}</div><div class="cert-code">Certificate ${esc(x.code)}</div></div>`;
}
// A school's people and their courses (for the owner, and for MAM on the school page)
function trainingCard(sid) {
  const team = teamOf(sid);
  const rows = team.flatMap(x => S.courses.filter(c => accessOf(x.p.id, c.id) || progressOf(x.p.id, c.id).started).map(c => ({ p: x.p, c, pr: progressOf(x.p.id, c.id) })));
  return `<div class="card stack"><h2>Team training</h2>${rows.length ? `<div class="tablewrap"><table class="nums learners"><thead><tr><th>Person</th><th>Course</th><th>Progress</th><th>Last opened</th><th>Certificate</th></tr></thead><tbody>
    ${rows.map(({ p, c, pr }) => `<tr><td>${esc(p.name)}</td><td>${esc(c.title)}</td><td>${bar(pr.pct)} ${pr.pct}%</td><td>${pr.last ? esc(ago(pr.last)) : '–'}</td><td>${pr.cert ? `<a href="#cert/${pr.cert.id}">${esc(fmtShort(pr.cert.issued_at.slice(0, 10)))}</a>` : '–'}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="empty">Nobody at this school has a course yet.</div>'}</div>`;
}

// ---------- Sales Lab call practice ----------
const LEVELS = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const scoreCls = n => (n >= 80 ? 'ok' : n >= 60 ? 'platinum' : 'warn');
const leadsSchools = () => (isMam() ? [] : schoolsOf(S.me.id).filter(x => can(x.s.id, 'manage')).map(x => x.s));
const recordsSchools = () => (isMam() ? [] : schoolsOf(S.me.id).filter(x => can(x.s.id, 'records')).map(x => x.s));
const mySchoolIds = () => schoolsOf(S.me.id).map(x => x.s.id);
function practiceStats(list) {
  const scored = list.filter(c => c.status === 'scored');
  const avg = scored.length ? Math.round(scored.reduce((n, c) => n + c.score, 0) / scored.length) : null;
  return { n: scored.length, avg, best: scored.length ? Math.max(...scored.map(c => c.score)) : null, last: list.reduce((m, c) => (c.created_at > m ? c.created_at : m), '') };
}
function vPractice() {
  const mine = S.pcalls.filter(c => c.person_id === S.me.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const usable = S.scen.filter(sc => sc.published && (!sc.school_id || mySchoolIds().includes(sc.school_id) || isMam()));
  const pick = `<div class="card stack"><div class="row between"><h2>Practise a call</h2>
      <label class="inline">How hard? <select data-act="p-level">${opts(LEVELS, S.pLevel || 'normal')}</select></label></div>
    <p class="muted small">Claude plays the parent. Type, or tap the microphone to speak your side, like a real call. Finish to get your score against the checklist. Practice only: nothing goes to any family.</p>
    <div class="scgrid">${usable.map(sc => `<button class="sc" data-act="p-start" data-id="${sc.id}"><b>${esc(sc.title)}</b><small>${esc(sc.situation)}</small>${sc.school_id ? `<span class="pill">${esc((S._s[sc.school_id] || {}).name || 'Your school')}</span>` : ''}</button>`).join('') || '<div class="empty">No calls to practise yet.</div>'}</div></div>`;
  const hist = `<div class="card stack gap-top"><h2>Your practice</h2>${mine.length ? `<div class="list">${mine.slice(0, 12).map(c => `<a class="item tap" href="#pcall/${c.id}"><span class="grow"><span class="t">${esc(c.title)}</span><span class="s">${esc(ago(c.created_at))} · ${esc(LEVELS[c.level])}</span></span>${c.status === 'scored' ? pill(c.score + '/100', scoreCls(c.score)) : pill('Not finished')}</a>`).join('')}</div>` : '<div class="empty">No practice calls yet.</div>'}</div>`;
  // owners/admins: their team; MAM: every school
  let team = '';
  if (isMam()) {
    const rows = S.schools.filter(s => s.status !== 'ended').map(s => ({ s, st: practiceStats(S.pcalls.filter(c => c.school_id === s.id && daysBetween(c.created_at.slice(0, 10), today()) <= 30)) })).sort((a, b) => b.st.n - a.st.n || a.s.name.localeCompare(b.s.name));
    team = `<div class="card stack gap-top"><h2>Practice by school (last 30 days)</h2><div class="tablewrap"><table class="nums learners"><thead><tr><th>School</th><th>Calls scored</th><th>Average</th><th>Best</th><th>Last call</th></tr></thead><tbody>
      ${rows.map(({ s, st }) => `<tr><td><a href="#school/${s.id}">${esc(s.name)}</a></td><td>${st.n}</td><td>${st.avg ?? '–'}</td><td>${st.best ?? '–'}</td><td>${st.last ? esc(ago(st.last)) : '–'}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  const leads = leadsSchools();
  if (recordsSchools().length) team = recordsSchools().map(s => practiceTeam(s.id)).join('');
  const manage = isMam() ? practiceManage(null) : leads.map(s => practiceManage(s.id)).join('');
  return head('Practice', 'Sales Lab call practice with Claude as the parent.') + pick + hist + team + manage;
}
function practiceTeam(sid) {
  const rows = teamOf(sid).map(x => ({ p: x.p, st: practiceStats(S.pcalls.filter(c => c.person_id === x.p.id && c.school_id === sid)) }));
  return `<div class="card stack gap-top"><h2>${esc(S._s[sid].name)}: team practice</h2><div class="tablewrap"><table class="nums learners"><thead><tr><th>Person</th><th>Calls scored</th><th>Average</th><th>Best</th><th>Last call</th></tr></thead><tbody>
    ${rows.map(({ p, st }) => `<tr><td>${esc(p.name)}</td><td>${st.n}</td><td>${st.avg ?? '–'}</td><td>${st.best ?? '–'}</td><td>${st.last ? esc(ago(st.last)) : '–'}</td></tr>`).join('')}</tbody></table></div>
    ${S.pcalls.filter(c => c.school_id === sid && c.status === 'scored' && c.person_id !== S.me.id).slice(0, 8).map(c => `<a class="item tap" href="#pcall/${c.id}"><span class="grow"><span class="t">${esc((S._p[c.person_id] || {}).name)}: ${esc(c.title)}</span><span class="s">${esc(ago(c.created_at))} · ${esc(LEVELS[c.level])}</span></span>${pill(c.score + '/100', scoreCls(c.score))}</a>`).join('')}</div>`;
}
// The calls themselves. MAM admins write MAM's; a school's owner/admin writes its own and its wording for MAM's.
function practiceManage(sid) {
  const can = sid ? true : isMamAdmin();
  const own = S.scen.filter(sc => (sid ? sc.school_id === sid : !sc.school_id)).sort((a, b) => a.sort - b.sort);
  const mamCalls = sid ? S.scen.filter(sc => !sc.school_id && sc.published).sort((a, b) => a.sort - b.sort) : [];
  const word = id => (S.pword.find(w => w.school_id === sid && w.scenario_id === id) || {}).wording;
  return `<div class="card stack gap-top"><div class="row between"><h2>${sid ? esc(S._s[sid].name) + ': your own calls' : 'MAM’s calls (every school)'}</h2>${can ? `<button class="btn sm" data-act="scen-new" data-school="${sid || ''}">Add a call</button>` : ''}</div>
    <div class="list">${own.map(sc => `<div class="item"><span class="grow"><span class="t">${esc(sc.title)}</span><span class="s">${esc(sc.situation)} · ${sc.checklist.length} checklist items</span></span>
      ${sc.published ? pill('Published', 'ok') : pill('Draft', 'warn')}${can ? `<button class="link" data-act="scen-edit" data-id="${sc.id}">Edit</button>` : ''}</div>`).join('') || '<div class="empty">None yet.</div>'}</div>
    ${sid && mamCalls.length ? `<h3>Your wording for MAM’s calls</h3><p class="muted small">Add the lines your school uses (your Playbook). Your staff are scored against your wording as well as the checklist.</p>
      <div class="list">${mamCalls.map(sc => `<div class="item"><span class="grow"><span class="t">${esc(sc.title)}</span><span class="s">${word(sc.id) ? esc(word(sc.id).slice(0, 120)) : 'No wording of your own yet'}</span></span><button class="link" data-act="pword-edit" data-id="${sc.id}" data-school="${sid}">${word(sc.id) ? 'Edit' : 'Add'}</button></div>`).join('')}</div>` : ''}
    ${!sid ? '<p class="muted small">The starting calls were drafted by Claude for any school. Check each one’s wording before publishing it.</p>' : ''}</div>`;
}
function scenForm(sc) {
  modal(sc.id ? 'Edit call' : 'Add a call', `<form data-form="scen" data-id="${sc.id || ''}" data-school="${sc.school_id || ''}" class="stack">
    <label>Title<input name="title" required value="${esc(sc.title)}" placeholder="for example: A family wants to cancel"></label>
    <label>What the staff member is told<input name="situation" required value="${esc(sc.situation)}" placeholder="A parent rings to cancel."></label>
    <label>The parent: who they are and what they really want (only Claude sees this)<textarea name="parent" rows="4" maxlength="2000" required>${esc(sc.parent || '')}</textarea></label>
    <label>The parent’s first line<input name="opener" required value="${esc(sc.opener)}"></label>
    <label>Checklist, one per line<textarea name="checklist" rows="6" maxlength="2000">${esc((sc.checklist || []).join('\n'))}</textarea></label>
    <label class="check"><input type="checkbox" name="published" ${sc.published ? 'checked' : ''}> Published: staff can practise it</label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}
function vPracticeCall(id) {
  const c = S.pcalls.find(x => x.id === id); if (!c) return head('Practice call not found', '', '', ['practice', 'Practice']);
  const sc = S.scen.find(x => x.id === c.scenario_id) || {}, mine = c.person_id === S.me.id, open = c.status === 'open' && mine;
  const log = turns => `<div class="rp-log" id="rpLog">${turns.map(t => `<div class="rp-b ${t.r === 'staff' ? 'me' : 'them'}"><small>${t.r === 'staff' ? (mine ? 'You' : esc((S._p[c.person_id] || {}).name)) : 'Parent'}</small>${esc(t.t)}</div>`).join('')}${S.pBusy ? '<div class="rp-b them"><small>Parent</small>…</div>' : ''}</div>`;
  const sub = `${esc(sc.situation || '')}${mine ? '' : ' · ' + esc((S._p[c.person_id] || {}).name)} · ${esc(LEVELS[c.level])}`;
  if (c.status === 'scored') {
    const r = c.result || {};
    return head(c.title, sub, '<a class="btn" href="#practice">Practise another call</a>', ['practice', 'Practice']) +
      `<div class="grid two"><div class="card stack"><div class="bigscore ${scoreCls(c.score)}">${c.score}<small>/100</small></div><p>${esc(r.summary || '')}</p>
        <h3>Checklist</h3><ul class="ck">${(r.checks || []).map(k => `<li class="${k.done ? 'ok' : 'no'}"><b>${k.done ? '✓' : '✗'}</b> ${esc(k.item)}${k.note ? `<small>${esc(k.note)}</small>` : ''}</li>`).join('')}</ul>
        <h3>What went well</h3><ul>${(r.well || []).map(w => `<li>${esc(w)}</li>`).join('')}</ul><h3>What to change</h3><ul>${(r.change || []).map(w => `<li>${esc(w)}</li>`).join('')}</ul>
        ${r.line ? `<p class="note"><b>Try saying:</b> ${esc(r.line)}</p>` : ''}</div>
      <div class="card stack"><h2>The call</h2>${log(c.turns)}</div></div>`;
  }
  return head(c.title, sub, open ? `<label class="check"><input type="checkbox" data-act="p-voice" ${S.pVoice !== false ? 'checked' : ''}> Read the parent out loud</label>` : '', ['practice', 'Practice']) +
    `<div class="card stack">${log(c.turns)}
      ${open ? `<form data-form="p-say" data-id="${id}" class="rp-in"><textarea name="text" rows="2" placeholder="What you say…" ${S.pBusy ? 'disabled' : ''} aria-label="What you say"></textarea>
        ${SR ? `<button class="btn" type="button" data-act="p-mic" aria-label="Speak">Speak</button>` : ''}<button class="btn pri" type="submit" ${S.pBusy ? 'disabled' : ''}>Say it</button></form>
      <div class="row between"><span class="muted small">${c.turns.filter(t => t.r === 'staff').length} things said</span><button class="btn" data-act="p-end" data-id="${id}">Finish and score my call</button></div>`
      : '<p class="muted">This call wasn’t finished.</p>'}</div>`;
}
const sayAloud = t => { try { if (S.pVoice === false || !window.speechSynthesis) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-AU'; speechSynthesis.speak(u); } catch (e) { /* no voice */ } };
const hush = () => { try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* no voice */ } };

// ---------- People, Programs, Connections ----------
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
  const self = S.me && p.id === S.me.id, boss = !isSuper() && ['owner', 'admin'].includes(p.mam_role); // only a super admin changes MAM owners and admins, and sign-in emails
  modal(p.id ? p.name : 'Add a person', `<form data-form="person" data-id="${p.id || ''}" class="stack">
    <div class="two"><label>Name<input name="name" required value="${esc(p.name)}"></label><label>Email<input type="email" name="email" required value="${esc(p.email)}"${p.user_id || (p.id && !isSuper()) ? ' readonly' : ''}></label></div>
    <label>Mobile<input name="mobile" value="${esc(p.mobile)}"></label>
    <label>MAM role<select name="mam_role"${self || boss ? ' disabled' : ''}><option value="">Not MAM staff</option>${opts(isSuper() || self || boss ? MAMROLE : { coach: MAMROLE.coach }, p.mam_role || '')}</select></label>
    ${p.id && !self && !boss ? `<label class="check"><input type="checkbox" name="active"${p.active ? ' checked' : ''}> Can sign in</label>` : ''}
    ${p.id && !self && isSuper() ? `<label class="check"><input type="checkbox" name="super"${p.super ? ' checked' : ''}> Super admin: can open every school as its owner (MAM owners only)</label>` : ''}
    ${boss && !self ? '<p class="muted small">Only a super admin can change a MAM owner or admin’s role, or turn them off.</p>' : ''}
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
  const linked = S.schools.filter(s => s.ghl_contact_id).length;
  return head('Connections', 'The systems MAM Hub reads from.') +
    `<div class="card stack"><div class="row between"><h2>GoHighLevel (MAM’s account)</h2>${st && st.ok ? pill('Connected', 'ok') : pill('Not checked')}</div>
      <p class="muted small">Read only: MAM Hub reads MAM’s GHL contacts. It writes nothing to GHL and sends nothing.
      The key is never typed here: it is the Supabase secret <code>GHL_TOKEN</code> (Edge Functions, Secrets).</p>
      <form data-form="ghl" class="row"><label class="grow">Location ID<input name="location_id" value="${esc(g.location_id || '')}" ${isMamAdmin() ? '' : 'readonly'} placeholder="From GHL: Settings, Business Profile"></label>
        ${isMamAdmin() ? '<button class="btn" type="submit">Save</button>' : ''}</form>
      <div class="row"><button class="btn" data-act="ghl-check">Check connection</button><span>${status}</span></div>
      <div class="row"><button class="btn pri" data-act="ghl-pull" ${isMamAdmin() ? '' : 'disabled'}>Pull contacts</button>
        <span class="muted small">${S.ghlContacts.length.toLocaleString()} contacts copied${g.last_pull ? ', last pull ' + esc(ago(g.last_pull)) : ''}. ${linked} of ${S.schools.length} schools linked to a contact (link one on the school’s page).</span></div>
      <p class="muted small">Orders in GHL can give course access: see Billing below.</p></div>
    ${billingConnections()}
    ${zoomCard()}
    <div class="card stack gap-top"><h2>Claude (call summaries)</h2>
      <p class="muted small">“Suggest summary and actions” on a call sends that call’s notes, the school’s open actions and its last 8 weeks of numbers to Claude,
      and shows what it suggests. Nothing is saved until the coach ticks it. The key is the Supabase secret <code>ANTHROPIC_API_KEY</code>.</p></div>`;
}

// ---------- billing (Phase 8): what each client school pays MAM, from Stripe, GHL or typed in ----------
const BSTAT = { active: ['Paid', 'ok'], trialing: ['Trial', ''], past_due: ['Past due', 'warn'], unpaid: ['Unpaid', 'warn'], cancelled: ['Cancelled', ''], incomplete: ['Not finished', 'warn'] };
const PROV = { stripe: 'Stripe', ghl: 'GHL', manual: 'Typed in' };
const IVL = { week: 'a week', month: 'a month', year: 'a year', once: 'once' };
const subsOf = sid => (S.subs || []).filter(x => x.school_id === sid).sort((a, b) => (a.status === 'cancelled') - (b.status === 'cancelled') || String(b.updated_at).localeCompare(String(a.updated_at)));
const progName = k => ((S.programs || []).find(p => p.key === k) || {}).name || k || 'Not set';
const money = x => x.amount_cents == null ? '' : `$${(x.amount_cents / 100).toLocaleString(undefined, { minimumFractionDigits: x.amount_cents % 100 ? 2 : 0 })}${x.billing_interval ? ' ' + IVL[x.billing_interval] : ''}`;
// The billing state that matters most for a school: a problem first, then paid, then cancelled.
function billOf(sid) {
  const l = subsOf(sid); if (!l.length) return null;
  return l.find(x => ['past_due', 'unpaid', 'incomplete'].includes(x.status)) || l.find(x => ['active', 'trialing'].includes(x.status)) || l[0];
}
function billingCard(sid, mam) {
  const l = subsOf(sid), stripeCustomer = l.some(x => x.provider === 'stripe' && x.customer_ref), prices = (S.billProducts || []).filter(p => p.provider === 'stripe' && p.active);
  return `<div class="card stack"><div class="row between"><h2>Billing</h2>${mam && isMamAdmin() ? `<button class="btn sm" data-act="bill-new" data-id="${sid}">Add by hand</button>` : ''}</div>
    <div class="list">${l.map(x => { const [t, k] = BSTAT[x.status] || [x.status, '']; return `<div class="item"><span class="grow"><span class="t">${esc(progName(x.program_key))} ${x.amount_cents != null ? '· ' + esc(money(x)) : ''}</span>
      <span class="s">${esc(PROV[x.provider])}${x.current_period_end ? ` · ${x.cancel_at_period_end ? 'ends' : 'renews'} ${esc(fmtD(x.current_period_end))}` : ''}${x.note ? ' · ' + esc(x.note) : ''}</span></span>
      ${pill(t, k)}${mam && isMamAdmin() ? `<button class="link" data-act="bill-edit" data-id="${x.id}">Edit</button>` : ''}</div>`; }).join('') || '<div class="empty">Nothing recorded yet.</div>'}</div>
    <div class="row">${mam && isMamAdmin() && prices.length ? `<button class="btn sm" data-act="bill-link" data-id="${sid}">Make a payment link</button>` : ''}
      ${stripeCustomer ? `<button class="btn sm" data-act="bill-portal" data-id="${sid}">${mam ? 'Open their billing portal' : 'Manage billing'}</button>` : ''}</div>
    ${mam ? '<p class="muted small">Stripe and GHL rows update themselves from their webhooks; change those in Stripe or GHL. Typed-in rows are for clients who pay another way.</p>' : '<p class="muted small">Card details and invoices are on Stripe’s own pages.</p>'}</div>`;
}
function billForm(x) {
  const manual = !x.id || x.provider === 'manual';
  modal(x.id ? 'Edit billing' : 'Add billing by hand', `<form data-form="bill" data-id="${x.id || ''}" data-school="${x.school_id || ''}" class="stack">
    ${manual ? `<div class="grid two"><label>For<select name="program_key">${(S.programs || []).map(p => `<option value="${p.key}"${p.key === x.program_key ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <label>Status<select name="status">${opts(Object.fromEntries(Object.entries(BSTAT).map(([k, [t]]) => [k, t])), x.status || 'active')}</select></label></div>
      <div class="grid two"><label>Amount (dollars)<input name="amount" type="number" min="0" step="0.01" value="${x.amount_cents != null ? x.amount_cents / 100 : ''}"></label>
        <label>How often<select name="billing_interval">${opts(IVL, x.billing_interval || 'month')}</select></label></div>
      <label>Paid up to (optional)<input name="current_period_end" type="date" value="${esc((x.current_period_end || '').slice(0, 10))}"></label>`
    : `<p>${esc(progName(x.program_key))} from ${esc(PROV[x.provider])}: ${esc((BSTAT[x.status] || [x.status])[0])}. Change it in ${esc(PROV[x.provider])}.</p>`}
    <label>School<select name="school_id"><option value="">Not linked</option>${S.schools.map(s => `<option value="${s.id}"${s.id === x.school_id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
    <label>Note (optional)<input name="note" value="${esc(x.note || '')}"></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}
function billingConnections() {
  const st = S.billStatus, on = v => (v ? pill('Set', 'ok') : pill('Not set', 'warn'));
  const hook = st && st.hook_url ? st.hook_url : (window.MB_CONFIG && MB_CONFIG.supabaseUrl ? MB_CONFIG.supabaseUrl + '/functions/v1/mb-billing-hook' : '(the Supabase project address)/functions/v1/mb-billing-hook');
  const prods = (S.billProducts || []).slice().sort((a, b) => a.provider.localeCompare(b.provider) || a.label.localeCompare(b.label));
  const evs = (S.billEvents || []).slice(0, 15);
  return `<div class="card stack gap-top"><div class="row between"><h2>Billing: Stripe and GHL orders</h2><button class="btn sm" data-act="bill-status">Check</button></div>
      <p class="muted small">Money only moves on Stripe’s or GHL’s own pages. No card details come to MAM Hub. Keys are Supabase secrets, never typed here.</p>
      ${st ? `<dl class="facts"><div><dt>STRIPE_SECRET_KEY</dt><dd>${on(st.stripe)}</dd></div><div><dt>STRIPE_WEBHOOK_SECRET</dt><dd>${on(st.stripe_hook)}</dd></div><div><dt>GHL_WEBHOOK_SECRET</dt><dd>${on(st.ghl_hook)}</dd></div></dl>` : '<p class="muted small">Press Check to see which keys are set.</p>'}
      <details><summary>How to connect them</summary><ol class="small">
        <li>Stripe → Developers → Webhooks → Add endpoint: <code>${esc(hook)}?source=stripe</code>, with the events checkout.session.completed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted and invoice.payment_failed. Put its signing secret in the Supabase secret <code>STRIPE_WEBHOOK_SECRET</code>, and a restricted Stripe key in <code>STRIPE_SECRET_KEY</code>.</li>
        <li>GHL → Automation → a workflow on “Order submitted” → Webhook to <code>${esc(hook)}?source=ghl&amp;key=…</code>, where … is a long random password you also put in the Supabase secret <code>GHL_WEBHOOK_SECRET</code>. Add custom data <code>email</code> and <code>product</code> (the product name).</li>
        <li>Below, say what each Stripe price or GHL product is: which program it pays for, and which course a buyer gets.</li>
        <li>Selling in a GHL funnel or order form? GHL charges through MAM’s Stripe, so add the Stripe price id GHL made (in Stripe → Product catalogue). Stripe then unlocks the school’s products, renews them and locks them again if they cancel or stop paying. A buyer who isn’t in MAM Hub yet gets a new school with them as owner, matched by their email.</li></ol></details>
      <h3>Prices and products</h3>
      <div class="list">${prods.map(p => `<div class="item"><span class="grow"><span class="t">${esc(p.label)}</span><span class="s">${esc(PROV[p.provider])} · <code>${esc(p.ref)}</code>${p.program_key ? ' · pays for ' + esc(progName(p.program_key)) : ''}${p.course_id && S._c[p.course_id] ? ' · gives ' + esc(S._c[p.course_id].title) : ''}</span></span>
        ${p.active ? '' : pill('Off')}${isMamAdmin() ? `<button class="link" data-act="bprod-edit" data-id="${p.id}">Edit</button>` : ''}</div>`).join('') || '<div class="empty">None yet.</div>'}</div>
      ${isMamAdmin() ? '<div><button class="btn sm" data-act="bprod-new">Add a price or product</button></div>' : ''}
      <h3>Last webhooks</h3>
      <div class="list">${evs.map(e => `<div class="item"><span class="grow"><span class="t">${esc(PROV[e.provider])}: ${esc(e.summary || e.type)}</span><span class="s">${esc(fmtWhen(e.received_at))}${e.school_id && S._s[e.school_id] ? ' · ' + esc(S._s[e.school_id].name) : ''}${e.error ? ` · <span class="err">${esc(e.error)}</span>` : ''}</span></span>
        ${e.handled ? pill('Done', 'ok') : pill(e.error ? 'Needs a look' : 'Waiting', 'warn')}</div>`).join('') || '<div class="empty">None received yet.</div>'}</div></div>`;
}
function bprodForm(p) {
  modal(p.id ? 'Edit price or product' : 'Add a price or product', `<form data-form="bprod" data-id="${p.id || ''}" class="stack">
    <div class="grid two"><label>From<select name="provider">${opts({ stripe: 'Stripe price', ghl: 'GHL product' }, p.provider || 'stripe')}</select></label>
      <label>Stripe price id, or the GHL product name<input name="ref" required value="${esc(p.ref || '')}" placeholder="price_... or Instructor Academy"></label></div>
    <label>Name here<input name="label" required value="${esc(p.label || '')}" placeholder="Platinum, yearly"></label>
    <div class="grid two"><label>Pays for (program)<select name="program_key"><option value="">–</option>${(S.programs || []).map(x => `<option value="${x.key}"${x.key === p.program_key ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label>Gives the buyer this course<select name="course_id"><option value="">–</option>${S.courses.map(c => `<option value="${c.id}"${c.id === p.course_id ? ' selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label></div>
    <label>What it gives, as schools see it on their Plans page<input name="blurb" maxlength="300" value="${esc(p.blurb || '')}"></label>
    <div class="grid two"><label>Free trial (days, 0 for none)<input type="number" min="0" max="60" name="trial_days" value="${esc(p.trial_days ?? 0)}"></label>
      <label>Only for this school (a founding price)<select name="school_id"><option value="">Every school</option>${S.schools.map(x => `<option value="${x.id}"${x.id === p.school_id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
    <p class="muted small">Stripe prices with a program show on schools’ Plans page, so owners can start them themselves.</p>
    <label class="check"><input type="checkbox" name="active"${p.active !== false ? ' checked' : ''}> <span>In use</span></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}

// ---------- School OS (Phase 6): the school's own trials, absent follow-up, class roll and members ----------
// Only the school's own team sees family details (the database has no MAM policy on them). MAM sees the weekly numbers.
const OSST = { lead: 'New lead', booked: 'Trial booked', came: 'Came to the trial', active: 'Member', hold: 'On hold', ended: 'Cancelled', lost: 'Didn’t join' };
const OSPILL = { lead: '', booked: 'warn', came: 'warn', active: 'ok', hold: '', ended: 'gone', lost: 'gone' };
const OUTCOME = { talked: 'Talked to them', message: 'Left a message', no_answer: 'No answer', coming_back: 'Coming back', not_coming: 'Not coming back' };
const OSMOD = [['trials', 'Trials and close the sale', 'New leads, trial bookings, who came and who joined.'],
  ['absent', 'Absent follow-up', 'Members who haven’t trained for a while, and the calls your team made.'],
  ['roll', 'Class roll', 'Tick who trained today. Absent follow-up and the numbers for MAM use it.']];
const OSLATER = ['Holds and cancels with parent signing', 'Check-in kiosk', 'Progress and gradings', 'Messages and automations (from the template library, switched off until you approve the wording)', 'GHL and EFC Aquila connectors'];
const OSEV = { lead: 'New lead', booked: 'Trial booked', came: 'Came to the trial', active: 'Joined', back: 'Back from hold', hold: 'Went on hold', ended: 'Cancelled', lost: 'Didn’t join' };
const osSchools = () => (isMam() ? [] : schoolsOf(S.me.id).filter(x => x.s.connection === 'native' && x.s.status !== 'ended' && can(x.s.id, 'school_os')));
const osDefault = sid => ({ school_id: sid, brand_name: '', logo_url: '', colour: '#1f2937', programs: [], plans: [], start_style: 'rolling', modules: ['trials', 'absent', 'roll'], absent_days: 10 });
const osSet = sid => S.osSettings.find(x => x.school_id === sid) || osDefault(sid);
const osOn = (sid, m) => osSet(sid).modules.includes(m);
const osKids = sid => S.osStudents.filter(x => x.school_id === sid);
const osName = sid => osSet(sid).brand_name || (S._s[sid] || {}).name || '';
const osFollows = id => S.osFollow.filter(f => f.student_id === id);
const osRollFrom = sid => osSet(sid).roll_started || '';
const osHere = (id, day = today()) => S.osCheck.some(c => c.student_id === id && c.day === day);
const fmtWhen = ts => { if (!ts) return ''; const d = new Date(ts); return `${fmtShort(iso(d))} ${d.getHours() % 12 || 12}:${p2(d.getMinutes())}${d.getHours() < 12 ? 'am' : 'pm'}`; };
const localInput = ts => { if (!ts) return ''; const d = new Date(ts); return `${iso(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
// Who counts as absent: active members not on the roll for the school's number of days, once the roll has been used that long.
function osAbsent(sid) {
  const set = osSet(sid), from = osRollFrom(sid), cut = addDays(today(), -set.absent_days);
  if (!osOn(sid, 'roll') || !from || from > cut) return [];
  return osKids(sid).filter(k => k.status === 'active').map(k => {
    const seen = [k.last_seen, k.joined_on, from].filter(Boolean).reduce((m, x) => (x > m ? x : m), from);
    return { k, seen, away: daysBetween(seen, today()) };
  }).filter(x => x.seen < cut).map(x => {
    const f = osFollows(x.k.id).find(f => f.at.slice(0, 10) >= x.seen);
    return { ...x, f };
  }).sort((a, b) => (!!a.f - !!b.f) || b.away - a.away);
}

// MAM's view of a school on the School OS: its settings and modules, never its families.
function osMamCard(sid) {
  const set = osSet(sid), has = S.osSettings.some(x => x.school_id === sid);
  return `<div class="card stack gap-top"><h2>School OS</h2>
    ${has ? `<dl class="facts"><div><dt>Name families see</dt><dd>${esc(set.brand_name || (S._s[sid] || {}).name)}</dd></div><div><dt>Colour</dt><dd><span class="swatch" style="background:${esc(set.colour)}"></span>${esc(set.colour)}</dd></div>
      <div><dt>Modules on</dt><dd>${esc(OSMOD.filter(([k]) => set.modules.includes(k)).map(([, t]) => t).join(', ') || 'None')}</dd></div><div><dt>Programs</dt><dd>${esc(set.programs.join(', ') || '–')}</dd></div>
      <div><dt>Roll used since</dt><dd>${esc(fmtD(set.roll_started) || 'Not yet')}</dd></div></dl>` : '<p class="muted">On, but the school hasn’t saved its settings yet.</p>'}
    <h3>Templates installed</h3><div class="list">${installsOf(sid).map(i => { const [st, k] = tplStatus(i); return `<a class="item tap" href="#tpl/${i.id}"><span class="grow t">${esc(i.title)}</span>${pill(st, k)}</a>`; }).join('') || '<div class="empty">None yet.</div>'}</div>
    <p class="muted small">The school’s families (names, phone numbers, the roll, notes) are visible only to the school’s own team. MAM sees the settings above, its templates and the weekly numbers.</p></div>`;
}
function vOS(sid) {
  const mine = osSchools();
  if (!mine.length) return head('School OS') + '<div class="card"><p>Your school isn’t on the School OS yet. Ask your Martial Arts Mentors coach.</p></div>';
  const s = (mine.find(x => x.s.id === sid) || mine[0]).s, set = osSet(s.id), lead = can(s.id, 'manage');
  const tabs = [...OSMOD.filter(([k]) => osOn(s.id, k)).map(([k, t]) => [k, k === 'trials' ? 'Trials' : k === 'absent' ? 'Absent' : 'Roll']), ['members', 'Members'], ['numbers', 'Numbers'], ...(lead ? [['library', 'Templates'], ['settings', 'Settings']] : [])];
  if (!tabs.some(([k]) => k === S.osTab)) S.osTab = tabs[0][0];
  const absentN = osOn(s.id, 'absent') ? osAbsent(s.id).filter(x => !x.f).length : 0;
  const body = { trials: osTrials, absent: osAbsentTab, roll: osRoll, members: osMembers, numbers: osNumbers, library: osLibrary, settings: osSettingsTab }[S.osTab](s.id);
  return `<div class="osbrand" style="--school:${esc(set.colour)}">${set.logo_url ? `<img src="${esc(set.logo_url)}" alt="">` : `<span class="osmark">${esc(osName(s.id).slice(0, 1))}</span>`}
      <div class="grow"><h1>${esc(osName(s.id))}</h1><p class="muted small">School OS · only your team sees your families’ details</p></div>
      ${mine.length > 1 ? `<select data-act="os-school" aria-label="School">${mine.map(x => `<option value="${x.s.id}"${x.s.id === s.id ? ' selected' : ''}>${esc(x.s.name)}</option>`).join('')}</select>` : ''}</div>
    <div class="seg ostabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${S.osTab === k}" class="${S.osTab === k ? 'on' : ''}" data-act="os-tab" data-v="${k}">${t}${k === 'absent' && absentN ? ` <b class="count">${absentN}</b>` : ''}</button>`).join('')}</div>
    <div class="gap-top">${body}</div>`;
}
function osCard(k, extra = '') {
  const f = osFollows(k.id)[0], late = k.next_on && k.next_on < today();
  return `<button class="kcard" data-act="os-open" data-id="${k.id}"><span class="t">${esc(k.name)}${k.age ? `, ${k.age}` : ''}</span>
    <span class="s">${esc([k.parent_name, k.phone].filter(Boolean).join(' · '))}</span>${extra}
    ${k.next_step ? `<span class="s ${late ? 'late' : ''}">Next: ${esc(k.next_step)}${k.next_on ? ' · ' + esc(fmtShort(k.next_on)) : ''}</span>` : ''}
    ${f ? `<span class="s muted">${esc(OUTCOME[f.outcome])} ${esc(ago(f.at))}</span>` : ''}</button>`;
}
function osTrials(sid) {
  const kids = osKids(sid), col = (st, list, extra) => `<div class="kcol"><h3>${OSST[st]} <span class="muted">${list.length}</span></h3>${list.map(k => osCard(k, extra(k))).join('') || '<div class="empty small">None</div>'}</div>`;
  const by = st => kids.filter(k => k.status === st);
  const booked = by('booked').sort((a, b) => String(a.trial_at).localeCompare(String(b.trial_at)));
  const since = addDays(today(), -30), ev = S.osEvents.filter(e => e.school_id === sid && e.at.slice(0, 10) >= since);
  const came = ev.filter(e => e.kind === 'came').length, joined = ev.filter(e => e.kind === 'active').length;
  return `<div class="row between"><p class="muted">Tap a name to book, record the trial, or log a call.</p><button class="btn pri" data-act="os-new" data-id="${sid}" data-status="lead">Add a lead</button></div>
    <div class="board">${col('lead', by('lead').sort((a, b) => b.created_at.localeCompare(a.created_at)), k => `<span class="s muted">${esc(k.source || 'Enquired')} ${esc(ago(k.created_at))}</span>`)}
      ${col('booked', booked, k => `<span class="s ${k.trial_at && k.trial_at < new Date().toISOString() ? 'late' : ''}">Trial ${esc(fmtWhen(k.trial_at) || 'time not set')}</span>`)}
      ${col('came', by('came'), () => '')}</div>
    <p class="muted small gap-top">Last 30 days: ${came} came to a trial, ${joined} joined.</p>`;
}
function osAbsentTab(sid) {
  const set = osSet(sid), from = osRollFrom(sid), list = osAbsent(sid);
  if (!osOn(sid, 'roll')) return '<div class="card"><p>Absent follow-up uses the class roll. Switch the roll on in Settings.</p></div>';
  if (!from || from > addDays(today(), -set.absent_days)) return `<div class="card"><p>Absent follow-up starts once the roll has been used for ${set.absent_days} days${from ? ` (from ${esc(fmtD(addDays(from, set.absent_days)))})` : ''}. Until then, nobody can be counted as away.</p></div>`;
  return `<p class="muted">Members not on the roll for ${set.absent_days} days or more. A call logged since they were last here moves them down the list.</p>
    <div class="card"><div class="list">${list.map(({ k, seen, away, f }) => `<div class="item"><span class="grow"><button class="link t" data-act="os-open" data-id="${k.id}">${esc(k.name)}</button>
        <span class="s">${esc([k.program, k.parent_name, k.phone].filter(Boolean).join(' · '))}</span>
        <span class="s">${k.last_seen ? `Last trained ${esc(fmtShort(seen))} (${away} days)` : `Not on the roll since it started (${away} days)`}${f ? ` · ${esc(OUTCOME[f.outcome])} ${esc(ago(f.at))}` : ''}</span></span>
        ${f ? pill('Followed up') : ''}<button class="btn sm" data-act="os-follow" data-id="${k.id}" data-kind="absent">Log a call</button></div>`).join('') || '<div class="empty">Everyone’s been training. Nice.</div>'}</div></div>`;
}
function osRoll(sid) {
  const set = osSet(sid), q = (S.osQ || '').toLowerCase(), prog = S.osProg || '';
  const all = osKids(sid).filter(k => k.status === 'active' || osHere(k.id) || (['booked', 'came'].includes(k.status) && k.trial_at && iso(new Date(k.trial_at)) === today()));
  const list = all.filter(k => (!prog || k.program === prog) && (!q || k.name.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
  const here = all.filter(k => osHere(k.id)).length;
  return `<div class="row between"><h2>Today, ${esc(fmtD(today()))}</h2><span class="b">${here} here</span></div>
    <div class="row gap-top"><input type="search" placeholder="Find a name" value="${esc(S.osQ || '')}" data-act="os-q" aria-label="Find a name" class="grow">
      ${set.programs.length ? `<select data-act="os-prog" aria-label="Program"><option value="">Every program</option>${set.programs.map(p => `<option${p === prog ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>` : ''}</div>
    <div class="roll gap-top">${list.map(k => `<button class="rollbtn ${osHere(k.id) ? 'on' : ''}" data-act="os-here" data-id="${k.id}" aria-pressed="${osHere(k.id)}"><span class="t">${esc(k.name)}</span><span class="s">${['booked', 'came'].includes(k.status) ? 'Trial today' : esc(k.program || '')}</span></button>`).join('') || '<div class="empty">No members yet. Add them in Members.</div>'}</div>
    <p class="muted small gap-top">Tap a name to tick them in; tap again to take it back (today only). A trial who is ticked in moves to “Came to the trial”.</p>`;
}
function osMembers(sid) {
  const groups = { members: ['active', 'hold'], trials: ['lead', 'booked', 'came'], gone: ['ended', 'lost'], all: Object.keys(OSST) };
  const g = S.osGroup || 'members', q = (S.osQ || '').toLowerCase();
  const list = osKids(sid).filter(k => groups[g].includes(k.status) && (!q || [k.name, k.parent_name, k.phone, k.email].join(' ').toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="row between"><div class="seg">${Object.entries({ members: 'Members', trials: 'Leads and trials', gone: 'Cancelled and didn’t join', all: 'Everyone' }).map(([k, t]) => `<button class="${g === k ? 'on' : ''}" data-act="os-group" data-v="${k}">${t}</button>`).join('')}</div>
      <div class="row"><button class="btn" data-act="os-import" data-id="${sid}">Import members</button><button class="btn pri" data-act="os-new" data-id="${sid}" data-status="active">Add a member</button></div></div>
    <input type="search" class="gap-top" placeholder="Search name, parent, phone or email" value="${esc(S.osQ || '')}" data-act="os-q" aria-label="Search">
    <div class="card gap-top"><div class="tablewrap"><table><thead><tr><th>Name</th><th>Program</th><th>Status</th><th>Joined</th><th>Last trained</th><th>Parent</th></tr></thead>
      <tbody>${list.map(k => `<tr class="tap" data-act="os-open" data-id="${k.id}"><td><b>${esc(k.name)}</b>${k.age ? ` <span class="muted">${k.age}</span>` : ''}</td><td>${esc(k.program || '–')}</td><td>${pill(OSST[k.status], OSPILL[k.status])}</td>
        <td>${esc(fmtShort(k.joined_on) || '–')}</td><td>${esc(k.last_seen ? fmtShort(k.last_seen) : '–')}</td><td>${esc([k.parent_name, k.phone].filter(Boolean).join(' · ') || '–')}</td></tr>`).join('') || `<tr><td colspan="6" class="empty">Nobody here yet.</td></tr>`}</tbody></table></div></div>
    <p class="muted small">${list.length} shown. Nobody is deleted: members are cancelled and leads are marked “didn’t join”, so the history stays.</p>`;
}
function osNumbers(sid) {
  return `<div class="card stack"><h2>What Martial Arts Mentors sees</h2>
    <p>Each week’s numbers are worked out from the School OS as your team uses it, and your coach sees them. MAM doesn’t see any names, phone numbers, notes or the roll.</p>
    ${can(sid, 'numbers') || isMam() ? numbersTable(sid) : '<div class="empty">Your owner can give you “Weekly numbers and coaching” to see these.</div>'}
    <p class="muted small">This week’s row updates whenever something changes. Joined, trials and cancels count what happened that week; active students and absent 2+ weeks are as of the last change that week. Absent 2+ weeks starts once the roll has been used for 2 weeks.</p>
    <div><button class="btn sm" data-act="os-numbers" data-id="${sid}">Work this week out again now</button></div></div>`;
}
function osSettingsTab(sid) {
  const s = osSet(sid), lines = a => esc((a || []).join('\n'));
  return `<form data-form="os-settings" data-id="${sid}" class="card stack">
    <h2>Your school, as families see it</h2>
    <div class="grid two"><label>School name for families<input name="brand_name" value="${esc(s.brand_name)}" placeholder="${esc((S._s[sid] || {}).name)}"></label>
      <label>Main colour<input type="color" name="colour" value="${esc(s.colour)}"></label></div>
    <label>Logo (a link starting with https://)<input name="logo_url" type="url" value="${esc(s.logo_url || '')}" placeholder="https://"></label>
    <p class="muted small">Families only ever see your school’s name and colours, never Martial Arts Mentors.</p>
    <div class="grid two"><label>Programs (one a line)<textarea name="programs" rows="4" placeholder="Little Dragons 3-5&#10;Kids 6-12&#10;Teens and Adults">${lines(s.programs)}</textarea></label>
      <label>Plans and prices (one a line)<textarea name="plans" rows="4" placeholder="Twice a week, $45 a week">${lines(s.plans)}</textarea></label></div>
    <div class="grid two"><label>How students start<select name="start_style">${opts({ rolling: 'Any time (rolling start)', terms: 'At the start of a term' }, s.start_style)}</select></label>
      <label>Count a member as absent after (days)<input type="number" name="absent_days" min="5" max="60" value="${s.absent_days}"></label></div>
    <h2>Modules</h2>
    ${OSMOD.map(([k, t, d]) => `<label class="check"><input type="checkbox" name="m_${k}"${s.modules.includes(k) ? ' checked' : ''}> <span><b>${t}</b><br><span class="muted small">${d}</span></span></label>`).join('')}
    <details><summary class="muted small">Coming later</summary><ul class="muted small">${OSLATER.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>
    <div><button class="btn pri" type="submit">Save settings</button></div></form>`;
}
// A student's page (in a modal): details, what to do next, the calls made, and what happened.
function osOpen(id) {
  const k = S.osStudents.find(x => x.id === id); if (!k) return;
  const moves = { lead: [['booked', 'Book a trial'], ['lost', 'Didn’t join']], booked: [['came', 'Came to the trial'], ['booked', 'Change the trial time'], ['lost', 'Didn’t join']],
    came: [['active', 'Joined'], ['lost', 'Didn’t join']], active: [['hold', 'Put on hold'], ['ended', 'Cancel membership']], hold: [['active', 'Back from hold'], ['ended', 'Cancel membership']],
    ended: [['active', 'Re-joined']], lost: [['lead', 'Back to a lead']] }[k.status] || [];
  const hist = [...osFollows(k.id).map(f => ({ at: f.at, t: `${OUTCOME[f.outcome]}${f.note ? ': ' + f.note : ''}`, who: f.by })),
    ...S.osEvents.filter(e => e.student_id === k.id).map(e => ({ at: e.at, t: OSEV[e.kind], who: e.by }))].sort((a, b) => b.at.localeCompare(a.at));
  modal(k.name, `<div class="stack"><div class="row">${pill(OSST[k.status], OSPILL[k.status])}${k.trial_at && ['booked', 'came'].includes(k.status) ? `<span class="muted small">Trial ${esc(fmtWhen(k.trial_at))}</span>` : ''}
      ${k.joined_on ? `<span class="muted small">Joined ${esc(fmtD(k.joined_on))}</span>` : ''}${k.last_seen ? `<span class="muted small">Last trained ${esc(fmtD(k.last_seen))}</span>` : ''}</div>
    ${k.reason ? `<p class="note">${esc(k.reason)}</p>` : ''}
    <div class="row wrap">${moves.map(([to, t]) => `<button class="btn sm${to === 'active' || to === 'came' || (to === 'booked' && k.status === 'lead') ? ' pri' : ''}" data-act="os-move" data-id="${k.id}" data-to="${to}">${t}</button>`).join('')}
      <button class="btn sm" data-act="os-follow" data-id="${k.id}" data-kind="${['lead', 'booked', 'came'].includes(k.status) ? 'trial' : k.status === 'active' ? 'absent' : 'other'}">Log a call</button></div>
    ${osStudentForm(k)}
    <h3>What’s happened</h3><div class="list">${hist.map(h => `<div class="item"><span class="grow"><span class="t">${esc(h.t)}</span><span class="s">${esc(fmtWhen(h.at))}${h.who && S._p[h.who] ? ' · ' + esc(S._p[h.who].name) : ''}</span></span></div>`).join('') || '<div class="empty">Nothing yet.</div>'}</div></div>`, true);
}
function osStudentForm(k) {
  const set = osSet(k.school_id), pick = (name, list, v) => list.length ? `<select name="${name}"><option value="">–</option>${[...new Set([...list, ...(v ? [v] : [])])].map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>` : `<input name="${name}" value="${esc(v || '')}">`;
  return `<form data-form="os-student" data-id="${k.id || ''}" data-school="${k.school_id}" data-status="${k.status}" class="stack">
    <div class="grid two"><label>Student’s name<input name="name" required value="${esc(k.name || '')}"></label><label>Age<input name="age" type="number" min="1" max="99" value="${esc(k.age ?? '')}"></label></div>
    <div class="grid two"><label>Parent’s name<input name="parent_name" value="${esc(k.parent_name || '')}"></label><label>Phone<input name="phone" type="tel" value="${esc(k.phone || '')}"></label></div>
    <div class="grid two"><label>Email<input name="email" type="email" value="${esc(k.email || '')}"></label><label>Program${pick('program', set.programs, k.program)}</label></div>
    <div class="grid two"><label>Plan${pick('plan', set.plans, k.plan)}</label><label>Where they came from<input name="source" value="${esc(k.source || '')}" placeholder="Website, Facebook, a friend"></label></div>
    ${!k.id && k.status === 'active' ? `<label>Joined on<input type="date" name="joined_on" value="${today()}"></label>` : ''}
    <div class="grid two"><label>Next step<input name="next_step" value="${esc(k.next_step || '')}" placeholder="Call back Thursday"></label><label>By<input type="date" name="next_on" value="${esc(k.next_on || '')}"></label></div>
    <label>Notes<textarea name="notes" rows="2">${esc(k.notes || '')}</textarea></label>
    <div class="row"><button class="btn pri" type="submit">${k.id ? 'Save' : 'Add'}</button><button class="btn" type="button" data-act="close">${k.id ? 'Close' : 'Cancel'}</button></div></form>`;
}
function osMoveForm(k, to) {
  const set = osSet(k.school_id);
  const extra = to === 'booked' ? `<label>Trial day and time<input type="datetime-local" name="trial_at" required value="${esc(localInput(k.trial_at))}"></label>`
    : to === 'active' ? `${set.programs.length ? `<label>Program<select name="program">${set.programs.map(p => `<option${p === k.program ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></label>` : ''}
        ${set.plans.length ? `<label>Plan<select name="plan">${set.plans.map(p => `<option${p === k.plan ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></label>` : ''}`
    : ['hold', 'ended', 'lost'].includes(to) ? `<label>Why? (for your team)<input name="reason" required placeholder="${to === 'hold' ? 'Injury, back in March' : to === 'ended' ? 'Moving away' : 'Chose football'}"></label>` : '';
  const title = { booked: 'Book the trial', came: 'Came to the trial', active: k.status === 'hold' ? 'Back from hold' : 'Joined', hold: 'Put on hold', ended: 'Cancel the membership', lost: 'Didn’t join', lead: 'Back to a lead' }[to];
  modal(`${title}: ${k.name}`, `<form data-form="os-move" data-id="${k.id}" data-to="${to}" class="stack">${extra || `<p>${esc(k.name)}: ${esc(OSST[k.status])} → ${esc(OSST[to])}.</p>`}
    ${to === 'ended' ? '<p class="muted small">Nothing is sent to the family from here. Their history stays.</p>' : ''}
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="os-open" data-id="${k.id}">Back</button></div></form>`);
}
function osFollowForm(k, kind) {
  modal('Log a call: ' + k.name, `<form data-form="os-follow" data-id="${k.id}" data-kind="${kind}" class="stack">
    <p class="muted small">${esc([k.parent_name, k.phone].filter(Boolean).join(' · ') || 'No phone number saved.')}</p>
    <label>How did it go?<select name="outcome">${opts(OUTCOME, 'talked')}</select></label>
    <label>Note (optional)<input name="note" placeholder="Coming back Tuesday"></label>
    <label>Next step (optional)<input name="next_step" value="${esc(k.next_step || '')}"></label><label>By<input type="date" name="next_on" value="${esc(k.next_on || '')}"></label>
    <p class="muted small">A record for your team. Nothing is sent from here.</p>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}
// Members from a spreadsheet: a header row, then one student a line. Commas or tabs.
const OSCOLS = { name: ['name', 'student', 'student name', 'full name'], age: ['age'], parent_name: ['parent', 'parent name', 'guardian', 'contact'], phone: ['phone', 'mobile', 'phone number'],
  email: ['email', 'email address'], program: ['program', 'class', 'programme'], plan: ['plan', 'membership'], joined_on: ['joined', 'start date', 'joined on', 'start'], last_seen: ['last seen', 'last attended', 'last class', 'last trained'], status: ['status'] };
function csvRows(text) {
  const sep = text.split('\n')[0].includes('\t') ? '\t' : ',', rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
const anyDate = v => { v = String(v || '').trim(); let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${p2(+m[2])}-${p2(+m[3])}`;
  m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${p2(+m[2])}-${p2(+m[1])}`; return null; };
function osParse(sid, text) {
  const rows = csvRows(text); if (rows.length < 2) return { list: [], miss: [] };
  const hd = rows[0].map(h => h.trim().toLowerCase()), at = f => hd.findIndex(h => OSCOLS[f].includes(h));
  const idx = Object.fromEntries(Object.keys(OSCOLS).map(f => [f, at(f)]));
  if (idx.name < 0) return { list: [], miss: ['name'] };
  const st = v => { v = String(v || '').toLowerCase(); return /hold|pause|suspend/.test(v) ? 'hold' : /cancel|ended|inactive|former/.test(v) ? 'ended' : 'active'; };
  const list = rows.slice(1).map(r => { const g = f => (idx[f] >= 0 ? String(r[idx[f]] || '').trim() : '');
    return { school_id: sid, name: g('name'), age: Number(g('age')) || null, parent_name: g('parent_name') || null, phone: g('phone') || null, email: g('email').toLowerCase() || null,
      program: g('program') || null, plan: g('plan') || null, joined_on: anyDate(g('joined_on')), last_seen: anyDate(g('last_seen')), status: st(g('status')), imported: true, source: 'Import' }; })
    .filter(x => x.name);
  return { list, miss: [], used: Object.keys(OSCOLS).filter(f => idx[f] >= 0) };
}
function osImportForm(sid) {
  modal('Import members', `<form data-form="os-import" data-id="${sid}" class="stack">
    <p>Paste from a spreadsheet or your current system’s export: a header row, then one student a line. Columns it knows:
      name, age, parent, phone, email, program, plan, joined, last seen, status (active, hold or cancelled).</p>
    <textarea name="csv" rows="10" placeholder="Name,Age,Parent,Phone,Program,Joined&#10;Leo Smith,6,Sarah Smith,0400 000 000,Little Dragons,3/2/2025" data-act="os-csv" data-id="${sid}"></textarea>
    <p class="muted small" id="osPreview">Nothing pasted yet.</p>
    <p class="muted small">Imported members aren’t counted as new joins this week. Check for doubles afterwards: anyone already here is added again.</p>
    <div class="row"><button class="btn pri" type="submit">Import</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}


// ---------- template library (Phase 7): MAM's message flows and event kits; a school installs, edits and approves its copy ----------
const MERGE = { parent_first_name: 'Sarah', student_first_name: 'Leo', school_name: '', trial_time: 'Thursday 4:30pm', event_date: '', booking_link: 'https://…', staff_name: '' };
const TKIND = { flow: 'Message flow', event: 'Event kit' };
const CHAN = { sms: 'Text', email: 'Email' };
const hasEmoji = t => /[\u2600-\u27BF\uFE0F]|[\uD83C-\uD83E][\uDC00-\uDFFF]/.test(t || '');
const fill = (t, sid) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => {
  if (k === 'school_name') return sid ? osName(sid) : 'Your school';
  if (k === 'staff_name') return (S.me.name || '').split(' ')[0];
  if (k === 'event_date') { const i = S.tplCur; return i && i.event_date ? fmtD(i.event_date) : '(the event date)'; }
  return MERGE[k] ?? m;
});
const smsParts = t => { const n = (t || '').length; return n <= 160 ? 1 : Math.ceil(n / 153); };
const installsOf = sid => S.installs.filter(i => i.school_id === sid && !i.archived);
const tplStatus = i => i.switched_on ? ['On (sends once sending is connected)', 'ok'] : i.approved_at ? ['Approved, switched off', ''] : ['Wording not approved yet', 'warn'];
const NOSEND = '<p class="nudge">Nothing is sent from MAM Hub yet. Sending through your school’s own GHL is the next step; until then this is where you get the wording right and approved.</p>';

function vTemplates() {
  const list = S.templates.slice().sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
  const used = id => S.installs.filter(i => i.template_id === id && !i.archived);
  const block = k => `<div class="card stack"><div class="row between"><h2>${k === 'flow' ? 'Message flows' : 'Event kits'}</h2></div><div class="list">${list.filter(t => t.kind === k).map(t => `<div class="item">
      <span class="grow"><span class="t">${esc(t.title)}</span><span class="s">${esc(t.summary)}${t.bm_week ? ` · Business Mastery week ${t.bm_week}` : ''} · ${t.steps.length} message${t.steps.length === 1 ? '' : 's'}${k === 'event' ? ` · ${t.tasks.length} run-sheet tasks` : ''} · version ${t.version}</span>
      <span class="s">${used(t.id).length ? `Installed by ${used(t.id).length} school${used(t.id).length === 1 ? '' : 's'}: ${esc(used(t.id).map(i => (S._s[i.school_id] || {}).name).join(', '))}` : 'Not installed yet'}</span></span>
      ${t.published ? pill('Published', 'ok') : pill('Draft')}${isMamAdmin() ? `<button class="link" data-act="tpl-edit" data-id="${t.id}">Edit</button>` : ''}</div>`).join('') || '<div class="empty">None yet.</div>'}</div></div>`;
  return head('Templates', 'Message flows and event kits for client schools on the School OS. A school installs its own copy, switched off, and approves the wording.',
    isMamAdmin() ? '<button class="btn" data-act="tpl-new" data-kind="event">Add an event kit</button><button class="btn pri" data-act="tpl-new" data-kind="flow">Add a message flow</button>' : '') +
    `<div class="grid two">${block('flow')}${block('event')}</div>
    <p class="muted small">Messages use merge fields: {parent_first_name}, {student_first_name}, {school_name}, {trial_time}, {event_date}, {booking_link}, {staff_name}. No emoji.
    Changing a published template makes a new version; schools that installed it see that there’s a newer version, and their own copy isn’t changed.
    Still to come: sending (through each school’s GHL), booking pages and rosters for events, the AI receptionist template, and the Employment Pack Builder.</p>`;
}
// The template editor keeps a draft so steps can be added and removed before saving.
function tplForm() {
  const d = S.tplDraft, ev = d.kind === 'event';
  modal((d.id ? 'Edit ' : 'Add ') + (ev ? 'an event kit' : 'a message flow'), `<form data-form="tpl" class="stack">
    <label>Title<input name="title" required value="${esc(d.title || '')}"></label>
    <label>What it’s for (one line)<input name="summary" value="${esc(d.summary || '')}"></label>
    <div class="grid two"><label>${ev ? 'When to run it' : 'When it starts'}<input name="trigger" value="${esc(d.trigger || '')}"></label>
      <label>Business Mastery week (optional)<input name="bm_week" type="number" min="1" value="${esc(d.bm_week || '')}"></label></div>
    ${ev ? `<label>What it is, price guide, staff and numbers<textarea name="details" rows="3">${esc(d.details || '')}</textarea></label>
      <label>Run sheet: one task a line as “days before: task”<textarea name="tasks" rows="5">${esc((d.tasks || []).map(x => `${x.days_before}: ${x.task}`).join('\n'))}</textarea></label>` : ''}
    <h3>Messages</h3>
    ${(d.steps || []).map((s, i) => `<fieldset class="step"><legend>Message ${i + 1}</legend>
      <div class="grid two"><label>When<input name="s${i}_when" value="${esc(s.when || '')}" placeholder="2 days later"></label><label>Channel<select name="s${i}_channel">${opts(CHAN, s.channel || 'sms')}</select></label></div>
      <label>Email subject (emails only)<input name="s${i}_subject" value="${esc(s.subject || '')}"></label>
      <label>Wording<textarea name="s${i}_body" rows="4">${esc(s.body || '')}</textarea></label>
      <input type="hidden" name="s${i}_days" value="${esc(s.days ?? 0)}">
      <button class="link" type="button" data-act="tpl-step-del" data-i="${i}">Remove this message</button></fieldset>`).join('')}
    <div><button class="btn sm" type="button" data-act="tpl-step-add">Add a message</button></div>
    <label class="check"><input type="checkbox" name="published"${d.published ? ' checked' : ''}> <span>Published: schools on the School OS can install it</span></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}
// Read what's typed in the template form back into the draft (before adding or removing a step, and on save).
function tplRead(f) {
  const d = S.tplDraft, v = formData(f);
  Object.assign(d, { title: v.title, summary: v.summary || '', trigger: v.trigger || '', bm_week: v.bm_week ? Number(v.bm_week) : null, published: !!v.published });
  if (d.kind === 'event') {
    d.details = v.details || '';
    d.tasks = (v.tasks || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(-?\d+)\s*:\s*(.+)$/); return m ? { days_before: Number(m[1]), task: m[2].trim() } : { days_before: 0, task: x }; });
  }
  d.steps = (d.steps || []).map((s, i) => ({ when: v[`s${i}_when`] || '', days: Number(v[`s${i}_days`]) || 0, channel: v[`s${i}_channel`] || 'sms', subject: v[`s${i}_subject`] || '', body: v[`s${i}_body`] || '' }));
  return d;
}

// The school's side: in the School OS, owners and admins see MAM's library and their installed copies.
function osLibrary(sid) {
  const mine = installsOf(sid), pub = S.templates.filter(t => t.published).sort((a, b) => a.sort - b.sort);
  const row = i => { const t = S.templates.find(x => x.id === i.template_id), [st, k] = tplStatus(i);
    return `<a class="item tap" href="#tpl/${i.id}"><span class="grow"><span class="t">${esc(i.title)}</span><span class="s">${esc(TKIND[i.kind])}${i.event_date ? ' · ' + esc(fmtD(i.event_date)) : ''}${t && t.version > i.template_version ? ' · MAM has a newer version' : ''}</span></span>${pill(st, k)}</a>`; };
  const card = t => `<div class="item"><span class="grow"><span class="t">${esc(t.title)}</span><span class="s">${esc(t.summary)}${t.bm_week ? ` · Business Mastery week ${t.bm_week}` : ''}</span></span>
    ${mine.some(i => i.template_id === t.id) ? '<span class="muted small">Installed</span> ' : ''}<button class="btn sm" data-act="tpl-install" data-id="${t.id}" data-school="${sid}">Install</button></div>`;
  return `${NOSEND}<div class="grid two">
    <div class="card stack"><h2>Your copies</h2><div class="list">${mine.map(row).join('') || '<div class="empty">Nothing installed yet.</div>'}</div></div>
    <div class="card stack"><h2>From Martial Arts Mentors</h2><h3>Message flows</h3><div class="list">${pub.filter(t => t.kind === 'flow').map(card).join('') || '<div class="empty">None yet.</div>'}</div>
      <h3>Event kits</h3><div class="list">${pub.filter(t => t.kind === 'event').map(card).join('') || '<div class="empty">None yet.</div>'}</div>
      <p class="muted small">Every copy installs switched off. You can change the wording; it only switches on once you approve it.</p></div></div>`;
}
function vInstall(id) {
  const i = S.installs.find(x => x.id === id);
  if (!i) return head('Not found', '', '', ['os', 'School OS']);
  S.tplCur = i;
  const sid = i.school_id, lead = isMam() ? false : can(sid, 'manage'), t = S.templates.find(x => x.id === i.template_id), [st, k] = tplStatus(i);
  const ev = i.kind === 'event', tasks = (i.tasks || []).slice().sort((a, b) => b.days_before - a.days_before);
  const back = isMam() ? ['school/' + sid, (S._s[sid] || {}).name] : ['os/' + sid, 'School OS'];
  return head(i.title, `${esc(TKIND[i.kind])} for ${esc(osName(sid))} · ${pill(st, k)}`, '', back) +
    (isMam() ? '' : NOSEND) +
    (t && t.version > i.template_version ? `<p class="note">Martial Arts Mentors has updated this template since you installed it (version ${i.template_version} → ${t.version}). Your copy hasn’t changed. Install it again to get the new version.</p>` : '') +
    (ev ? `<div class="grid two"><div class="card stack"><h2>The event</h2>${t && t.details ? `<p class="pre">${esc(t.details)}</p>` : ''}
        ${lead ? `<form data-form="tpl-date" data-id="${i.id}" class="row"><label class="grow">Date<input type="date" name="event_date" value="${esc(i.event_date || '')}"></label><button class="btn" type="submit">Save date</button></form>` : `<p>${esc(fmtD(i.event_date) || 'No date yet')}</p>`}</div>
      <div class="card stack"><h2>Run sheet</h2><div class="list">${tasks.map(x => { const j = i.tasks.indexOf(x), due = i.event_date ? addDays(i.event_date, -x.days_before) : null;
          return `<label class="item check"><input type="checkbox" data-act="tpl-task" data-id="${i.id}" data-i="${j}"${x.done ? ' checked' : ''}${lead ? '' : ' disabled'}> <span class="grow"><span class="t">${esc(x.task)}</span>
            <span class="s ${due && !x.done && due < today() ? 'late' : ''}">${due ? 'By ' + esc(fmtD(due)) : x.days_before ? x.days_before + ' days before' : 'On the day'}</span></span></label>`; }).join('') || '<div class="empty">No tasks.</div>'}</div></div></div>` : '') +
    `<form data-form="tpl-words" data-id="${i.id}" class="card stack gap-top"><div class="row between"><h2>The wording</h2>${t ? `<span class="muted small">${esc(t.trigger)}</span>` : ''}</div>
      ${i.steps.map((s, j) => `<fieldset class="step"><legend>${esc(s.when || 'Message ' + (j + 1))} · ${esc(CHAN[s.channel] || s.channel)}</legend>
        ${s.channel === 'email' ? `<label>Subject<input name="s${j}_subject" value="${esc(s.subject || '')}"${lead ? '' : ' readonly'}></label>` : ''}
        <label>Wording<textarea name="s${j}_body" rows="4" data-act="tpl-body" data-j="${j}" data-school="${sid}" data-ch="${s.channel}"${lead ? '' : ' readonly'}>${esc(s.body)}</textarea></label>
        <div class="preview"><span class="muted small">How it reads${s.channel === 'sms' ? ` · <span id="cnt${j}">${s.body.length} characters, ${smsParts(fill(s.body, sid))} text${smsParts(fill(s.body, sid)) === 1 ? '' : 's'}</span>` : ''}</span>
          <p class="pre" id="pv${j}">${esc(fill(s.body, sid))}</p></div></fieldset>`).join('')}
      ${lead ? `<div class="row"><button class="btn" type="submit">Save wording</button><span class="muted small">Saving changed wording takes the approval away and switches it off.</span></div>` : ''}</form>
    ${lead ? `<div class="card stack gap-top"><h2>Approve and switch on</h2>
      ${i.approved_at ? `<p>Approved by ${esc((S._p[i.approved_by] || {}).name || 'your team')} on ${esc(fmtD(i.approved_at))}.</p>` : '<p>Read every message as a parent would. When it sounds like your school, approve it.</p>'}
      <div class="row">${i.approved_at ? '' : `<button class="btn pri" data-act="tpl-approve" data-id="${i.id}">Approve this wording</button>`}
        ${i.approved_at ? `<button class="btn${i.switched_on ? '' : ' pri'}" data-act="tpl-switch" data-id="${i.id}" data-on="${i.switched_on ? '' : '1'}">${i.switched_on ? 'Switch off' : 'Switch on'}</button>` : ''}
        <button class="btn" data-act="tpl-archive" data-id="${i.id}">Remove from my list</button></div>
      <p class="muted small">Switched on means it will send once sending is connected. Nothing sends today.</p></div>` : ''}`;
}

// ---------- the school's own view ----------
function vMySchool() {
  const mine = schoolsOf(S.me.id);
  if (!mine.length) return head('My school') + '<div class="card"><p>You’re not linked to a school yet. Your Martial Arts Mentors coach will add you.</p></div>';
  const seeTeam = mine.find(x => can(x.s.id, 'records'));
  return head(mine.length > 1 ? 'My schools' : 'My school', 'Your coaching calls, what you agreed to do, and your weekly numbers.', seeTeam ? `<a class="btn" href="#team/${seeTeam.s.id}">What everyone’s doing</a>` : '') +
    mine.map(({ s, role }) => {
      const c = S._p[s.coach_id], acts = actionsOf(s.id).filter(a => a.side === 'school'), mamActs = actionsOf(s.id).filter(a => a.side === 'mam');
      const calls = callsOf(s.id).filter(x => x.status === 'done').slice(0, 3), canNums = can(s.id, 'numbers');
      const k = kpisOf(s.id), lastWk = monday(addDays(today(), -7)), haveLast = k.some(x => x.week_start === lastWk), native = s.connection === 'native';
      return `<div class="schoolblock"><div class="row between"><h2 class="big">${esc(s.name)}</h2>${pill(SROLE[role])}</div>
        <dl class="facts"><div><dt>Plan</dt><dd>${esc(PLAN[s.plan])}</dd></div><div><dt>Your coach</dt><dd>${esc(c ? c.name : 'Not set yet')}</dd></div>
          <div><dt>Business Mastery</dt><dd>${s.bm_week ? 'Week ' + s.bm_week : '–'}</dd></div><div><dt>With MAM since</dt><dd>${esc(fmtD(s.started) || '–')}</dd></div></dl>
        <div class="gap-top">${bmCard(s.id, { title: 'This week in Business Mastery' })}</div>
        ${native ? `<div class="nudge row between"><span>Your trials, roll and members are in the School OS. Your weekly numbers fill themselves in from it.</span><a class="btn pri" href="#os/${s.id}">Open the School OS</a></div>` : ''}
        ${canNums && !haveLast && !native ? `<div class="nudge row between"><span>Last week’s numbers aren’t in yet (week of ${esc(fmtShort(lastWk))}). About 2 minutes.</span><button class="btn pri" data-act="kpi-new" data-id="${s.id}">Add last week’s numbers</button></div>` : ''}
        <div class="grid two">
          <div class="card stack"><h2>Your actions</h2><div class="list">${acts.map(a => actionRow(a)).join('') || '<div class="empty">Nothing open. Nice.</div>'}</div>
            ${mamActs.length ? `<h3>MAM is doing</h3><div class="list">${mamActs.map(a => actionRow(a, { tick: false })).join('')}</div>` : ''}</div>
          ${canNums ? `<div class="card stack"><h2>From your calls</h2>${calls.map(x => `<div class="callsum"><div class="b">${esc(fmtD(x.call_date))}</div><p class="pre">${esc(x.summary || (x.recap && x.recap.one_sentence) || 'No summary written.')}</p>${canSeeRecap(x) ? `<a class="btn sm" href="#recap/${x.id}">Open the full recap</a>` : ''}</div>`).join('') || '<div class="empty">No calls yet.</div>'}</div>` : ''}
        </div>
        ${canNums ? `<div class="card stack gap-top"><div class="row between"><h2>Weekly numbers</h2>${native ? '<span class="muted small">From the School OS</span>' : canNums ? `<button class="btn sm" data-act="kpi-new" data-id="${s.id}">Add a week</button>` : ''}</div>${numbersTable(s.id)}</div>` : ''}
        ${canNums ? `<div class="gap-top">${trainingCard(s.id)}</div><div class="gap-top">${stripeCard(s.id)}</div>` : ''}
        ${canNums && subsOf(s.id).length ? `<div class="gap-top">${billingCard(s.id, false)}</div>` : ''}
        <div class="card stack gap-top"><h2>Team</h2><div class="list">${teamOf(s.id).map(x => `<div class="item"><span class="grow t">${esc(x.p.name)}</span>${pill(SROLE[x.role])}</div>`).join('')}</div></div>
      </div>`;
    }).join('');
}

// ---------- MAM Hub version 1: the hub map, setup wizard, Instructor Hub, Admin Hub, plans (Mark's brief, Dec 2026) ----------
// Staff details only: nothing here holds student or family data. Every school's content is its own copy, changed by its owner.
const TIER = { included: 'Included with Business Mastery', core: 'Core upgrade', addon: 'Add-on: ready to switch on', dfy: 'Done-for-you upgrade', live: 'Live training, run by MAM' };
const BUILT = { birthday_party: sid => '#party/' + sid, holiday_camp: sid => '#camp/' + sid, private_lessons: sid => '#lessons/' + sid, grading: sid => '#grading/' + sid, kids_curriculum: sid => '#kc/' + sid, curriculum_builder: sid => '#ihub/' + sid, member_app: sid => (hasSys(sid, 'admin_hub') ? '#ahub/' + sid + '/members' : ''), hub: sid => '#school', instructor_hub: sid => '#ihub/' + sid, admin_hub: sid => '#ahub/' + sid, sales_lab: () => '#practice', instructor_academy: () => '#learn', mentoring: () => '#school' };
const IMET = [['classes', 'Classes taught'], ['trial_classes', 'Trial classes taught'], ['trial_joins', 'Trial students who joined'], ['retention_calls', 'Absent students called'], ['parent_chats', 'Parent conversations'], ['training_mins', 'Minutes of training done']];
const AMET = [['leads', 'New leads'], ['booked', 'Trials booked'], ['showed', 'Trials that came'], ['joined', 'Joined'], ['holds_saved', 'Holds and cancels saved'], ['calls', 'Follow-up calls made']];
const RATES = [['booked', 'leads', 'Leads booked'], ['showed', 'booked', 'Trials that came'], ['joined', 'showed', 'Trials who joined']];
const BENCH = 80; // MAM's 80/80/80, shown as the industry benchmark
const CHANNEL = { phone: 'Phone', sms: 'SMS', email: 'Email' };
const KIND = { lesson: 'lesson plans', script: 'scripts', check: 'checklist' };
const BELTS = ['White', 'Yellow', 'Orange', 'Green', 'Blue', 'Purple', 'Brown', 'Red', 'Black'];
const HELP = {
  hub: 'Your MAM Hub. The middle is what you get with Business Mastery. Lit modules are switched on for your school; open them from here. The rest are upgrades: tap one to see what it does.',
  setup: 'A short list of jobs to get your school ready, about 20 minutes all up. Each one ticks itself off once it’s done, wherever you did it. Do them in any order, skip any for later, and change anything afterwards.',
  ihub: 'Lesson plans with a monthly theme, your curriculum for every program and belt, the training path with each instructor’s onboarding, sign-offs, class audits and checks, safety and incident reports, and each instructor’s weekly scorecard. The owner sets the lists and wording in Settings.',
  ahub: 'The front desk end to end: what needs doing today, enquiries with a fact-find and trial booking from your timetable, follow-up calls, digital enrolment the family signs on their phone, holds and cancellations with saves and signing, and a card for every family. Plus your scripts, training and scorecard. The owner sets the timetable, memberships, terms, rules and wording in Settings.',
  plans: 'Start a free trial or change your plan. Payment happens on Stripe’s own page, and you can cancel from Manage billing at any time.'
};
const helpBtn = k => `<button class="btn sm" data-act="help" data-k="${k}" aria-label="How this page works">?</button>`;

async function loadHub() {
  const mine = new Set(S.sp.filter(x => x.person_id === S.me.id).map(x => x.school_id)), own = r => isMam() || mine.has(r.school_id);
  const [sys, ss, rq, ps, setup, items, ticks, kpis, targets, prods] = await Promise.all([DB.all('hub_systems'), DB.all('school_systems'), DB.all('system_requests'),
    DB.all('program_systems'), DB.all('school_setup'), DB.all('hub_items'), DB.all('hub_ticks', { gte: { day: addDays(today(), -2) } }),
    DB.all('hub_kpis', { gte: { week_start: addDays(monday(), -7 * 12) } }), DB.all('hub_targets'), isMam() ? Promise.resolve([]) : DB.all('billing_products')]);
  S.hubSys = sys.filter(h => h.active || isMam()).sort((a, b) => a.sort - b.sort); S.schoolSys = ss.filter(own); S.sysReq = rq.filter(own); S.progSys = ps;
  S.setup = setup.filter(own); S.ticks = ticks.filter(own); S.targets = targets.filter(own);
  const lead = sid => isMam() || can(sid, 'records');
  S.hkpis = kpis.filter(k => own(k) && (lead(k.school_id) || k.person_id === S.me.id || k.person_id === null));
  S.items = items.filter(i => (i.school_id ? own(i) : isMam() || i.published));
  S.plans = isMam() ? [] : prods.filter(p => p.active && p.provider === 'stripe' && p.program_key && (!p.school_id || mine.has(p.school_id)));
  S.sysNow = {};
  if (isMam() || DB.demo) S.schools.forEach(s => { S.sysNow[s.id] = sysCalc(s.id); });
  else await Promise.all([...mine].map(async sid => { S.sysNow[sid] = Object.fromEntries((await DB.rpc('school_systems_now', { p_school: sid }) || []).map(r => [r.system_key, { has: r.has, why: r.why }])); }));
  if (!isMam()) S.items = S.items.filter(i => !i.school_id || hasSys(i.school_id, i.kind === 'lesson' ? 'instructor_hub' : 'admin_hub'));
}
// What has_system() in the database works out (0010 and 0011), for MAM's screens and the demo.
function sysCalc(sid) {
  const s = S._s[sid]; if (!s) return {};
  const live = b => b.school_id === sid && ['active', 'trialing', 'past_due'].includes(b.status);
  return Object.fromEntries(S.hubSys.filter(h => h.active).map(h => {
    const row = S.schoolSys.find(x => x.school_id === sid && x.system_key === h.key);
    const paid = (S.subsAll || S.subs || []).some(b => live(b) && (b.program_key === h.program_key || S.progSys.some(p => p.system_key === h.key && p.program_key === b.program_key)));
    const why = row ? (row.switched_on ? 'switched on by MAM' : 'switched off by MAM') : h.tier === 'included' ? 'included' : h.in_platinum && s.plan === 'platinum' ? 'part of Platinum' : paid ? 'paid for' : null;
    return [h.key, { has: s.status !== 'ended' && (row ? row.switched_on : !!why), why }];
  }));
}
const hasSys = (sid, key) => !!(((S.sysNow || {})[sid] || {})[key] || {}).has;
const setupOf = sid => (S.setup || []).find(x => x.school_id === sid);
const brandOf = sid => ((setupOf(sid) || {}).brand_name) || (S._s[sid] || {}).name || '';
const itemsOf = (sid, kind) => (S.items || []).filter(i => i.school_id === sid && i.kind === kind && !i.archived).sort((a, b) => a.section.localeCompare(b.section) || a.sort - b.sort || a.title.localeCompare(b.title));
const templatesOf = kind => (S.items || []).filter(i => !i.school_id && i.kind === kind && !i.archived).sort((a, b) => a.section.localeCompare(b.section) || a.sort - b.sort);
const newTemplates = (sid, kind) => templatesOf(kind).filter(t => t.published && !(S.items || []).some(i => i.school_id === sid && i.source_id === t.id));
const leads = sid => can(sid, 'manage');
const hubCourses = hub => S.courses.filter(c => c.hub === hub && (c.published || isMam())).sort((a, b) => (a.level || 0) - (b.level || 0) || a.sort - b.sort);
const groupBy = (list, f) => list.reduce((m, x) => { (m[f(x)] = m[f(x)] || []).push(x); return m; }, {});
// Schools this person can open a hub at (owners/admins: both hubs; instructors: the Instructor Hub; front desk: the Admin Hub).
const hubSchools = key => (isMam() ? [] : schoolsOf(S.me.id).filter(x => x.s.status !== 'ended' && hasSys(x.s.id, key) && can(x.s.id, key)).map(x => x.s));
const pickSchool = (list, sid) => list.find(s => s.id === sid) || list[0];
const schoolSwitch = (list, sid, view) => list.length > 1 ? `<div class="seg">${list.map(s => `<a class="${s.id === sid ? 'on' : ''}" href="#${view}/${s.id}">${esc(brandOf(s.id))}</a>`).join('')}</div>` : '';

// ---------- the hub map: the brain in the middle, every module around it ----------
// Positions (centre of each tile) on a 1100 x 880 board, clockwise from the top. Slot 7 (bottom) is the school's own CRM.
const RING14 = [[550, 62], [800, 128], [962, 238], [1002, 376], [1002, 512], [962, 650], [790, 770], [550, 818], [310, 770], [138, 650], [98, 512], [98, 376], [138, 238], [300, 128]];
const ringXY = n => n === 14 ? RING14 : Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return [550 + 452 * Math.cos(a), 440 + 378 * Math.sin(a)]; });
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M12 7v10M7 12h10"/></svg>';
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M7 12.5l3.2 3.2L17 9"/></svg>';
const LIVE_KICK = { mentoring: 'For the owner' };
function vHub(arg) {
  const list = schoolsOf(S.me.id).map(x => x.s).filter(s => s.status !== 'ended');
  if (!list.length) return head('My Hub') + '<div class="card"><p>You’re not linked to a school yet. Your school’s owner adds you from their hub.</p></div>';
  const s = pickSchool(list, arg), sid = s.id, owner = leads(sid);
  const tile = (h, extra = '') => {
    const on = hasSys(sid, h.key), link = on && BUILT[h.key] ? BUILT[h.key](sid) : '';
    const asked = S.sysReq.some(r => r.school_id === sid && r.system_key === h.key && r.status === 'open');
    const fresh = on && QUICK[h.key] && !quickDone(sid, h.key) && owner;
    const state = fresh ? 'New: set up in 2 minutes' : on ? (link ? 'Open' : 'Switched on: MAM is setting it up') : asked ? 'You asked about this' : sysPrice(h) || '';
    const kick = h.tier === 'core' ? 'Core upgrade' : h.tier === 'addon' ? 'Ready to switch on' : h.tier === 'live' ? (LIVE_KICK[h.key] || 'For your team') : '';
    const inner = `<i class="hico">${on ? TICK : PLUS}</i><span class="htxt">${kick && !(on && h.tier === 'addon') ? `<small>${esc(kick)}</small>` : ''}<b>${esc(h.name)}</b><span>${esc(h.blurb)}</span>${state ? `<em>${esc(state)}</em>` : ''}</span>`;
    const cls = `hnode ${on ? 'on' : 'off'}${fresh ? ' new' : ''} ${h.tier}`, title = `${h.name}: ${state || TIER[h.tier]}`;
    const href = fresh ? `#quick/${sid}/${h.key}` : link;
    return href ? `<a class="${cls}" href="${href}" ${extra} title="${esc(title)}">${inner}</a>`
      : `<button class="${cls}" data-act="sys-info" data-school="${sid}" data-k="${h.key}" ${extra} title="${esc(title)}">${inner}</button>`;
  };
  const by = t => S.hubSys.filter(h => h.active && h.tier === t);
  const brain = S.hubSys.find(h => h.key === 'hub'), core = by('core');
  const mods = S.hubSys.filter(h => h.active && h.key !== 'hub' && ['addon', 'dfy', 'included'].includes(h.tier)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  // The ring, clockwise from the top: the first module at the top, the core upgrades either side of it,
  // the rest of the modules down both sides (in catalogue order), and the school's own CRM at the bottom.
  const half = Math.ceil(core.length / 2), rest = mods.slice(1), mid = Math.ceil(rest.length / 2);
  const ring = [...mods.slice(0, 1), ...core.slice(half), ...rest.slice(0, mid), 'crm', ...rest.slice(mid), ...core.slice(0, half).reverse()];
  const xy = ringXY(ring.length), pos = i => `style="--x:${(xy[i][0] / 11).toFixed(2)}%;--y:${(xy[i][1] / 8.8).toFixed(2)}%"`;
  const lines = ring.map((h, i) => `<line x1="550" y1="440" x2="${xy[i][0]}" y2="${xy[i][1]}" class="${h === 'crm' ? 'crm' : hasSys(sid, h.key) ? 'on' : ''}"/>`).join('');
  const nodes = ring.map((h, i) => h === 'crm'
    ? `<div class="hnode hcrm" ${pos(i)}><span class="htxt"><b>Your CRM</b><span>Plugs in. Not built or run by MAM.</span></span></div>`
    : tile(h, pos(i))).join('');
  const right = `${schoolSwitch(list, sid, 'hub')}${owner ? `<a class="btn" href="#plans/${sid}">Plans and billing</a>` : ''}${helpBtn('hub')}`;
  return `<div class="hhero"><div><p class="hkick">Business Mastery · The MAM Hub</p><h1>One brain. <span class="hl">Every system your school runs.</span></h1>
      <p class="hsub">Business Mastery gives you the brain to build it yourself. Want it done for you? Plug in our systems.</p>
      <div class="row gap-top"><span class="pill">${esc(brandOf(sid))}</span>${right}</div></div>
      <img class="hlogo" src="img/mam-logo.png" alt="Martial Arts Mentors"></div>` +
    numsNudge(sid) + (can(sid, 'numbers') ? stageCard(sid, true) : '') + nextCard(sid, 'hub') + (owner ? guideNudge(sid) : '') + quickBanner(sid) +
    `<section class="hframe"><p class="hframe-l">Systems + people = your complete business</p>
      <div class="hwrap"><div class="hring">
        <svg class="hlines" viewBox="0 0 1100 880" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
        <a class="brain" href="#school" style="--x:50%;--y:50%"><img src="img/brain.svg" alt=""><b>MAM Hub</b><em>Included with<br>Business Mastery</em><span>${esc(brain ? brain.blurb : '')}</span></a>
        ${nodes}
      </div></div>
      <div class="hpeople"><div class="row between"><h3>The people side · <span>Live training upgrades by MAM</span></h3><p class="muted small">Systems run the school. Trained people run the systems.</p></div>
        <div class="hlive">${by('live').map(h => tile(h)).join('')}</div></div>
    </section>
    <div class="hlegend"><span><i class="hico dfy">${PLUS}</i>Done-for-you upgrade or add-on</span><span><i class="hico core">${PLUS}</i>Core upgrade</span><span><i class="hico on">${TICK}</i>In your school</span><span><i class="ring"></i>Included with Business Mastery</span><span><i class="dash"></i>Outside MAM</span></div>
    ${owner ? `<div class="gap-top">${trainedCard(sid)}</div>` : ''}`;
}
function sysInfo(sid, key) {
  const h = S.hubSys.find(x => x.key === key), on = hasSys(sid, key), asked = S.sysReq.find(r => r.school_id === sid && r.system_key === key && r.status === 'open');
  const plan = S.plans.find(p => p.program_key === h.program_key || S.progSys.some(x => x.system_key === key && x.program_key === p.program_key));
  modal(h.name, `<div class="stack"><p>${esc(h.blurb)}</p><p class="muted small">${esc(TIER[h.tier])}${on ? ' · switched on for your school' : ''}</p>${!on && sysPrice(h) ? `<p><b>${esc(sysPrice(h))}</b>${Number(h.price_setup) ? '<br><span class="muted small">The setup fee covers MAM building it with your school’s details.</span>' : ''}</p>` : ''}
    ${on ? '<p>It’s switched on for your school. MAM is still building this module; it will show here as soon as it’s ready.</p>'
      : asked ? '<p>You’ve asked MAM about this. They’ll be in touch.</p>'
      : leads(sid) ? `<div class="row">${plan ? `<a class="btn pri" href="#plans/${sid}">See plans</a>` : ''}<button class="btn${plan ? '' : ' pri'}" data-act="sys-ask" data-school="${sid}" data-k="${key}">Ask MAM about this</button></div>`
      : '<p class="muted">Ask your school’s owner about adding this.</p>'}</div>`);
}

// ---------- owner view: who is trained across both hubs ----------
function trainedCard(sid) {
  const cs = [...hubCourses('instructor'), ...hubCourses('admin')].filter(c => hasSys(sid, c.hub + '_hub') && c.published);
  const team = teamOf(sid);
  if (!cs.length) return `<div class="card stack"><h2>Who’s trained</h2><div class="empty">The training paths show here once MAM publishes them.</div></div>`;
  const cell = (p, c) => { const pr = progressOf(p.id, c.id); return `<td>${pr.cert ? '<b class="ok">Done</b>' : pr.started ? `${bar(pr.pct)} ${pr.pct}%` : '<span class="muted">Not started</span>'}</td>`; };
  return `<div class="card stack"><h2>Who’s trained</h2><div class="tablewrap"><table class="nums learners"><thead><tr><th>Person</th><th>Role</th>${cs.map(c => `<th>${esc(c.title)}${c.level ? ` <small>L${c.level}</small>` : ''}</th>`).join('')}</tr></thead>
    <tbody>${team.map(x => `<tr><td>${esc(x.p.name)}</td><td>${esc(SROLE[x.role])}</td>${cs.map(c => cell(x.p, c)).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}

// ---------- getting started: one page, a short list of jobs, each done in place ----------
// Done is worked out from the school's real data, so a job ticks itself off wherever it was done (here or in Settings).
const SWATCH = ['#d4f53c', '#e11d48', '#f97316', '#eab308', '#16a34a', '#0ea5e9', '#2563eb', '#7c3aed', '#111827'];
function guideTasks(sid) {
  const st = setupOf(sid) || {}, c = cfgOf(sid), progs = st.programs || [], admin = hasSys(sid, 'admin_hub');
  const live = subsOf(sid).some(b => ['active', 'trialing', 'past_due'].includes(b.status)), mods = Object.keys(QUICK).filter(k => hasSys(sid, k));
  return [
    { k: 'school', t: 'Your school', why: 'Name, logo, colour, web address and contact details. Families see these on everything.', mins: 3, done: !!(st.brand_name && st.slug && (c.contact_phone || c.contact_email)) },
    { k: 'programs', t: 'Programs and belts', why: 'What you teach, who it’s for, and the belt order.', mins: 4, done: progs.length > 0 && progs.every(p => (p.belts || []).length) },
    admin && { k: 'timetable', t: 'Timetable', why: 'Your classes, so trial bookings and recommendations offer real times.', mins: 3, done: (c.classes || []).length > 0 },
    admin && { k: 'prices', t: 'Memberships and prices', why: 'What families pick when they join.', mins: 2, done: (c.memberships || []).length > 0 },
    admin && { k: 'terms', t: 'Your terms', why: 'What families read and sign when they join. MAM’s starter terms are ready to change.', mins: 3, done: !!latestTerms(sid) },
    admin && { k: 'payments', t: 'Payments', why: 'Card payments through your own Stripe, and where families set up their membership payments.', mins: 5, done: !!c.billing_link },
    { k: 'team', t: 'Your team', why: 'Add your instructors and front desk, then send each an invite.', mins: 3, done: teamOf(sid).length > 1 },
    mods.length && { k: 'hubs', t: 'Switch on your hubs', why: 'MAM’s lesson plans, scripts, checklists and targets, ready in one tap.', mins: 1, done: mods.every(k => quickDone(sid, k)) },
    S.plans.length && { k: 'plan', t: 'Your plan', why: 'Choose or check your MAM plan.', mins: 1, done: live },
  ].filter(Boolean);
}
// The next step still to do after this one, passing over this one and any left for later; none left: all close.
const guideNext = (sid, after) => { const T = guideTasks(sid), i = T.findIndex(x => x.k === after), skip = S.guideLater || new Set(), ok = x => !x.done && x.k !== after && !skip.has(x.k);
  return (T.slice(i + 1).find(ok) || T.find(ok) || {}).k || null; };
function guideNudge(sid) {
  const st = setupOf(sid); if (st && st.done_at) return '';
  const T = guideTasks(sid), n = T.filter(x => x.done).length;
  return `<a class="gnudge" href="#setup/${sid}"><span class="grow"><b>Get your school ready</b><span>${n} of ${T.length} done · about ${T.filter(x => !x.done).reduce((a, x) => a + x.mins, 0)} minutes left</span>${bar(Math.round(n / T.length * 100))}</span><span class="btn pri">${n ? 'Carry on' : 'Start'}</span></a>`;
}
const STARTER_TERMS = (c, name) => `These are the terms of your membership with ${name}. Please read them before you sign.

1. Your membership
Your membership starts on the date on your enrolment and continues each week until you cancel.

2. Payments
Fees are paid by regular payment through ${c.billing_name || 'our billing provider'}. If a payment doesn’t go through, we’ll contact you to sort it out.

3. Cancelling
To cancel, give us ${c.notice_days || 30} days’ notice. Payments continue during the notice period, and you’re welcome to keep training until it ends.

4. Holds
If you’re sick or injured, you can pause your membership for up to ${c.hold_max_weeks || 8} weeks. We may ask for a medical certificate. Other holds need our approval.

5. Uniform and equipment
Your uniform and any equipment are yours to keep. If you leave within ${c.uniform_months || 6} months of joining, any uniform balance still owing is due.

6. Health and safety
Martial arts is a physical activity and there is a risk of injury. Tell us about any medical condition, allergy or injury before training, and follow your instructor’s directions.

7. Behaviour
Treat everyone at the school with respect. We may end a membership for serious or repeated poor behaviour.

8. Photos and video
We only use photos or video of you or your child for our school if you’ve said yes on your enrolment.

9. Your details
We keep your details to run your membership. We never sell them.

10. Changes
We’ll give you at least 30 days’ notice of any change to fees or these terms.`;
function vSetup(sid) {
  const s = S._s[sid];
  if (!s || !leads(sid)) return head('Get your school ready', '', '', ['hub', 'My Hub']) + '<div class="card"><p>Only the school’s owner can set it up.</p></div>';
  const T = guideTasks(sid), n = T.filter(x => x.done).length, st = setupOf(sid) || {};
  if (S.guideOpen !== null && !T.some(x => x.k === S.guideOpen)) S.guideOpen = (T.find(x => !x.done) || {}).k || null; // null: the owner closed them all
  const left = T.filter(x => !x.done).reduce((a, x) => a + x.mins, 0);
  const top = n === T.length
    ? `<div class="card gready"><h2>You’re ready</h2><p>Everything’s set up. Change any of it later in setup or the Admin Hub’s Settings.</p>
        <div class="row">${hasSys(sid, 'admin_hub') ? `<a class="btn pri" href="#ahub/${sid}">Open the Admin Hub</a><button class="btn" data-act="copy" data-text="${esc(joinLink('', null, sid))}">Copy your joining form link</button>` : ''}<a class="btn" href="#hub/${sid}">My Hub</a></div></div>`
    : `<div class="card gtop"><div class="row between"><b>${n} of ${T.length} done</b><span class="muted small">About ${left} minutes left. Everything saves as you go.</span></div>${bar(Math.round(n / T.length * 100))}</div>`;
  return head('Get your school ready', esc(brandOf(sid)), helpBtn('setup'), ['hub', 'My Hub']) + top +
    `<ol class="guide">${T.map((x, i) => { const open = x.k === S.guideOpen;
      return `<li class="gstep${x.done ? ' done' : ''}${open ? ' open' : ''}"><button class="ghead" data-act="guide-open" data-k="${x.k}" aria-expanded="${open}">
        <span class="gnum">${x.done ? '✓' : i + 1}</span><span class="grow"><b>${esc(x.t)}</b><span>${esc(x.done && !open ? 'Done' : x.why)}</span></span><span class="muted small">${x.done ? 'Change' : x.mins + ' min'}</span></button>
        ${open ? `<div class="gbody">${guideBody(sid, x.k)}</div>` : ''}</li>`; }).join('')}</ol>`;
}
function guideBody(sid, k) {
  const st = setupOf(sid) || {}, s = S._s[sid], c = cfgOf(sid), progs = st.programs || [];
  const foot = (label = 'Save and carry on') => `<div class="row"><button class="btn pri" type="submit">${label}</button><button class="btn" type="button" data-act="guide-skip" data-k="${k}">Do this later</button></div>`;
  const form = (body, label) => `<form class="stack" data-form="guide" data-step="${k}" data-id="${sid}" data-sec="${k}">${body}${foot(label)}</form>`;
  const inp = (n, label, val, type = 'text', ph = '') => `<label>${esc(label)}<input name="${n}" type="${type}" value="${esc(val ?? '')}" placeholder="${esc(ph)}"></label>`;
  if (k === 'school') { const col = st.colour || '#d4f53c';
    return form(`${inp('brand_name', 'Your school’s name, as families see it', st.brand_name || s.name)}
      <div class="glogo"><div class="gpic" data-logo-pic>${st.logo_url ? `<img src="${esc(st.logo_url)}" alt="">` : '<span>Logo</span>'}</div>
        <div class="stack"><label class="btn">Upload your logo<input type="file" accept="image/png,image/jpeg,image/webp" data-logo hidden></label><input type="hidden" name="logo_url" value="${esc(st.logo_url || '')}">
        <small class="muted">A PNG or JPG. Square works best.</small></div></div>
      <div><p class="hf-q">Your colour</p><div class="gswatch">${SWATCH.map(x => `<label><input type="radio" name="colour" value="${x}"${x === col ? ' checked' : ''}><span style="background:${x}"></span></label>`).join('')}
        <label class="gcustom" title="Any colour"><input type="color" name="colour_pick" value="${esc(col)}"></label></div></div>
      <label>Your web address<div class="se-url"><span>${esc(siteRoot())}</span><input name="slug" value="${esc(slugOf(sid) || '')}" placeholder="yourschool" maxlength="40" autocapitalize="off" spellcheck="false"></div>
        <small class="muted">Your member app and joining form live here. Lower-case letters, numbers and dashes.</small></label>
      <div class="two">${inp('contact_phone', 'Phone families call', c.contact_phone, 'tel', '07 0000 0000')}${inp('contact_email', 'Email families write to', c.contact_email, 'email', 'hello@yourschool.com')}</div>`); }
  if (k === 'programs') return form(`<p class="muted small">One row for each program you run. Put the belts in order, lowest first, one per line.</p>
      ${seRows('programs', [['name', 'Program', 'text', 'e.g. Kids Karate', 'm'], ['ages', 'Ages', 'text', 'e.g. 6 to 12', 's'], ['belts', 'Belts, lowest first', 'long', 'White\nYellow\nOrange', 'w']],
        progs.length ? progs.map(p => ({ ...p, belts: (p.belts || []).join('\n') })) : [{}], 'Add a program')}
      <div><button type="button" class="link" data-act="guide-belts">Fill empty belt lists with a common set (${esc(BELTS.join(', '))})</button></div>`);
  if (k === 'timetable') return form(`${seRows('classes', [['day', 'Day', 'day', '', 's'], ['time', 'Start', 'time', '', 's'], ['name', 'Class', 'text', 'e.g. Kids Karate 6-12', 'w'], ['cap', 'Places', 'number', '20', 's']],
      (c.classes || []).length ? [...c.classes] : [{ day: 'Mon' }], 'Add a class')}
      ${progs.length ? `<p class="muted small">Tip: put the program in the class name (${esc(progs.map(p => p.name).join(', '))}) so recommendations suggest the right classes.</p>` : ''}`);
  if (k === 'prices') return form(`${seRows('memberships', [['name', 'Membership', 'text', 'e.g. Twice a week', 'w'], ['weekly', 'Weekly price ($)', 'number', '45', 's'], ['startup', 'Start-up cost ($)', 'number', '99', 's']],
      (c.memberships || []).length ? c.memberships : [{}], 'Add a membership')}<p class="muted small">Prices include GST. Offers and the rest are in the Admin Hub’s Settings.</p>`);
  if (k === 'terms') { const t = latestTerms(sid);
    return form(`${t ? '' : '<p class="note small">MAM’s starter terms, filled in with your notice and hold rules. Read them and change anything that doesn’t match how your school works. They aren’t legal advice.</p>'}
      <textarea name="body" rows="18">${esc(t ? t.body : STARTER_TERMS(c, brandOf(sid) || s.name))}</textarea><small class="muted">Saving makes a new version; anyone who signed keeps the version they signed.</small>`, t ? 'Save as a new version' : 'Use these terms'); }
  if (k === 'payments') return stripeCard(sid) + form(`<h3>Memberships</h3><p class="muted small">Weekly memberships are set up with your billing provider. After a family signs, they go to its own sign-up page.</p>
      <div class="two">${inp('billing_name', 'Your billing provider', c.billing_name, 'text', 'e.g. the company that collects your direct debits')}${inp('billing_link', 'Their sign-up page for new families', c.billing_link, 'url', 'https://')}</div>`);
  if (k === 'team') { const staff = teamOf(sid);
    return `<div class="stack"><div class="list">${staff.map(x => { const msg = inviteText(sid, x.p), me = x.p.id === S.me.id; return `<div class="item"><span class="grow"><span class="t">${esc(x.p.name)}${me ? ' (you)' : ''}</span><span class="s">${esc(roleLabel(x))} · ${esc(x.p.email)}${x.p.user_id || me ? '' : ' · not signed in yet'}</span></span>
        ${me ? '' : `${x.p.mobile ? `<a class="btn sm" href="sms:${esc(x.p.mobile.replace(/[^\d+]/g, ''))}?&body=${encodeURIComponent(msg)}">Text invite</a>` : ''}<a class="btn sm" href="mailto:${esc(x.p.email)}?subject=${encodeURIComponent('You’re on the team at ' + brandOf(sid))}&body=${encodeURIComponent(msg)}">Email invite</a>
        ${x.role !== 'owner' && permBoss(sid) ? `<button class="btn sm" data-act="access-edit" data-school="${sid}" data-person="${x.p.id}">Change access</button>` : ''}${x.role !== 'owner' && canTeam(sid) ? `<button class="link" data-act="staff-remove" data-school="${sid}" data-person="${x.p.id}">Take off</button>` : ''}`}</div>`; }).join('')}</div>
      ${S.invites.filter(i => i.school_id === sid).map(i => `<div class="item"><span class="grow"><span class="t">${esc(i.name)}</span><span class="s">${esc(i.email)} · asked ${esc(fmtShort(i.created_at.slice(0, 10)))}, hasn’t answered yet</span></span><button class="link" data-act="invite-cancel" data-id="${i.id}">Cancel</button></div>`).join('')}
      ${canTeam(sid) && !Object.keys(giveRoles(sid)).length ? '<p class="muted small">You can only give access you have yourself, so ask the owner to add people.</p>' : canTeam(sid) ? `<form data-form="staff" data-id="${sid}" class="stack gadd"><b>Add someone</b><div class="two"><label>Name<input name="name" required></label><label>Role<select name="role">${opts(giveRoles(sid), 'instructor')}</select></label></div>
        <div class="two"><label>Email (they sign in with it)<input name="email" type="email" required></label><label>Mobile (for a text invite)<input name="mobile" type="tel"></label></div><div><button class="btn" type="submit">Add to the team</button></div></form>` : '<p class="muted small">The school’s owner adds their own team.</p>'}
      <div class="row"><button class="btn pri" data-act="guide-skip" data-k="team">${staff.length > 1 ? 'Done, carry on' : 'Do this later'}</button></div></div>`; }
  if (k === 'hubs') return `<div class="stack">${Object.keys(QUICK).filter(x => hasSys(sid, x)).map(x => `<div class="item"><span class="grow"><span class="t">${esc(sysName(x))}</span><span class="s">${esc(QUICK[x].what.split('. ')[0])}.</span></span>
      ${quickDone(sid, x) ? pill('Set up', 'ok') : `<button class="btn sm pri" data-act="quick-all" data-school="${sid}" data-k="${x}" data-guide="1">Use MAM’s defaults</button><a class="btn sm" href="#quick/${sid}/${x}">Choose myself</a>`}</div>`).join('')}
      <div class="row"><button class="btn" data-act="guide-skip" data-k="hubs">Do this later</button></div></div>`;
  if (k === 'plan') return `<div class="stack">${plansList(sid)}<div class="row"><button class="btn" data-act="guide-skip" data-k="plan">Carry on</button></div></div>`;
  return '';
}
// Saving a job: the same rules as Settings, then on to the next job.
async function saveGuide(f, d) {
  const sid = f.dataset.id, k = f.dataset.step, st = setupOf(sid), base = st ? {} : { brand_name: (S._s[sid] || {}).name };
  if (k === 'school') {
    if (!d.brand_name) throw new Error('Add your school’s name.');
    const slug = (d.slug || '').trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(slug)) throw new Error('Your web address needs 2 to 40 lower-case letters, numbers or dashes.');
    if (SLUG_NO.includes(slug)) throw new Error(`“${slug}” is kept for the app. Try another address.`);
    if (!d.contact_phone && !d.contact_email) throw new Error('Add a phone or email families can reach you on.');
    if (slugOf(sid) && slug !== slugOf(sid) && !confirm(`Change your address to ${siteRoot()}${slug}? The old address stops working.`)) return;
    const colour = /^#[0-9a-f]{6}$/i.test(d.colour || '') ? d.colour : '#d4f53c';
    try { await DB.upsert('school_setup', { school_id: sid, ...base, brand_name: d.brand_name.slice(0, 120), colour, logo_url: d.logo_url || null, slug }, 'school_id'); }
    catch (e) { throw new Error(/duplicate|unique|23505/i.test(String(e.message || e)) ? 'Another school has that web address. Try another.' : (e.message || String(e))); }
    const cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {};
    await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, contact_phone: d.contact_phone || '', contact_email: d.contact_email || '' } }, 'school_id');
  } else if (k === 'programs') {
    const old = (st || {}).programs || [], rows = seRead(f, 'programs').filter(r => r.name);
    if (!rows.length) throw new Error('Add at least one program.');
    if (rows.length > 20) throw new Error('Up to 20 programs.');
    const programs = rows.map(r => ({ ...(old.find(o => o.name === r.name) || {}), name: r.name.slice(0, 80), ages: r.ages, belts: r.belts.split(/\n|,/).map(x => x.trim()).filter(Boolean).slice(0, 30) }));
    await DB.upsert('school_setup', { school_id: sid, ...base, programs }, 'school_id');
  } else if (k === 'terms') {
    const t = latestTerms(sid), body = (d.body || '').trim();
    if (body.length < 50) throw new Error('Add your terms.');
    if (!t || t.body !== body) await DB.insert('fd_terms', { school_id: sid, version: t ? t.version + 1 : 1, body });
  } else {
    if (k === 'timetable' && !seRead(f, 'classes').some(r => r.time || r.name)) throw new Error('Add at least one class.');
    if (k === 'prices' && !seRead(f, 'memberships').some(r => r.name)) throw new Error('Add at least one membership.');
    if (k === 'payments' && !d.billing_link) throw new Error('Add the sign-up page link.');
    await saveSetSec(f); // timetable, memberships and payments save exactly as in Settings
  }
  await refresh(); await guideOn(sid, k);
}
async function guideOn(sid, k) {
  const T = guideTasks(sid), st = setupOf(sid);
  if (T.every(x => x.done) && st && !st.done_at) { await DB.upsert('school_setup', { school_id: sid, done_at: new Date().toISOString() }, 'school_id'); await refresh(); }
  S.guideOpen = guideNext(sid, k); if (location.hash !== '#setup/' + sid) go('setup/' + sid); else draw();
  window.scrollTo(0, 0); toast(T.every(x => x.done) ? 'All done. Your school is ready.' : 'Saved');
}
// The logo: made at most 512 pixels across, then stored in the school's own folder.
document.addEventListener('change', async e => {
  const el = e.target; if (!el.matches || !el.matches('input[data-logo]')) return;
  const file = el.files && el.files[0], f = el.closest('form'); if (!file || !f) return;
  try {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Use a PNG or JPG picture.');
    const img = await createImageBitmap(file); let blob;
    for (const most of [512, 384, 256, 160]) { const k = Math.min(1, most / Math.max(img.width, img.height)), cv = document.createElement('canvas'); // smaller until it's under 300 KB
      cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k)); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (blob.size <= 307200) break; }
    if (blob.size > 307200) throw new Error('That picture is too big. Try a smaller one.');
    const url = await DB.logo(f.dataset.id, blob);
    f.elements.logo_url.value = url; f.querySelector('[data-logo-pic]').innerHTML = `<img src="${esc(url)}" alt="">`; toast('Logo added. Save to keep it.');
  } catch (err) { toast(err.message || 'Couldn’t add the logo'); }
});
// Picking any colour selects it.
document.addEventListener('input', e => { if (e.target.name === 'colour_pick') { const f = e.target.form, r = [...f.querySelectorAll('[name=colour]')]; r.forEach(x => { x.checked = false; });
  let c = f.querySelector('[name=colour][data-custom]'); if (!c) { c = document.createElement('input'); c.type = 'radio'; c.name = 'colour'; c.hidden = true; c.dataset.custom = '1'; f.appendChild(c); } c.value = e.target.value; c.checked = true; } });
const inviteText = (sid, p) => `Hi ${p.name.split(' ')[0]}, ${S.me.name.split(' ')[0]} has added you to ${brandOf(sid)} on MAM Hub. Sign in with ${p.email} at ${location.origin}${location.pathname}`;

// ---------- plans ----------
function plansList(sid) {
  const subs = subsOf(sid), live = subs.filter(b => ['active', 'trialing', 'past_due'].includes(b.status));
  const has = key => live.some(b => b.program_key === key);
  const rows = S.plans.filter(p => !p.school_id || p.school_id === sid);
  return `${live.length ? `<div class="list">${live.map(b => `<div class="item"><span class="grow"><span class="t">${esc(progName(b.program_key))}</span><span class="s">${esc([b.status === 'trialing' ? 'Free trial' : (BSTAT[b.status] || [b.status])[0], b.amount_cents ? money(b) : '', b.current_period_end ? (b.cancel_at_period_end ? 'ends ' : 'renews ') + fmtD(b.current_period_end.slice(0, 10)) : ''].filter(Boolean).join(' · '))}</span></span></div>`).join('')}</div>
      ${subs.some(b => b.provider === 'stripe') ? `<div><button class="btn" data-act="bill-portal" data-id="${sid}">Manage billing or cancel</button></div>` : ''}` : ''}
    ${rows.length ? `<div class="plans">${rows.map(p => `<div class="plan${has(p.program_key) ? ' on' : ''}"><b>${esc(p.label)}</b>${p.blurb ? `<span>${esc(p.blurb)}</span>` : ''}
        ${p.trial_days ? `<em>${p.trial_days}-day free trial</em>` : ''}${p.school_id ? '<em>Your founding-school price</em>' : ''}
        ${has(p.program_key) ? pill('You have this', 'ok') : `<button class="btn pri" data-act="bill-link" data-id="${sid}" data-price="${esc(p.ref)}">${p.trial_days ? 'Start free trial' : 'Choose'}</button>`}</div>`).join('')}</div>`
      : '<p class="muted">Your plan is set up with Martial Arts Mentors. Ask your coach if you’d like to add more.</p>'}`;
}
function vPlans(sid) {
  const s = S._s[sid];
  if (!s || !can(sid, 'payments')) return head('Plans and billing', '', '', ['hub', 'My Hub']) + '<div class="card"><p>Only someone with Payments permission can see billing.</p></div>';
  return head('Plans and billing', esc(brandOf(sid)), helpBtn('plans'), ['hub', 'My Hub']) + `<div class="card stack">${plansList(sid)}
    <p class="muted small">Payment happens on Stripe’s own page. No card details come to MAM Hub.</p></div>`;
}

// ---------- the two hubs ----------
function hubPage(key, arg) {
  const list = hubSchools(key), hub = key === 'instructor_hub' ? 'instructor' : 'admin', view = hub === 'instructor' ? 'ihub' : 'ahub';
  const title = hub === 'instructor' ? 'Instructor Hub' : 'Admin Hub';
  if (!list.length) return head(title) + '<div class="card"><p>Your school doesn’t have the ' + title + ' yet.</p></div>';
  const s = pickSchool(list, arg), sid = s.id;
  const tabs = hub === 'instructor' ? [['today', 'Today'], ['lessons', 'Lesson plans'], ['curriculum', 'Curriculum'], ['training', 'Training'], ['safety', 'Safety'], ['score', 'Scorecard']]
    : [['today', 'Today'], ['trials', 'Trials'], ['families', 'Families'], ['holds', 'Holds & cancels'], ...(hasSys(sid, 'member_app') ? [['members', 'Member app']] : []), ['forms', 'Forms'], ['scripts', 'Scripts'], ['training', 'Training'], ['score', 'Scorecard']];
  if (leads(sid)) tabs.push(['team', 'Team'], ['settings', 'Settings']);
  const tk = view + 'Tab'; if (!tabs.some(([k]) => k === S[tk])) S[tk] = tabs[0][0];
  if (S.desk && (hub !== 'admin' || S.desk.sid !== sid)) S.desk = null;
  const body = S.desk ? deskPage : { lessons: () => lessonsTab(sid), today: () => hub === 'instructor' ? ihToday(sid) : deskHome(sid) + todayTab(sid), scripts: () => scriptsTab(sid), training: () => trainingTab(sid, hub) + (hub === 'instructor' ? staffCard(sid) : ''),
    score: () => scoreTab(sid, hub), team: () => teamTab(sid), trials: () => trialsTab(sid), families: () => familiesTab(sid), holds: () => holdsTab(sid), settings: () => settingsTab(sid, hub),
    curriculum: () => curriculumTab(sid), safety: () => safetyTab(sid), members: () => mhTab(sid), forms: () => formsTab(sid) }[S[tk]];
  return hubHero(sid, hub, list, view) + quickBanner(sid, key) +
    `<nav class="ih-tabs" role="tablist" aria-label="${title}">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${S[tk] === k}" data-act="hub-tab" data-tk="${tk}" data-v="${k}">${t}</button>`).join('')}</nav>
    <div>${body()}</div>`;
}
const vIHub = arg => hubPage('instructor_hub', arg);
const vAHub = (arg, tab) => { if (tab) { S.ahubTab = tab; history.replaceState(null, '', '#ahub/' + arg); } return hubPage('admin_hub', arg); };
function adoptBar(sid, kind) {
  if (!leads(sid)) return '';
  const fresh = newTemplates(sid, kind).length, have = itemsOf(sid, kind).length;
  if (!fresh) return '';
  return `<div class="nudge row between"><span>${have ? `MAM has ${plural(fresh, 'new one')} for your ${KIND[kind]}.` : `Start with MAM’s ${KIND[kind]} (${fresh}). They become yours to change.`}</span>
    <button class="btn pri" data-act="hub-adopt" data-id="${sid}" data-k="${kind}">${have ? 'Add them' : 'Use MAM’s ' + KIND[kind]}</button></div>`;
}
function lessonsTab(sid) {
  const full = cbFull(sid), all = itemsOf(sid, 'lesson'), ls = all.filter(l => full || (l.fields || {}).builder !== '1' || cbOpen((l.fields || {}).starts)), theme = (cfgOf(sid).themes || [])[new Date().getMonth()];
  const g = groupBy(ls.slice().sort((a, b) => (a.section || '').localeCompare(b.section || '') || (a.sort || 0) - (b.sort || 0)), l => l.section || 'Other'), hidden = all.length - ls.length;
  return `<div class="cb-protect" ${cbMark(sid)}>` + (theme ? `<div class="nudge">This month’s theme: <b>${esc(theme)}</b>. Weave it into every mat chat.</div>` : '') + cbCard(sid)
    + (hidden ? `<p class="muted small">These are this month’s lesson plans. The rest of the year opens month by month.</p>` : '') + adoptBar(sid, 'lesson') + (leads(sid) ? `<div class="row"><button class="btn" data-act="item-new" data-id="${sid}" data-k="lesson">Add a lesson plan</button></div>` : '') +
    (Object.entries(g).map(([sec, xs]) => `<h3>${esc(sec)}</h3><div class="lessons">${xs.map(l => { const f = l.fields || {}; return `<div class="card lesson">
      <div class="row between"><b>${esc(l.title)}</b>${leads(sid) ? `<button class="link" data-act="item-edit" data-id="${l.id}">Edit</button>` : ''}</div>
      ${(l.fields || {}).starts ? `<p class="muted small">From ${esc(fmtD((l.fields || {}).starts))}</p>` : ''}
      ${(l.fields || {}).builder === '1' && ((l.fields || {}).pack || leads(sid)) ? `<div><button class="btn sm${(l.fields || {}).pack ? ' pri' : ''}" data-act="pk-open" data-id="${l.id}">${(l.fields || {}).pack ? 'Open the full week' : 'Write the full week'}</button></div>` : ''}
      ${f.focus ? `<p class="small"><span class="muted">Focus</span> ${esc(f.focus)}</p>` : ''}
      <dl class="facts">${[['Warm-up', f.warmup], ['Drills', f.drills], ['Game', f.game]].filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${l.body ? `<p class="pre small">${esc(l.body)}</p>` : ''}</div>`; }).join('')}</div>`).join('') || '<div class="card"><div class="empty">No lesson plans yet.</div></div>') + '</div>';
}
// ---------- the Curriculum Builder (a paid add-on, inside Lesson plans) ----------
// Who sees the whole year: owners, admins and anyone given "Full year of lesson plans". Everyone else, one month at a time
// (the database enforces this; the same rule here keeps the demo honest).
const cbFull = sid => isMam() || can(sid, 'curriculum_year');
function cbOpen(starts) {
  if (!starts) return false; const d = new Date(starts + 'T00:00:00'), t = new Date(); t.setHours(0, 0, 0, 0);
  const m = new Date(t.getFullYear(), t.getMonth(), 1), from = new Date(m.getTime() - 6 * 864e5), to = Math.max(new Date(t.getFullYear(), t.getMonth() + 1, 1).getTime(), t.getTime() + 8 * 864e5);
  return d >= from && d.getTime() < to;
}
// A faint watermark with the school and the person looking, so a photo of the screen shows where it came from.
function cbMark(sid) {
  const t = (brandOf(sid) + ' · ' + (S.me.name || '')).replace(/[<>&"']/g, '');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='200'><text x='20' y='120' transform='rotate(-24 180 100)' font-family='sans-serif' font-size='15' fill='rgba(120,100,40,0.10)'>${t}</text></svg>`;
  return `style="--wm:url(&quot;data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}&quot;)"`;
}
const cbPlan = () => (S.plans || []).find(p => p.program_key === 'curriculum_builder');
const cbHas = sid => hasSys(sid, 'curriculum_builder');
function cbCard(sid) {
  if (!leads(sid) || !(S.hubSys || []).some(h => h.key === 'curriculum_builder' && h.active)) return '';
  if (!cbHas(sid)) {
    const asked = (S.sysReq || []).some(r => r.school_id === sid && r.system_key === 'curriculum_builder' && r.status === 'open'), plan = cbPlan();
    return `<div class="card next stack cb-up"><div class="row between"><div><div class="eyebrow">Upgrade</div><h3>Curriculum Builder</h3></div><b class="cb-price">$49 a month · up to 3 programs</b></div>
      <p>Answer a few questions about one of your programs and get a full 52-week plan written for your school: a focus, warm-up, drills, game and mat chat for every week, your monthly character themes, and review weeks before every grading.</p>
      <p class="muted small">It lands right here in your lesson plans, ready for your instructors, and you can change any week. Build it again whenever your program changes.</p>
      <div class="row">${asked ? pill('MAM has your request', 'ok') : plan && can(sid, 'payments') ? `<button class="btn pri" data-act="cb-buy" data-id="${sid}" data-price="${esc(plan.ref)}">Add the Curriculum Builder</button>`
        : `<button class="btn pri" data-act="sys-ask" data-school="${sid}" data-k="curriculum_builder">Ask MAM to add it</button>`}</div></div>`;
  }
  const mine = (S.cbuilds || []).filter(b => b.school_id === sid);
  return `<div class="card stack cb"><div class="row between"><div><div class="eyebrow">Curriculum Builder</div><h3>Your 52-week curriculum</h3></div>
      <div class="row">${itemsOf(sid, 'lesson').some(l => (l.fields || {}).builder === '1' && cbOpen((l.fields || {}).starts) && !(l.fields || {}).pack) ? `<button class="btn" data-act="pk-month" data-id="${sid}">Write this month’s full weeks</button>` : ''}<button class="btn pri" data-act="cb-new" data-id="${sid}">Build a program</button></div></div>
    <p class="muted small">Tell it about one program and it writes all 52 weeks in about a minute. You check the draft before anything goes into your lesson plans. Your plan covers up to 3 programs.</p>
    <p class="muted small">You see the full year. Your instructors see one month at a time so they’re not overwhelmed. To give a head instructor or program director the full year, tick <b>Full year of lesson plans</b> for their role in the Team tab.</p>
    ${mine.length ? `<div class="list">${mine.slice(0, 6).map(b => `<div class="item"><span class="grow"><span class="t">${esc(b.program)}</span><span class="s">${esc(fmtD(String(b.created_at).slice(0, 10)))} · ${b.status === 'added' ? 'In your lesson plans' : 'Draft, not added yet'}</span></span>
      <button class="btn sm" data-act="cb-view" data-id="${b.id}">${b.status === 'added' ? 'See it' : 'Review'}</button></div>`).join('')}</div>` : ''}</div>`;
}
function cbForm(sid, prog) {
  const progs = ((setupOf(sid) || {}).programs || []).filter(p => p.name), p = progs.find(x => x.name === prog) || progs[0] || {};
  const nm = new Date().getMonth() + 2 > 12 ? 1 : new Date().getMonth() + 2, MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  modal('Build a program’s 52 weeks', `<form data-form="cb-build" data-id="${sid}" class="stack">
    <div class="card cb-talk stack"><b>Tell it about this program</b>
      <p class="muted small">Talk it through like you would to a new head instructor: what you teach, how classes run, what each belt needs, what you want to fix. Add your syllabus, grading sheets or class plans and it builds from those.</p>
      <textarea name="talk" rows="5" maxlength="8000" placeholder="Type here, or press Talk and just speak."></textarea>
      <div class="row">${SR ? '<button class="btn" type="button" data-act="cb-mic">Talk</button>' : ''}<label class="btn cb-file">Add documents<input type="file" name="docs" multiple accept=".pdf,.docx,.txt,.md,.csv,image/*" data-cbfiles hidden></label></div>
      <div class="cb-files muted small" id="cb-files">PDF, Word, text or photos. Up to 5 files, 10 MB in all. They’re read for this build and not kept.</div></div>
    <p class="muted small">Then fill in what you can below. Anything you said or added counts too.</p>
    <label>Program${progs.length ? `<select name="program">${progs.map(x => `<option${x.name === p.name ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : '<input name="program" required maxlength="80" placeholder="Little Dragons">'}</label>
    <div class="two"><label>Ages<input name="ages" maxlength="60" value="${esc(p.ages || '')}" placeholder="6 to 8"></label><label>Style<input name="style" maxlength="120" placeholder="Karate, taekwondo, BJJ..."></label></div>
    <label>Belts, in order<input name="belts" maxlength="400" value="${esc((p.belts || []).join(', '))}" placeholder="White, yellow, orange..."></label>
    <div class="two"><label>How often you grade<input name="grading" maxlength="200" placeholder="Every 13 weeks"></label><label>Class length<input name="length" maxlength="40" placeholder="45 minutes"></label></div>
    <div class="two"><label>Students in a class<input name="size" maxlength="80" placeholder="12 to 18, two instructors"></label><label>Floor space and gear<input name="space" maxlength="120" placeholder="One mat, pads, noodles"></label></div>
    <div class="two"><label>Your room<input name="room" maxlength="300" placeholder="About 10 by 8 metres, door and parents at the back"></label><label>Talk with families at the end of class?<select name="family"><option value="">Choose</option><option>Yes, every class</option><option>Sometimes</option><option>No</option></select></label></div>
    <label>Equipment you have for this program<textarea name="gear" rows="2" maxlength="1500" placeholder="12 small pads, 6 kick shields, pool noodles, cones, 12 floor dots. Or add a photo of your gear above."></textarea></label>
    <label>Your student creed or motto, word for word (if you have one)<textarea name="creed" rows="2" maxlength="1200"></textarea></label>
    <p class="muted small">Tip: add photos of your room (from the front and the back) and of all the gear for this program laid out. The set-up and floor plans are drawn from them.</p>
    <label>What you teach now<textarea name="now" rows="4" maxlength="3000" placeholder="Paste your syllabus or grading sheet, or describe it. The more you give, the more it sounds like your school."></textarea></label>
    <label>What you want this program to do better<textarea name="goals" rows="2" maxlength="1000" placeholder="More confidence, better focus, keep kids past their first grading..."></textarea></label>
    <label>Week 1 starts in<select name="start">${MON.map((m, i) => `<option value="${i + 1}"${i + 1 === nm ? ' selected' : ''}>${m}</option>`).join('')}</select></label>
    <p class="muted small">Your monthly character themes come from Settings. Nothing goes into your lesson plans until you add it.</p>
    <div class="row"><button class="btn pri" type="submit">Write my 52 weeks</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}
function cbView(id) {
  const b = (S.cbuilds || []).find(x => x.id === id); if (!b || !b.plan) return;
  const weeks = b.plan.weeks || [], g = groupBy(weeks, w => w.month + (w.theme ? ' · ' + w.theme : ''));
  const old = itemsOf(b.school_id, 'lesson').filter(l => l.section === b.program && (l.fields || {}).builder === '1').length;
  modal(b.program + ': 52 weeks', `<div class="stack cb-protect" ${cbMark(b.school_id)}>
    ${((b.inputs || {}).docs || []).length || (b.inputs || {}).talk ? `<p class="muted small">Built from ${[(b.inputs || {}).talk ? 'what you said' : '', ((b.inputs || {}).docs || []).length ? esc(b.inputs.docs.join(', ')) : ''].filter(Boolean).join(' and ')}.</p>` : ''}${DB.demo ? '<p class="muted small">Demo: these weeks are sample text. On the live hub Claude writes them from your answers and documents.</p>' : ''}
    ${Object.entries(g).map(([m, ws]) => `<h3>${esc(m)}</h3><div class="list">${ws.map(w => `<details class="item cb-week"><summary><b>Week ${w.week}: ${esc(w.title)}</b> <span class="muted small">${w.starts ? esc(fmtD(w.starts)) + ' · ' : ''}${esc(w.focus)}</span></summary>
      <dl class="facts"><div><dt>Warm-up</dt><dd>${esc(w.warmup)}</dd></div><div><dt>Drills</dt><dd>${esc(w.drills)}</dd></div><div><dt>Game</dt><dd>${esc(w.game)}</dd></div><div><dt>Mat chat</dt><dd>${esc(w.matchat)}</dd></div></dl></details>`).join('')}</div>`).join('')}
    ${b.status === 'added' ? '<p class="muted">These weeks are in your lesson plans. Change any week there with Edit.</p><div class="row"><button class="btn" data-act="close">Close</button></div>'
      : `${old ? `<label class="row"><input type="checkbox" id="cb-replace" checked> Replace the ${old} builder weeks already in ${esc(b.program)} (weeks you wrote yourself stay)</label>` : ''}
      <div class="row"><button class="btn pri" data-act="cb-add" data-id="${b.id}">Add to my lesson plans</button><button class="btn" data-act="cb-again" data-id="${b.school_id}" data-p="${esc(b.program)}">Build it again</button><button class="btn" data-act="close">Close</button></div>`}</div>`, true);
}
// Reading the owner's files in the browser: PDFs and pictures go to Claude as they are; Word and text files as text.
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(f); });
async function docxText(buf) {
  const u = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder(); let e = u.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('Not a Word file');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
  for (let i = 0; i < n && dv.getUint32(p, true) === 0x02014b50; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    if (dec.decode(u.slice(p + 46, p + 46 + nl)) === 'word/document.xml') {
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u.slice(start, start + csize);
      const xml = method === 0 ? dec.decode(data) : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      const t = document.createElement('textarea'); t.innerHTML = xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, ''); return t.value;
    }
    p += 46 + nl + el + cl;
  }
  throw new Error('Not a Word file');
}
async function cbReadFiles(list) {
  const out = []; let size = 0;
  for (const f of [...list].slice(0, 5)) {
    const nm = f.name.toLowerCase(); size += f.size;
    if (size > 10.5e6) throw new Error('Those files are too big together. Keep it under 10 MB.');
    if (nm.endsWith('.pdf')) out.push({ name: f.name, kind: 'pdf', data: await b64(f) });
    else if (f.type.startsWith('image/')) out.push({ name: f.name, kind: 'image', media: f.type, data: await b64(f) });
    else if (nm.endsWith('.docx')) out.push({ name: f.name, kind: 'text', text: (await docxText(await f.arrayBuffer())).slice(0, 80000) });
    else out.push({ name: f.name, kind: 'text', text: (await f.text()).slice(0, 80000) });
  }
  return out;
}
document.addEventListener('change', e => { const el = e.target; if (!el.matches || !el.matches('input[data-cbfiles]')) return;
  const fs = [...el.files], box = $('#cb-files'); if (box) box.textContent = fs.length ? 'Added: ' + fs.slice(0, 5).map(f => f.name).join(' · ') + (fs.length > 5 ? ' (only the first 5 are used)' : '') : 'No documents added.'; });
// No copying from the lesson plans: no right-click menu, no copy (printing is blank, see app.css).
['contextmenu', 'copy', 'dragstart'].forEach(ev => document.addEventListener(ev, e => { if (e.target.closest && e.target.closest('.cb-protect') && !e.target.closest('input, textarea')) e.preventDefault(); }));
// ---------- the weekly pack: class plan, teaching tools, set-up, family talk, take-home ----------
const PK_KIND = { welcome: ['#6d4bb3', 'Welcome'], warmup: ['#e0752d', 'Warm-up'], stretch: ['#1f9a8a', 'Stretch'], core: ['#2f8f4e', 'Core learning'], game: ['#d24a43', 'Game'], close: ['#6d4bb3', 'Close'] };
const PK_COL = { red: '#e5484d', yellow: '#f2b705', green: '#30a46c', blue: '#3e63dd', orange: '#f76b15', purple: '#8e4ec6' };
const pkItem = id => (S.items || []).find(i => i.id === id);
const li = xs => (xs || []).filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('');
function pkHead(it, p) {
  const sid = it.school_id, st = setupOf(sid) || {}, f = it.fields || {}, col = /^#[0-9a-f]{6}$/i.test(st.colour || '') ? st.colour : '#6d4bb3';
  const lum = (h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; })(col);
  return `<div class="pk-head${lum > 0.62 ? ' light' : ''}" style="--sc:${col}">
    <div class="pk-logo">${st.logo_url ? `<img src="${esc(st.logo_url)}" alt="">` : `<span>${esc(brandOf(sid).slice(0, 1))}</span>`}</div>
    <div class="grow"><div class="pk-kicker">${esc(it.section)} · Week ${esc(f.week || '')}${f.starts ? ' · from ' + esc(fmtD(f.starts)) : ''}</div>
      <h2>${esc(p.title)}</h2>
      <div class="pk-sub">Value: <b>${esc(p.value)}</b> · ${esc(p.minutes)} min · ${esc(p.group_count)} groups of ${esc(p.group_size)}</div>
      <div class="pk-pills"><span>${esc(p.main_skill)}</span></div></div></div>
    ${p.motto ? `<div class="pk-motto">“${esc(p.motto)}” <span class="muted small">Say it together at the start and end of class.</span></div>` : ''}`;
}
function pkPlan(p) {
  return `<div class="pk-box"><b>Equipment</b> ${esc((p.equipment || []).map(e => `${e.qty} ${e.item}`).join(' · '))}<br><b>This week by belt</b>
    <ul class="pk-ul">${(p.belt_checklist || []).map(b => `<li><b>${esc(b.belts)}:</b> ${esc(b.skill)}</li>`).join('')}</ul></div>` +
  (p.blocks || []).map(b => { const [c, k] = PK_KIND[b.kind] || ['#555', b.kind]; return `<div class="pk-block" style="--kc:${c}">
    <div class="pk-time"><b>${b.start}–${b.end}</b><small>${b.end - b.start} MIN</small></div>
    <div class="pk-card"><div class="pk-kind">${esc(k)}</div><h3>${esc(b.title)}</h3><p>${esc(b.what)}</p>
      ${b.say ? `<p class="pk-say"><b>Say:</b> “${esc(b.say)}”</p>` : ''}${(b.rounds || []).length ? `<ol class="pk-ul">${li(b.rounds)}</ol>` : ''}
      ${(b.tiers || []).length ? `<div class="pk-tiers">${b.tiers.map(t => `<div class="pk-tier"><b>${esc(t.name)}</b><small>${esc(t.belts)}</small><p>${esc(t.what)}</p><p class="small"><b>Goal:</b> ${esc(t.goal)}</p></div>`).join('')}</div>` : ''}
      ${b.why ? `<p class="small muted"><b>Why:</b> ${esc(b.why)}</p>` : ''}</div></div>`; }).join('');
}
function pkTools(p) {
  const t = p.teaching || {};
  return `<div class="pk-box pk-idea">${esc(t.idea)}</div>${(t.scripts || []).map((x, i) => `<h3 class="pk-h">Script ${i + 1} · ${esc(x.title)}</h3><div class="pk-quote">${(x.lines || []).map(l => `<p>“${esc(l)}”</p>`).join('')}</div>`).join('')}
    <h3 class="pk-h">Teaching order</h3><div class="pk-tiers">${(t.order || []).map((o, i) => `<div class="pk-tier"><b>${i + 1} · ${esc(o.tier)}</b><p>${esc(o.what)}</p></div>`).join('')}</div>
    <div class="two"><div class="pk-box"><b>Teaching sequence</b><p>${esc(t.sequence)}</p></div><div class="pk-box"><b>Safety this week</b><ul class="pk-ul">${li(t.safety)}</ul></div></div>`;
}
// A floor plan drawn from the set-up: groups as coloured lines of spots, the gear where it goes.
function pkFloor(room, lay) {
  const W = 600, H = Math.round(Math.max(260, Math.min(520, W * (Number(room.length_m) || 8) / (Number(room.width_m) || 10)))), gs = lay.groups || [], n = Math.max(1, gs.length), cw = (W - 40) / n;
  const icon = (k, x, y, c) => k === 'teacher' ? `<circle cx="${x}" cy="${y}" r="11" fill="#111" stroke="#f2b705" stroke-width="3"/><text x="${x}" y="${y + 4}" font-size="10" text-anchor="middle" fill="#f2b705" font-weight="700">T</text>`
    : k === 'cone' ? `<path d="M${x} ${y - 11} L${x + 10} ${y + 9} L${x - 10} ${y + 9} Z" fill="#f76b15"/>`
    : k === 'shield' ? `<rect x="${x - 12}" y="${y - 7}" width="24" height="14" rx="3" fill="#3e63dd"/>`
    : k === 'pad' || k === 'target' ? `<circle cx="${x}" cy="${y}" r="9" fill="#8e4ec6"/>` : k === 'bag' ? `<rect x="${x - 7}" y="${y - 5}" width="14" height="10" rx="2" fill="#30a46c"/>`
    : k === 'noodle' ? `<rect x="${x - 3}" y="${y - 14}" width="6" height="28" rx="3" fill="#f2b705"/>` : k === 'ladder' ? `<rect x="${x - 8}" y="${y - 16}" width="16" height="32" fill="none" stroke="#555" stroke-width="2"/>` : '';
  let g = `<rect x="20" y="24" width="${W - 40}" height="${H - 48}" rx="10" fill="#2b3f8c"/>
    <text x="${W / 2}" y="16" font-size="11" text-anchor="middle" fill="#444" font-weight="700">FRONT · ${esc(room.front || '')}</text>
    <text x="${W / 2}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#444" font-weight="700">BACK · ${esc(room.back || '')}</text>`;
  gs.forEach((gr, i) => {
    const x = 20 + cw * (i + 0.5), c = PK_COL[gr.colour] || '#ccc', mine = (lay.items || []).filter(t => t.group === i);
    if (i) g += `<line x1="${20 + cw * i}" y1="34" x2="${20 + cw * i}" y2="${H - 34}" stroke="#ffffff55" stroke-dasharray="5 5"/>`;
    g += `<text x="${x}" y="46" font-size="11" text-anchor="middle" fill="#fff" font-weight="700">${esc((gr.label || '').toUpperCase())}</text>`;
    let ty = 70; mine.filter(t => t.kind !== 'cone' && t.kind !== 'spot').forEach((t, j) => { g += icon(t.kind, x + (j % 2 ? 26 : 0), ty, c); if (j % 2) ty += 30; });
    const top = Math.max(ty + 30, 120), step = Math.min(34, (H - 110 - top) / Math.max(1, gr.spots));
    for (let k = 0; k < (gr.spots || 0); k++) g += `<circle cx="${x}" cy="${top + k * step}" r="9" fill="${c}" stroke="#fff" stroke-width="2"/>`;
    mine.filter(t => t.kind === 'cone').forEach((t, j) => { g += icon('cone', x + j * 24, H - 56, c); });
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="pk-floor" role="img" aria-label="${esc(lay.name)} floor plan">${g}</svg>`;
}
function pkSetup(p) {
  const st = p.setup || {}, room = st.room || {}, kinds = [...new Set((st.layouts || []).flatMap(l => (l.items || []).map(i => i.kind)))];
  const KN = { teacher: 'Instructor', cone: 'Cone', shield: 'Kick shield', pad: 'Pad', target: 'Target', bag: 'Bean bag', noodle: 'Pool noodle', ladder: 'Ladder', spot: 'Child on a spot' };
  return `<p class="muted small">Room: about ${esc(room.width_m)} by ${esc(room.length_m)} metres${room.left ? ` · left: ${esc(room.left)}` : ''}${room.right ? ` · right: ${esc(room.right)}` : ''}</p>` +
    (st.layouts || []).map(l => `<h3 class="pk-h">${esc(l.name)}</h3>${pkFloor(room, l)}`).join('') +
    `<p class="small muted">Key: coloured circle = a child on a spot${kinds.filter(k => k !== 'spot').map(k => ' · ' + KN[k]).join('')}</p>
    <div class="two"><div class="pk-box"><b>Making the groups</b><ul class="pk-ul">${li(st.making_groups)}</ul></div><div class="pk-box"><b>Before class</b><ul class="pk-ul">${li(st.before_class)}</ul></div></div>`;
}
function pkFamily(p) {
  const f = p.family || {};
  if (!f.used) return '<div class="pk-box">This program doesn’t have a talk with families at the end of class. If you’d like one, say so when you build the program and it’s added to every week.</div>';
  return `<div class="pk-box"><b>1 · Welcome the families</b><p class="pk-say">“${esc(f.welcome)}”</p></div><div class="pk-box"><b>2 · Thank the students</b><p class="pk-say">“${esc(f.thanks)}”</p></div>
    <div class="pk-box"><b>3 · Demonstrations</b>${(f.demos || []).map(d => `<p><b>${esc(d.tier)}</b> <span class="pill">${esc(d.kind)}</span> ${esc(d.what)}</p>`).join('')}</div>
    <div class="pk-box"><b>4 · Value chat</b><p class="pk-say">${esc(f.value_chat)}</p><p class="pk-tip"><b>Parent tip:</b> ${esc(f.parent_tip)}</p></div>
    ${f.creed ? `<div class="pk-box"><b>5 · Our creed</b><p class="pre">${esc(f.creed)}</p></div>` : ''}<div class="pk-box"><b>Finish</b><ul class="pk-ul">${li(f.finish)}</ul></div>`;
}
function pkHome(it, p) {
  const h = p.takehome || {};
  return `<div class="cb-takehome"><div class="pk-th-head"><b>${esc(h.title)}</b><span>${esc(brandOf(it.school_id))} · ${esc(it.section)} · Week ${esc((it.fields || {}).week || '')}</span></div>
    <div class="two"><div class="pk-box"><b>This week we learned</b><ul class="pk-ul">${li(h.learned)}</ul></div><div class="pk-box"><b>Ask your child</b><ul class="pk-ul">${li(h.ask)}</ul></div></div>
    <div class="pk-box"><b>${esc(h.tracker_label)}</b><div class="pk-days">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span><i></i>${d}</span>`).join('')}</div></div>
    <div class="pk-box pk-tip"><b>Home challenge:</b> ${esc(h.challenge)}<br><b>Parent tip:</b> ${esc(h.parent_tip)}</div></div>`;
}
function pkView(id) {
  const it = pkItem(id); if (!it) return; const f = it.fields || {}, p = f.pack;
  if (!p) {
    modal(it.title, `<div class="stack"><p>This week’s outline is ready. Write the full week to get the timed class plan, word-for-word teaching scripts, the set-up with a floor plan, the family talk (if you run one) and a take-home sheet.</p>
      <p class="muted small">It takes about a minute and uses your answers, documents and photos.</p>
      <div class="row"><button class="btn pri" data-act="pk-write" data-id="${id}">Write the full week</button><button class="btn" data-act="close">Close</button></div></div>`);
    return;
  }
  const tabs = [['plan', 'Class plan'], ['tools', 'Teaching tools'], ['setup', 'Set-up'], ...((p.family || {}).used ? [['family', 'Family talk']] : []), ['home', 'Take-home']];
  const tab = tabs.some(([k]) => k === S.pkTab) ? S.pkTab : 'plan';
  const body = { plan: () => pkPlan(p), tools: () => pkTools(p), setup: () => pkSetup(p), family: () => pkFamily(p), home: () => pkHome(it, p) }[tab]();
  modal(`${it.section}: week ${f.week || ''}`, `<div class="pack cb-protect" ${cbMark(it.school_id)}>${pkHead(it, p)}
    <div class="chips pk-tabs">${tabs.map(([k, t]) => `<button class="chip${k === tab ? ' on' : ''}" data-act="pk-tab" data-id="${id}" data-v="${k}">${t}</button>`).join('')}</div>
    ${p.sample ? '<p class="muted small">Demo: this is MAM’s sample week for Northside Karate. On the live hub Claude writes each week from the school’s own answers, documents and photos.</p>' : ''}
    ${(p.checks || []).length ? `<div class="pk-box pk-tip"><b>Check before class:</b><ul class="pk-ul">${li(p.checks)}</ul></div>` : ''}
    <div class="pk-body">${body}</div>
    ${leads(it.school_id) ? `<details class="pk-box"><summary><b>Ask for changes</b> <span class="muted small">Tell it what to change and it rewrites the week</span></summary>
      <form data-form="pk-change" data-id="${id}" class="stack"><textarea name="change" rows="3" maxlength="2000" required placeholder="Swap the game for something quieter. We only have 8 kids this week. Add more stranger safety."></textarea>
      <div class="row"><button class="btn pri" type="submit">Rewrite this week</button></div></form></details>` : ''}
    <div class="row">${tab === 'home' ? '<button class="btn" data-act="pk-print">Print the take-home sheet</button>' : ''}${leads(it.school_id) ? `<button class="btn" data-act="pk-write" data-id="${id}">Write this week again</button>` : ''}<button class="btn" data-act="close">Close</button></div></div>`, true);
}
const cbReload = async () => { S.cbuilds = await DB.all('curriculum_builds', { order: 'created_at.desc' }).catch(() => []); };
const fillMerge = (sid, text, prog) => text.replace(/\{school\}/g, brandOf(sid)).replace(/\{staff_name\}/g, S.me.name.split(' ')[0]).replace(/\{program\}/g, prog || '{program}');
function scriptsTab(sid) {
  const progs = ((setupOf(sid) || {}).programs || []).map(p => p.name).filter(Boolean), prog = progs.includes(S.scriptProg) ? S.scriptProg : progs[0] || '';
  const ss = itemsOf(sid, 'script'), g = groupBy(ss, x => x.section || 'Other');
  return adoptBar(sid, 'script') + `<div class="row between">${progs.length ? `<label class="row">Program <select data-act="script-prog">${progs.map(p => `<option${p === prog ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></label>` : '<span></span>'}
      ${leads(sid) ? `<button class="btn" data-act="item-new" data-id="${sid}" data-k="script">Add a script</button>` : ''}</div>
    <p class="muted small">Your school’s name, your name and the program are filled in. Words in {braces} are for you to fill in each time.</p>` +
    (Object.entries(g).map(([sec, xs]) => `<h3>${esc(sec)}</h3><div class="list card">${xs.map(x => { const t = fillMerge(sid, x.body, prog); return `<details class="script"><summary><span class="grow t">${esc(x.title)}</span>${pill(CHANNEL[(x.fields || {}).channel] || 'Script')}</summary>
      <p class="pre">${esc(t).replace(/\{[a-z_]+\}/g, m => `<mark>${m}</mark>`)}</p>
      <div class="row"><button class="btn sm" data-act="copy" data-text="${esc(t)}">Copy</button>${leads(sid) ? `<button class="link" data-act="item-edit" data-id="${x.id}">Edit</button>` : ''}</div></details>`; }).join('')}</div>`).join('') || '<div class="card"><div class="empty">No scripts yet.</div></div>');
}
function todayTab(sid) {
  const cs = itemsOf(sid, 'check'), d = today(), g = groupBy(cs, x => x.section || 'Other');
  const ticksOf = id => S.ticks.filter(t => t.item_id === id && t.day === d);
  const done = cs.filter(c => ticksOf(c.id).length).length;
  return adoptBar(sid, 'check') + `<div class="card stack"><div class="row between"><h2>Today, ${esc(fmtD(d))}</h2><span class="muted">${done} of ${cs.length} done</span></div>${bar(cs.length ? Math.round(done / cs.length * 100) : 0)}
    ${Object.entries(g).map(([sec, xs]) => `<h3>${esc(sec)}</h3><div class="checks">${xs.map(c => { const t = ticksOf(c.id), mine = t.some(x => x.person_id === S.me.id); return `<div class="hcheck${t.length ? ' done' : ''}">
      <button class="tick" data-act="hub-tick" data-id="${c.id}" data-school="${sid}" aria-pressed="${mine}" aria-label="${esc(c.title)}">${t.length ? '✓' : ''}</button>
      <span class="grow">${esc(c.title)}${t.length ? `<small class="muted"> · ${esc(t.map(x => (S._p[x.person_id] || {}).name || 'Someone').join(', '))}</small>` : ''}</span>
      ${leads(sid) ? `<button class="link" data-act="item-edit" data-id="${c.id}">Edit</button>` : ''}</div>`; }).join('')}</div>`).join('') || '<div class="empty">No checklist yet.</div>'}
    ${leads(sid) ? `<div><button class="btn sm" data-act="item-new" data-id="${sid}" data-k="check">Add to the checklist</button></div>` : ''}</div>`;
}
function trainingTab(sid, hub) {
  const cs = hubCourses(hub).filter(c => c.published);
  return `<div class="card stack"><h2>Your training path</h2><div class="list">${cs.map(c => { const pr = progressOf(S.me.id, c.id); return `<a class="item tap" href="#learn/${c.id}">
      <span class="grow"><span class="t">${esc(c.title)}${c.level ? ` · Level ${c.level}` : ''}</span><span class="s">${esc(c.summary || '')}</span></span>
      <span class="row">${bar(pr.pct)} ${pr.pct}%${pr.cert ? pill('Certified', 'ok') : ''}</span></a>`; }).join('') || '<div class="empty">MAM is finishing this training path.</div>'}</div>
    ${hub === 'admin' ? '<p class="small">Practise enquiry calls, price questions and cancellation saves against an AI parent in <a href="#practice">Practice</a>.</p>' : ''}</div>`;
}
const metricsOf = hub => (hub === 'instructor' ? IMET : AMET);
const targetOf = (sid, hub, m) => S.targets.find(t => t.school_id === sid && t.hub === hub && t.metric === m);
const pctOfN = (a, b) => (b ? Math.round((a / b) * 100) : null);
function scoreTab(sid, hub) {
  const M = metricsOf(hub), wk = S.scoreWeek || monday(), lead = leads(sid);
  const who = hub === 'admin' ? null : (lead && S.scorePerson ? S.scorePerson : S.me.id);
  const cards = S.hkpis.filter(k => k.school_id === sid && k.hub === hub && (hub === 'admin' || k.person_id === who));
  const cur = cards.find(k => k.week_start === wk) || { vals: {} };
  const staff = teamOf(sid).filter(x => ['instructor', 'admin', 'owner'].includes(x.role));
  const weeks = [...new Set(cards.map(k => k.week_start))].sort().reverse().slice(0, 8);
  const hit = (m, v) => { const t = targetOf(sid, hub, m); return t && t.target != null && v != null ? (v >= t.target ? 'ok' : 'err') : ''; };
  const rates = k => RATES.map(([a, b, t]) => { const p = pctOfN(k.vals[a] || 0, k.vals[b] || 0); return `<td class="${p == null ? '' : p >= BENCH ? 'ok' : 'err'}">${p == null ? '–' : p + '%'}</td>`; }).join('');
  return `<div class="card stack"><div class="row between"><h2>${hub === 'admin' ? 'Front desk numbers' : who === S.me.id ? 'Your numbers' : 'Numbers for ' + esc((S._p[who] || {}).name || '')}</h2>
      <div class="row">${hub === 'instructor' && lead ? `<select data-act="score-person" aria-label="Whose card">${staff.map(x => `<option value="${x.p.id}"${x.p.id === who ? ' selected' : ''}>${esc(x.p.name)}</option>`).join('')}</select>` : ''}
        <select data-act="score-week" aria-label="Week">${[0, 1, 2, 3].map(i => addDays(monday(), -7 * i)).map(w => `<option value="${w}"${w === wk ? ' selected' : ''}>Week of ${esc(fmtShort(w))}</option>`).join('')}</select></div></div>
    <form data-form="score" data-id="${sid}" data-hub="${hub}" data-person="${who || ''}" data-week="${wk}" class="stack"><div class="numgrid">${M.map(([k, t]) => { const tg = targetOf(sid, hub, k);
      return `<label>${esc(t)}<input type="number" min="0" step="1" inputmode="numeric" name="${k}" value="${cur.vals[k] ?? ''}">${tg && tg.target != null ? `<small class="muted">Target ${tg.target}${tg.reward ? ' · ' + esc(tg.reward) : ''}</small>` : ''}</label>`; }).join('')}</div>
      <div class="row"><button class="btn pri" type="submit">Save the week</button>${lead ? `<button class="btn" type="button" data-act="targets" data-id="${sid}" data-hub="${hub}">Set targets</button>` : ''}</div></form></div>
    <div class="card stack gap-top"><h2>The last 8 weeks</h2>${weeks.length ? `<div class="tablewrap"><table class="nums"><thead><tr><th>Week</th>${M.map(([, t]) => `<th>${esc(t)}</th>`).join('')}${hub === 'admin' ? RATES.map(r => `<th>${r[2]}</th>`).join('') : ''}</tr></thead>
      <tbody>${weeks.map(w => { const k = cards.find(x => x.week_start === w); return `<tr><td>${esc(fmtShort(w))}</td>${M.map(([m]) => `<td class="${hit(m, k.vals[m])}">${k.vals[m] ?? '–'}</td>`).join('')}${hub === 'admin' ? rates(k) : ''}</tr>`; }).join('')}</tbody></table></div>
      ${hub === 'admin' ? `<p class="muted small">Industry benchmark: ${BENCH}% of leads book a trial, ${BENCH}% of trials come, ${BENCH}% of those join.</p>` : ''}` : '<div class="empty">No weeks yet.</div>'}</div>`;
}
function teamTab(sid) {
  const boss = permBoss(sid), roles = rolesOf(sid);
  return trainedCard(sid) + `<div class="card stack gap-top"><div class="row between"><h2>Team</h2><span class="row">${canSeeTeam(sid) ? `<a class="btn sm" href="#team/${sid}">What everyone’s doing</a>` : ''}<button class="btn sm" data-act="guide-open" data-k="team" data-school="${sid}">Add or invite staff</button></span></div>
    <div class="list">${teamOf(sid).map(x => { const last = S.hkpis.filter(k => k.school_id === sid && k.person_id === x.p.id).map(k => k.week_start).sort().pop(); return `<div class="item"><span class="grow"><span class="t">${esc(x.p.name)}</span><span class="s">${esc(roleLabel(x))} · ${esc(permSum(x))}${last ? ' · last scorecard ' + esc(fmtShort(last)) : ''}</span></span>
      ${boss && x.role !== 'owner' ? `<button class="btn sm" data-act="access-edit" data-school="${sid}" data-person="${x.p.id}">Change access</button>` : ''}</div>`; }).join('')}</div>
    ${boss ? '' : '<p class="muted small">Only the owner can change what people can do.</p>'}</div>
  <div class="card stack gap-top"><div class="row between"><h2>Roles</h2>${boss ? `<button class="btn sm" data-act="role-edit" data-school="${sid}">Add a role</button>` : ''}</div>
    <p class="muted small">Name a role, tick what it can do, then give it to people. Changing a role changes it for everyone who has it. The owner always has everything.</p>
    <div class="list">${['admin', 'desk', 'instructor'].map(k => `<div class="item"><span class="grow"><span class="t">${esc(SROLE[k])}</span><span class="s">Built in · ${esc(permSum({ role: k }))}</span></span></div>`).join('')}
    ${roles.map(r => `<div class="item"><span class="grow"><span class="t">${esc(r.name)}</span><span class="s">${esc(permSum({ role_id: r.id }))} · ${plural(teamOf(sid).filter(x => x.role_id === r.id).length, 'person', 'people')}</span></span>
      ${boss ? `<button class="btn sm" data-act="role-edit" data-school="${sid}" data-id="${r.id}">Edit</button>` : ''}</div>`).join('')}</div></div>`;
}
// Who may change permissions: the school's owner, or MAM's owners and admins. The database checks the same (perm_owner).
const permBoss = sid => isSuper() || schoolRole(sid) === 'owner';
// Who can put people on a school's team: its own owner and admins, or the super admin. Not other MAM staff.
// The roles this person can give: nobody gives more than they have (the database checks too).
const giveRoles = sid => { const x = S.sp.find(y => y.school_id === sid && y.person_id === S.me.id), mine = isSuper() || !x ? null : permsOfRow(x), ok = ps => !mine || (ps && ps.every(p => mine.includes(p)));
  return Object.fromEntries([['instructor', 'Instructor'], ['desk', 'Front desk'], ['admin', 'Admin (can change everything)']].filter(([r]) => ok(permsOfRow({ role: r }))).concat(rolesOf(sid).filter(r => ok(r.perms)).map(r => ['role:' + r.id, r.name]))); };
const canTeam = sid => isSuper() || ['owner', 'admin'].includes(schoolRole(sid));
function permSum(x) {
  const p = permsOfRow(x); if (!p) return 'Everything';
  const areas = PERMS[0][1].filter(([k]) => p.includes(k)).length, mg = PERMS[1][1].filter(([k]) => p.includes(k)).map(x => x[1]);
  return `${plural(areas, 'area')}${mg.length ? ' · ' + mg.join(', ') : ''}`;
}
const permTicks = (on, off) => PERMS.map(([g, xs]) => `<fieldset class="perm-g"${off ? ' disabled' : ''}><legend>${esc(g)}</legend>${xs.map(([k, t, why]) => `<label class="ckline"><input type="checkbox" name="perm" value="${k}"${(on || PERM_KEYS).includes(k) ? ' checked' : ''}><span><b>${esc(t)}</b>${why ? `<br><span class="muted small">${esc(why)}</span>` : ''}</span></label>`).join('')}</fieldset>`).join('');
const permRead = f => [...f.querySelectorAll('input[name=perm]:checked')].map(x => x.value);
function accessForm(sid, pid) {
  const x = teamOf(sid).find(y => y.p.id === pid); if (!x) return;
  const cur = x.role_id ? 'role:' + x.role_id : x.perms ? 'custom' : x.role, ch = { admin: 'Admin: everything', desk: 'Front desk', instructor: 'Instructor' };
  rolesOf(sid).forEach(r => { ch['role:' + r.id] = r.name; }); ch.custom = 'Just for this person';
  modal('What ' + x.p.name + ' can do', `<form data-form="access" data-live="access" data-school="${sid}" data-person="${pid}" class="stack">
    <div class="perm-pick">${Object.entries(ch).map(([k, t]) => `<label class="ckline"><input type="radio" name="pick" value="${esc(k)}"${k === cur ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>
    <div data-ticks>${permTicks(permsOfRow(x), cur !== 'custom')}</div>
    <p class="muted small" data-note></p>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
  LIVE.access($('#modal form'));
}
function roleForm(sid, id) {
  const r = id ? (S.roles || []).find(x => x.id === id) : null;
  modal(r ? 'Edit ' + r.name : 'Add a role', `<form data-form="role" data-school="${sid}" data-id="${r ? r.id : ''}" class="stack">
    <label>Name<input name="name" required maxlength="60" value="${esc(r ? r.name : '')}" placeholder="e.g. Head instructor"></label>
    ${permTicks(r ? r.perms || [] : ROLE_DEF.instructor, false)}
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button>${r ? `<button class="btn" type="button" data-act="role-archive" data-id="${r.id}">Remove this role</button>` : ''}</div></form>`, true);
}
function itemForm(it) {
  const f = it.fields || {}, sid = it.school_id, tpl = !sid, progs = sid ? ((setupOf(sid) || {}).programs || []).map(p => p.name) : [];
  const secs = [...new Set((S.items || []).filter(i => i.kind === it.kind && i.school_id === sid).map(i => i.section))];
  modal((it.id ? 'Edit ' : 'Add ') + ({ lesson: 'lesson plan', script: 'script', check: 'checklist item' }[it.kind]), `<form data-form="item" data-id="${it.id || ''}" data-school="${sid || ''}" data-k="${it.kind}" class="stack">
    <div class="two"><label>${it.kind === 'lesson' ? 'Program or age group' : it.kind === 'script' ? 'Category' : 'Part of the day'}<input name="section" list="secs" value="${esc(it.section || '')}"><datalist id="secs">${[...progs, ...secs].map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
      <label>Title<input name="title" required maxlength="200" value="${esc(it.title || '')}"></label></div>
    ${it.kind === 'lesson' ? `<div class="two"><label>Week<input type="number" min="1" max="52" name="week" value="${esc(f.week || '')}"></label><label>Focus<input name="focus" value="${esc(f.focus || '')}"></label></div>
      <label>Warm-up<input name="warmup" value="${esc(f.warmup || '')}"></label><label>Drills<textarea name="drills" rows="2">${esc(f.drills || '')}</textarea></label><label>Game<input name="game" value="${esc(f.game || '')}"></label>
      <label>Notes<textarea name="body" rows="3">${esc(it.body || '')}</textarea></label>` : ''}
    ${it.kind === 'script' ? `<label>Channel<select name="channel">${opts(CHANNEL, f.channel || 'phone')}</select></label><label>Script<textarea name="body" rows="9" required>${esc(it.body || '')}</textarea></label>
      <p class="muted small">Filled in for you: {school}, {staff_name}, {program}. Anything else in {braces} is filled in by whoever uses it. No emoji.</p>` : ''}
    <label>Position<input type="number" name="sort" value="${esc(it.sort ?? 0)}"></label>
    ${tpl ? `<label class="check"><input type="checkbox" name="published"${it.published ? ' checked' : ''}> Published: schools with this hub can use it</label>` : ''}
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button>${it.id ? `<button class="btn" type="button" data-act="item-archive" data-id="${it.id}">Remove</button>` : ''}</div></form>`, true);
}

// ---------- MAM: hub content, systems and requests ----------
function vHubAdmin() {
  const tabs = [['lesson', 'Lesson plans'], ['script', 'Scripts'], ['check', 'Checklist'], ['kids', 'Kids curriculum'], ['systems', 'Systems'], ['requests', 'Requests']];
  if (!tabs.some(([k]) => k === S.haTab)) S.haTab = 'lesson';
  const open = S.sysReq.filter(r => r.status === 'open');
  const adm = isMamAdmin(), k = S.haTab;
  let body;
  if (['lesson', 'script', 'check'].includes(k)) {
    const ts = templatesOf(k), g = groupBy(ts, t => t.section || 'Other');
    body = `${adm ? `<div class="row"><button class="btn" data-act="item-new" data-id="" data-k="${k}">Add one</button>${!(S.items || []).some(i => !i.school_id) ? '<button class="btn pri" data-act="starter-load">Load MAM’s starter drafts</button>' : ''}</div>` : ''}
      ${Object.entries(g).map(([sec, xs]) => `<h3>${esc(sec)}</h3><div class="card list">${xs.map(t => `<div class="item"><span class="grow"><span class="t">${esc(t.title)}</span><span class="s">${esc(t.kind === 'script' ? CHANNEL[(t.fields || {}).channel] || '' : t.kind === 'lesson' ? (t.fields || {}).focus || '' : '')} · used by ${(S.items || []).filter(i => i.source_id === t.id).length}</span></span>
        ${t.published ? pill('Published', 'ok') : pill('Draft', 'warn')}${adm ? `<button class="link" data-act="item-edit" data-id="${t.id}">Edit</button>` : ''}</div>`).join('')}</div>`).join('') || '<div class="card"><div class="empty">None yet.</div></div>'}
      <p class="muted small">Schools copy published ones into their hub and change them as they like. Changing one here doesn’t change schools’ copies; new ones show up for them to add.</p>`;
  } else if (k === 'kids') {
    body = kcMamTab();
  } else if (k === 'systems') {
    body = `<div class="card"><div class="tablewrap"><table class="nums"><thead><tr><th>Module</th><th>Type</th><th>Price</th><th>Paid for by</th><th>With Platinum</th><th>Schools with it</th><th></th></tr></thead><tbody>
      ${S.hubSys.map(h => `<tr><td><b>${esc(h.name)}</b>${h.active ? '' : ' ' + pill('Hidden')}<br><span class="muted small">${esc(h.blurb)}</span></td><td>${esc(TIER[h.tier])}</td><td>${esc(sysPrice(h) || (h.tier === 'included' ? 'Included' : '–'))}</td>
        <td>${esc([h.program_key, ...S.progSys.filter(p => p.system_key === h.key).map(p => p.program_key)].filter(Boolean).map(progName).filter((x, i, a) => a.indexOf(x) === i).join(', ') || '–')}</td>
        <td>${h.in_platinum ? 'Yes' : '–'}</td><td>${S.schools.filter(s => hasSys(s.id, h.key)).length}</td><td>${adm ? `<button class="link" data-act="sys-edit" data-k="${h.key}">Edit</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
  } else {
    body = `<div class="card list">${open.map(r => `<div class="item"><span class="grow"><span class="t">${esc((S._s[r.school_id] || {}).name)} asked about ${esc((S.hubSys.find(h => h.key === r.system_key) || {}).name)}</span>
      <span class="s">${esc([(S._p[r.person_id] || {}).name, ago(r.created_at), r.message].filter(Boolean).join(' · '))}</span></span><a class="btn sm" href="#school/${r.school_id}">Open school</a><button class="btn sm" data-act="req-done" data-id="${r.id}">Done</button></div>`).join('') || '<div class="empty">No open requests.</div>'}</div>`;
  }
  return head('Hub content', 'What schools get in their MAM Hub: the templates behind each module, which modules exist, and who’s asked about one.') +
    `<div class="seg ostabs" role="tablist">${tabs.map(([t, l]) => `<button role="tab" aria-selected="${k === t}" class="${k === t ? 'on' : ''}" data-act="ha-tab" data-v="${t}">${l}${t === 'requests' && open.length ? ` <b class="count">${open.length}</b>` : ''}</button>`).join('')}</div><div class="gap-top">${body}</div>`;
}
function sysCard(sid) {
  const now = S.sysNow[sid] || {}, st = setupOf(sid), adm = isMamAdmin();
  return `<div class="card stack"><div class="row between"><h2>Hub modules</h2><span class="muted small">${st ? (st.done_at ? 'Setup finished ' + esc(ago(st.done_at)) : 'Getting started') : 'Setup not started'}</span></div>
    <div class="list">${S.hubSys.filter(h => h.active).map(h => { const x = now[h.key] || {}, asked = S.sysReq.find(r => r.school_id === sid && r.system_key === h.key && r.status === 'open');
      const notSet = x.has && QUICK[h.key] && !quickDone(sid, h.key);
      return `<div class="item"><span class="grow"><span class="t">${esc(h.name)}</span><span class="s">${esc(TIER[h.tier])}${x.why ? ' · ' + esc(x.why) : ''}${asked ? ' · asked about it' : ''}${notSet ? ' · not set up by the school yet' : ''}</span></span>${notSet ? pill('Not set up', 'warn') : ''}
        ${x.has ? pill('On', 'ok') : pill('Off')}${adm && h.tier !== 'included' ? `<button class="link" data-act="sys-set" data-school="${sid}" data-k="${h.key}" data-on="${x.has ? '0' : '1'}">${x.has ? 'Switch off' : 'Switch on'}</button>` : ''}</div>`; }).join('')}</div>
    <p class="muted small">Paying for a plan switches its modules on by itself. Switching one on or off here wins over that.</p></div>`;
}
function sysForm(key) {
  const h = S.hubSys.find(x => x.key === key);
  modal('Edit ' + h.name, `<form data-form="sys" data-id="${key}" class="stack">
    <label>Name<input name="name" required value="${esc(h.name)}"></label><label>What it does<input name="blurb" value="${esc(h.blurb)}"></label>
    <div class="two"><label>Type<select name="tier">${opts(TIER, h.tier)}</select></label><label>Paying for this program switches it on<select name="program_key"><option value="">–</option>${S.programs.map(p => `<option value="${p.key}"${p.key === h.program_key ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
    <div class="two"><label>Monthly fee ($, inc GST)<input name="price_month" type="number" min="0" step="0.01" value="${esc(h.price_month ?? '')}"></label>
      <label>Setup fee ($, one-off)<input name="price_setup" type="number" min="0" step="0.01" value="${esc(h.price_setup ?? '')}"><small class="muted">For modules MAM sets up. Leave blank if there’s none.</small></label></div>
    <label class="check"><input type="checkbox" name="in_platinum"${h.in_platinum ? ' checked' : ''}> Platinum schools get it</label>
    <label class="check"><input type="checkbox" name="active"${h.active ? ' checked' : ''}> Shown in schools’ hubs</label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}
// MAM's monthly numbers for Mark: sign-ups, trials, cancellations, requests.
function monthCard() {
  const m0 = today().slice(0, 8) + '01', inMonth = d => d && d.slice(0, 10) >= m0;
  const signups = S.schools.filter(s => inMonth(s.created_at)).length, trials = (S.subs || []).filter(b => b.status === 'trialing').length;
  const cancels = (S.subs || []).filter(b => b.status === 'cancelled' && inMonth(b.updated_at)).length, reqs = (S.sysReq || []).filter(r => r.status === 'open').length;
  return `<div class="card stack gap-top"><h2>This month</h2><div class="kpis">${[[signups, 'New schools'], [trials, 'On a free trial now'], [cancels, 'Cancelled this month'], [reqs, 'Asking about a module', '#hubadmin']].map(([n, t, h]) =>
    `${h ? `<a class="kpi tap" href="${h}">` : '<div class="kpi">'}<b>${n}</b><span>${t}</span>${h ? '</a>' : '</div>'}`).join('')}</div></div>`;
}

const HUB_ACT = {
  help: el => modal('How this page works', `<p>${esc(HELP[el.dataset.k] || '')}</p>`),
  'sys-info': el => sysInfo(el.dataset.school, el.dataset.k),
  'sys-ask': el => busy(el, async () => { await DB.insert('system_requests', { school_id: el.dataset.school, system_key: el.dataset.k, person_id: S.me.id, status: 'open' }); close(); await refresh(); toast('Sent to MAM'); }),
  'sys-set': el => busy(el, async () => { await DB.upsert('school_systems', { school_id: el.dataset.school, system_key: el.dataset.k, switched_on: el.dataset.on === '1' }, 'school_id,system_key'); await refresh(); toast(el.dataset.on === '1' ? 'Switched on' : 'Switched off'); }),
  'sys-edit': el => sysForm(el.dataset.k),
  'req-done': el => busy(el, async () => { await DB.update('system_requests', { id: el.dataset.id }, { status: 'done' }); await refresh(); }),
  'ha-tab': el => { S.haTab = el.dataset.v; draw(); },
  'hub-tab': el => { S[el.dataset.tk] = el.dataset.v; draw(); },
  'hub-adopt': el => busy(el, async () => { const n = await DB.rpc('hub_adopt', { p_school: el.dataset.id, p_kind: el.dataset.k }); await refresh(); toast(`Added ${n}`); }),
  'item-new': el => itemForm({ school_id: el.dataset.id || null, kind: el.dataset.k, fields: {}, sort: 0, published: false }),
  'item-edit': el => itemForm(S.items.find(i => i.id === el.dataset.id)),
  'item-archive': el => busy(el, async () => { if (!confirm('Remove this? It can’t be used once removed.')) return; await DB.update('hub_items', { id: el.dataset.id }, { archived: true }); close(); await refresh(); toast('Removed'); }),
  'hub-tick': el => busy(el, async () => {
    const mine = { item_id: el.dataset.id, day: today(), person_id: S.me.id };
    if (S.ticks.some(t => t.item_id === mine.item_id && t.day === mine.day && t.person_id === mine.person_id)) await DB.del('hub_ticks', mine);
    else await DB.insert('hub_ticks', { ...mine, school_id: el.dataset.school });
    S.ticks = (await DB.all('hub_ticks', { gte: { day: addDays(today(), -2) } })).filter(t => isMam() || mySchoolIds().includes(t.school_id)); draw();
  }),
  targets: el => targetsForm(el.dataset.id, el.dataset.hub),
  copy: el => { navigator.clipboard.writeText(el.dataset.text).then(() => toast('Copied'), () => toast('Couldn’t copy')); },
  'guide-open': el => { S.guideOpen = S.guideOpen === el.dataset.k && !el.dataset.school ? null : el.dataset.k; if (el.dataset.school) go('setup/' + el.dataset.school); else draw(); },
  'guide-skip': el => { const sid = (location.hash.split('/')[1] || ''); (S.guideLater = S.guideLater || new Set()).add(el.dataset.k); S.guideOpen = guideNext(sid, el.dataset.k); draw(); window.scrollTo(0, 0); toast('Left for later. It stays on the list.'); },
  'guide-belts': () => { document.querySelectorAll('.se-rows[data-key=programs] [data-c=belts]').forEach(t => { if (!t.value.trim()) t.value = BELTS.join('\n'); }); },
  'invite-cancel': el => busy(el, async () => { await DB.rpc('hub_cancel_invite', { p_invite: el.dataset.id }); await refresh(); toast('Cancelled'); }),
  'invite-answer': el => busy(el, async () => { const yes = el.dataset.v === 'yes'; await DB.rpc('hub_answer_invite', { p_invite: el.dataset.id, p_yes: yes }); await refresh(); toast(yes ? 'You’re on the team' : 'Thanks. We’ve told them no'); }),
  'off-switch': el => busy(el, async () => { const off = el.dataset.v === 'off'; if (off && !confirm(`Turn off ${OFFS[el.dataset.id][0].toLowerCase()} for everyone now?`)) return;
    await DB.update('off_switches', { key: el.dataset.id }, { off }); await refresh(); toast(off ? 'Turned off' : 'Turned on'); }),
  'staff-remove': el => busy(el, async () => { if (!confirm('Take them off the team? Their training record stays.')) return; await DB.rpc('hub_remove_staff', { p_school: el.dataset.school, p_person: el.dataset.person }); await refresh(); }),
  'starter-load': el => busy(el, async () => { await loadStarter(); await refresh(); toast('Starter drafts added. Check them, then publish.'); })
};
const HUB_CHANGE = {
  'script-prog': el => { S.scriptProg = el.value; draw(); },
  'score-week': el => { S.scoreWeek = el.value; draw(); },
  'score-person': el => { S.scorePerson = el.value; draw(); }
};
function targetsForm(sid, hub) {
  modal('Targets and rewards', `<form data-form="targets" data-id="${sid}" data-hub="${hub}" class="stack"><p class="muted small">What each ${hub === 'admin' ? 'front desk person' : 'instructor'} needs to do each week, and what they get for it.</p>
    ${metricsOf(hub).map(([k, t]) => { const x = targetOf(sid, hub, k) || {}; return `<div class="two"><label>${esc(t)}<input type="number" min="0" name="t_${k}" value="${x.target ?? ''}"></label><label>They get<input name="r_${k}" maxlength="300" value="${esc(x.reward || '')}" placeholder="e.g. a coffee voucher"></label></div>`; }).join('')}
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}
async function loadStarter() {
  const base = document.querySelector('script[src$="app.js"]').src.replace(/app\.js.*$/, '');
  const st = await (await fetch(base + 'starter/hub-starter.json')).json();
  await DB.insertMany('hub_items', st.items.map(i => ({ ...i, school_id: null, published: false })));
  for (const c of st.courses) {
    const row = await DB.insert('courses', { title: c.title, summary: c.summary, hub: c.hub, level: c.level, published: false, sort: c.hub === 'admin' ? 100 : 110 });
    for (const [j, mt] of c.modules.entries()) {
      const m = await DB.insert('course_modules', { course_id: row.id, title: mt, sort: j * 10 });
      await DB.insert('lessons', { course_id: row.id, module_id: m.id, title: mt, body: 'Draft: MAM adds the video and notes for this lesson.', sort: 0 });
    }
  }
}
const HUB_FORMS = {
  guide: saveGuide,
  async staff(f, d) { const rid = String(d.role || '').startsWith('role:') ? d.role.slice(5) : null;
    const pid = await DB.rpc('hub_add_staff', { p_school: f.dataset.id, p_name: d.name, p_email: d.email, p_mobile: d.mobile || '', p_role: rid ? 'instructor' : d.role, p_role_id: rid });
    await refresh(); toast(pid ? d.name + ' added' : `${d.name} already uses MAM Hub, so they’ll be asked to join when they next open it`); },
  async item(f, d) {
    const k = f.dataset.k, fields = k === 'lesson' ? { week: Number(d.week) || null, focus: d.focus, warmup: d.warmup, drills: d.drills, game: d.game } : k === 'script' ? { channel: d.channel } : {};
    const row = { section: d.section || '', title: d.title, body: d.body || '', fields, sort: Number(d.sort) || 0 };
    if (!f.dataset.school) row.published = !!d.published;
    if (f.dataset.id) await DB.update('hub_items', { id: f.dataset.id }, row);
    else await DB.insert('hub_items', { ...row, kind: k, school_id: f.dataset.school || null });
    close(); await refresh(); toast('Saved');
  },
  async score(f) {
    const vals = {}; [...new FormData(f).entries()].forEach(([k, v]) => { if (String(v).trim() !== '') vals[k] = Math.max(0, Math.round(Number(v))); });
    await DB.upsert('hub_kpis', { school_id: f.dataset.id, hub: f.dataset.hub, person_id: f.dataset.person || null, week_start: f.dataset.week, vals }, 'school_id,hub,person_id,week_start');
    await refresh(); toast('Saved');
  },
  async targets(f, d) {
    for (const [k] of metricsOf(f.dataset.hub)) {
      const t = d['t_' + k], r = d['r_' + k], had = targetOf(f.dataset.id, f.dataset.hub, k);
      if (t === '' && !r && !had) continue;
      await DB.upsert('hub_targets', { school_id: f.dataset.id, hub: f.dataset.hub, metric: k, target: t === '' ? null : Number(t), reward: r || null }, 'school_id,hub,metric');
    }
    close(); await refresh(); toast('Targets saved');
  },
  async sys(f, d) { await DB.update('hub_systems', { key: f.dataset.id }, { name: d.name, blurb: d.blurb || '', tier: d.tier, program_key: d.program_key || null, in_platinum: !!d.in_platinum, active: !!d.active,
    price_month: d.price_month === '' ? null : Math.max(0, Number(d.price_month)), price_setup: d.price_setup === '' ? null : Math.max(0, Number(d.price_setup)) }); close(); await refresh(); toast('Saved'); },
  async signup(f, d) {
    const r = await DB.fn('mb-signup', { ...d, check: d['cf-turnstile-response'] });
    if (r && r.ok === false) throw new Error(r.error || 'That didn’t work.');
    await DB.auth.link(d.email.toLowerCase());
    authScreen('Check your email for a link. Opening it sets up your school and starts your free trial. If nothing comes in a few minutes, you may already have an account under another email: try signing in with that one.');
  }
};

// ---------- module quick start: about 2 minutes to set up a module the school has just got, with MAM's defaults filled in ----------
// Each module lists its steps once here; a new module plugs in by adding an entry. The school's details (name, programs, belts,
// staff) come from the main setup and are never asked again. "Use MAM's defaults" does every step in one tap.
// school_setup.modules records when each module was set up (0013).
const SUGGEST = {
  instructor: { classes: 10, trial_classes: 3, trial_joins: 2, retention_calls: 5, parent_chats: 5, training_mins: 60 },
  admin: { booked: 10, showed: 8, joined: 6, holds_saved: 1, calls: 30 }
};
const QUICK = {
  instructor_hub: { view: 'ihub', hub: 'instructor', roles: ['instructor', 'admin'], role: 'instructor', kinds: ['lesson'],
    what: 'Lesson plans for every class, the instructor training path, and a weekly scorecard for each instructor.' },
  admin_hub: { view: 'ahub', hub: 'admin', roles: ['desk', 'admin'], role: 'desk', kinds: ['script', 'check'],
    what: 'Enquiries, trials, digital enrolment, holds, cancellations and a card for every family; the front desk’s daily checklist, scripts with your school’s details filled in, their training path and a weekly scorecard. After this, add your timetable, memberships, terms and billing link in the Admin Hub’s Settings.' }
};
const KINDNAME = { lesson: 'lesson plans', script: 'scripts', check: 'checklist items' };
const quickDone = (sid, key) => !!((setupOf(sid) || {}).modules || {})[key];
// Modules this school has, with a quick start its owner hasn't done yet.
const quickDue = sid => leads(sid) && !isMam() ? Object.keys(QUICK).filter(k => hasSys(sid, k) && !quickDone(sid, k)) : [];
const sysName = key => (S.hubSys.find(h => h.key === key) || {}).name || key;
function quickBanner(sid, only) {
  const due = quickDue(sid).filter(k => !only || k === only); if (!due.length) return '';
  return due.map(k => `<div class="nudge row between quicknew"><span><b>New: ${esc(sysName(k))}</b> is switched on for your school. Set it up in about 2 minutes.</span>
    <a class="btn pri" href="#quick/${sid}/${k}">Set it up</a></div>`).join('');
}
function vQuick(sid, key) {
  const q = QUICK[key], s = S._s[sid];
  if (!q || !s || !leads(sid)) return head('Quick start', '', '', ['hub', 'My Hub']) + '<div class="card"><p>Only the school’s owner sets up a module.</p></div>';
  if (!hasSys(sid, key)) return head(sysName(key), '', '', ['hub', 'My Hub']) + '<div class="card"><p>Your school doesn’t have this yet.</p></div>';
  const progs = ((setupOf(sid) || {}).programs || []).map(p => p.name).filter(Boolean);
  const team = teamOf(sid), users = team.filter(x => q.roles.includes(x.role) || x.role === 'owner');
  // 1. MAM's content
  const content = q.kinds.map(k => { const fresh = newTemplates(sid, k), have = itemsOf(sid, k).length, secs = [...new Set(fresh.map(t => t.section))];
    return `<label class="check"><input type="checkbox" name="adopt_${k}" ${fresh.length ? 'checked' : 'disabled'}> <span>${fresh.length
      ? `Add MAM’s ${fresh.length} ${KINDNAME[k]}${secs.length ? ` <span class="muted small">(${esc(secs.join(', '))})</span>` : ''}`
      : have ? `You have ${have} ${KINDNAME[k]} already` : `MAM is still writing the ${KINDNAME[k]}`}</span></label>`; }).join('');
  // 3. targets, MAM's suggestions unless the school has its own
  const targets = metricsOf(q.hub).filter(([m]) => SUGGEST[q.hub][m] != null).map(([m, t]) => { const x = targetOf(sid, q.hub, m);
    return `<label>${esc(t)}<input type="number" min="0" name="t_${m}" value="${x && x.target != null ? x.target : SUGGEST[q.hub][m]}"></label>`; }).join('');
  return head('Set up ' + sysName(key), esc(brandOf(sid)), '', ['hub', 'My Hub']) + `<div class="card stack quick">
    <p>${esc(q.what)} Your school’s details${progs.length ? ` and programs (${esc(progs.join(', '))})` : ''} are used from your setup. You can change anything later.</p>
    <div class="row"><button class="btn pri" data-act="quick-all" data-school="${sid}" data-k="${key}">Use MAM’s defaults and finish</button><span class="muted small">or go through the 3 steps below</span></div>
  </div>
  <form data-form="quick" data-id="${sid}" data-k="${key}" class="stack gap-top">
    <div class="card stack"><h2>1. MAM’s ${q.kinds.map(k => KINDNAME[k]).join(' and ')}</h2><p class="muted small">They become your own copies to change as you like.</p>${content}</div>
    <div class="card stack"><h2>2. Who uses it</h2>
      <div class="list">${users.map(x => `<div class="item"><span class="grow"><span class="t">${esc(x.p.name)}</span><span class="s">${esc(SROLE[x.role])}${x.p.user_id || x.p.id === S.me.id ? '' : ' · hasn’t signed in yet'}</span></span>
        ${x.p.id !== S.me.id && !x.p.user_id ? `<a class="btn sm" href="mailto:${esc(x.p.email)}?subject=${encodeURIComponent('You’re on the team at ' + brandOf(sid))}&body=${encodeURIComponent(inviteText(sid, x.p))}">Email invite</a>` : ''}</div>`).join('')}</div>
      <p class="muted small">Everyone with the role ${esc(q.roles.map(r => SROLE[r]).join(' or '))} gets it, and you as owner. Add someone now:</p>
      <div class="two"><label>Name<input name="name"></label><label>Email<input name="email" type="email"></label></div>
      <div class="two"><label>Mobile<input name="mobile" type="tel"></label><label>Role<select name="role">${opts(Object.fromEntries(q.roles.map(r => [r, SROLE[r]])), q.role)}</select></label></div></div>
    <div class="card stack"><h2>3. Weekly targets</h2><p class="muted small">MAM’s suggestions to start. Change them, or clear one to have no target. Rewards can be added later.</p>
      <div class="numgrid">${targets}</div></div>
    <div class="row"><button class="btn pri" type="submit">Finish setting up</button><a class="btn" href="#hub/${sid}">Later</a></div>
  </form>`;
}
async function quickApply(sid, key, d, guide) {
  const q = QUICK[key], said = [];
  for (const k of q.kinds) if (d['adopt_' + k] && newTemplates(sid, k).length) { const n = await DB.rpc('hub_adopt', { p_school: sid, p_kind: k }); said.push(`${n} ${KINDNAME[k]}`); }
  if (d.name && d.email) { await DB.rpc('hub_add_staff', { p_school: sid, p_name: d.name, p_email: d.email, p_mobile: d.mobile || '', p_role: d.role || q.role, p_role_id: null }).then(pid => said.push(d.name + (pid ? ' added' : ' asked to join'))); }
  for (const [m] of metricsOf(q.hub)) {
    if (!(('t_' + m) in d)) continue;
    const had = targetOf(sid, q.hub, m), t = String(d['t_' + m]).trim();
    if (t === '' && !had) continue;
    await DB.upsert('hub_targets', { school_id: sid, hub: q.hub, metric: m, target: t === '' ? null : Number(t), reward: had ? had.reward : null }, 'school_id,hub,metric');
  }
  const st = setupOf(sid);
  await DB.upsert('school_setup', { school_id: sid, ...(st ? {} : { brand_name: (S._s[sid] || {}).name }), modules: { ...((st || {}).modules || {}), [key]: new Date().toISOString() } }, 'school_id');
  await refresh(); if (guide) return guideOn(sid, 'hubs'); go(q.view + '/' + sid);
  toast(`${sysName(key)} is set up${said.length ? ': ' + said.join(', ') : ''}`);
}
Object.assign(HUB_ACT, {
  'quick-all': el => busy(el, async () => {
    const q = QUICK[el.dataset.k], d = {}; q.kinds.forEach(k => { d['adopt_' + k] = true; });
    metricsOf(q.hub).forEach(([m]) => { const x = targetOf(el.dataset.school, q.hub, m); if (SUGGEST[q.hub][m] != null) d['t_' + m] = x && x.target != null ? x.target : SUGGEST[q.hub][m]; });
    await quickApply(el.dataset.school, el.dataset.k, d, !!el.dataset.guide);
  })
});
HUB_FORMS.quick = (f, d) => quickApply(f.dataset.id, f.dataset.k, d);

// ---------- the Admin Hub end to end and the Instructor Hub's curriculum, staff records and safety (0014) ----------
// Each school sets its own classes, memberships, wording, rules and lists (hub_config). MAM's defaults below fill anything
// the school hasn't set, and contain no prices or other schools' names. Families and incidents are seen only by the school's
// own team. Links to families are sent by staff from their own phone or email (copy, text or email); nothing is sent from here.
const DESK_DEFAULTS = {
  classes: [], memberships: [], promos: [],
  reasons: ['Confidence', 'Focus and discipline', 'Fitness', 'Self defence', 'Making friends', 'Dealing with bullying', 'Something to do together', 'Other'],
  timeframes: ['4 weeks', '8 weeks', '3 months', '6 months', '12 months', 'No fixed timeframe'],
  heard: ['Google search', 'Google Maps', 'Facebook or Instagram', 'Friend or family', 'A current member', 'Walked or drove past', 'School or community event', 'Birthday party', 'Other'],
  hold_max_weeks: 8, hold_offers: ['Make-up classes', 'Change of days or times', 'A lighter membership'],
  notice_days: 30, uniform_months: 12,
  cancel_reasons: [
    { label: 'Moved or too far', offer: 'Switch to a closer location or class time', say: 'Thanks for letting me know. Before we stop anything, would a different class time or location make it easier to keep going?' },
    { label: 'Class times don’t suit', offer: 'Change days or times', say: 'Let’s look at the timetable together. Which days and times would work for your family now?' },
    { label: 'Cost', offer: 'A smaller membership', say: 'I understand. We have a lighter membership that keeps {student} training. Can I tell you about it?' },
    { label: 'Injury or illness', offer: 'A medical hold', say: 'I’m sorry to hear that. Rather than cancel, we can put the membership on hold until {student} is better.' },
    { label: 'Going away', offer: 'Make-up classes or a hold', say: 'No problem. We can pause while you’re away, or book make-up classes before you go.' },
    { label: 'Lost interest', offer: 'A chat with the instructor', say: 'Thanks for being honest. Would you be open to a quick chat with {student}’s instructor about what would make it fun again?' },
    { label: 'Unhappy with something', offer: 'Raise it with the owner', say: 'I’m sorry. I’d like to understand what happened and get it fixed. Can you tell me more?' },
    { label: 'Something else', offer: '', say: 'Thanks for letting me know. Can you tell me a bit more about what’s changed?' }
  ],
  billing_name: '', billing_link: '', contact_phone: '', contact_email: '',
  msg_enrol: 'Hi {parent}, here is the link to finish enrolling {students} at {school}: {link}',
  msg_hold: 'Hi {parent}, here is the hold form for {students} at {school} to sign: {link}',
  msg_cancel: 'Hi {parent}, here is the cancellation notice for {students} at {school} to sign: {link}',
  themes: ['Respect', 'Focus', 'Confidence', 'Discipline', 'Perseverance', 'Self-control', 'Courage', 'Kindness', 'Teamwork', 'Goal setting', 'Gratitude', 'Leadership'],
  curriculum_sections: ['Stances', 'Hand techniques', 'Kicks', 'Self defence', 'Sparring', 'Forms', 'Life skill'],
  onboarding: ['Welcome and tour', 'Working with children check number on file', 'Uniform issued', 'How a class runs', 'The curriculum', 'Child safety and first aid', 'Development plan agreed'],
  audit_items: ['On the floor early with a plan and in uniform', 'Energy and voice', 'Clear structure: warm-up, skill, drill, game', 'Safe: spacing, control, equipment', 'Students called by name',
    'Corrections that build them up', 'Mat chat with a life skill', 'A parent chat after class'],
  signoff_steps: ['Course done', 'Shadowed 4 classes', 'Taught 2 parts with feedback', 'Ran a full class (audit 85% or more)', 'Signed off by the manager'],
  levels: ['Assistant', 'Instructor', 'Senior instructor', 'Head instructor'],
  incident_kinds: ['Injury', 'Illness', 'Behaviour', 'Child safety concern', 'Damage or property', 'Near miss', 'Complaint', 'Other'],
  emergency: '000', child_line: '', regulator: '',
  protocol: 'Make the area safe and give first aid.\nCall emergency services if anyone is seriously hurt.\nTell the parent or carer as soon as you can.\nWrite this report the same day while it’s fresh.\nIf a child may be at risk of harm, tell the owner straight away and call the child protection line.'
};
const LISTKEYS = ['promos', 'reasons', 'timeframes', 'heard', 'hold_offers', 'themes', 'curriculum_sections', 'onboarding', 'audit_items', 'signoff_steps', 'levels', 'incident_kinds'];
const DESK_TABLES = ['hub_config', 'fd_families', 'fd_trials', 'fd_contacts', 'fd_terms', 'fd_enrolments', 'fd_holds', 'fd_cancels', 'ih_curriculum', 'ih_staff', 'ih_audits', 'ih_incidents'];
async function loadDesk() {
  if (isMam()) { [...DESK_TABLES, 'mh_codes', 'mh_devices', 'mh_requests', 'mh_game', 'bp_bookings', 'hc_camps', 'hc_bookings', 'pl_teachers', 'pl_lessons', 'gr_events', 'gr_entries'].forEach(t => { S[t] = []; });
    const kc = await Promise.all(['kc_library', 'kc_setup', 'kc_plans', 'pay_accounts'].map(t => DB.all(t).catch(() => []))); [S.kc_library, S.kc_setup, S.kc_plans, S.pay_accounts] = kc; return; }
  const mine = new Set(mySchoolIds());
  const T = [...DESK_TABLES, ...MH_TABLES, 'bp_bookings', 'hc_camps', 'hc_bookings', 'pl_teachers', 'pl_lessons', 'gr_events', 'gr_entries', 'kc_setup', 'kc_plans', 'pay_accounts'], got = await Promise.all(T.map(t => DB.all(t).catch(() => [])));
  T.forEach((t, i) => { S[t] = got[i].filter(r => mine.has(r.school_id)); });
  if (!DB.demo) for (const sid of mine) if (!can(sid, 'admin_hub') && can(sid, 'instructor_hub')) S.fd_trials = S.fd_trials.concat(await DB.rpc('staff_trials', { p_school: sid }).catch(() => []) || []);
  S.cbuilds = [...mine].some(sid => leads(sid) && hasSys(sid, 'curriculum_builder')) ? (await DB.all('curriculum_builds', { order: 'created_at.desc' }).catch(() => [])).filter(b => mine.has(b.school_id)) : [];
  S.kc_library = [...mine].some(sid => hasSys(sid, 'kids_curriculum')) ? (await DB.all('kc_library').catch(() => [])).filter(x => x.published) : [];
  // what the database's policies do, for the demo: staff see their own records and the incidents they reported; leads see all
  if (DB.demo) {
    S.ih_staff = S.ih_staff.filter(r => can(r.school_id, 'records') || r.person_id === S.me.id); S.ih_audits = S.ih_audits.filter(r => can(r.school_id, 'records') || r.person_id === S.me.id);
    S.ih_incidents = S.ih_incidents.filter(r => can(r.school_id, 'records') || r.created_by === S.me.id); S.ih_curriculum = S.ih_curriculum.filter(r => r.published || leads(r.school_id));
  }
}
const cfgOf = sid => { const c = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, out = { ...DESK_DEFAULTS };
  Object.entries(c).forEach(([k, v]) => { if (v !== '' && v != null && !(Array.isArray(v) && !v.length && LISTKEYS.includes(k))) out[k] = v; }); return out; };
const famOf = id => (S.fd_families || []).find(f => f.id === id);
const famName = f => (f ? [f.first_name, f.last_name].filter(Boolean).join(' ') : '');
const famKids = fid => S.osStudents.filter(k => k.family_id === fid);
const kidName = id => (S.osStudents.find(k => k.id === id) || {}).name || '';
const ageOf = dob => { if (!dob) return null; const a = parse(dob), n = new Date(); let y = n.getFullYear() - a.getFullYear(); if (n.getMonth() < a.getMonth() || (n.getMonth() === a.getMonth() && n.getDate() < a.getDate())) y--; return y; };
// Each school's own web address (0017): /<slug>/member, /<slug>/join, /<slug>/enrol/<token> ... The demo makes one from the name.
const slugOf = sid => { const st = setupOf(sid) || {}; return st.slug || (DB.demo ? String(st.brand_name || (S._s[sid] || {}).name || '').toLowerCase().replace(/\(sample\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : ''); };
const siteRoot = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const famLink = (k, token, sid) => slugOf(sid) ? `${siteRoot()}${slugOf(sid)}/${k}/${token}${DB.demo ? '?demo=1' : ''}` : `${siteRoot()}family.html?k=${k}&t=${token}${DB.demo ? '&demo=1' : ''}`;
// What a module costs a school: monthly, plus a one-off setup fee for done-for-you modules MAM sets up (add-ons have none).
const sysPrice = h => { const m = Number(h && h.price_month) || 0, st = Number(h && h.price_setup) || 0;
  return !h || h.tier === 'included' || (!m && !st) ? '' : [st ? dollars(st) + ' setup' : '', m ? dollars(m) + ' a month' : ''].filter(Boolean).join(' + '); };
const dollars = n => (n == null || n === '' ? '' : '$' + Number(n).toFixed(2).replace(/\.00$/, ''));
const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
const cells = l => l.split('|').map(x => x.trim());
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Free class times for the next 3 weeks, from the school's timetable, with spaces left after booked trials.
const locsOf = sid => (cfgOf(sid).locations || []).filter(l => l && l.name);
function slots(sid, weeks = 3) {
  const cl = cfgOf(sid).classes || [], out = [], now = new Date();
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    cl.filter(c => c.day === DAYS[d.getDay()]).forEach(c => {
      const [h, m] = String(c.time || '').split(':').map(Number); if (isNaN(h)) return;
      const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m || 0); if (at < now) return;
      const taken = (S.fd_trials || []).filter(t => t.school_id === sid && t.status === 'booked' && t.class_label === c.name && Math.abs(new Date(t.at) - at) < 6e4).length;
      out.push({ at: at.toISOString(), name: c.name, loc: c.loc || '', left: c.cap ? Math.max(0, Number(c.cap) - taken) : null });
    });
  }
  return out;
}
const slotPick = (sid, name = 'slot') => { const ss = slots(sid);
  return ss.length ? `<label>Trial class<select name="${name}"><option value="">Choose a class</option>${ss.map(x => `<option value="${x.at}|${esc(x.name)}"${x.left === 0 ? ' disabled' : ''}>${esc(fmtWhen(x.at))} · ${esc(x.name)}${x.left != null ? ` · ${x.left === 0 ? 'full' : x.left + ' left'}` : ''}</option>`).join('')}</select></label>
    <details class="small"><summary>A different time</summary><label>Day and time<input type="datetime-local" name="${name}_at"></label><label>Class<input name="${name}_name"></label></details>`
    : `<div class="two"><label>Trial day and time<input type="datetime-local" name="${name}_at"></label><label>Class<input name="${name}_name"></label></div><p class="muted small">Add your timetable in Settings to book from your class times.</p>`; };
const slotOf = (d, name = 'slot') => { if (d[name]) { const [at, ...n] = d[name].split('|'); return { at, name: n.join('|') }; } if (d[name + '_at']) return { at: new Date(d[name + '_at']).toISOString(), name: d[name + '_name'] || '' }; return null; };
const programsOf = sid => ((setupOf(sid) || {}).programs || []).map(p => p.name).filter(Boolean);
const progPick = (sid, name, v) => { const ps = programsOf(sid); return ps.length ? `<select name="${name}"><option value=""></option>${[...new Set([...ps, ...(v ? [v] : [])])].map(p => `<option${p === v ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>` : `<input name="${name}" value="${esc(v || '')}">`; };
const teamPick = (sid, name, v) => `<select name="${name}">${teamOf(sid).map(x => `<option value="${x.p.id}"${x.p.id === (v || S.me.id) ? ' selected' : ''}>${esc(x.p.name)}</option>`).join('')}</select>`;
const latestTerms = sid => (S.fd_terms || []).filter(t => t.school_id === sid).sort((a, b) => b.version - a.version)[0];

// ---------- Today: what needs doing ----------

// ---------- enquiries, trials and enrolments ----------
// The booking call: the parent, up to 4 students, the fact-find and the trial, in one form.
// The recommendation: a membership for each student, any offer and the start date. Then a link the family fills in and signs.
// Payment's set up on the billing provider's page: the family's details from the form go onto their record and they're members.
async function enrolPaid(id) {
  const e = S.fd_enrolments.find(x => x.id === id), sub = e.submitted || {}, fam = famOf(e.family_id), plan = e.plan || {};
  if (!confirm(`Has ${famName(fam)} set up their payments? They become members now.`)) return;
  await DB.update('fd_families', { id: fam.id }, { first_name: sub.first_name || fam.first_name, last_name: sub.last_name || fam.last_name, mobile: sub.mobile || fam.mobile, email: sub.email || fam.email,
    address: sub.address || fam.address, emergency_name: sub.emergency_name || fam.emergency_name, emergency_phone: sub.emergency_phone || fam.emergency_phone, heard: fam.heard || sub.heard || null });
  for (const k of (sub.students || [])) {
    const p = (plan.students || []).find(x => x.id === k.id) || (plan.students || []).find(x => x.name === k.name) || {};
    const row = { name: k.name, dob: k.dob || null, program: k.program || p.program || null, medical: k.medical || null, membership: p.membership || null, plan: p.membership || null, status: 'active', family_id: fam.id, parent_name: famName({ ...fam, ...sub }), phone: sub.mobile || fam.mobile, email: sub.email || fam.email };
    const age = ageOf(k.dob); if (age != null && age > 0) row.age = age;
    const kid = k.id || p.id; // a joining form's students were made with the form: enrol those, don't add them again
    if (kid && S.osStudents.some(x => x.id === kid)) await DB.update('os_students', { id: kid }, row);
    else await DB.insert('os_students', { school_id: e.school_id, ...row });
    for (const t of S.fd_trials.filter(t => t.student_id === kid && ['attended', 'booked', 'absent'].includes(t.status))) await DB.update('fd_trials', { id: t.id }, { status: 'enrolled', outcome: 'enrolled' });
  }
  await DB.update('fd_enrolments', { id: e.id }, { status: 'enrolled', payment_done_at: new Date().toISOString(), payment_done_by: S.me.id });
  await refresh(); toast(`${famName(fam)} enrolled`);
}
const sigImg = r => (r.signature ? `<img class="sig" src="${esc(r.signature)}" alt="Signature of ${esc(r.signed_name)}"><p class="small">Signed by ${esc(r.signed_name)} on ${esc(fmtWhen(r.signed_at))}</p>` : '<p class="muted">Not signed yet.</p>');
function enrolView(id) {
  const e = S.fd_enrolments.find(x => x.id === id), s = e.submitted || e.draft || {}, p = e.plan || {}, t = (S.fd_terms || []).find(x => x.id === e.terms_id);
  modal((p.from_form ? 'Joining form: ' : 'Recommendation: ') + famName(famOf(e.family_id)), `<div class="stack"><dl class="facts">${[['Status', ENST[e.status][0]], ['Parent', [s.first_name, s.last_name].filter(Boolean).join(' ')], ['Mobile', s.mobile], ['Email', s.email], ['Address', s.address],
    ['Emergency contact', [s.emergency_name, s.emergency_phone].filter(Boolean).join(', ')], ['Photos', e.photo_ok == null ? '' : e.photo_ok ? 'Yes' : 'No'], ['Terms', t ? 'Version ' + t.version : 'None'], ['First class', fmtD(p.start_on)], ['Location', p.location], ['Offer', p.promo], ['Start-up cost', dollars(p.startup)]].filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${p.by_name ? `<p class="small">Recommended by <b>${esc(p.by_name)}</b>${p.offer_until ? ` · offer ends ${esc(fmtD(p.offer_until))}` : ''}</p>` : ''}
    <h3>Students</h3><div class="list">${(s.students && s.students.length ? s.students : p.students || []).map(k => { const pl = (p.students || []).find(x => x.id === k.id) || {}; return `<div class="item"><span class="grow"><span class="t">${esc(k.name)}</span><span class="s">${esc([k.dob && 'born ' + fmtD(k.dob), k.program || pl.program, pl.membership, pl.per_week, pl.weekly != null && dollars(pl.weekly) + ' a week', k.days].filter(Boolean).join(' · '))}</span>${(pl.days || []).length ? `<span class="s">Best classes: ${esc(pl.days.join(', '))}</span>` : ''}${(pl.reasons || []).length ? `<span class="s">Why: ${esc(pl.reasons.join(', '))}</span>` : ''}${pl.saw ? `<span class="s">Saw in class: ${esc(pl.saw)}</span>` : ''}${k.medical ? `<span class="s"><b>Medical:</b> ${esc(k.medical)}</span>` : ''}${extraRows(e.school_id, k).map(([q, v]) => `<span class="s"><b>${esc(q)}</b> ${esc(v)}</span>`).join('')}</span></div>`; }).join('')}</div>
    ${extraRows(e.school_id, s).length ? `<h3>Their answers</h3><dl class="facts">${extraRows(e.school_id, s).map(([q, v]) => `<div><dt>${esc(q)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${sigImg(e)}<div class="row">${['sent', 'started'].includes(e.status) ? `<button class="btn" data-act="enrol-send" data-id="${e.id}">Send the link again</button><button class="btn" data-act="enrol-cancel" data-id="${e.id}">Cancel this link</button>` : ''}</div></div>`, true);
}

// ---------- families ----------
function famForm(sid, fid) {
  const f = fid ? famOf(fid) : { school_id: sid }, kids = fid ? famKids(fid) : [];
  modal(fid ? 'Edit family details' : 'Add a family', `<form data-form="fam" data-id="${fid || ''}" data-school="${sid}" class="stack">
    <div class="two"><label>Parent first name<input name="first_name" required value="${esc(f.first_name || '')}"></label><label>Last name<input name="last_name" value="${esc(f.last_name || '')}"></label></div>
    <div class="two"><label>Mobile<input name="mobile" type="tel" value="${esc(f.mobile || '')}"></label><label>Email<input name="email" type="email" value="${esc(f.email || '')}"></label></div>
    <label>Address<input name="address" value="${esc(f.address || '')}"></label>
    <div class="two"><label>Emergency contact<input name="emergency_name" value="${esc(f.emergency_name || '')}"></label><label>Emergency phone<input name="emergency_phone" type="tel" value="${esc(f.emergency_phone || '')}"></label></div>
    <h3>Students</h3>${[...kids, ...Array(fid ? 1 : 3).fill(null)].map((k, i) => `<div class="kidrow"><div class="three"><label>Name<input name="k${i}_name" value="${esc(k ? k.name : '')}"></label><label>Date of birth<input type="date" name="k${i}_dob" value="${esc(k ? k.dob || '' : '')}"></label><label>Program${progPick(sid, 'k' + i + '_program', k ? k.program : '')}</label></div>
      <div class="two"><label>Rank<input name="k${i}_rank" value="${esc(k ? k.rank || '' : '')}"></label><label>Status<select name="k${i}_status">${opts(OSST, k ? k.status : 'active')}</select></label></div>
      <label>Medical<input name="k${i}_medical" value="${esc(k ? k.medical || '' : '')}"></label>${k ? `<input type="hidden" name="k${i}_id" value="${k.id}">` : ''}</div>`).join('')}
    <label>Notes<textarea name="notes" rows="2">${esc(f.notes || '')}</textarea></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button>${fid ? `<button class="btn" type="button" data-act="fam-archive" data-id="${fid}">Archive</button>` : ''}</div></form>`, true);
}
async function saveFam(f, d) {
  const sid = f.dataset.school, row = { first_name: d.first_name, last_name: d.last_name || null, mobile: d.mobile || null, email: (d.email || '').toLowerCase() || null, address: d.address || null, emergency_name: d.emergency_name || null, emergency_phone: d.emergency_phone || null, notes: d.notes || null };
  const fam = f.dataset.id ? (await DB.update('fd_families', { id: f.dataset.id }, row))[0] || famOf(f.dataset.id) : await DB.insert('fd_families', { school_id: sid, ...row });
  for (let i = 0; i < 12; i++) {
    if (!(('k' + i + '_name') in d)) break;
    const id = d['k' + i + '_id'], name = d['k' + i + '_name']; if (!name) continue;
    const dob = d['k' + i + '_dob'] || null, age = ageOf(dob);
    const k = { name, dob, program: d['k' + i + '_program'] || null, rank: d['k' + i + '_rank'] || null, medical: d['k' + i + '_medical'] || null, status: d['k' + i + '_status'] || 'active', family_id: fam.id, parent_name: famName({ ...row }), phone: row.mobile, email: row.email };
    if (age != null && age > 0) k.age = age;
    if (id) await DB.update('os_students', { id }, k); else await DB.insert('os_students', { school_id: sid, imported: k.status === 'active', ...k });
  }
  close(); await refresh(); if (!f.dataset.id) go(`fam/${sid}/${fam.id}`); toast('Saved');
}
function nextBelt(sid, k) {
  const cur = (S.ih_curriculum || []).find(c => c.school_id === sid && c.program === k.program && c.belt === k.rank);
  if (cur && cur.next_belt) return cur.next_belt;
  const belts = (((setupOf(sid) || {}).programs || []).find(p => p.name === k.program) || {}).belts || [], i = belts.indexOf(k.rank);
  return i >= 0 ? belts[i + 1] || '' : '';
}

// ---------- holds and cancellations ----------
const kidChecks = (fid, pick = ['active', 'hold']) => famKids(fid).filter(k => pick.includes(k.status)).map(k => `<label class="check"><input type="checkbox" name="kid_${k.id}" checked> ${esc(k.name)}</label>`).join('');
// Inside the school's terms: sick or injured, up to the school's number of weeks. Anything else needs the owner's OK.
function holdOpen(id) {
  const h = S.fd_holds.find(x => x.id === id), fam = famOf(h.family_id), lead = can(h.school_id, 'approve'), [st] = HOLDST[h.status], by = x => (S._p[x] || {}).name;
  const btn = (act, t, pri) => `<button class="btn${pri ? ' pri' : ''}" data-act="${act}" data-id="${h.id}">${t}</button>`;
  const acts = { pending: lead ? btn('hold-approve', 'Approve', 1) + btn('hold-decline', 'Decline') : '<span class="muted small">Waiting for someone who can approve.</span>', approved: btn('hold-send', 'Send for signing', 1),
    signed: btn('hold-paused', 'Billing paused', 1), paused: btn('hold-start', 'Start the hold now', 1), on_hold: btn('hold-back', 'Back from hold', 1) }[h.status] || '';
  modal('Hold: ' + famName(fam), `<div class="stack"><dl class="facts">${[['Status', st], ['Who', h.student_ids.map(kidName).join(', ')], ['Why', holdWhy(h.reason) + (h.reason_note ? ': ' + h.reason_note : '')],
    ['Certificate', { received: 'Received', to_follow: 'To follow' }[h.certificate]], ['Dates', `${fmtD(h.start_on)} to ${fmtD(h.back_on)}`], ['Inside the terms', h.within_terms ? 'Yes' : 'No'], ['Offered', h.offered], ['In their words', h.their_words], ['Staff notes', h.staff_notes],
    ['Dealt with by', by(h.dealt_by)], ['Decided by', h.decided_by ? `${by(h.decided_by)}, ${fmtWhen(h.decided_at)}` : '']].filter(([, v]) => v).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
    ${sigImg(h)}<div class="row">${acts}<a class="btn" href="#fam/${h.school_id}/${h.family_id}" data-act="close">Family card</a></div>
    ${h.status === 'signed' ? '<p class="muted small">Pause their payments in your billing system, then tap Billing paused. MAM Hub doesn’t change billing.</p>' : ''}</div>`, true);
}
function cancelOpen(id) {
  const c = S.fd_cancels.find(x => x.id === id), fam = famOf(c.family_id), lead = can(c.school_id, 'approve'), by = x => (S._p[x] || {}).name;
  const btn = (act, t, pri) => `<button class="btn${pri ? ' pri' : ''}" data-act="${act}" data-id="${c.id}">${t}</button>`;
  const acts = { to_sign: btn('cancel-send', 'Send for signing', 1) + btn('cancel-withdraw', 'They’re staying after all') + btn('cancel-dup', 'Duplicate'),
    pending: (lead ? btn('cancel-approve', 'Approve the early stop', 1) + btn('cancel-notice', 'Full notice applies') : '<span class="muted small">Waiting for someone who can approve.</span>') + btn('cancel-withdraw', 'They’re staying after all'),
    notice: btn('cancel-stopped', 'Billing stopped', 1) + btn('cancel-withdraw', 'They’re staying after all'), approved_early: btn('cancel-stopped', 'Billing stopped', 1) }[c.status] || '';
  modal('Cancellation: ' + famName(fam), `<div class="stack"><dl class="facts">${[['Status', CANST[c.status][0]], ['Who', c.student_ids.map(kidName).join(', ')], ['Why', c.reason], ['In their words', c.their_words], ['Offered', c.offered], ['What kept them', c.saved_with],
    ['Notice', c.outcome === 'cancelling' ? `${c.notice_days} days from ${fmtD(c.notice_on)}` : ''], ['Last class', fmtD(c.last_class_on)], ['Last payment', fmtD(c.last_payment_on)], ['Uniform balance', dollars(c.uniform_balance)], ['Early stop', c.early_stop ? 'Asked for' : ''],
    ['Staff notes', c.staff_notes], ['Dealt with by', by(c.dealt_by)], ['Decided by', c.decided_by ? `${by(c.decided_by)}, ${fmtWhen(c.decided_at)}` : '']].filter(([, v]) => v).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
    ${c.outcome === 'cancelling' ? sigImg(c) : ''}<div class="row">${acts}<a class="btn" href="#fam/${c.school_id}/${c.family_id}" data-act="close">Family card</a></div>
    ${['notice', 'approved_early'].includes(c.status) ? '<p class="muted small">Stop their payments in your billing system after the last payment, then tap Billing stopped. MAM Hub doesn’t change billing.</p>' : ''}</div>`, true);
}

// ---------- the front desk, laid out like AMA OS: a home with what needs doing, trials by day, and step-by-step forms ----------
const ini = n => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
const hueOf = n => [...String(n || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
const avatar = (n, big) => `<span class="av${big ? ' big' : ''}" style="--h:${hueOf(n)}" aria-hidden="true">${esc(ini(n))}</span>`;
const pk = (name, val, label, sub = '', on = false, type = 'radio', extra = '') => `<label class="pk"><input type="${type}" name="${name}" value="${esc(val)}"${on ? ' checked' : ''}${extra}><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
const ck = (name, val, label, on = false, type = 'radio', extra = '') => `<label class="ck"><input type="${type}" name="${name}" value="${esc(val)}"${on ? ' checked' : ''}${extra}><span>${label}</span></label>`;
const hstep = (n, title, body, attrs = '') => `<section class="hf-step"${attrs}><h3><span>${n}</span>${title}</h3>${body}</section>`;
const sayBox = t => `<div class="hf-say"><b>Say this</b>${esc(t)}</div>`;
const seeTag = k => `<span class="seetag ${k}">${k === 'fam' ? 'The family sees this' : 'Staff only'}</span>`;
const dayLabel = s => { const d = parse(String(s).slice(0, 10)); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const timeLabel = ts => { const d = new Date(ts); return `${d.getHours() % 12 || 12}:${p2(d.getMinutes())}${d.getHours() < 12 ? 'am' : 'pm'}`; };
const localDay = ts => iso(new Date(ts));
const dateChips = (name, list) => `<div class="cks">${list.map(([l, v]) => `<button type="button" class="chip" data-act="set-date" data-name="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
const nextMon = () => addDays(today(), ((8 - parse(today()).getDay()) % 7) || 7);
const memberKids = fid => famKids(fid).filter(k => ['active', 'hold'].includes(k.status));
function famTag(fid) {
  const ks = famKids(fid);
  return ks.some(k => k.status === 'active') ? ['Member', 'mem'] : ks.some(k => k.status === 'hold') ? ['On hold', 'hold'] : ks.some(k => ['booked', 'came'].includes(k.status)) ? ['Trial', 'tri']
    : ks.some(k => k.status === 'lead') ? ['Enquiry', 'tri'] : ks.length ? ['Left', ''] : ['Family', ''];
}
const famRow = (f, attrs, tagName = 'button') => { const [t, k] = famTag(f.id);
  return `<${tagName} ${tagName === 'button' ? 'type="button" ' : ''}class="fr-i" ${attrs}>${avatar(famName(f))}<span class="fr-b"><b>${esc(famName(f))}</b>${famKids(f.id).length ? `<span class="fr-kids">${famKids(f.id).map(x => `<i>${esc(x.name)}</i>`).join('')}</span>` : ''}
    <small>${esc([f.mobile || 'no mobile', f.email].filter(Boolean).join(' · '))}</small></span><span class="fr-tag ${k}">${t}</span><em aria-hidden="true">›</em></${tagName}>`; };
function famHits(sid, q, only, max = 8) {
  q = String(q || '').toLowerCase().trim(); const qd = q.replace(/\D/g, '');
  return (S.fd_families || []).filter(f => f.school_id === sid && !f.archived && (!only || only(f)) && (!q || [famName(f), f.email, ...famKids(f.id).map(k => k.name)].join(' ').toLowerCase().includes(q) || (qd.length >= 3 && String(f.mobile || '').replace(/\D/g, '').includes(qd))))
    .sort((a, b) => famName(a).localeCompare(famName(b))).slice(0, max);
}
function msgText(sid, kind, fam, names, link) {
  return (cfgOf(sid)['msg_' + kind] || DESK_DEFAULTS['msg_' + kind]).replace(/\{parent\}/g, fam.first_name || '').replace(/\{students\}/g, names.join(' and ')).replace(/\{school\}/g, brandOf(sid)).replace(/\{link\}/g, link);
}
function sendLink(sid, kind, token, fam, kidIds) {
  const link = famLink(kind, token, sid), text = msgText(sid, kind, fam, kidIds.map(kidName).filter(Boolean), link);
  S.linkTo = { mobile: fam.mobile || '', email: fam.email || '', subject: brandOf(sid), link };
  modal('Send the link', `<div class="stack"><p class="muted small">Send it from your own phone or email. Nothing is sent from MAM Hub. You can change the words before you send.</p>
    <label>Message<textarea id="linkText" rows="4">${esc(text)}</textarea></label>
    <div class="row">${fam.mobile ? `<button class="btn pri" data-act="link-send" data-v="sms">Text ${esc(fam.mobile)}</button>` : ''}${fam.email ? '<button class="btn" data-act="link-send" data-v="mail">Email</button>' : ''}
      <button class="btn" data-act="link-send" data-v="copy">Copy message</button><button class="btn" data-act="copy" data-text="${esc(link)}">Copy link only</button>
      <a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Open it</a></div></div>`);
}

// ---------- the forms open as a page inside the Admin Hub ----------
function deskOpen(kind, sid, fid = null, extra = {}) {
  S.desk = { kind, sid, fid, q: '', ...extra }; S.chk = null; close();
  S.ahubTab = { book: 'trials', enrol: 'trials', hold: 'holds', cancel: 'holds' }[kind];
  if (S.view === 'ahub') draw(); else go('ahub/' + sid);
  scrollTo(0, 0);
}
const DESK_TITLE = { book: 'Book a trial', enrol: 'Recommendation', hold: 'Hold', cancel: 'Cancellation', join: 'Joining form' };
// The school's open joining form: a link for its website, or opened on the front desk tablet. A signed form makes a new
// family, its students (as enquiries) and a signed enrolment, which shows under "Enrolments signed: set up payment".
const joinLink = (key, desk, sid) => { const q = [desk && 'desk=1', DB.demo && 'demo=1'].filter(Boolean).join('&');
  return slugOf(sid) ? `${siteRoot()}${slugOf(sid)}/join${q ? '?' + q : ''}` : `${siteRoot()}family.html?k=join&t=${key}${desk ? '&desk=1' : ''}${DB.demo ? '&demo=1' : ''}`; };
function joinPage(D) {
  const sid = D.sid, c = cfgOf(sid), lead = leads(sid), on = c.join_on === true && !!c.join_key;
  const ins = (S.fd_enrolments || []).filter(e => e.school_id === sid && (e.plan || {}).from_form).sort((a, b) => String(b.signed_at || b.created_at).localeCompare(String(a.signed_at || a.created_at)));
  const terms = latestTerms(sid), prog = programsOf(sid).length;
  const warn = [!terms && 'Your terms aren’t set up yet (Settings). Families will be told the school will go through them.', !prog && 'Add your programs in setup so families can pick one.',
    !c.billing_link && 'Add your billing provider’s sign-up page (Settings) so families can set up payment straight after signing.'].filter(Boolean);
  return `<div class="hf"><section class="hf-step"><div class="row between"><h3>${on ? 'Your joining form is open' : 'Your joining form is closed'}</h3><span class="fr-tag ${on ? 'ok' : ''}">${on ? 'Open' : 'Closed'}</span></div>
      <p class="muted small">Families fill in their details, their students, health notes and emergency contact, choose a membership, then read and sign your terms. Nothing about their card or bank is taken here.</p>
      ${on ? `<label>Link for your website, socials or a text<input readonly value="${esc(joinLink(c.join_key, false, sid))}" data-pick></label>
        <div class="row"><button type="button" class="btn pri" data-act="copy" data-text="${esc(joinLink(c.join_key, false, sid))}">Copy the link</button>
          <a class="btn" href="${esc(joinLink(c.join_key, true, sid))}" target="_blank" rel="noopener">Open on this tablet</a>
          <a class="btn" href="${esc(joinLink(c.join_key, false, sid))}" target="_blank" rel="noopener">See what families see</a></div>
        <p class="muted small">On the front desk tablet nothing the family types is kept, and it starts a fresh form for the next family.</p>` : ''}
      ${lead ? `<div class="row">${on ? `<button type="button" class="btn" data-act="join-set" data-school="${sid}" data-v="off">Close the form</button><button type="button" class="btn" data-act="join-set" data-school="${sid}" data-v="new">Make a new link</button>`
        : `<button type="button" class="btn pri" data-act="join-set" data-school="${sid}" data-v="on">Open the joining form</button>`}</div>
        ${on ? '<p class="muted small">A new link stops the old one working, for example if it’s been shared somewhere it shouldn’t be.</p>' : ''}` : '<p class="muted small">The owner or an admin opens and closes it.</p>'}
      ${warn.length ? `<div class="hf-warn">${warn.map(esc).join('<br>')}</div>` : ''}</section>
    ${lead ? `<form class="hf-step" data-form="joincfg" data-id="${sid}"><h3>Welcome words</h3><label>Shown at the top of the form<textarea name="join_intro" rows="3" placeholder="Welcome! This form takes about 5 minutes.">${esc(c.join_intro || '')}</textarea></label>
      <p class="muted small">Memberships and the timetable come from Settings. No emoji.</p><div class="row"><button class="btn" type="submit">Save</button></div></form>` : ''}
    <section class="hf-step"><h3>Forms in</h3>${ins.length ? `<div class="trials">${ins.slice(0, 30).map(e => { const f = famOf(e.family_id) || {}, [st, k] = ENST[e.status];
      return `<div class="trial"><div class="t">${esc(fmtShort(iso(new Date(e.signed_at || e.created_at))))}</div><div class="w"><b><a href="#fam/${sid}/${e.family_id}">${esc(famName(f))}</a></b><span>${esc(((e.plan || {}).students || []).map(x => x.name + (x.membership ? ' · ' + x.membership : '')).join(', '))}</span></div>
        <div class="tright"><span class="st ${k}">${esc(st)}</span>${e.status === 'signed' ? `<button type="button" class="chip pri" data-act="enrol-paid" data-id="${e.id}">Payment set up: enrol</button>` : ''}<button type="button" class="chip" data-act="enrol-view" data-id="${e.id}">View</button></div></div>`; }).join('')}</div>`
      : '<p class="muted small">No joining forms yet.</p>'}<p class="muted small">Already a family here? Their form makes a new family card, so check for a duplicate on the family page before you enrol.</p></section></div>`;
}
async function joinSet(sid, v) {
  const cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, next = { ...cur };
  if (v === 'off') { if (!confirm('Close the joining form? The link stops working until you open it again.')) return; next.join_on = false; }
  else { if (v === 'new' && !confirm('Make a new link? The old link stops working straight away.')) return; next.join_on = true; if (v === 'new' || !next.join_key) next.join_key = crypto.randomUUID(); }
  await DB.upsert('hub_config', { school_id: sid, cfg: next }, 'school_id'); await refresh();
  toast(v === 'off' ? 'Joining form closed' : v === 'new' ? 'New link made' : 'Joining form open');
}
function deskPage() {
  const D = S.desk, body = { book: bookPage, enrol: enrolPage, hold: holdPage, cancel: cancelPage, join: joinPage }[D.kind](D);
  const title = D.kind === 'book' && D.from ? 'Move or rebook the trial' : DESK_TITLE[D.kind];
  return `<button class="back" data-act="desk-close">‹ Back</button><div class="hf-head"><h2>${title}</h2></div>${body}`;
}
const deskFoot = (btn, sum = '') => `<div class="hf-foot"><div class="hf-terms" data-sum>${sum}</div><div class="row"><button class="btn pri" type="submit">${btn}</button><button class="btn" type="button" data-act="desk-close">Cancel</button></div></div>`;
// Step 1 of every form: find the family first, so nothing is entered twice.
function famStep(n, D, o) {
  const f = D.fid && famOf(D.fid);
  if (f) {
    const ks = famKids(f.id).filter(k => o.kids.includes(k.status)), pre = D.kids;
    return hstep(n, o.title, `<div class="hf-fam">${avatar(famName(f))}<div class="grow"><div class="hf-fh"><b>${esc(famName(f))}</b><span class="fr-tag ${famTag(f.id)[1]}">${famTag(f.id)[0]}</span></div>
      <p class="muted small">${esc([f.mobile || 'no mobile', f.email || 'no email'].join(' · '))}</p>
      ${ks.length ? `<p class="hf-q">${o.kidLabel}</p><div class="cks">${ks.map(k => ck('kid_' + k.id, '1', esc(k.name) + (k.program ? ` <small>${esc(k.program)}</small>` : ''), !pre || pre.includes(k.id), 'checkbox', ` data-n="${esc(k.name)}"`)).join('')}</div>` : `<p class="hf-warn">${o.noKids}</p>`}
      ${o.after ? o.after(f) : ''}${D.from ? '' : '<button type="button" class="link" data-act="desk-fam" data-id="">Not them: search again</button>'}</div></div>`);
  }
  return hstep(n, o.title, `<input type="search" data-act="desk-q" placeholder="Parent or student name, mobile or email" value="${esc(D.q || '')}" autocomplete="off" aria-label="Find the family">
    <p class="muted small">${o.help}</p><div id="hfRes" class="fr-list">${deskResults()}</div>${o.newFam || ''}`);
}
function deskResults() {
  const D = S.desk; if (!D || D.fid) return '';
  const only = D.kind === 'book' || D.kind === 'enrol' ? null : f => memberKids(f.id).length;
  const q = String(D.q || '').trim(), hits = q.length >= 2 || !['book', 'enrol'].includes(D.kind) ? famHits(D.sid, q, only, D.kind === 'book' ? 6 : 8) : [];
  return hits.map(f => famRow(f, `data-act="desk-fam" data-id="${f.id}"`)).join('') + (q.length >= 2 && !hits.length ? `<p class="muted small">No family matches${D.kind === 'book' ? '. Fill in a new family below.' : '.'}</p>` : '');
}
// The preview before anything is saved: what the family will be sent and will sign, and what only staff see.
function preview(f, P) {
  f.querySelectorAll('.fp-box').forEach(x => x.remove());
  const foot = f.querySelector('.hf-foot'), tb = rows => `<table class="fp-t">${rows.filter(([, v]) => v).map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</table>`;
  const box = document.createElement('div'); box.className = 'fp-box';
  box.innerHTML = `<h3>Check before saving</h3><p>${P.next}</p>
    ${P.msg ? `<div class="fp-sec">${seeTag('fam')}<b>Text to ${esc(P.msg.to || '(no mobile on file)')}</b><pre class="fp-mail">${esc(P.msg.text)}</pre><p class="muted small">You send it from your own phone or email after saving. The link is made when you save.</p></div>` : ''}
    ${P.html ? `<div class="fp-sec">${seeTag('fam')}<b>What they see</b><div class="rv-wrap"${P.css ? ` style="${P.css}"` : ''}>${P.html}</div></div>` : ''}
    ${P.fam && P.fam.some(([, v]) => v) ? `<div class="fp-sec">${seeTag('fam')}<b>On the form they sign</b>${tb(P.fam)}</div>` : ''}
    ${P.staff && P.staff.some(([, v]) => v) ? `<div class="fp-sec">${seeTag('staff')}${tb(P.staff)}</div>` : ''}
    <div class="row gap-top"><button type="button" class="btn pri" data-act="fp-go">Looks right: save</button><button type="button" class="btn" data-act="fp-back">Change something</button></div>`;
  foot.before(box); foot.hidden = true; box.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
const previewed = f => { const ok = f.dataset.ok === '1'; delete f.dataset.ok; return ok; };
const pickedKids = (d, fid) => famKids(fid).filter(k => d['kid_' + k.id]).map(k => k.id);

// ---------- Today: needs you now, this week, and the trials ----------
const trialsOf = sid => (S.fd_trials || []).filter(t => t.school_id === sid);
const liveLead = t => !['not_interested', 'not_now', 'enrolled', 'member'].includes(t.outcome) && !(S.fd_enrolments || []).some(e => e.family_id === t.family_id && e.status === 'enrolled');
function deskCounts(sid) {
  const now = new Date().toISOString(), d = today(), tr = trialsOf(sid), hs = (S.fd_holds || []).filter(h => h.school_id === sid), cs = (S.fd_cancels || []).filter(c => c.school_id === sid);
  const ens = (S.fd_enrolments || []).filter(e => e.school_id === sid);
  return {
    check: tr.filter(t => t.status === 'booked' && t.at < now), today: tr.filter(t => t.status === 'booked' && localDay(t.at) === d && t.at >= now), up: tr.filter(t => t.status === 'booked' && t.at >= now),
    came: tr.filter(t => t.status === 'attended' && liveLead(t)), noshow: tr.filter(t => t.status === 'absent' && liveLead(t)),
    calls: tr.filter(t => ['attended', 'absent'].includes(t.status) && liveLead(t) && (!t.next_on || t.next_on <= d)),
    pay: ens.filter(e => e.status === 'signed'), links: ens.filter(e => ['sent', 'started'].includes(e.status)),
    leads: (S.fd_families || []).filter(f => f.school_id === sid && !f.archived && famKids(f.id).some(k => k.status === 'lead') && !tr.some(t => t.family_id === f.id && t.status !== 'removed')),
    approve: [...hs.filter(h => h.status === 'pending'), ...cs.filter(c => c.status === 'pending')],
    sign: [...hs.filter(h => h.status === 'approved'), ...cs.filter(c => c.status === 'to_sign')],
    billing: [...hs.filter(h => h.status === 'signed' || (h.status === 'paused' && h.start_on <= d) || (h.status === 'on_hold' && h.back_on <= addDays(d, 3))),
      ...cs.filter(c => c.status === 'approved_early' || (c.status === 'notice' && (!c.last_payment_on || c.last_payment_on <= addDays(d, 3))))],
    hs, cs, ens
  };
}
function deskHome(sid) {
  const C = deskCounts(sid), d = today(), wk = monday(d), inWk = s => s && String(s).slice(0, 10) >= wk && String(s).slice(0, 10) <= addDays(wk, 6);
  const nr = (n, l, tab, fl, hot) => n ? `<button type="button" class="hn-r${hot ? ' hot' : ''}" data-act="desk-go" data-v="${tab}" data-f="${fl}"><span>${l}</span><b>${n}</b><i aria-hidden="true">›</i></button>` : '';
  const rows = nr(C.check.length, 'Trials to check: did they come?', 'trials', 'check', 1) + nr(C.pay.length, 'Enrolments signed: set up payment', 'trials', 'links', 1) + nr(C.calls.length, 'Follow-up calls due', 'trials', 'came')
    + nr(C.approve.length, 'Holds and cancellations to approve', 'holds', 'approve', 1) + nr(C.billing.length, 'Billing to pause, restart or stop', 'holds', 'billing', 1)
    + nr(C.sign.length, 'Waiting for the family to sign', 'holds', 'sign') + nr(C.links.length, 'Enrolment links not finished', 'trials', 'links') + nr(C.leads.length, 'Enquiries with no trial booked', 'trials', 'leads') + nr(mhReqs(sid).filter(r => r.status === 'new').length, 'From families in the app', 'members', '', 1);
  const tr = trialsOf(sid), wc = (n, l) => `<div class="hw-s"><b>${n}</b><span>${l}</span></div>`;
  const active = S.osStudents.filter(k => k.school_id === sid && k.status === 'active').length;
  const qa = [['book', 'Book a trial', 'Enquiry, fact-find and a class'], ['enrol', 'Start an enrolment', 'Send the recommendation, then they join and sign'], ['hold', 'Hold', 'Pause a membership'], ['cancel', 'Cancellation', 'Try to save it first'], ['join', 'Joining form', 'Website and front desk tablet']];
  return `<div class="hm-top"><section class="hm-c"><h2 class="hm-h">Needs you now</h2>${rows || '<p class="hn-ok">Nothing waiting. All clear.</p>'}</section>
      <section class="hm-c"><h2 class="hm-h">This week <small>${esc(fmtShort(wk))} – ${esc(fmtShort(addDays(wk, 6)))}</small></h2><div class="hw">${wc(tr.filter(t => t.status !== 'removed' && t.status !== 'rebooked' && inWk(localDay(t.at))).length, 'Trials')}
        ${wc(C.ens.filter(e => e.status === 'enrolled' && inWk(e.payment_done_at)).length, 'Joined')}${wc(C.hs.filter(h => inWk(h.created_at)).length, 'Holds')}${wc(C.cs.filter(c => inWk(c.created_at) && !['saved', 'withdrawn', 'duplicate'].includes(c.status)).length, 'Cancels')}${wc(active, 'Active')}</div>
        <div class="ih-tiles">${qa.map(([k, t, s], i) => `<button type="button" class="ih-tile" data-act="desk-new" data-k="${k}" data-school="${sid}"><span class="ih-ti" style="--h:${[85, 150, 40, 0, 200][i]}">${t[0]}</span><span><b>${t}</b><small>${s}</small></span></button>`).join('')}</div></section></div>
    ${trialsCard(sid)}`;
}
// Trials by day, like AMA OS: Today, the last 7 days, coming up.
function trialsCard(sid) {
  const mode = S.trMode || 'today', now = new Date().toISOString(), d = today();
  const all = trialsOf(sid).filter(t => !['removed', 'rebooked'].includes(t.status));
  let list = mode === 'today' ? all.filter(t => localDay(t.at) === d) : mode === 'recent' ? all.filter(t => t.at < now && localDay(t.at) >= addDays(d, -7)) : all.filter(t => localDay(t.at) > d);
  list = list.sort((a, b) => a.at.localeCompare(b.at)); if (mode === 'recent') list.reverse();
  const n = k => list.filter(t => t.status === k).length;
  const sum = [plural(list.length, 'trial'), n('attended') && n('attended') + ' came', n('absent') && n('absent') + ' no-show', n('enrolled') && n('enrolled') + ' enrolled', mode !== 'up' && list.filter(t => t.status === 'booked' && t.at < now).length && list.filter(t => t.status === 'booked' && t.at < now).length + ' to check'].filter(Boolean).join(' · ');
  return `<section class="tcard"><div class="tc-head"><h3>Trials</h3><div class="tc-seg" role="group" aria-label="Which trials">${[['today', 'Today'], ['recent', 'Last 7 days'], ['up', 'Coming up']].map(([k, t]) => `<button type="button" data-act="tr-mode" data-v="${k}" aria-pressed="${mode === k}">${t}</button>`).join('')}</div></div>
    <p class="muted small">${sum}</p>${trialList(sid, list, mode === 'today' ? 'No trials today.' : mode === 'recent' ? 'No trials in the last 7 days.' : 'No trials coming up.')}</section>`;
}
function trialList(sid, list, empty, byDay = true) {
  if (!list.length) return `<div class="trials"><div class="tempty">${empty}</div></div>`;
  let day = '', h = '';
  list.forEach(t => { const dd = localDay(t.at); if (byDay && dd !== day) { day = dd; h += `<div class="tday">${dd === today() ? 'Today · ' : ''}${esc(dayLabel(dd))}</div>`; } h += trialRow(t, sid); });
  return `<div class="trials">${h}</div>`;
}
const TRST = { booked: ['Booked', ''], attended: ['Came', 'warn'], absent: ['No-show', 'err'], rebooked: ['Rebooked', 'gone'], removed: ['Removed', 'gone'], enrolled: ['Enrolled', 'ok'] };
const FUP = { enrolled: 'Enrolled', member: 'Already a member', rec_sent: 'Recommendation sent', rebooked: 'Booked another trial', call_again: 'Call again', no_answer: 'No answer (back in 2 days)', not_interested: 'Not interested', not_now: 'Contact list: not right now', note: 'Note' };
const ENST = { sent: ['Link sent', 'warn'], started: ['Filling it in', 'warn'], signed: ['Signed: set up payment', 'err'], enrolled: ['Enrolled', 'ok'], cancelled: ['Cancelled', 'gone'] };
function trialRow(t, sid) {
  const f = famOf(t.family_id) || {}, past = t.at < new Date().toISOString(), [st, k] = t.status === 'booked' && past ? ['To check', 'warn'] : TRST[t.status] || [t.status, ''];
  const chip = (act, txt, pri, extra = '') => `<button type="button" class="chip${pri ? ' pri' : ''}" data-act="${act}" data-id="${t.id}"${extra}>${txt}</button>`;
  const acts = t.status === 'booked' ? (past ? chip('tr-chk', 'Check', 1) : chip('tr-rebook', 'Move') + chip('tr-remove', 'Remove'))
    : t.status === 'attended' && liveLead(t) ? chip('tr-follow', 'Log a call') + `<button type="button" class="chip pri" data-act="fenrol-new" data-school="${sid}" data-fam="${t.family_id}">Recommend</button>`
    : t.status === 'absent' && liveLead(t) ? chip('tr-follow', 'Log a call') + chip('tr-rebook', 'Rebook', 1) : '';
  const due = t.next_on && ['attended', 'absent'].includes(t.status) && liveLead(t) ? (t.next_on <= today() ? ' · <b class="warn">call today</b>' : ' · call ' + esc(fmtShort(t.next_on))) : '';
  return `<div class="trial"><div class="t">${esc(timeLabel(t.at))}</div><div class="w"><b><a href="#fam/${sid}/${t.family_id}">${esc(kidName(t.student_id))}</a></b>
    <span>${esc([t.class_label, famName(f)].filter(Boolean).join(' · '))}${t.outcome && t.outcome !== 'enrolled' ? ' · ' + esc(FUP[t.outcome] || t.outcome) : ''}${due}</span></div>
    <div class="tright"><span class="st ${k}">${esc(st)}</span>${f.mobile ? `<a class="chip" href="tel:${esc(f.mobile)}">Call</a>` : ''}${acts}</div>
    ${S.chk === t.id ? checkForm(t) : S.chk === 'f:' + t.id ? callForm(t) : ''}</div>`;
}
// The after-trial check, in the row: came, no-show or rebook, then what happens next.
function checkForm(t) {
  return `<form class="tform" data-form="trcheck" data-live="trcheck" data-id="${t.id}"><p class="hf-q">After-trial check · ${esc(kidName(t.student_id))}</p>
    <div class="cks">${ck('att', 'attended', 'Came')}${ck('att', 'absent', 'No-show')}${ck('att', 'rebook', 'Move to another class')}</div>
    <div data-if="attended" hidden><p class="hf-q">How did it go?</p><div class="cks">${ck('next', 'enrol', 'Send the recommendation')}${ck('next', 'call_again', 'Call them later', true)}${ck('next', 'not_interested', 'Not for them')}</div>
      <div data-if="call_again"><label>Call on<input type="date" name="next_on" value="${addDays(today(), 1)}"></label>${dateChips('next_on', [['Tomorrow', addDays(today(), 1)], ['2 days', addDays(today(), 2)], ['1 week', addDays(today(), 7)]])}</div></div>
    <p data-if="absent" class="muted small" hidden>Call them today to book another time. They show under No-show until they rebook.</p>
    <textarea name="note" rows="2" placeholder="Note (optional)" aria-label="Note"></textarea>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="tr-chk" data-id="">Cancel</button></div></form>`;
}
function callForm(t) {
  const fam = famOf(t.family_id) || {};
  return `<form class="tform" data-form="trcall" data-live="trcall" data-id="${t.id}"><p class="hf-q">Call ${esc(famName(fam))}${fam.mobile ? ` on <a href="tel:${esc(fam.mobile)}">${esc(fam.mobile)}</a>` : ''}</p>
    <div class="cks">${Object.entries(FUP).filter(([k]) => !['note', 'member'].includes(k)).map(([k, v]) => ck('outcome', k, esc(v))).join('')}</div>
    <div data-if="call_again" hidden><label>Call again on<input type="date" name="next_on" value="${addDays(today(), 7)}"></label>${dateChips('next_on', [['Tomorrow', addDays(today(), 1)], ['1 week', addDays(today(), 7)], ['2 weeks', addDays(today(), 14)], ['1 month', addDays(today(), 30)]])}</div>
    <textarea name="note" rows="2" placeholder="What they said (optional)" aria-label="Note"></textarea>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="tr-chk" data-id="">Cancel</button></div></form>`;
}
async function saveCheck(f, d) {
  const t = S.fd_trials.find(x => x.id === f.dataset.id); if (!d.att) throw new Error('Choose came, no-show or move.');
  if (d.att === 'rebook') { S.chk = null; return deskOpen('book', t.school_id, t.family_id, { from: t.id, kids: [t.student_id] }); }
  const outcome = d.att === 'absent' ? null : d.next === 'enrol' ? null : d.next || null;
  const next = d.att === 'absent' ? today() : d.next === 'call_again' ? d.next_on || addDays(today(), 1) : d.next === 'rec_sent' ? addDays(today(), 2) : null;
  await DB.update('fd_trials', { id: t.id }, { status: d.att, outcome, next_on: next });
  await DB.update('os_students', { id: t.student_id }, d.next === 'not_interested' ? { status: 'lost', reason: 'Not interested after the trial' } : { status: d.att === 'attended' ? 'came' : 'lead' });
  if (outcome || d.note) await DB.insert('fd_contacts', { school_id: t.school_id, family_id: t.family_id, trial_id: t.id, outcome: outcome || 'note', note: d.note || null, next_on: next });
  S.chk = null; await refresh();
  if (d.next === 'enrol') return deskOpen('enrol', t.school_id, t.family_id, { kids: [t.student_id] });
  toast(d.att === 'absent' ? 'Saved: call them to rebook' : 'Saved');
}
async function saveFollow(f, d) {
  const t = S.fd_trials.find(x => x.id === f.dataset.id); if (!d.outcome) throw new Error('Choose what happened.');
  if (d.outcome === 'rebooked') { S.chk = null; return deskOpen('book', t.school_id, t.family_id, { from: t.id, kids: [t.student_id] }); }
  if (d.outcome === 'enrolled') { S.chk = null; return deskOpen('enrol', t.school_id, t.family_id, { kids: [t.student_id] }); }
  const next = d.outcome === 'no_answer' ? addDays(today(), 2) : d.outcome === 'call_again' ? (d.next_on || addDays(today(), 7)) : null;
  await DB.insert('fd_contacts', { school_id: t.school_id, family_id: t.family_id, trial_id: t.id, outcome: d.outcome, note: d.note || null, next_on: next });
  await DB.update('fd_trials', { id: t.id }, { outcome: d.outcome, next_on: next });
  if (['not_interested', 'not_now'].includes(d.outcome)) await DB.update('os_students', { id: t.student_id }, { status: 'lost', reason: FUP[d.outcome] });
  S.chk = null; await refresh(); toast('Saved');
}
function removeForm(tid) {
  modal('Remove this trial', `<form data-form="tr-remove" data-id="${tid}" class="stack"><div class="cks">${Object.entries({ duplicate: 'Duplicate booking', family_cancelled: 'Family cancelled', mistake: 'Booked by mistake', spam: 'Test or spam', other: 'Other' }).map(([k, v]) => ck('reason', k, v)).join('')}</div>
    <label>Note (needed for Other)<input name="note"></label><p class="muted small">It stays on the family’s card as removed.</p>
    <div class="row"><button class="btn pri" type="submit">Remove</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}

// ---------- Trials tab: tiles that filter, like AMA OS ----------
function trialsTab(sid) {
  const C = deskCounts(sid), d = today();
  const T = [['check', 'To check', C.check], ['up', 'Booked', C.up], ['came', 'Came, not joined', C.came], ['noshow', 'No-show', C.noshow], ['links', 'Enrolment links', [...C.pay, ...C.links]], ['leads', 'No trial yet', C.leads]];
  if (!T.some(([k]) => k === S.trF)) S.trF = (T.find(([, , l]) => l.length) || T[1])[0];
  const [key, , list] = T.find(([k]) => k === S.trF);
  const due = t => !t.next_on || t.next_on <= d;
  let body;
  if (key === 'links') body = list.length ? `<div class="trials">${list.sort((a, b) => (b.status === 'signed') - (a.status === 'signed')).map(e => { const f = famOf(e.family_id) || {}, [st, k] = ENST[e.status];
    return `<div class="trial"><div class="t">${esc(fmtShort(iso(new Date(e.signed_at || e.created_at))))}</div><div class="w"><b><a href="#fam/${sid}/${e.family_id}">${esc(famName(f))}</a></b><span>${esc(((e.plan || {}).students || []).map(x => x.name + (x.membership ? ' · ' + x.membership : '')).join(', '))}</span></div>
      <div class="tright"><span class="st ${k}">${esc(st)}</span>${e.status === 'signed' ? `<button type="button" class="chip pri" data-act="enrol-paid" data-id="${e.id}">Payment set up: enrol</button>` : `<button type="button" class="chip" data-act="enrol-send" data-id="${e.id}">Send again</button>`}<button type="button" class="chip" data-act="enrol-view" data-id="${e.id}">View</button></div></div>`; }).join('')}</div>`
    : '<div class="trials"><div class="tempty">No enrolment links waiting.</div></div>';
  else if (key === 'leads') body = list.length ? `<div class="fr-list">${list.map(f => famRow(f, `data-act="tr-book" data-fam="${f.id}"`)).join('')}</div>` : '<div class="trials"><div class="tempty">Every enquiry has a trial.</div></div>';
  else body = trialList(sid, key === 'came' ? list.sort((a, b) => due(b) - due(a) || a.at.localeCompare(b.at)) : list.sort((a, b) => a.at.localeCompare(b.at)),
    { check: 'All trials are checked.', up: 'No trials booked.', came: 'Nobody waiting.', noshow: 'Nobody waiting.' }[key], key !== 'came' && key !== 'noshow');
  return `<div class="ls-bar"><button class="btn pri" data-act="desk-new" data-k="book" data-school="${sid}">Book a trial</button><button class="btn" data-act="fam-new" data-school="${sid}">Add a family who’s already training</button></div>
    <div class="ls-tiles">${T.map(([k, t, l]) => `<button type="button" class="ls-t${l.length ? '' : ' zero'}" data-act="tr-filter" data-v="${k}" aria-pressed="${k === key}"><b>${l.length}</b><span>${t}</span></button>`).join('')}</div>${body}`;
}

// ---------- booking: the enquiry call, step by step ----------
function bookPage(D) {
  const sid = D.sid, c = cfgOf(sid), f = D.fid && famOf(D.fid), from = D.from && S.fd_trials.find(t => t.id === D.from);
  const kidRow = (i, req) => `<div class="three"><label>Name<input name="k${i}_name"${req ? ' required' : ''}></label><label>Date of birth<input type="date" name="k${i}_dob"></label><label>Program${progPick(sid, 'k' + i + '_program')}</label></div>`;
  let n = 0, h = famStep(++n, D, { title: f ? 'The family' : 'Find the family', kids: ['lead', 'booked', 'came', 'lost', 'ended'], kidLabel: 'Who’s coming to the trial?', noKids: 'No students yet: add them below.',
    help: 'Been in touch before? Find them first so nothing is entered twice. Otherwise fill in a new family below.',
    after: fm => from ? '' : `<details class="hf-more"><summary>Add ${famKids(fm.id).length ? 'another child' : 'a child'}</summary>${kidRow(0)}${kidRow(1)}</details>`,
    newFam: `<div class="hf-new"><p class="hf-q">New family</p><div class="two"><label>Parent first name<input name="first_name" required></label><label>Last name<input name="last_name"></label></div>
      <div class="two"><label>Mobile<input name="mobile" type="tel" required></label><label>Email<input name="email" type="email"></label></div><div data-dup></div></div>` });
  if (!f) h += hstep(++n, 'Who’s it for?', `${kidRow(0, true)}<details class="hf-more"><summary>Another child</summary>${kidRow(1)}${kidRow(2)}${kidRow(3)}</details>`);
  if (!from) {
    const ff = (f && f.factfind) || {};
    h += hstep(++n, 'Why martial arts?', `${sayBox('What made you start looking at martial arts now? What would you love it to help with?')}
      <div class="hf-pick">${c.reasons.map(r => pk('ff_reason', r, esc(r), '', ff.reason === r)).join('')}</div>
      <label>In their words<textarea name="ff_why" rows="2">${esc(ff.why || '')}</textarea></label>
      <p class="hf-q">How important is it to them, 1 to 10?</p><div class="cks">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(x => ck('ff_importance', x, x, String(ff.importance) === String(x))).join('')}</div>
      <p class="hf-q">When would they like to see a change?</p><div class="cks">${c.timeframes.map(x => ck('ff_when', x, esc(x), ff.when === x)).join('')}</div>
      <p class="hf-q">How did they hear about us?</p><div class="cks">${c.heard.map(x => ck('heard', x, esc(x), f && f.heard === x)).join('')}</div>
      <details class="hf-more"><summary>More questions</summary><div class="stack gap-top"><div class="two"><label>Why now?<input name="ff_why_now" value="${esc(ff.why_now || '')}"></label><label>Who decides<input name="ff_decides" value="${esc(ff.decides || '')}"></label></div>
        <div class="two"><label>Trained before?<select name="ff_experience">${['', 'No, first time', 'Yes, another style or club', 'Yes, trained here before'].map(x => `<option${ff.experience === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label><label>Days and times that suit<input name="ff_days" value="${esc(ff.days || '')}"></label></div>
        <div class="two"><label>Will they all be at the trial?<select name="ff_all_there">${['', 'Yes', 'No', 'Not sure'].map(x => `<option${ff.all_there === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label><label>Referred by<input name="referred_by" value="${esc((f && f.referred_by) || '')}"></label></div>
        <label>Anything the instructor should know<textarea name="ff_instructor" rows="2">${esc(ff.instructor || '')}</textarea></label></div></details>`);
  }
  const ss = slots(sid), days = Object.entries(groupBy(ss, x => localDay(x.at)));
  const dayBlock = ([dd, xs]) => `<div class="slotday"><div class="hf-q">${esc(dayLabel(dd))}</div><div class="hf-pick">${xs.map(x => pk('slot', `${x.at}|${x.name}`, timeLabel(x.at), `${esc(x.name)}${x.loc ? " · " + esc(x.loc) : ""}${x.left != null ? ' · ' + (x.left === 0 ? 'full' : plural(x.left, 'place') + ' left') : ''}`, false, 'radio', x.left === 0 ? ' disabled' : '')).join('')}</div></div>`;
  h += hstep(++n, 'Choose the class', (ss.length ? days.slice(0, 5).map(dayBlock).join('') + (days.length > 5 ? `<details class="hf-more"><summary>Later dates</summary>${days.slice(5).map(dayBlock).join('')}</details>` : '') : '<p class="hf-warn">Add your timetable in Settings to book from your class times.</p>')
    + `<details class="hf-more"><summary>A different time</summary><div class="two gap-top"><label>Day and time<input type="datetime-local" name="slot_at"></label><label>Class<input name="slot_name"></label></div></details>
    ${from ? '' : `<div class="cks gap-top">${ck('slot', '', 'No trial yet: just save the enquiry')}</div>`}`);
  h += hstep(++n, 'Notes', `<textarea name="notes" rows="2" aria-label="Notes" placeholder="Anything else from the call (optional)"></textarea>`);
  return `<form class="hf" data-form="enquiry" data-live="book">${h}${deskFoot('Book the trial', 'Choose a class to book the trial.')}</form>`;
}
const kidNamesIn = (f, d) => [...f.querySelectorAll('input[name^=kid_]:checked')].map(x => x.dataset.n).concat([0, 1, 2, 3].map(i => d['k' + i + '_name']).filter(Boolean));
async function saveEnquiry(f, d) {
  const D = S.desk, sid = D.sid, slot = slotOf(d), em = (d.email || '').toLowerCase(), from = D.from && S.fd_trials.find(t => t.id === D.from);
  let fam = D.fid && famOf(D.fid);
  const ids = fam ? pickedKids(d, fam.id) : [], fresh = [0, 1, 2, 3].filter(i => d['k' + i + '_name']);
  if (!ids.length && !fresh.length) throw new Error('Add who the trial is for.');
  if (from && !slot) throw new Error('Choose the new class time.');
  if (!fam) {
    const mob = (d.mobile || '').replace(/\D/g, '');
    const dup = (S.fd_families || []).find(x => x.school_id === sid && !x.archived && ((mob.length >= 8 && String(x.mobile || '').replace(/\D/g, '') === mob) || (em && x.email === em)));
    if (dup && !d.force) throw new Error(`${famName(dup)} is already here with that ${em && dup.email === em ? 'email' : 'mobile'}. Use that family, or tick “It’s a different family”.`);
  }
  const ff = Object.fromEntries(Object.entries(d).filter(([k, v]) => k.startsWith('ff_') && v).map(([k, v]) => [k.slice(3), v]));
  if (!fam) fam = await DB.insert('fd_families', { school_id: sid, first_name: d.first_name, last_name: d.last_name || null, mobile: d.mobile || null, email: em || null, factfind: ff, heard: d.heard || null, referred_by: d.referred_by || null, notes: d.notes || null });
  else if (Object.keys(ff).length || d.heard || d.referred_by) await DB.update('fd_families', { id: fam.id }, { factfind: { ...(fam.factfind || {}), ...ff }, heard: d.heard || fam.heard || null, referred_by: d.referred_by || fam.referred_by || null });
  for (const i of fresh) {
    const dob = d['k' + i + '_dob'] || null, age = ageOf(dob);
    const k = await DB.insert('os_students', { school_id: sid, family_id: fam.id, name: d['k' + i + '_name'], dob, age: age != null && age > 0 ? age : null, program: d['k' + i + '_program'] || null, parent_name: famName(fam), phone: fam.mobile || null, email: fam.email || null, source: d.heard || fam.heard || null, status: 'lead' });
    ids.push(k.id);
  }
  if (slot) for (const id of ids) {
    const old = from && from.student_id === id ? from : null;
    if (old) await DB.update('fd_trials', { id: old.id }, { status: 'rebooked' });
    await DB.insert('fd_trials', { school_id: sid, family_id: fam.id, student_id: id, at: slot.at, class_label: slot.name || '', notes: d.notes || null, rebooked_from: old ? old.id : null });
    await DB.update('os_students', { id }, { status: 'booked', trial_at: slot.at });
  }
  else if (d.notes) await DB.insert('fd_contacts', { school_id: sid, family_id: fam.id, outcome: 'note', note: d.notes });
  if (from) await DB.insert('fd_contacts', { school_id: sid, family_id: fam.id, trial_id: from.id, outcome: 'rebooked', note: fmtWhen(slot.at) });
  S.desk = null; await refresh(); toast(slot ? `Trial booked: ${dayLabel(localDay(slot.at))} ${timeLabel(slot.at)}` : 'Enquiry saved');
}

// ---------- enrolment: one screen, laid out like the front desk works it. What you learned on the left, the family and
// their fact-find in the middle, the offer adding itself up on the right; then the recommendation for each student. ----------
const EN_MAX = 6;
// Which membership to suggest: from how important it is to them, among the ones staff normally recommend.
function enSuggest(ms, imp) {
  const main = ms.map((m, i) => ({ m, i })).filter(x => !x.m.low).sort((a, b) => (Number(a.m.weekly) || 0) - (Number(b.m.weekly) || 0));
  if (!main.length) return { i: -1, why: '' };
  const n = Number(imp) || 0, x = n >= 9 ? main[main.length - 1] : n && n <= 6 ? main[0] : main[Math.floor((main.length - 1) / 2)];
  return { i: x.i, why: n ? `importance ${n} out of 10, so ${x.m.name}` : `no fact finding yet, so ${x.m.name}` };
}
function enrolPage(D) {
  const sid = D.sid, c = cfgOf(sid), ms = c.memberships || [], t = latestTerms(sid), f = D.fid && famOf(D.fid), R = MHForms.rec(c), cls = c.classes || [];
  const ff = (f && f.factfind) || {}, lead = can(sid, 'fees'), team = recTeam(sid), me = (S.me || {}).id, locs = locsOf(sid);
  const kids = f ? famKids(f.id).filter(k => (D.kids ? D.kids.includes(k.id) : k.status !== 'active')) : [], members = f ? famKids(f.id).filter(k => k.status === 'active') : [];
  const n0 = Math.max(1, Math.min(EN_MAX, D.kids ? D.kids.length : kids.length || 1)), sug = enSuggest(ms, ff.importance);
  const val = (n, v, type = 'text', ph = '', extra = '') => `<input name="${n}" type="${type}" value="${esc(v ?? '')}" placeholder="${esc(ph)}"${extra}>`;
  const sel = (n, list, v, first) => `<select name="${n}">${first != null ? `<option value="">${esc(first)}</option>` : ''}${list.map(x => { const [k, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}"${String(v ?? '') === String(k) ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
  const clsFor = p => { p = String(p || '').toLowerCase(); const m = cls.filter(x => p && x.name && (x.name.toLowerCase().includes(p) || p.includes(x.name.toLowerCase()))); return m.length ? m : cls; };
  const card = (title, body, cls2 = '') => `<section class="card en-card ${cls2}">${title ? `<h2>${title}</h2>` : ''}${body}</section>`;

  const famCard = card('Family', `${f ? `<div class="en-found">${avatar(famName(f))}<div class="grow"><b>${esc(famName(f))}</b><span class="fr-tag ${famTag(f.id)[1]}">${famTag(f.id)[0]}</span></div>${D.from ? '' : '<button type="button" class="link" data-act="desk-fam" data-id="">Not them</button>'}</div>`
      : `<label>Been in before? Find them<input type="search" data-act="desk-q" placeholder="Parent or student name, mobile or email" value="${esc(D.q || '')}" autocomplete="off"></label><div id="hfRes" class="fr-list">${deskResults()}</div><p class="muted small">New family? Fill in their details.</p>`}
    <div class="two"><label>Parent / guardian first name${val('first_name', f && f.first_name)}</label><label>Last name${val('last_name', f && f.last_name)}</label></div>
    <div class="two"><label>Mobile${val('mobile', f && f.mobile, 'tel', '04…')}</label><label>Email${val('email', f && f.email, 'email')}</label></div><div data-dup></div>`);
  const ffCard = card('Fact finding', `<label>Why<textarea name="ff_why" rows="2" placeholder="In their words. What isn’t working right now?">${esc(ff.why || '')}</textarea></label>
    ${(c.reasons || []).length ? `<div class="cks">${c.reasons.map(r => ck('ff_reason', r, esc(r), ff.reason === r)).join('')}</div>` : ''}
    <label>Why now<textarea name="ff_why_now" rows="2" placeholder="The trigger. What made them come in this week rather than last year?">${esc(ff.why_now || '')}</textarea></label>
    <div class="two"><label>How important is solving this? (out of 10)${sel('ff_importance', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], ff.importance, 'Select…')}</label><label>Timeframe they want results in${sel('ff_when', c.timeframes || [], ff.when, 'Select…')}</label></div>
    <div class="two"><label>Decision maker${val('ff_decides', ff.decides, 'text', 'Who signs off?')}</label><span></span></div>`);
  const fromCard = `<aside class="card en-card en-from"><p class="en-eyebrow">From the trial and fact finding</p><div class="en-chips" data-chips></div>
    <p class="muted small">Family and fact finding are below. ${t ? '' : '<br><span class="err">Your terms aren’t set up yet (Settings). The family can still sign without them.</span>'}</p></aside>`;
  const offerCard = `<aside class="card en-card en-offer"><p class="en-eyebrow">The offer</p><div data-offer></div></aside>`;

  const student = i => { const k = kids[i] || {}, prog = k.program || '';
    return `<div class="en-stu" data-stu="${i}"${i < n0 ? '' : ' hidden'}><p class="en-eyebrow">Student ${i + 1}</p><input type="hidden" name="s${i}_id" value="${esc(k.id || '')}">
      <div class="three"><label>Name${val(`s${i}_name`, k.name)}</label><label>Date of birth${val(`s${i}_dob`, k.dob, 'date')}</label><label>Program${progPick(sid, `s${i}_program`, prog)}</label></div>
      <p class="hf-q">Membership</p>
      ${ms.filter(m => !m.low).length ? `<div class="en-ms">${ms.map((m, j) => m.low ? '' : `<label class="en-m"><input type="radio" name="m${i}" value="${esc(m.name)}"${j === sug.i ? ' checked' : ''}><span><em data-sug="${j}"${j === sug.i ? '' : ' hidden'}>Suggested</em><b>${esc(m.name)}</b>${m.about ? `<small>${esc(m.about)}</small>` : ''}<strong>${m.weekly != null ? dollars(m.weekly) + '<i>/wk</i>' : ''}</strong>${m.startup ? `<small>Start-up ${dollars(m.startup)}</small>` : ''}</span></label>`).join('')}</div>
        <p class="muted small" data-sugwhy>${sug.why ? 'Suggested from: ' + esc(sug.why) : ''}</p>
        ${ms.some(m => m.low) ? `<div class="en-other"><span class="muted">Other option:</span>${ms.map(m => m.low ? `<label class="en-lo"><input type="radio" name="m${i}" value="${esc(m.name)}"><span>${esc(m.name)}</span></label>` : '').join('')}<span class="muted small">(not recommended, needs a reason)</span></div>
          <label data-lowwhy hidden>Why this one?${val(`s${i}_low_why`, '', 'text', 'e.g. Only free one day a week')}</label>` : ''}`
        : `<div class="two"><label>Membership${val(`m${i}`, '')}</label><label>Weekly price${val(`w${i}`, '', 'number', '', ' step="0.01" min="0"')}</label></div><p class="muted small">Add your memberships and prices in Settings to pick them here.</p>`}
      <details class="hf-more"><summary>For their recommendation page ${seeTag('fam')}</summary><div class="stack gap-top">
        ${cls.length ? `<p class="hf-q">Best classes for them</p><div class="cks">${clsFor(prog).map((x, j) => ck(`d${i}_${j}`, `${x.day} ${x.time}${x.name ? ' ' + x.name : ''}`, esc(`${x.day} ${timeLabel('2000-01-01T' + x.time)}${x.name ? ' · ' + x.name : ''}${x.loc && locs.length > 1 ? ' · ' + x.loc : ''}`), false, 'checkbox', ` data-loc="${esc(x.loc || '')}"`)).join('')}</div>` : ''}
        <p class="hf-q">Why it suits them</p><div class="cks">${R.reasons.map((x, j) => ck(`r${i}_${j}`, x, esc(x), false, 'checkbox')).join('')}</div>
        <label>What we saw in class<textarea name="saw${i}" rows="2" placeholder="e.g. Great listening, first to try the new kick, loved breaking the board."></textarea></label></div></details>
      ${lead ? `<label class="en-fee">Weekly price for ${esc(k.name || 'this student')} (management only)${val(`w${i}`, '', 'number', 'Leave blank for the normal price', ' step="0.01" min="0"')}</label>` : ''}</div>`; };
  const recCard = card('Recommendation', `${locs.length ? `<label>Location${locs.length > 1 ? sel('location', locs.map(l => [l.name, l.name + (l.address ? ' · ' + l.address : '')]), '', 'Select a location…') : sel('location', locs.map(l => [l.name, l.name + (l.address ? ' · ' + l.address : '')]), locs[0].name)}</label>` : ''}
    <div class="two"><label>How many are joining?${sel('count', Array.from({ length: EN_MAX }, (_, i) => i + 1), n0)}</label>
      <div><label>First class${val('start_on', addDays(today(), 1), 'date')}</label>${dateChips('start_on', [['Tomorrow', addDays(today(), 1)], ['Next Monday', nextMon()]])}</div></div>
    <div class="en-promo"><label><span><b>Promotion running</b> <span class="muted">(read the offer out before they sign)</span></span>${sel('promo', c.promos || [], '', 'No promotion - normal pricing')}</label>
      <label data-offerend hidden>Offer ends${val('offer_until', R.offer_days ? addDays(today(), R.offer_days) : '', 'date')}</label></div>
    ${Array.from({ length: EN_MAX }, (_, i) => student(i)).join('')}`, 'en-wide');
  const exCard = card('Existing family', `<label>Does anyone in this family already train here?${sel('existing', [['no', 'No'], ['yes', 'Yes']], members.length ? 'yes' : 'no')}</label>
    <label data-exname${members.length ? '' : ' hidden'}>Who?${val('existing_who', members.map(k => k.name).join(', '))}</label>`);
  const refCard = card('Referral', `<p class="muted small">Was a student referred by a current member? Type the member’s name next to that student. Leave it blank if not.${c.referral_reward ? `<br>${esc(c.referral_reward)}` : ''}</p>
    ${Array.from({ length: EN_MAX }, (_, i) => `<label data-refrow="${i}"${i < n0 ? '' : ' hidden'}>Student ${i + 1} referred by${val(`s${i}_ref`, '', 'text', 'Member’s first and last name (or leave blank)', ' list="enMembers"')}</label>`).join('')}
    <datalist id="enMembers">${S.osStudents.filter(k => k.school_id === sid && k.status === 'active').slice(0, 400).map(k => `<option value="${esc(k.name)}">`).join('')}</datalist>`);
  const byCard = card('Recommended by', `${team.length ? `<label>Staff member${sel('by', team.map(x => [x.id, x.name]), me)}</label>` : ''}
    <label>${seeTag('staff')} Notes for the office <span class="muted">(optional)</span><textarea name="office_note" rows="2"></textarea></label>
    <label>${seeTag('fam')} Note for the family <span class="muted">(optional)</span>${val('note', '')}</label>
    ${lead ? `<details class="en-mgmt"><summary>Adjust fees (management only)</summary><div class="stack gap-top"><label>Start-up cost${val('startup', '', 'number', '', ' step="0.01" min="0"')}</label>
      <p class="muted small">Change a weekly price on each student above. Only owners and admins see this.</p></div></details>` : ''}
    <p class="muted small">How the recommendation page looks is set in the Forms tab.</p>`, 'en-wide');
  return `<form class="hf en" data-form="fenrol" data-live="enrol" data-id="${f ? f.id : ''}" data-school="${sid}">
    <div class="en-grid">${fromCard}<div class="en-mid">${famCard}${ffCard}</div>${offerCard}</div>
    <div class="en-grid2">${recCard}<div class="two en-pair">${exCard}${refCard}</div>${byCard}</div>
    ${deskFoot('Preview', 'Fill in the family and choose a membership.')}</form>`;
}
// What the screen adds up to: each student and their price, the start-up, and what still needs filling in.
function enrolPlan(f, d) {
  const sid = f.dataset.school, c = cfgOf(sid), ms = c.memberships || [], n = Math.max(1, Math.min(EN_MAX, Number(d.count) || 1)), pick = pre => Object.keys(d).filter(k => k.startsWith(pre)).map(k => d[k]).filter(Boolean);
  return Array.from({ length: n }, (_, i) => { const m = ms.find(x => x.name === d['m' + i]) || {};
    return { i, id: d[`s${i}_id`] || null, name: (d[`s${i}_name`] || '').trim(), dob: d[`s${i}_dob`] || null, program: d[`s${i}_program`] || '', membership: d['m' + i] || '', low: !!m.low, low_why: d[`s${i}_low_why`] || '',
      weekly: d['w' + i] !== '' && d['w' + i] != null ? Number(d['w' + i]) : m.weekly ?? null, list: m.weekly ?? null, startup: m.startup ?? null, per_week: m.about || '',
      days: pick(`d${i}_`), reasons: pick(`r${i}_`), saw: d['saw' + i] || '', referred_by: (d[`s${i}_ref`] || '').trim() }; });
}
function enrolMissing(d, plan, sid) {
  const hard = [sid && locsOf(sid).length > 1 && !d.location && 'location', !String(d.first_name || '').trim() && 'first name', String(d.mobile || '').replace(/\D/g, '').length < 8 && !String(d.email || '').trim() && 'mobile or email',
    plan.some(s => !s.name) && 'student name', plan.some(s => !s.membership) && 'membership', plan.some(s => s.low && !s.low_why) && 'reason for the other option'].filter(Boolean);
  const soft = [!d.ff_why && 'why', !d.ff_why_now && 'why now', !d.ff_importance && 'importance score', !d.ff_when && 'timeframe'].filter(Boolean);
  return { hard, soft };
}
async function saveEnrol(f, d) {
  const sid = f.dataset.school, c = cfgOf(sid), plan0 = enrolPlan(f, d), { hard } = enrolMissing(d, plan0, sid);
  if (hard.length) throw new Error('Still to fill in: ' + hard.join(', ') + '.');
  plan0.forEach(s => { noEmoji(s.saw, 'what you saw'); noEmoji(s.low_why, 'the reason'); });
  let fam = f.dataset.id && famOf(f.dataset.id); const seen = previewed(f);
  const em = String(d.email || '').trim().toLowerCase(), mob = String(d.mobile || '').replace(/\D/g, '');
  if (!fam && !seen) { const dup = (S.fd_families || []).find(x => x.school_id === sid && !x.archived && ((mob.length >= 8 && String(x.mobile || '').replace(/\D/g, '') === mob) || (em && x.email === em)));
    if (dup) { S.desk.fid = dup.id; S.desk.kids = null; draw(); throw new Error(`${famName(dup)} is already here with that ${em && dup.email === em ? 'email' : 'mobile'}, so we’ve opened their card. Check the details and preview again.`); } }
  const ff = Object.fromEntries(['why', 'reason', 'why_now', 'importance', 'when', 'decides'].filter(k => d['ff_' + k]).map(k => [k, d['ff_' + k]]));
  const famShow = fam || { first_name: d.first_name, last_name: d.last_name, mobile: d.mobile, email: em };
  const t = latestTerms(sid), startup = d.startup === '' || d.startup == null ? Math.max(0, ...plan0.map(s => Number(s.startup) || 0)) || null : Number(d.startup);
  const by = d.by || (S.me || {}).id || null, byName = (S._p[by] || {}).name || (S.me || {}).name || '';
  const mk = ids => ({ students: plan0.map((s, i) => ({ id: ids[i] || s.id, name: s.name, membership: s.membership, weekly: s.weekly, program: s.program, per_week: s.per_week, days: s.days, reasons: s.reasons, saw: s.saw, referred_by: s.referred_by || null, ...(s.low ? { low_why: s.low_why } : {}), ...(s.weekly !== s.list ? { list_weekly: s.list } : {}) })),
    startup, start_on: d.start_on || null, location: d.location || null, location_address: ((locsOf(sid).find(l => l.name === d.location) || {}).address) || null, promo: d.promo || '', offer_until: d.promo && d.offer_until ? d.offer_until : null, note: noEmoji(d.note || '', 'the note'), office_note: d.office_note || null,
    existing: d.existing === 'yes' ? (d.existing_who || 'yes') : null, by, by_name: byName });
  if (!seen) { const col = (setupOf(sid) || {}).colour, plan = mk([]);
    return preview(f, { next: 'After saving, send the family the link. They see this page, then fill in the joining form and sign. Then you set up the payment and enrol them.',
      msg: { to: famShow.mobile, text: msgText(sid, 'enrol', famShow, plan0.map(s => s.name), '[link]') },
      html: MHForms.recHtml({ rec: MHForms.rec(c), plan, brand: { name: brandOf(sid) }, family: famShow, journey: Object.fromEntries(((setupOf(sid) || {}).programs || []).filter(p => p.name).map(p => [p.name, (p.belts || []).filter(Boolean)])) }),
      css: /^#[0-9a-f]{6}$/i.test(col || '') ? `--brand:${col}` : '', fam: [['Terms', t ? 'Version ' + t.version : 'None yet']],
      staff: [['Notes for the office', d.office_note], ['Already training here', plan.existing], ['Referred by', plan0.filter(s => s.referred_by).map(s => `${s.name}: ${s.referred_by}`).join('; ')], ['Price changed', plan0.filter(s => s.weekly !== s.list).map(s => `${s.name}: ${dollars(s.weekly)} (normally ${dollars(s.list)})`).join('; ')], ['Other option', plan0.filter(s => s.low).map(s => `${s.name}: ${s.membership}, ${s.low_why}`).join('; ')]] }); }
  const famRow = { first_name: d.first_name.trim(), last_name: (d.last_name || '').trim() || null, mobile: (d.mobile || '').trim() || null, email: em || null };
  if (!fam) fam = await DB.insert('fd_families', { school_id: sid, ...famRow, factfind: ff, heard: 'Walk-in' });
  else await DB.update('fd_families', { id: fam.id }, { ...famRow, factfind: { ...(fam.factfind || {}), ...ff } });
  const ids = [];
  for (const s of plan0) {
    const age = ageOf(s.dob), row = { name: s.name, dob: s.dob, age: age != null && age > 0 ? age : null, program: s.program || null };
    if (s.id && famKids(fam.id).some(k => k.id === s.id)) { await DB.update('os_students', { id: s.id }, row); ids.push(s.id); }
    else ids.push((await DB.insert('os_students', { school_id: sid, family_id: fam.id, ...row, parent_name: famName(fam), phone: fam.mobile || null, email: fam.email || null, source: s.referred_by ? 'Referral' : 'Walk-in', status: 'lead' })).id);
  }
  const plan = mk(ids), e = await DB.insert('fd_enrolments', { school_id: sid, family_id: fam.id, terms_id: t ? t.id : null, plan });
  // The trial follow-up stops here: the family is now chased as a recommendation not yet joined.
  const next = addDays(today(), 2);
  for (const tr of (S.fd_trials || []).filter(x => x.family_id === fam.id && ['attended', 'absent'].includes(x.status) && liveLead(x) && ids.includes(x.student_id))) await DB.update('fd_trials', { id: tr.id }, { outcome: 'rec_sent', next_on: next });
  await DB.insert('fd_contacts', { school_id: sid, family_id: fam.id, outcome: 'rec_sent', note: plan0.map(s => `${s.name}: ${s.membership}`).join('; ') + (d.office_note ? ` (${d.office_note})` : ''), next_on: next });
  S.desk = null; await refresh(); sendLink(sid, 'enrol', e.token, famOf(fam.id) || fam, ids);
}

// ---------- families ----------
function familiesTab(sid) {
  const q = S.famQ || '', list = famHits(sid, q, null, 80);
  const unlinked = S.osStudents.filter(k => k.school_id === sid && !k.family_id && ['active', 'hold'].includes(k.status)).length;
  return `<div class="ls-bar"><input type="search" data-act="fam-q" placeholder="Search by student, parent, mobile or email" value="${esc(q)}" aria-label="Search families"><button class="btn" data-act="fam-new" data-school="${sid}">Add a family</button><button class="btn" data-act="imp-open" data-school="${sid}">Import families</button></div>
    ${unlinked ? `<p class="muted small">${plural(unlinked, 'member')} from the School OS aren’t in a family yet. Add the family here.</p>` : ''}
    <div class="fr-list">${list.map(f => famRow(f, `href="#fam/${sid}/${f.id}"`, 'a')).join('') || `<div class="tcard"><p class="muted">${q ? 'No family matches.' : 'No families yet. They’re added when you book a trial.'}</p></div>`}</div>`;
}
function vFamily(sid, fid) {
  const f = famOf(fid);
  if (!f || !hubSchools('admin_hub').some(s => s.id === sid)) return head('Family not found', '', '', ['ahub', 'Admin Hub']);
  const kids = famKids(fid), ff = f.factfind || {}, [tg, tk] = famTag(fid);
  const docs = [...(S.fd_enrolments || []).filter(e => e.family_id === fid).map(e => ({ at: e.signed_at || e.created_at, t: 'Enrolment', st: ENST[e.status], act: `data-act="enrol-view" data-id="${e.id}"` })),
    ...(S.fd_holds || []).filter(h => h.family_id === fid).map(h => ({ at: h.created_at, t: `Hold ${fmtShort(h.start_on)} to ${fmtShort(h.back_on)}`, st: HOLDST[h.status], act: `data-act="hold-open" data-id="${h.id}"` })),
    ...(S.fd_cancels || []).filter(c => c.family_id === fid).map(c => ({ at: c.created_at, t: 'Cancellation: ' + c.reason, st: CANST[c.status], act: `data-act="cancel-open" data-id="${c.id}"` }))].sort((a, b) => b.at.localeCompare(a.at));
  const ids = new Set(kids.map(k => k.id));
  const tl = [...(S.fd_trials || []).filter(t => t.family_id === fid).map(t => ({ at: t.created_at, t: `Trial for ${kidName(t.student_id)}: ${dayLabel(localDay(t.at))} ${timeLabel(t.at)}${t.class_label ? ', ' + t.class_label : ''} (${TRST[t.status][0]}${t.remove_reason ? ': ' + t.remove_reason.replace('_', ' ') : ''})`, by: t.created_by })),
    ...(S.fd_contacts || []).filter(c => c.family_id === fid).map(c => ({ at: c.at, t: `${FUP[c.outcome]}${c.note ? ': ' + c.note : ''}${c.next_on ? ' · call ' + fmtShort(c.next_on) : ''}`, by: c.by })),
    ...S.osEvents.filter(e => ids.has(e.student_id)).map(e => ({ at: e.at, t: `${kidName(e.student_id)}: ${OSEV[e.kind]}`, by: e.by })),
    ...docs.map(x => ({ at: x.at, t: `${x.t}: ${x.st[0]}` }))].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
  const members = memberKids(fid), chip = (attrs, t, pri) => `<button type="button" class="chip${pri ? ' pri' : ''}" ${attrs}>${t}</button>`;
  return `<a class="back" href="#ahub">‹ Admin Hub</a><header class="fam-hero">${avatar(famName(f), 1)}<div class="grow"><div class="row"><h1>${esc(famName(f))}</h1><span class="fr-tag ${tk}">${tg}</span></div>
      <p>${esc([f.mobile, f.email].filter(Boolean).join(' · ') || 'No contact details')}</p>
      <div class="cks gap-top">${f.mobile ? `<a class="chip" href="tel:${esc(f.mobile)}">Call</a><a class="chip" href="sms:${esc(f.mobile)}">Text</a>` : ''}${f.email ? `<a class="chip" href="mailto:${esc(f.email)}">Email</a>` : ''}
        ${chip(`data-act="tr-book" data-fam="${fid}"`, 'Book a trial')}${kids.some(k => k.status !== 'active') ? chip(`data-act="fenrol-new" data-school="${sid}" data-fam="${fid}"`, 'Recommend', 1) : ''}
        ${members.length ? chip(`data-act="hold-new" data-fam="${fid}"`, 'Hold') + chip(`data-act="cancel-new" data-fam="${fid}"`, 'Cancel') : ''}${chip(`data-act="fam-note" data-fam="${fid}"`, 'Add a note')}${chip(`data-act="fam-edit" data-school="${sid}" data-id="${fid}"`, 'Edit')}</div></div></header>
    <div class="ih-tiles big">${kids.map(k => { const nb = nextBelt(sid, k), age = ageOf(k.dob); return `<div class="ih-card"><div class="row between"><b>${esc(k.name)}</b>${pill(OSST[k.status], OSPILL[k.status])}</div>
      <dl class="facts">${[['Age', age != null ? age : k.age], ['Program', k.program], ['Membership', k.membership || k.plan], ['Rank', k.rank ? k.rank + (nb ? ' → ' + nb : '') : ''], ['Last trained', k.last_seen ? fmtD(k.last_seen) : ''], ['Medical', k.medical]].filter(([, v]) => v != null && v !== '').map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl></div>`; }).join('') || '<div class="ih-card"><p class="muted">No students yet.</p></div>'}</div>
    <div class="ih-grid gap-top"><div class="ih-col"><section class="ih-card"><div class="ih-k">Timeline</div>${tl.length ? tl.map(x => `<div class="ih-li"><b>${esc(fmtShort(iso(new Date(x.at))))}</b><span>${esc(x.t)}${x.by && S._p[x.by] ? ` <small class="muted">· ${esc(S._p[x.by].name)}</small>` : ''}</span></div>`).join('') : '<p class="muted">Nothing yet.</p>'}</section></div>
      <div class="ih-col"><section class="ih-card"><div class="ih-k">Signed and sent</div>${docs.length ? `<div class="list">${docs.map(x => `<button class="item tap" ${x.act}><span class="grow t">${esc(x.t)}</span><span class="st ${x.st[1]}">${esc(x.st[0])}</span></button>`).join('')}</div>` : '<p class="muted">Nothing yet.</p>'}</section>
        ${mhFamily(sid, fid)}<section class="ih-card"><div class="ih-k">Fact-find</div>${Object.keys(ff).length || f.heard ? `<dl class="facts">${[['Main reason', ff.reason], ['In their words', ff.why], ['Why now', ff.why_now], ['How important', ff.importance && ff.importance + ' out of 10'], ['Change wanted by', ff.when], ['Who decides', ff.decides], ['All at the trial', ff.all_there], ['Trained before', ff.experience], ['Days that suit', ff.days], ['Heard about us', f.heard], ['Referred by', f.referred_by], ['For the instructor', ff.instructor]].filter(([, v]) => v).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : '<p class="muted">No fact-find.</p>'}
          ${f.emergency_name ? `<p class="small"><b>Emergency:</b> ${esc(f.emergency_name)} ${esc(f.emergency_phone || '')}</p>` : ''}${f.address ? `<p class="small">${esc(f.address)}</p>` : ''}${f.notes ? `<p class="small pre">${esc(f.notes)}</p>` : ''}</section></div></div>`;
}

// ---------- holds and cancellations: tiles that filter, and the next step on each row ----------
const HOLDST = { pending: ['Waiting for approval', 'warn'], approved: ['Approved: to sign', 'warn'], signed: ['Signed: pause billing', 'err'], paused: ['Billing paused', ''], on_hold: ['On hold', ''], resumed: ['Back', 'ok'], declined: ['Declined', 'gone'], makeups: ['Make-ups instead', 'ok'] };
const CANST = { saved: ['Saved: staying', 'ok'], to_sign: ['Waiting for signature', 'warn'], pending: ['Early stop to approve', 'warn'], approved_early: ['Early stop approved', 'err'], notice: ['Notice running', 'err'], withdrawn: ['Withdrawn: staying', 'ok'], duplicate: ['Duplicate', 'gone'], stopped: ['Billing stopped', 'gone'] };
const HOLD_WHY = { medical: 'Sick or injured', away: 'Going away', other: 'Something else' }; // holds saved before reasons could be changed
const holdWhy = r => HOLD_WHY[r] || r || '';
// The school's hold reasons (Admin Hub > Settings > Holds): for each, how many weeks are inside its terms (none: always needs
// the owner's approval) and whether staff ask for a medical certificate.
const holdReasons = sid => { const c = cfgOf(sid), list = Array.isArray(c.hold_reasons) ? c.hold_reasons.filter(r => r && r.label) : [];
  return list.length ? list : [{ label: 'Sick or injured', weeks: Number(c.hold_max_weeks) || 8, cert: true }, { label: 'Going away', weeks: null }, { label: 'Something else', weeks: null }]; };
function holdsTab(sid) {
  const C = deskCounts(sid), since = addDays(today(), -90), recent = r => r.created_at.slice(0, 10) >= since, lead = leads(sid);
  const T = [['approve', 'To approve', C.approve], ['sign', 'Waiting to sign', C.sign], ['billing', 'Billing to change', C.billing], ['onhold', 'On hold', C.hs.filter(h => ['paused', 'on_hold'].includes(h.status))],
    ['notice', 'Notice running', C.cs.filter(c => ['notice', 'approved_early'].includes(c.status))], ['saved', 'Saved (90 days)', [...C.cs.filter(c => ['saved', 'withdrawn'].includes(c.status) && recent(c)), ...C.hs.filter(h => h.status === 'makeups' && recent(h))]],
    ['ended', 'Finished (90 days)', [...C.cs.filter(c => ['stopped', 'duplicate'].includes(c.status) && recent(c)), ...C.hs.filter(h => ['resumed', 'declined'].includes(h.status) && recent(h))]]];
  if (!T.some(([k]) => k === S.hcF)) S.hcF = (T.find(([, , l]) => l.length) || T[3])[0];
  const [, , list] = T.find(([k]) => k === S.hcF);
  const isHold = r => 'back_on' in r && 'reason' in r && Array.isArray(r.student_ids) && 'within_terms' in r;
  const btn = (act, id, t, pri) => `<button type="button" class="chip${pri ? ' pri' : ''}" data-act="${act}" data-id="${id}">${t}</button>`;
  const row = r => { const h = isHold(r), [st, k] = (h ? HOLDST : CANST)[r.status];
    const next = h ? { pending: lead ? btn('hold-approve', r.id, 'Approve', 1) : '', approved: btn('hold-send', r.id, 'Send the link', 1), signed: btn('hold-paused', r.id, 'Billing paused', 1), paused: r.start_on <= today() ? btn('hold-start', r.id, 'Start the hold', 1) : '', on_hold: btn('hold-back', r.id, 'Back from hold', 1) }[r.status]
      : { pending: lead ? btn('cancel-approve', r.id, 'Approve early stop', 1) : '', to_sign: btn('cancel-send', r.id, 'Send the link', 1), notice: btn('cancel-stopped', r.id, 'Billing stopped', 1), approved_early: btn('cancel-stopped', r.id, 'Billing stopped', 1) }[r.status];
    return `<div class="trial"><div class="t"><span class="kind ${h ? 'h' : 'c'}">${h ? 'Hold' : 'Cancel'}</span></div><div class="w"><b><a href="#fam/${sid}/${r.family_id}">${esc(famName(famOf(r.family_id)))}</a></b>
      <span>${esc(r.student_ids.map(kidName).join(', '))} · ${h ? `${esc(fmtShort(r.start_on))} to ${esc(fmtShort(r.back_on))} · ${esc(holdWhy(r.reason))}` : `${esc(r.reason)}${r.last_payment_on ? ' · last payment ' + esc(fmtShort(r.last_payment_on)) : ''}`}</span></div>
      <div class="tright"><span class="st ${k}">${esc(st)}</span>${next || ''}${btn(h ? 'hold-open' : 'cancel-open', r.id, 'Open')}</div></div>`; };
  return `<div class="ls-bar"><button class="btn pri" data-act="desk-new" data-k="hold" data-school="${sid}">Start a hold</button><button class="btn" data-act="desk-new" data-k="cancel" data-school="${sid}">Start a cancellation</button></div>
    <div class="ls-tiles">${T.map(([k, t, l]) => `<button type="button" class="ls-t${l.length ? '' : ' zero'}" data-act="hc-filter" data-v="${k}" aria-pressed="${k === S.hcF}"><b>${l.length}</b><span>${t}</span></button>`).join('')}</div>
    <div class="trials">${list.sort((a, b) => b.created_at.localeCompare(a.created_at)).map(row).join('') || '<div class="tempty">Nothing here.</div>'}</div>
    ${S.hcF === 'billing' && list.length ? '<p class="muted small gap-top">Pause, restart or stop the payments in your billing system first, then tap the button. MAM Hub doesn’t change billing.</p>' : ''}`;
}
const recentHolds = fid => (S.fd_holds || []).filter(h => h.family_id === fid && !['declined', 'makeups'].includes(h.status) && h.back_on >= addDays(today(), -365));
function holdPage(D) {
  const sid = D.sid, c = cfgOf(sid), R = holdReasons(sid), f = D.fid && famOf(D.fid);
  let h = famStep(1, D, { title: f ? 'The family' : 'Find the family', kids: ['active'], kidLabel: 'Who’s going on hold?', noKids: 'Nobody in this family is training right now.', help: 'Members and families on hold.',
    after: fm => { const p = recentHolds(fm.id); return p.length ? `<p class="hf-warn">Earlier hold${p.length > 1 ? 's' : ''} in the last year: ${p.map(x => `${esc(fmtShort(x.start_on))} to ${esc(fmtShort(x.back_on))} (${esc(holdWhy(x.reason))})`).join('; ')}</p>` : ''; } });
  if (!f) return `<form class="hf" data-form="hold">${h}</form>`;
  h += hstep(2, 'Why do they want to pause?', `<div class="hf-pick">${R.map((r, i) => pk('reason', 'r' + i, esc(r.label), Number(r.weeks) > 0 ? `Up to ${plural(Number(r.weeks), 'week')} is inside your terms` : 'Needs approval')).join('')}</div>
    <div data-ifcert hidden><p class="hf-q">Medical certificate</p><div class="cks">${ck('certificate', 'received', 'Received')}${ck('certificate', 'to_follow', 'To follow')}</div></div>
    <label>More about the reason (optional)<input name="reason_note"></label>
    ${sayBox('Before we pause, would make-up classes or a change of days help you keep going?')}
    <label>What you offered instead<input name="offered" list="hoffers" placeholder="${esc(c.hold_offers.join(', '))}"><datalist id="hoffers">${c.hold_offers.map(o => `<option value="${esc(o)}">`).join('')}</datalist></label>
    <label class="check"><input type="checkbox" name="makeups"> They took the make-up classes instead, so no hold is needed (it’s just recorded)</label>`);
  h += hstep(3, 'Dates', `<div class="two"><div><label>Hold starts<input type="date" name="start_on" value="${today()}" min="${today()}"></label>${dateChips('start_on', [['Today', today()], ['Next Monday', nextMon()]])}</div>
    <div><label>Back (billing restarts)<input type="date" name="back_on" min="${today()}"></label><div class="cks">${[1, 2, 3, 4, 6, 8].map(n => `<button type="button" class="chip" data-act="hold-weeks" data-n="${n}">${n} wk${n > 1 ? 's' : ''}</button>`).join('')}</div></div></div>
    <p class="hf-len" data-len></p>`, ' data-dates');
  h += hstep(4, 'Notes', `<div class="two"><label>${seeTag('fam')}What the family told you, in their words<textarea name="their_words" rows="3"></textarea><small class="muted">Shown on the form they sign, as “What you told us”.</small></label>
    <label>${seeTag('staff')}Notes for the owner (optional)<textarea name="staff_notes" rows="3"></textarea><small class="muted">The family never sees this.</small></label></div>
    <label>Who dealt with the family?${teamPick(sid, 'dealt_by')}</label>`);
  return `<form class="hf" data-form="hold" data-live="hold" data-id="${f.id}">${h}${deskFoot('Preview', 'Choose the reason and dates to see whether this is inside your terms.')}</form>`;
}
function holdFacts(f, d) {
  const sid = famOf(f.dataset.id).school_id, r = holdReasons(sid)[Number(String(d.reason || '').slice(1))] || null, max = r ? Number(r.weeks) || 0 : 0;
  const wks = d.start_on && d.back_on ? Math.round(daysBetween(d.start_on, d.back_on) / 7 * 10) / 10 : 0;
  return { r, max, wks, inside: !!r && max > 0 && wks > 0 && wks <= max };
}
async function saveHold(f, d) {
  const fam = famOf(f.dataset.id), sid = fam.school_id, ids = pickedKids(d, fam.id), H = holdFacts(f, d);
  if (!ids.length) throw new Error('Tap who’s going on hold.');
  if (!d.reason || !H.r) throw new Error('Choose why they want to pause.');
  if (!d.makeups && !(H.wks > 0)) throw new Error('Check the dates: the hold must end after it starts.');
  if (!d.makeups && (d.their_words || '').length < 5) throw new Error('Add what the family told you.');
  const status = d.makeups ? 'makeups' : H.inside ? 'approved' : 'pending', names = ids.map(kidName);
  if (!previewed(f)) return preview(f, {
    next: status === 'makeups' ? 'This is only recorded. Nothing goes to the family.' : status === 'approved' ? `<b>Inside your terms.</b> After saving, send the family the link to sign.` : `<b>Outside your terms.</b> It goes to the owner to approve first. The family gets the link once it’s approved.`,
    msg: status === 'makeups' ? null : { to: fam.mobile, text: msgText(sid, 'hold', fam, names, '[link]') },
    fam: status === 'makeups' ? [] : [['Students', names.join(', ')], ['Reason', H.r.label + (d.reason_note ? ': ' + d.reason_note : '')], ['Hold', `${fmtD(d.start_on)} to ${fmtD(d.back_on)} (${H.wks} weeks)`], ['What you told us', d.their_words]],
    staff: [['Offered', d.offered], ['Certificate', { received: 'Received', to_follow: 'To follow' }[d.certificate]], ['Notes', d.staff_notes], ['Dealt with by', (S._p[d.dealt_by] || {}).name]] });
  const h = await DB.insert('fd_holds', { school_id: sid, family_id: fam.id, student_ids: ids, reason: H.r.label, reason_note: d.reason_note || null, certificate: H.r.cert && d.certificate || null, offered: d.offered || null,
    start_on: d.start_on, back_on: d.back_on || d.start_on, their_words: d.their_words || null, staff_notes: d.staff_notes || null, dealt_by: d.dealt_by || S.me.id, within_terms: H.inside, status });
  S.desk = null; S.hcF = null; await refresh();
  if (status === 'approved') sendLink(sid, 'hold', h.token, fam, ids); else toast(status === 'makeups' ? 'Saved: make-ups instead' : 'Saved: waiting for the owner’s approval');
}
function cancelPage(D) {
  const sid = D.sid, c = cfgOf(sid), f = D.fid && famOf(D.fid);
  let h = famStep(1, D, { title: f ? 'The family' : 'Find the family', kids: ['active', 'hold'], kidLabel: 'Who’s stopping?', noKids: 'Nobody in this family is a member.', help: 'Members and families on hold.',
    after: fm => { const j = memberKids(fm.id).map(k => k.joined_on).filter(Boolean).sort()[0]; if (!j) return ''; const mo = Math.floor(daysBetween(j, today()) / 30.4);
      return `<p class="muted small">Joined ${esc(fmtD(j))} (${plural(mo, 'month')}).${mo < (Number(c.uniform_months) || 12) ? ` <b>Under ${esc(c.uniform_months)} months:</b> any uniform or equipment balance goes on the final payment.` : ''}</p>`; } });
  if (!f) return `<form class="hf" data-form="cancel">${h}</form>`;
  const offers = [...new Set([...c.cancel_reasons.map(r => r.offer), ...c.hold_offers].filter(Boolean))];
  const j = memberKids(f.id).map(k => k.joined_on).filter(Boolean).sort()[0], young = j && daysBetween(j, today()) < (Number(c.uniform_months) || 12) * 30.4;
  h += hstep(2, 'Why are they stopping?', `<p class="muted small">Pick the closest, then try the offer before anything is logged as a cancellation.</p>
    <div class="hf-pick">${c.cancel_reasons.map(r => pk('reason', r.label, esc(r.label), r.offer ? 'Offer: ' + esc(r.offer) : '')).join('')}</div><div data-say></div>
    <label>${seeTag('fam')}In their words<textarea name="their_words" rows="2"></textarea></label>
    <label>What did you offer?<select name="offered"><option value=""></option>${[...offers, 'Nothing: they had already decided'].map(o => `<option>${esc(o)}</option>`).join('')}</select></label>
    <p class="hf-q">What happened?</p><div class="cks">${ck('outcome', 'staying', 'They’re staying')}${ck('outcome', 'cancelling', 'Still want to cancel')}</div>
    <div data-if="staying" hidden><label>What kept them<input name="saved_with" placeholder="For example: moved to Saturdays"></label></div>`);
  h += hstep(3, 'Notice and final payment', `<p class="muted small">Your terms: ${plural(Number(c.notice_days) || 30, 'day')}’ notice.</p>
    <div class="two"><label>Notice given on<input type="date" name="notice_on" value="${today()}" max="${today()}"></label><label>When do they want their last class? (optional)<input type="date" name="wanted" min="${today()}"></label></div>
    <p class="hf-len" data-end></p>
    <div data-if="short" hidden><p class="hf-warn" data-shortwarn></p><div data-shortsay></div><p class="hf-q">How did they take it?</p><div class="cks">${ck('push', 'fine', 'Fine with the notice', true)}${ck('push', 'early', 'Want to stop earlier: ask the owner')}</div></div>
    <div class="two"><label>Last payment date (check their billing cycle)<input type="date" name="last_payment_on"></label>${young ? `<label>Uniform or equipment balance<input type="number" step="0.01" min="0" name="uniform_balance"></label>` : ''}</div>`, ' data-if="cancelling" hidden');
  h += hstep(4, 'Notes', `<label>${seeTag('staff')}Anything else for the owner (optional)<textarea name="staff_notes" rows="2"></textarea></label><label>Who dealt with the family?${teamPick(sid, 'dealt_by')}</label>`);
  return `<form class="hf" data-form="cancel" data-live="cancel" data-id="${f.id}">${h}${deskFoot('Preview', 'Choose why they are stopping.')}</form>`;
}
function cancelFacts(f, d) {
  const c = cfgOf(famOf(f.dataset.id).school_id), days = Number(c.notice_days) || 30, end = addDays(d.notice_on || today(), days);
  return { days, end, short: !!(d.wanted && d.wanted < end), r: c.cancel_reasons.find(x => x.label === d.reason) };
}
async function saveCancel(f, d) {
  const fam = famOf(f.dataset.id), sid = fam.school_id, ids = pickedKids(d, fam.id), F = cancelFacts(f, d), stay = d.outcome === 'staying';
  if (!ids.length) throw new Error('Tap who’s stopping.');
  if (!d.reason) throw new Error('Choose why they are stopping.');
  if (!d.outcome) throw new Error('Try the offer, then choose what happened.');
  const num = v => (v === '' || v == null ? null : Number(v)), early = !stay && F.short && d.push === 'early', last = d.wanted || F.end, pay = d.last_payment_on || F.end, names = ids.map(kidName);
  if (!stay && !previewed(f)) return preview(f, {
    next: early ? `<b>Needs the owner.</b> Until they say yes, the full notice stands (to ${esc(fmtD(F.end))}). After saving, send the family the link to sign.` : `<b>Notice runs to ${esc(fmtD(F.end))}.</b> After saving, send the family the link to check the details and sign.`,
    msg: { to: fam.mobile, text: msgText(sid, 'cancel', fam, names, '[link]') },
    fam: [['Students', names.join(', ')], ['Reason', d.reason], ['Notice', `${F.days} days from ${fmtD(d.notice_on || today())}`], ['Last class', fmtD(last)], ['Last payment', fmtD(pay)], ['Uniform balance', dollars(num(d.uniform_balance))], ['What you told us', d.their_words]],
    staff: [['Offered', d.offered], ['Asked to stop early', early ? 'Yes: the owner decides' : ''], ['Notes', d.staff_notes], ['Dealt with by', (S._p[d.dealt_by] || {}).name]] });
  const c = await DB.insert('fd_cancels', { school_id: sid, family_id: fam.id, student_ids: ids, reason: d.reason, their_words: d.their_words || null, offered: d.offered || null, outcome: stay ? 'staying' : 'cancelling', saved_with: stay ? d.saved_with || null : null,
    notice_days: F.days, notice_on: stay ? null : d.notice_on || today(), last_class_on: stay ? null : last, last_payment_on: stay ? null : pay,
    uniform_balance: stay ? null : num(d.uniform_balance), early_stop: early, status: stay ? 'saved' : 'to_sign', staff_notes: d.staff_notes || null, dealt_by: d.dealt_by || S.me.id });
  S.desk = null; S.hcF = null; await refresh();
  if (stay) toast('Saved: they’re staying'); else sendLink(sid, 'cancel', c.token, fam, ids);
}

// What each form shows as you go: the next question, the terms check and the summary at the bottom.
const LIVE = {
  access: f => { const pick = (f.querySelector('input[name=pick]:checked') || {}).value || '', box = f.querySelector('[data-ticks]'), custom = pick === 'custom';
    if (!custom) { const p = pick.startsWith('role:') ? permsOfRow({ role_id: pick.slice(5) }) : permsOfRow({ role: pick }); box.innerHTML = permTicks(p, true); }
    else box.querySelectorAll('fieldset').forEach(x => { x.disabled = false; });
    f.querySelector('[data-note]').textContent = custom ? 'Tick what they can do.' : 'To pick exactly what they can do, choose “Just for this person”.'; },
  setsec: f => { const sl = f.elements.slug, u = f.querySelector('[data-urls]'); if (sl && u) u.innerHTML = seUrls(sl.value.trim().toLowerCase());
    const ex = { parent: 'Sam', students: 'Ella and Jack', school: brandOf(f.dataset.id), link: 'https://…' };
    f.querySelectorAll('[data-prev]').forEach(x => { const t = f.elements[x.dataset.prev]; x.textContent = t.value.replace(/\{(\w+)\}/g, (m, w) => ex[w] ?? m); }); },
  formb: f => f.querySelectorAll('.fq-row').forEach(r => { r.querySelector('.fq-opts').hidden = r.querySelector('.fq-type').value !== 'choice'; }),
  trcheck: f => { const d = formData(f); f.querySelectorAll('[data-if]').forEach(x => { x.hidden = !(x.dataset.if === d.att || x.dataset.if === d.next && d.att === 'attended'); }); },
  trcall: f => { const d = formData(f); f.querySelectorAll('[data-if]').forEach(x => { x.hidden = x.dataset.if !== d.outcome; }); },
  book: f => { const d = formData(f), sl = slotOf(d), names = kidNamesIn(f, d), sum = f.querySelector('[data-sum]'), btn = f.querySelector('[type=submit]'), D = S.desk || {};
    sum.className = 'hf-terms' + (sl ? ' in' : '');
    sum.innerHTML = sl ? `Booking <b>${esc(names.join(' and ') || 'the student')}</b> into <b>${esc(sl.name || 'a class')}</b>, ${esc(dayLabel(localDay(sl.at)))} at ${esc(timeLabel(sl.at))}.` : d.slot === '' && f.querySelector('input[name=slot][value=""]:checked') ? 'No trial yet: this saves the enquiry. It shows under No trial yet.' : 'Choose a class to book the trial.';
    btn.textContent = sl ? (D.from ? 'Move the trial' : 'Book the trial') : 'Save the enquiry';
    const dup = f.querySelector('[data-dup]');
    if (dup) { const mob = (d.mobile || '').replace(/\D/g, ''), em = (d.email || '').toLowerCase();
      const x = (S.fd_families || []).find(y => y.school_id === D.sid && !y.archived && ((mob.length >= 8 && String(y.mobile || '').replace(/\D/g, '') === mob) || (em && y.email === em)));
      const key = x ? x.id : ''; if (dup.dataset.k !== key) { dup.dataset.k = key; dup.innerHTML = x ? `<div class="hf-warn">${esc(famName(x))} is already here with that ${em && x.email === em ? 'email' : 'mobile'} (${esc(famKids(x.id).map(k => k.name).join(', ') || 'no students')}).
        <div class="row gap-top"><button type="button" class="chip pri" data-act="desk-fam" data-id="${x.id}">Use this family</button><label class="check"><input type="checkbox" name="force"> It’s a different family</label></div></div>` : ''; } } },
  enrol: f => { const d = formData(f), sid = f.dataset.school, c = cfgOf(sid), ms = c.memberships || [], n = Math.max(1, Math.min(EN_MAX, Number(d.count) || 1)), plan = enrolPlan(f, d), M = enrolMissing(d, plan, sid);
    f.querySelectorAll('[data-stu]').forEach(x => { x.hidden = Number(x.dataset.stu) >= n; });
    f.querySelectorAll('[data-refrow]').forEach(x => { x.hidden = Number(x.dataset.refrow) >= n; });
    const ex = f.querySelector('[data-exname]'); if (ex) ex.hidden = d.existing !== 'yes';
    const oe = f.querySelector('[data-offerend]'); if (oe) oe.hidden = !d.promo;
    // the suggestion follows the importance score until staff pick a membership themselves
    const sug = enSuggest(ms, d.ff_importance);
    f.querySelectorAll('[data-stu]').forEach(x => { const i = x.dataset.stu;
      x.querySelectorAll('[data-sug]').forEach(b => { b.hidden = Number(b.dataset.sug) !== sug.i; });
      const w = x.querySelector('[data-sugwhy]'); if (w) w.textContent = sug.why ? 'Suggested from: ' + sug.why : '';
      if (!f.dataset['mt' + i] && sug.i >= 0) { const r = [...x.querySelectorAll(`input[name="m${i}"]`)].find(r => r.value === ms[sug.i].name); if (r) r.checked = true; }
      const s = plan[i], lw = x.querySelector('[data-lowwhy]'); if (lw) lw.hidden = !(s && s.low); });
    f.querySelectorAll('[data-loc]').forEach(x => { const l = x.closest('label'); if (l) l.hidden = !!(d.location && x.dataset.loc && x.dataset.loc !== d.location); });
    const p2 = enrolPlan(f, formData(f)), wk = p2.reduce((a, s) => a + (Number(s.weekly) || 0), 0);
    const st = f.elements.startup, startup = st && st.value !== '' ? Number(st.value) : Math.max(0, ...p2.map(s => Number(s.startup) || 0));
    const chip = (ok, t) => `<span class="en-chip ${ok ? 'ok' : 'no'}">${esc(t)}</span>`;
    f.querySelector('[data-chips]').innerHTML = chip(true, plural(n, 'student')) + chip(!!d.ff_why, d.ff_why ? 'Why: filled in' : 'Why: not filled in') + chip(!!d.ff_why_now, d.ff_why_now ? 'Why now: filled in' : 'Why now: not filled in')
      + chip(!!d.ff_importance, d.ff_importance ? `Importance: ${d.ff_importance}/10` : 'Importance: not set') + chip(!!d.ff_when, d.ff_when ? `Timeframe: ${d.ff_when}` : 'Timeframe: not set') + (d.ff_decides ? chip(true, 'Decides: ' + d.ff_decides) : '');
    f.querySelector('[data-offer]').innerHTML = `${p2.map((s, i) => `<div class="en-line"><span>${esc(s.name || 'Student ' + (i + 1))}${s.membership ? ' · ' + esc(s.membership) : ''}</span><span>${s.weekly != null ? dollars(s.weekly) : '–'}</span></div>`).join('')}
      ${d.promo ? `<div class="en-line muted"><span>Offer: ${esc(d.promo)}</span><span></span></div>` : ''}
      <div class="en-total"><b>Each week</b><b>${dollars(wk) || '$0'}</b></div><p class="muted small">Paid weekly through ${esc(c.billing_name || 'your billing provider')}, set up after they sign.</p>
      ${startup ? `<div class="en-line"><span>Start-up</span><span>${dollars(startup)}</span></div>` : ''}${d.start_on ? `<div class="en-line"><span>First class</span><span>${esc(dayLabel(d.start_on))}</span></div>` : ''}${d.location ? `<div class="en-line"><span>Location</span><span>${esc(d.location)}</span></div>` : ''}
      ${M.hard.length ? `<div class="en-need"><b>To preview and send:</b> ${esc(M.hard.join(', '))}.</div>` : ''}${M.soft.length ? `<div class="en-need soft"><b>Still to ask:</b> ${esc(M.soft.join(', '))}.</div>` : ''}`;
    const sum = f.querySelector('[data-sum]'); sum.className = 'hf-terms' + (M.hard.length ? '' : ' in');
    sum.innerHTML = M.hard.length ? 'Still to fill in: ' + esc(M.hard.join(', ')) + '.' : `${plural(n, 'student')}, ${dollars(wk)} a week. Ready to preview.`; },
  hold: f => { const d = formData(f), H = holdFacts(f, d), sum = f.querySelector('[data-sum]');
    f.querySelector('[data-ifcert]').hidden = !(H.r && H.r.cert); f.querySelector('[data-dates]').hidden = !!d.makeups;
    f.querySelector('[data-len]').innerHTML = d.start_on && d.back_on ? (H.wks > 0 ? `<b>${H.wks} week${H.wks === 1 ? '' : 's'}</b>: paused from ${esc(dayLabel(d.start_on))}, back and billing restarts ${esc(dayLabel(d.back_on))}.` : '<span class="err">The hold must end after it starts.</span>') : '';
    sum.className = 'hf-terms' + (d.makeups ? '' : !d.reason || !H.wks ? '' : H.inside ? ' in' : ' out');
    sum.innerHTML = d.makeups ? 'This is only recorded. Nothing is sent to the family.' : !d.reason || !(H.wks > 0) ? 'Choose the reason and dates to see whether this is inside your terms.'
      : H.inside ? `<b>Inside your terms</b> (${H.wks} weeks). The family can sign straight away.` : `<b>Outside your terms:</b> ${H.max ? `${H.wks} weeks is over your ${H.max}-week limit for ${esc(H.r.label.toLowerCase())}` : `${esc(H.r.label.toLowerCase())} isn’t a hold under your terms`}. It goes to the owner to approve first.`;
    f.querySelector('[type=submit]').textContent = d.makeups ? 'Save' : 'Preview'; },
  cancel: f => { const d = formData(f), F = cancelFacts(f, d), sum = f.querySelector('[data-sum]'), sayEl = f.querySelector('[data-say]'), fam = famOf(f.dataset.id);
    const first = (famKids(fam.id).find(k => d['kid_' + k.id]) || {}).name || 'them';
    if (sayEl.dataset.k !== (d.reason || '')) { sayEl.dataset.k = d.reason || '';
      sayEl.innerHTML = F.r ? sayBox(F.r.say.replace(/\{student\}/g, first)) + (/injur|ill|away/i.test(F.r.label) ? `<p class="hf-warn">A hold may suit them better. <button type="button" class="chip" data-act="desk-new" data-k="hold" data-school="${fam.school_id}" data-fam="${fam.id}">Open the hold form</button> Come back here only if they still want to cancel.</p>` : '') : '';
      if (F.r && F.r.offer && !f.elements.offered.value) f.elements.offered.value = F.r.offer; }
    f.querySelectorAll('[data-if=staying]').forEach(x => { x.hidden = d.outcome !== 'staying'; }); f.querySelectorAll('[data-if=cancelling]').forEach(x => { x.hidden = d.outcome !== 'cancelling'; });
    f.querySelector('[data-end]').innerHTML = `${F.days} days’ notice ends <b>${esc(fmtD(F.end))}</b>. ${d.wanted && d.wanted > F.end ? `They want to keep training until <b>${esc(fmtD(d.wanted))}</b>, which is fine: that will be their last class.` : 'They can keep training until then.'}`;
    f.querySelector('[data-if=short]').hidden = !F.short;
    if (F.short) { f.querySelector('[data-shortwarn]').innerHTML = `They want to stop on <b>${esc(fmtD(d.wanted))}</b>, before the notice is up.`;
      f.querySelector('[data-shortsay]').innerHTML = sayBox(`Your terms need ${F.days} days’ notice, so payments continue until ${fmtD(F.end)}. You’re welcome to keep coming to class until then.`); }
    const lp = f.elements.last_payment_on; if (lp && (!lp.value || lp.dataset.auto)) { lp.value = F.end; lp.dataset.auto = '1'; }
    const stay = d.outcome === 'staying', early = F.short && d.push === 'early';
    sum.className = 'hf-terms' + (stay ? ' in' : early ? ' out' : '');
    sum.innerHTML = !F.r ? 'Choose why they are stopping.' : !d.outcome ? 'Try the offer, then choose what happened.' : stay ? '<b>Logged as a save.</b> Nothing goes to the family. If they changed days or membership, change it in your billing system as normal.'
      : early ? `<b>Needs the owner.</b> Until they say yes, the notice stands (to ${esc(fmtD(F.end))}).` : `<b>Notice running</b> to ${esc(fmtD(F.end))}. The family gets a link to check the details and sign.`;
    f.querySelector('[type=submit]').textContent = stay ? 'Log the save' : 'Preview'; }
};
let seMsg = null; document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('[data-msg]')) seMsg = e.target; });
const deskLive = f => { if (f && LIVE[f.dataset.live]) LIVE[f.dataset.live](f); };
document.addEventListener('change', e => { const f = e.target.closest && e.target.closest('form[data-live]'); if (!f) return;
  if (e.target.name === 'startup') e.target.dataset.touched = '1'; if (/^m\d$/.test(e.target.name)) f.dataset['mt' + e.target.name.slice(1)] = '1'; if (e.target.name === 'last_payment_on') delete e.target.dataset.auto; deskLive(f); });
document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('form[data-live]'); if (f && e.target.matches('input:not([type=radio]):not([type=checkbox]),textarea')) deskLive(f);
  if (e.target.dataset.act === 'desk-q' && S.desk) { S.desk.q = e.target.value; const r = $('#hfRes'); if (r) r.innerHTML = deskResults(); } });

// ---------- the Instructor Hub's home ----------
function hubHero(sid, hub, list, view) {
  const hr = new Date().getHours(), first = (S.me.name || '').split(' ')[0], c = cfgOf(sid), theme = (c.themes || [])[new Date().getMonth()];
  const nClass = (c.classes || []).filter(x => x.day === DAYS[new Date().getDay()]).length, nTrial = deskCounts(sid).today.length;
  const line = hub === 'admin' ? (nTrial ? `${plural(nTrial, 'trial')} still to come today` : 'No more trials today') : (nClass ? `${plural(nClass, 'class', 'classes')} on today` : 'No classes on the timetable today');
  return `<header class="ih-hero"><div><div class="ih-eye">${hub === 'admin' ? 'Admin Hub' : 'Instructor Hub'} · ${esc(brandOf(sid))}</div><h2>${hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'}${first ? ', ' + esc(first) : ''}</h2><p>${line}</p></div>
    <div class="ih-side">${theme ? `<div class="ih-val"><small>This month</small><b>${esc(theme)}</b></div>` : ''}<div class="row">${schoolSwitch(list, sid, view)}${helpBtn(view)}</div></div></header>`;
}
function ihToday(sid) {
  const c = cfgOf(sid), theme = (c.themes || [])[new Date().getMonth()] || 'respect', dn = DAYS[new Date().getDay()], r = staffRec(sid, S.me.id), d = today();
  const cls = (c.classes || []).filter(x => x.day === dn).sort((a, b) => a.time.localeCompare(b.time));
  const tt = (S.fd_trials || []).filter(t => t.school_id === sid && t.status === 'booked' && localDay(t.at) === d);
  const exp = (label, v) => !v ? `<div class="ih-li"><b class="warn">Missing</b><span>${label}</span></div>` : `<div class="ih-li"><b class="${v < d ? 'err' : v <= addDays(d, 60) ? 'warn' : ''}">${esc(fmtShort(v))}</b><span>${label}${v < d ? ': expired' : v <= addDays(d, 60) ? ': renew soon' : ''}</span></div>`;
  const onb = c.onboarding.filter(s => (r.onboarding || {})[s]).length;
  const tile = (attrs, t, s, h) => `<button type="button" class="ih-tile" ${attrs}><span class="ih-ti" style="--h:${h}">${t[0]}</span><span><b>${t}</b><small>${s}</small></span></button>`;
  return `<div class="ih-grid"><div class="ih-col">
      <section class="ih-card"><div class="ih-k">Today’s classes · ${esc(dn)}</div>${cls.length ? cls.map(x => `<div class="ih-li"><b>${esc(timeLabel(new Date(`${d}T${x.time}`)))}</b><span>${esc(x.name)}${x.cap ? ` <small class="muted">· ${x.cap} places</small>` : ''}</span></div>`).join('') : '<p class="muted">No classes on the timetable today.</p>'}
        ${tt.length ? `<div class="ih-k gap-top">Trials in class today</div>${tt.map(t => `<div class="ih-li"><b>${esc(timeLabel(t.at))}</b><span>${esc(kidName(t.student_id) || t.student_name || '')}${t.class_label ? ' · ' + esc(t.class_label) : ''}${(famOf(t.family_id) || {}).factfind?.instructor ? ` <small class="muted">· ${esc(famOf(t.family_id).factfind.instructor)}</small>` : ''}</span></div>`).join('')}` : ''}</section>
      <section class="ih-card ih-huddle"><div class="ih-k">Today’s huddle · 10 minutes</div><ol><li>One win from your last class.</li><li>One thing you’re working on as an instructor.</li><li>How will we show <b>${esc(theme)}</b> on the mat today?</li></ol></section></div>
    <div class="ih-col"><section class="ih-card"><div class="ih-k">Quick</div><div class="ih-tiles">${tile('data-act="hub-tab" data-tk="ihubTab" data-v="lessons"', 'Lesson plans', 'What to teach today', 85)}${tile('data-act="hub-tab" data-tk="ihubTab" data-v="curriculum"', 'Curriculum', 'Moves for each belt', 150)}
        ${tile(`data-act="inc-new" data-school="${sid}"`, 'Report an incident', 'Injury, behaviour or a concern', 0)}${tile('data-act="hub-tab" data-tk="ihubTab" data-v="training"', 'My training', 'Courses and sign-offs', 210)}</div></section>
      <section class="ih-card"><div class="ih-k">Your records</div>${exp('Working with children check', r.wwcc_expiry)}${exp('First aid', r.first_aid_expiry)}<div class="ih-li"><b>${onb}/${c.onboarding.length}</b><span>Onboarding steps done</span></div></section>
      <section class="ih-card"><div class="ih-k">In an emergency</div><div class="ih-li"><b>${esc(c.emergency || '000')}</b><span>Emergency services</span></div>${c.child_line ? `<div class="ih-li"><b>${esc(c.child_line)}</b><span>Child protection line</span></div>` : ''}<button type="button" class="link" data-act="hub-tab" data-tk="ihubTab" data-v="safety">The safety protocol ›</button></section></div></div>`;
}

// ---------- settings: the school's own lists, rules and wording ----------
const SETTINGS_ADMIN = [['classes', 'Timetable', 'One class per line: day | start time (24 hour) | class name | places. For example: Mon | 16:00 | Kids 6-12 | 20'],
  ['memberships', 'Memberships', 'One per line: name | weekly price | start-up cost. For example: Twice a week | 45 | 99'], ['promos', 'Offers', 'One per line.'],
  ['reasons', 'Fact-find: main reasons', 'One per line.'], ['timeframes', 'Fact-find: when they want a change', 'One per line.'], ['heard', 'How they heard about you', 'One per line.'],
  ['hold_offers', 'What you offer instead of a hold', 'One per line.'], ['cancel_reasons', 'Cancellation reasons', 'One per line: reason | what you offer | what to say. {student} is filled in.']];
const SETTINGS_INSTR = [['themes', 'Monthly themes (January to December)', 'One per line, 12 lines.'], ['curriculum_sections', 'Curriculum sections', 'One per line.'], ['levels', 'Staff levels', 'One per line.'],
  ['onboarding', 'New staff onboarding', 'One per line.'], ['signoff_steps', 'Program sign-off steps', 'One per line, in order.'], ['audit_items', 'Class audit', 'One per line. Each is scored Not yet, Partly or Yes.'], ['incident_kinds', 'Incident types', 'One per line.']];
const cfgText = (c, k) => k === 'classes' ? (c.classes || []).map(x => [x.day, x.time, x.name, x.cap ?? ''].join(' | ')).join('\n')
  : k === 'memberships' ? (c.memberships || []).map(x => [x.name, x.weekly ?? '', x.startup ?? ''].join(' | ')).join('\n')
  : k === 'cancel_reasons' ? (c.cancel_reasons || []).map(x => [x.label, x.offer, x.say].join(' | ')).join('\n') : (c[k] || []).join('\n');
function cfgParse(k, v) {
  const ls = lines(v);
  if (k === 'classes') return ls.map(l => { const [day, time, name, cap] = cells(l); const dd = DAYS.find(x => x.toLowerCase() === String(day || '').slice(0, 3).toLowerCase());
    if (!dd || !/^\d{1,2}:\d{2}$/.test(time || '')) throw new Error(`Timetable line “${l}”: start with a day (Mon to Sun) and a 24 hour time like 16:00.`); return { day: dd, time: time.padStart(5, '0'), name: name || '', cap: cap ? Number(cap) : null }; });
  if (k === 'memberships') return ls.map(l => { const [name, w, s] = cells(l); return { name, weekly: w ? Number(w.replace(/[$,]/g, '')) : null, startup: s ? Number(s.replace(/[$,]/g, '')) : null }; });
  if (k === 'cancel_reasons') return ls.map(l => { const [label, offer, ...say] = cells(l); return { label, offer: offer || '', say: say.join(' | ') }; });
  return ls;
}

// ---------- the Member Hub: the school's own app for families, and Dojo Quest (0016) ----------
// Families sign in once per phone with an 8-digit code made here (only a hash is stored). What they send (absences,
// make-up classes, changed details, messages, game prizes) lands in the Member app tab. Staff can preview a family's app.
const MH_TABLES = ['mh_codes', 'mh_devices', 'mh_requests', 'mh_game'];
const memberLink = (q = '', sid) => `${siteRoot()}${slugOf(sid) ? slugOf(sid) + '/member' : 'member.html'}${DB.demo ? '?demo=1' + (q ? '&' + q : '') : q ? '?' + q : ''}`;
const MHKIND = { absence: 'Absence', makeup: 'Make-up class', details: 'Details changed', message: 'Message', prize: 'Prize from the game' };
const MHFIELD = { date: 'Day', until: 'Back on', reason: 'Why', note: 'Note', when: 'When suits', missed: 'Class missed', what: 'What changed', details: 'New details', message: 'Message', prize: 'Prize', cost: 'Coins' };
const QUEST_DEFAULTS = { on: true, name: 'Dojo Quest', start: 3, per_class: 3, per_world: 10, coins: 10 };
const questOf = sid => { const c = cfgOf(sid), q = { ...QUEST_DEFAULTS, ...(c.quest || {}) }; return q; };
const mhReqs = sid => (S.mh_requests || []).filter(r => r.school_id === sid);
function mhRow(r) {
  const f = famOf(r.family_id) || {}, d = r.data || {};
  return `<div class="trial"><div class="t">${esc(fmtShort(iso(new Date(r.created_at))))}</div><div class="w"><b>${esc(MHKIND[r.kind] || r.kind)}${r.student_id ? ': ' + esc(kidName(r.student_id)) : ''}</b>
    <span><a href="#fam/${r.school_id}/${r.family_id}">${esc(famName(f))}</a> · ${Object.entries(d).filter(([, v]) => v).map(([k, v]) => `${esc(MHFIELD[k] || k)}: ${esc(k === 'date' || k === 'until' ? fmtShort(v) : v)}`).join(' · ')}</span></div>
    <div class="tright">${r.status === 'new' ? `<button type="button" class="chip pri" data-act="mh-req" data-id="${r.id}" data-v="done">${r.kind === 'prize' ? 'Given' : 'Done'}</button><button type="button" class="chip" data-act="mh-req" data-id="${r.id}" data-v="declined">${r.kind === 'prize' ? 'Not this time' : 'Can’t do'}</button>`
      : `<span class="st ${r.status === 'done' ? 'ok' : 'gone'}">${r.status === 'done' ? 'Done' : 'Declined'}</span>`}</div></div>`;
}
function mhTab(sid) {
  const c = cfgOf(sid), open = c.mh_open !== false, lead = leads(sid), q = questOf(sid), rq = mhReqs(sid), nw = rq.filter(r => r.status === 'new'), old = rq.filter(r => r.status !== 'new').sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 15);
  const phones = (S.mh_devices || []).filter(d => d.school_id === sid && !d.ended_at), fams = new Set(phones.map(d => d.family_id));
  const games = (S.mh_game || []).filter(g => g.school_id === sid && (g.save || {}).done).sort((a, b) => (b.save.done || 0) - (a.save.done || 0)).slice(0, 12);
  const lines = v => (v || []).join('\n'), ta = (n, label, val, help, rows = 4) => `<label>${label}<textarea name="${n}" rows="${rows}">${esc(val)}</textarea>${help ? `<small class="muted">${help}</small>` : ''}</label>`;
  const inp = (n, label, val, type = 'number') => `<label>${label}<input name="${n}" type="${type}" value="${esc(val ?? '')}"></label>`;
  return `<div class="ih-grid"><div class="ih-col">
    <section class="ih-card"><div class="row between"><div class="ih-k">Your Member Hub</div><span class="fr-tag ${open ? 'ok' : ''}">${open ? 'Open to families' : 'Closed'}</span></div>
      <p class="muted small">Your families’ app, with your name and colours. Parents see their children’s belts, classes and moves, report absences, ask for make-up classes and update details. Kids play ${esc(q.name)}.</p>
      <p class="small"><b>${fams.size}</b> famil${fams.size === 1 ? 'y' : 'ies'} signed in on <b>${phones.length}</b> phone${phones.length === 1 ? '' : 's'}.</p>
      <p class="muted small">To let a family in, open their family page and tap <b>App code</b>. The code works once, within 14 days.</p>
      <div class="row"><button type="button" class="btn" data-act="copy" data-text="${esc(memberLink('', sid))}">Copy the app link</button>${lead ? `<button type="button" class="btn${open ? '' : ' pri'}" data-act="mh-open" data-school="${sid}">${open ? 'Close the app' : 'Open the app to families'}</button>` : ''}</div></section>
    <section class="ih-card"><div class="ih-k">From families${nw.length ? ` <span class="fr-tag warn">${nw.length} new</span>` : ''}</div>
      ${nw.length ? `<div class="trials">${nw.sort((a, b) => a.created_at.localeCompare(b.created_at)).map(mhRow).join('')}</div>` : '<p class="muted small">Nothing new. Absences, make-up requests, changed details, messages and game prizes show here.</p>'}
      ${old.length ? `<details class="gap-top"><summary class="small">Dealt with (${old.length})</summary><div class="trials">${old.map(mhRow).join('')}</div></details>` : ''}</section></div>
    <div class="ih-col"><section class="ih-card"><div class="ih-k">${esc(q.name)}: furthest so far</div>${games.length ? games.map(g => `<div class="ih-li"><b>${esc(kidName(g.student_id))}</b><span>Level ${g.save.done} · ${g.save.coins || 0} coins</span></div>`).join('') : '<p class="muted small">Nobody has played yet.</p>'}
      <p class="muted small">Every class a student comes to opens ${q.per_class} new levels, and each real belt opens a new world. Families never see anyone else’s scores.</p></section></div></div>
    ${lead ? `<form data-form="mhcfg" data-id="${sid}" class="card stack gap-top"><h2>App settings</h2>
      ${ta('mh_notices', 'Notices on the home page', lines((c.mh_notices || []).map(n => n.b ? n.t + ' | ' + n.b : n.t)), 'One per line: title | message. For example: Grading day | Saturday 14 June, 9am. No emoji.', 3)}
      ${ta('mh_abs_reasons', 'Reasons families can pick for an absence', lines(c.mh_abs_reasons && c.mh_abs_reasons.length ? c.mh_abs_reasons : ['Sick', 'Holiday', 'School event', 'Family', 'Other']), 'One per line.', 3)}
      <h3>The game</h3><label class="check"><input type="checkbox" name="q_on"${q.on !== false ? ' checked' : ''}> The game is on</label>
      <div class="three">${inp('q_name', 'Game name', q.name, 'text')}${inp('q_per_class', 'Levels each class opens', q.per_class)}${inp('q_start', 'Levels open before any class', q.start)}</div>
      <div class="two">${inp('q_per_world', 'Levels in each belt world (the last is the boss)', q.per_world)}${inp('q_coins', 'Coins for a first win', q.coins)}</div>
      ${ta('q_rivals', 'Rival names', lines(q.rivals || window.DojoQuest.defaults.rivals), 'One per line. Made-up names, never real students.', 3)}
      ${ta('q_worlds', 'World names, in belt order (optional)', lines(q.worlds), 'One per line, first belt first. Left empty, each world is named after its belt.', 3)}
      ${ta('q_bosses', 'Boss names, in belt order (optional)', lines(q.bosses), 'One per line.', 3)}
      ${ta('q_moves', 'Special moves', lines((q.moves || window.DojoQuest.defaults.moves).map(m => m.name + ' | ' + ((+m.belt || 0) + 1))), 'Up to three, one per line: name | the belt it opens at (1 is the first belt, 2 the second, and so on).', 3)}
      ${ta('q_shop', 'The shop', lines((q.shop || window.DojoQuest.defaults.shop).map(x => [x.name, x.cost, x.colour, x.kind === 'band' ? 'headband' : 'gi'].join(' | '))), 'One per line: name | coins | colour (like #d8302a) | gi or headband.', 5)}
      ${ta('q_prizes', 'Real prizes for coins (optional)', lines((q.prizes || []).map(x => x.name + ' | ' + x.cost)), 'One per line: prize | coins. Kids pick one in the game and it shows above for you to hand over. For example: Sticker from the front desk | 300', 3)}
      <div class="row"><button class="btn pri" type="submit">Save app settings</button>${(pf => pf ? `<a class="btn" href="${esc(memberLink('view=' + pf.id, sid))}" target="_blank" rel="noopener">Preview as a family</a>` : '')((S.fd_families || []).find(f => f.school_id === sid && memberKids(f.id).length))}</div></form>` : ''}`;
}
async function saveMhCfg(f, d) {
  const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {};
  const emo = /[\u2600-\u27BF\uFE0F]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/;
  Object.entries(d).forEach(([k, v]) => { if (typeof v === 'string' && emo.test(v)) throw new Error('Take the emoji out.'); });
  const n = (v, lo, hi, df) => { const x = Math.round(Number(v)); return Number.isFinite(x) && v !== '' ? Math.min(hi, Math.max(lo, x)) : df; };
  const moves = lines(d.q_moves).slice(0, 3).map(l => { const [name, b] = cells(l); return { name, belt: Math.max(0, n(b, 1, 30, 1) - 1) }; }).filter(m => m.name);
  const shop = lines(d.q_shop).slice(0, 40).map(l => { const [name, cost, colour, kind] = cells(l);
    if (!/^#[0-9a-f]{6}$/i.test(colour || '')) throw new Error(`Shop line “${l}”: the colour needs to look like #d8302a.`);
    return { name, cost: n(cost, 0, 100000, 50), colour, kind: /head|band/i.test(kind || '') ? 'band' : 'gi' }; }).filter(x => x.name);
  const prizes = lines(d.q_prizes).slice(0, 20).map(l => { const [name, cost] = cells(l); if (!(Number(cost) > 0)) throw new Error(`Prize line “${l}”: add how many coins it costs.`); return { name, cost: n(cost, 1, 100000, 100) }; });
  const quest = { on: !!d.q_on, name: d.q_name || 'Dojo Quest', start: n(d.q_start, 0, 50, 3), per_class: n(d.q_per_class, 1, 20, 3), per_world: n(d.q_per_world, 4, 30, 10), coins: n(d.q_coins, 1, 100, 10),
    rivals: lines(d.q_rivals).slice(0, 40), worlds: lines(d.q_worlds).slice(0, 30), bosses: lines(d.q_bosses).slice(0, 30), moves, shop, prizes };
  const next = { ...cur, quest, mh_notices: lines(d.mh_notices).slice(0, 10).map(l => { const [t, ...b] = cells(l); return { t, b: b.join(' | ') }; }), mh_abs_reasons: lines(d.mh_abs_reasons).slice(0, 12) };
  await DB.upsert('hub_config', { school_id: sid, cfg: next }, 'school_id'); await refresh(); toast('App settings saved');
}
async function mhCode(sid, fid) {
  const fam = famOf(fid), digits = [...crypto.getRandomValues(new Uint32Array(8))].map(x => x % 10).join('');
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mh:' + digits)))].map(x => x.toString(16).padStart(2, '0')).join('');
  await DB.insert('mh_codes', { school_id: sid, family_id: fid, code_hash: hash }); await refresh();
  const c = cfgOf(sid), shown = digits.slice(0, 4) + ' ' + digits.slice(4), link = memberLink('', sid);
  S.linkTo = { mobile: fam.mobile || '', email: fam.email || '', subject: brandOf(sid) + ' Member Hub', link };
  modal('App code for ' + famName(fam), `<div class="stack"><p class="mh-code">${shown}</p>
    <p class="muted small">Works once, on one phone, for the next 14 days. It isn’t stored, so send it or write it down now.${c.mh_open !== false ? '' : ' <b>Your app is closed to families:</b> open it in the Member app tab first.'}</p>
    <label>Message<textarea id="linkText" rows="3">${esc(`Hi ${fam.first_name}, here is your code for the ${brandOf(sid)} Member Hub app: ${shown}. Open ${link} on your phone and type it in. It works once, for 14 days.`)}</textarea></label>
    <div class="row">${fam.mobile ? `<button class="btn pri" data-act="link-send" data-v="sms">Text ${esc(fam.mobile)}</button>` : ''}${fam.email ? '<button class="btn" data-act="link-send" data-v="mail">Email</button>' : ''}<button class="btn" data-act="link-send" data-v="copy">Copy message</button></div></div>`);
}
function mhFamily(sid, fid) {
  if (!hasSys(sid, 'member_app')) return ''; // the Member Hub app is an add-on
  const ph = (S.mh_devices || []).filter(d => d.family_id === fid && !d.ended_at), rq = (S.mh_requests || []).filter(r => r.family_id === fid).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);
  return `<section class="ih-card"><div class="ih-k">Member app</div>${ph.length ? ph.map(d => `<div class="ih-li"><b>${esc(d.device || 'Phone')}</b><span>Signed in ${esc(fmtShort(iso(new Date(d.created_at))))} · last used ${esc(ago(d.last_seen))} <button class="link" data-act="mh-signout" data-id="${d.id}">Sign out</button></span></div>`).join('') : '<p class="muted small">Not signed in on any phone yet.</p>'}
    ${rq.length ? `<div class="trials gap-top">${rq.map(mhRow).join('')}</div>` : ''}
    <div class="row gap-top"><button type="button" class="chip pri" data-act="mh-code" data-school="${sid}" data-fam="${fid}">App code</button><a class="chip" href="${esc(memberLink('view=' + fid, sid))}" target="_blank" rel="noopener">Preview their app</a></div></section>`;
}
// ---------- Forms: the school's recommendation page and joining form, built here (site/forms.js draws them) ----------
const FORM_LV = { off: 'Off', ask: 'Ask', must: 'Must answer' };
const qid = () => Math.random().toString(36).slice(2, 10);
function fqRow(q) {
  return `<div class="fq-row" data-id="${esc(q.id)}"><div class="fq-main"><label>Question<input class="fq-label" value="${esc(q.label || '')}" placeholder="e.g. Has your child done martial arts before?" maxlength="200"></label>
      <div class="three"><label>Answer type<select class="fq-type">${opts(MHForms.TYPES, q.type || 'text')}</select></label><label>Asked<select class="fq-who">${opts({ fam: 'Once for the family', kid: 'For each student' }, q.who || 'fam')}</select></label>
        <label class="fq-ck"><input type="checkbox" class="fq-req"${q.req ? ' checked' : ''}> Must answer</label></div>
      <label class="fq-opts"${q.type === 'choice' ? '' : ' hidden'}>Choices, one per line<textarea class="fq-options" rows="3">${esc((q.options || []).join('\n'))}</textarea></label>
      <label>Help text (optional)<input class="fq-help" value="${esc(q.help || '')}" maxlength="300"></label></div>
    <div class="fq-tools"><button type="button" class="chip" data-act="fq-move" data-v="-1" aria-label="Move up">Up</button><button type="button" class="chip" data-act="fq-move" data-v="1" aria-label="Move down">Down</button><button type="button" class="chip" data-act="fq-del">Remove</button></div></div>`;
}
const sampleRec = (sid, R) => {
  const c = cfgOf(sid), ms = (c.memberships || []).filter(m => m.name), progs = programsOf(sid), cls = (c.classes || []).slice(0, 2).map(x => `${x.day} ${x.time}${x.name ? ' ' + x.name : ''}`);
  return { plan: { students: [{ name: 'Ella Sample', program: progs[0] || 'Kids', membership: (ms[0] || {}).name || 'Twice a week', weekly: (ms[0] || {}).weekly ?? 35, per_week: '2 a week', days: cls.length ? cls : ['Mon 16:00', 'Wed 16:00'],
      reasons: R.reasons.slice(0, 3), saw: 'Ella listened really well and was the first to try the new kick. She lit up when she broke the board.' }],
      startup: (ms[0] || {}).startup ?? 99, start_on: addDays(today(), 3), promo: (c.promos || [])[0] || 'First week free', offer_until: R.offer_days ? addDays(today(), R.offer_days) : null, by_name: (S.me || {}).name || 'Your instructor' },
    journey: Object.fromEntries(((setupOf(sid) || {}).programs || []).filter(p => p.name).map(p => [p.name, (p.belts || []).filter(Boolean)])), family: { first_name: 'Sam' }, brand: { name: brandOf(sid) } };
};
function formsTab(sid) {
  const c = cfgOf(sid), lead = leads(sid), F = MHForms.form(c), R = MHForms.rec(c), dis = lead ? '' : ' disabled', on = c.join_on === true && c.join_key;
  const ta = (k, label, v, rows = 3, help = '') => `<label>${label}<textarea name="${k}" rows="${rows}"${dis}>${esc(v)}</textarea>${help ? `<small class="muted">${help}</small>` : ''}</label>`;
  const fieldRow = x => `<tr><td>${esc(x.l)}<small class="muted"> · ${x.who === 'kid' ? 'each student' : 'family'}</small></td>${Object.entries(FORM_LV).map(([v, t]) => `<td><label class="fb-r"><input type="radio" name="f_${x.k}" value="${v}"${F.fields[x.k] === v ? ' checked' : ''}${(v === 'must' && x.noMust) ? ' disabled' : ''}${dis}><span>${t}</span></label></td>`).join('')}</tr>`;
  return `<div class="fb">${lead ? '' : '<p class="nudge">Only the owner or an admin can change these.</p>'}
    <form class="card stack" data-form="recb" data-id="${sid}"><div class="row between"><h2>Recommendation page</h2><button type="button" class="btn" data-act="recb-preview" data-school="${sid}">Preview</button></div>
      <p class="muted small">What a family sees when you send a recommendation after their trial. Then they fill in the joining form below and sign. {parent}, {students} and {school} are filled in. No emoji.</p>
      <label>Headline<input name="headline" value="${esc(R.headline)}" maxlength="140"${dis}></label>
      ${ta('intro', 'Opening words', R.intro, 3)}
      ${ta('reasons', 'Why it suits them: staff tick these for each student', R.reasons.join('\n'), 5, 'One per line.')}
      ${ta('included', 'What’s included', R.included.join('\n'), 4, 'One per line. Leave empty to hide.')}
      <div class="two"><label class="fq-ck"><input type="checkbox" name="journey"${R.journey ? ' checked' : ''}${dis}> Show the belt journey for their program</label><label class="fq-ck"><input type="checkbox" name="by"${R.by ? ' checked' : ''}${dis}> Show who recommended it</label></div>
      <label>Offers run for (days)<input type="number" name="offer_days" min="0" max="90" value="${R.offer_days ?? ''}"${dis}><small class="muted">The end date shows under the offer. Leave empty for no end date.</small></label>
      ${ta('closing', 'Closing words', R.closing, 2)}
      ${lead ? '<div class="row"><button class="btn pri" type="submit">Save the recommendation page</button></div>' : ''}</form>
    <form class="card stack gap-top" data-form="formb" data-live="formb" data-id="${sid}"><div class="row between"><h2>Joining form</h2>${on ? `<a class="btn" href="${esc(joinLink(c.join_key, false, sid))}" target="_blank" rel="noopener">See what families see</a>` : ''}</div>
      <p class="muted small">Used by your open joining form and by every recommendation link. First name, mobile, each student’s name, your terms and the signature are always asked.</p>
      <div class="fb-scroll"><table class="fb-t"><thead><tr><th>Question</th>${Object.values(FORM_LV).map(t => `<th>${t}</th>`).join('')}</tr></thead><tbody>${MHForms.FIELDS.map(fieldRow).join('')}</tbody></table></div>
      <h3>Your own questions</h3><p class="muted small">Anything else you want to know, such as goals, school year, uniform size or past experience. Up to ${MHForms.MAXQ}.</p>
      <div class="fq-list">${F.qs.map(fqRow).join('')}</div>${lead ? `<div class="row"><button type="button" class="btn" data-act="fq-add">Add a question</button></div>` : ''}
      ${lead ? '<div class="row"><button class="btn pri" type="submit">Save the joining form</button></div>' : ''}</form></div>`;
}
const noEmoji = (v, what) => { if (/[\u2600-\u27BF\uFE0F]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/.test(v)) throw new Error('Take the emoji out of ' + what + '.'); return v; };
async function saveRecB(f) {
  const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, e = f.elements, txt = k => noEmoji(e[k].value.trim(), 'the recommendation page');
  const od = e.offer_days.value.trim();
  const rec = { headline: txt('headline'), intro: txt('intro'), closing: txt('closing'), reasons: lines(txt('reasons')).slice(0, 20), included: lines(txt('included')).slice(0, 20),
    journey: e.journey.checked, by: e.by.checked, offer_days: od === '' ? null : Math.min(90, Math.max(0, Math.round(Number(od)) || 0)) };
  if (!rec.reasons.length) throw new Error('Add at least one reason it suits them.');
  await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, rec } }, 'school_id'); await refresh(); toast('Recommendation page saved');
}
async function saveFormB(f) {
  const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, d = formData(f), fields = {};
  MHForms.FIELDS.forEach(x => { fields[x.k] = d['f_' + x.k] || x.d; });
  const qs = [...f.querySelectorAll('.fq-row')].map(r => ({ id: r.dataset.id, label: noEmoji(r.querySelector('.fq-label').value.trim(), 'the questions'), help: noEmoji(r.querySelector('.fq-help').value.trim(), 'the questions'),
    type: r.querySelector('.fq-type').value, who: r.querySelector('.fq-who').value, req: r.querySelector('.fq-req').checked, options: lines(r.querySelector('.fq-options').value) }));
  const bad = qs.find(q => !q.label); if (bad) throw new Error('Every question needs words, or remove it.');
  const few = qs.find(q => q.type === 'choice' && q.options.length < 2); if (few) throw new Error(`“${few.label}” needs at least two choices.`);
  if (qs.length > MHForms.MAXQ) throw new Error(`Up to ${MHForms.MAXQ} questions.`);
  await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, form: { fields, qs } } }, 'school_id'); await refresh(); toast('Joining form saved');
}
function recPreview(sid, form) {
  let R = MHForms.rec(cfgOf(sid));
  if (form) { const e = form.elements, od = e.offer_days.value.trim(); R = MHForms.rec({ rec: { headline: e.headline.value, intro: e.intro.value, closing: e.closing.value, reasons: lines(e.reasons.value), included: lines(e.included.value), journey: e.journey.checked, by: e.by.checked, offer_days: od === '' ? null : Number(od) } }); }
  const o = sampleRec(sid, R), col = ((setupOf(sid) || {}).colour) || '#1f2937';
  modal('What a family sees', `<div class="rv-wrap" style="--brand:${esc(/^#[0-9a-f]{6}$/i.test(col) ? col : '#1f2937')}">${MHForms.recHtml({ rec: R, ...o })}</div><p class="muted small">A made-up family, with your settings. Not saved yet: save to use it.</p>`, true);
}
// Who on the team can be named on a recommendation.
const recTeam = sid => (S.sp || []).filter(x => x.school_id === sid && S._p[x.person_id]).map(x => ({ id: x.person_id, name: S._p[x.person_id].name })).filter(x => x.name);
// Answers to the school's own questions, for staff.
function extraRows(sid, o) {
  const qs = MHForms.form(cfgOf(sid)).qs, ex = (o && o.extra) || {};
  return Object.entries(ex).filter(([, v]) => v).map(([id, v]) => [(qs.find(q => q.id === id) || {}).label || 'Question (since removed)', v]);
}

// ---------- Admin Hub settings: in sections, each with proper editors, each saving on its own ----------
// Row editors replace the old "one per line, split with |" boxes. cols: [key, label, type, options|placeholder, width]
const SE_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function seCell([k, label, type, extra], v) {
  const val = v == null ? '' : v, a = `data-c="${k}" aria-label="${esc(label)}"`;
  if (type === 'day') return `<select ${a}>${SE_DAYS.map(d => `<option${d === val ? ' selected' : ''}>${d}</option>`).join('')}</select>`;
  if (type === 'sel') return `<select ${a}><option value=""></option>${(extra || []).map(o => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  if (type === 'yn') return `<select ${a}><option value="no">No</option><option value="yes"${val === 'yes' ? ' selected' : ''}>Yes</option></select>`;
  if (type === 'yesno') return `<select ${a}><option value="no">Don’t ask</option><option value="yes"${val === 'yes' ? ' selected' : ''}>Ask for one</option></select>`;
  if (type === 'long') return `<textarea ${a} rows="3" placeholder="${esc(extra || '')}">${esc(val)}</textarea>`;
  return `<input ${a} type="${type || 'text'}" value="${esc(val)}" placeholder="${esc(extra || '')}"${type === 'number' ? ' min="0" step="0.01"' : ''}>`;
}
function seRows(key, cols, rows, add = 'Add') {
  const row = r => `<div class="se-row">${cols.map(c => `<label class="se-c se-${c[4] || 'm'}"><span>${esc(c[1])}</span>${seCell(c, r[c[0]])}</label>`).join('')}<button type="button" class="se-x" data-act="se-del" aria-label="Remove">×</button></div>`;
  return `<div class="se-rows" data-key="${key}">${rows.map(row).join('')}</div><template data-for="${key}">${row({})}</template>
    <button type="button" class="btn small" data-act="se-add" data-key="${key}">${esc(add)}</button>`;
}
// A simple list: one thing per row.
const seList = (key, label, items, add, ph = '') => seRows(key, [['v', label, 'text', ph, 'w']], (items || []).map(v => ({ v })), add);
const seUrls = slug => slug ? [['Member app', slug + '/member'], ['Joining form', slug + '/join'], ['Party bookings', slug + '/party'], ['Holiday camps', slug + '/camp'], ['Private lessons', slug + '/lessons'], ['Links staff send', slug + '/enrol/…']].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(siteRoot() + b)}</dd></div>`).join('') : '<div><dt>Not set</dt><dd>Add an address above.</dd></div>';
const SLUG_NO = ['img', 'fonts', 'vendor', 'demo', 'starter', 'functions', 'api', 'app', 'admin', 'hub', 'www', 'member', 'join', 'enrol', 'hold', 'cancel', 'party', 'camp', 'lessons', 'grading', 'addons', 'kc', 'family', 'index', 'sw', 'config', 'manifest', 'mam', 'login', 'help', 'assets', 'static'];
const SETSEC = [['school', 'Address and contact'], ['locations', 'Locations'], ['timetable', 'Timetable'], ['memberships', 'Memberships and offers'], ['trials', 'Trials and fact-find'], ['holds', 'Holds and cancellations'], ['payments', 'Payments'], ['messages', 'Messages'], ['terms', 'Terms']];
function adminSettings(sid) {
  const c = cfgOf(sid), sec = SETSEC.some(([k]) => k === S.setSec) ? S.setSec : 'school', t = latestTerms(sid);
  const inp = (k, label, type = 'text', help = '', ph = '') => `<label>${esc(label)}<input name="${k}" type="${type}" value="${esc(c[k] ?? '')}" placeholder="${esc(ph)}"${type === 'number' ? ' min="0"' : ''}>${help ? `<small class="muted">${esc(help)}</small>` : ''}</label>`;
  const done = {
    school: !!(c.contact_phone || c.contact_email) && !!slugOf(sid), timetable: (c.classes || []).length > 0, memberships: (c.memberships || []).length > 0, trials: true, holds: true,
    payments: !!c.billing_link, messages: true, terms: !!t, locations: true };
  const wrap = (title, help, body, save = true) => `<form class="card stack" data-form="setsec" data-live="setsec" data-sec="${sec}" data-id="${sid}"><h2>${title}</h2>${help ? `<p class="muted small">${help}</p>` : ''}${body}
    ${save ? '<div class="row"><button class="btn pri" type="submit">Save</button></div>' : ''}</form>`;
  const body = {
    school: () => wrap('Your web address and contact', 'Everything your families open lives at your own address. Your phone and email show on every form and in the member app.',
      `<label>Your address<div class="se-url"><span>${esc(siteRoot())}</span><input name="slug" value="${esc(slugOf(sid))}" placeholder="yourschool" maxlength="40" autocapitalize="off" spellcheck="false"></div>
        <small class="muted">Lower-case letters, numbers and dashes. Changing it stops the old address working, so update your website and anything you’ve shared.</small></label>
      <dl class="facts se-urls" data-urls>${seUrls(slugOf(sid))}</dl>
      <div class="two">${inp('contact_phone', 'Phone', 'tel', '', '07 0000 0000')}${inp('contact_email', 'Email', 'email', '', 'hello@yourschool.com')}</div>
      <p class="muted small">Your school’s name, logo, colour, programs and belts are in <a href="#setup/${sid}">setup</a>. How the recommendation page and joining form look is in the Forms tab.</p>`),
    locations: () => wrap('Your locations', 'Train in more than one place? Add each one. Classes in the timetable are then marked with where they run, and staff choose the location on every enrolment. One location: leave this empty.',
      seRows('locations', [['name', 'Location', 'text', 'e.g. Northside dojo', 'm'], ['address', 'Address', 'text', 'e.g. 12 Main St, Northside', 'w']], c.locations || [], 'Add a location')),
    timetable: () => wrap('Your timetable', 'The classes trials are booked into, families pick from, and the recommendation suggests. Sorted by day and time when you save.',
      seRows('classes', [['day', 'Day', 'day', '', 's'], ['time', 'Start', 'time', '', 's'], ['name', 'Class', 'text', 'e.g. Kids Karate 6-12', 'w'], ...(locsOf(sid).length > 1 ? [['loc', 'Location', 'sel', locsOf(sid).map(l => l.name), 'm']] : []), ['cap', 'Places', 'number', '20', 's']],
        [...(c.classes || [])].sort((a, b) => SE_DAYS.indexOf(a.day) - SE_DAYS.indexOf(b.day) || a.time.localeCompare(b.time)), 'Add a class')
      + (programsOf(sid).length ? `<p class="muted small">Tip: put the program name in the class name (${esc(programsOf(sid).join(', '))}) so the recommendation suggests the right classes.</p>` : '')),
    memberships: () => wrap('Memberships and offers', 'What staff pick on a recommendation and families see on the joining form. Prices include GST.',
      `<h3>Memberships</h3>${seRows('memberships', [['name', 'Name', 'text', 'e.g. Gold', 'm'], ['about', 'What it includes', 'text', 'e.g. 3 classes a week, uniform included', 'm'], ['weekly', 'Weekly price ($)', 'number', '45', 's'], ['startup', 'Start-up cost ($)', 'number', '99', 's'], ['low', 'Only if they ask', 'yn', '', 's']], (c.memberships || []).map(m => ({ ...m, low: m.low ? 'yes' : 'no' })), 'Add a membership')}
      <p class="muted small">“Only if they ask” memberships show as another option on the enrolment screen, and staff give a reason when they use one.</p>
      <label>Referral reward <span class="muted">(staff see this on the enrolment screen)</span><input name="referral_reward" value="${esc(c.referral_reward || '')}" placeholder="e.g. Each referred student gets their first week free."></label>
      <h3>Offers</h3><p class="muted small">Staff pick one on a recommendation. The Forms tab sets how many days it runs.</p>${seList('promos', 'Offer', c.promos, 'Add an offer', 'e.g. First week free')}`),
    trials: () => wrap('Trials and the fact-find', 'The choices on the booking call.',
      `<div class="se-cols"><div><h3>Main reasons for coming</h3>${seList('reasons', 'Reason', c.reasons, 'Add a reason')}</div>
        <div><h3>When they want a change by</h3>${seList('timeframes', 'Timeframe', c.timeframes, 'Add a timeframe')}</div>
        <div><h3>How they heard about you</h3>${seList('heard', 'Where', c.heard, 'Add a source')}</div></div>`),
    holds: () => wrap('Holds and cancellations', 'Your rules. Staff see them on every hold and cancellation, and families see the notice on what they sign.',
      `<h3>Hold reasons</h3><p class="muted small">What staff pick on the hold form. A hold inside your terms up to the weeks you set can be signed straight away; anything longer, or a reason with no weeks, goes to the owner to approve first.</p>
      ${seRows('hold_reasons', [['label', 'Reason', 'text', 'e.g. Sick or injured', 'm'], ['weeks', 'Inside your terms up to (weeks)', 'number', 'Blank: needs approval', 's'], ['cert', 'Medical certificate', 'yesno', '', 's']], holdReasons(sid).map(r => ({ ...r, cert: r.cert ? 'yes' : 'no' })), 'Add a reason')}
      <div class="two">${inp('notice_days', 'Cancellation notice (days)', 'number')}${inp('uniform_months', 'Uniform owed if they leave within (months)', 'number')}</div>
      <h3>What you offer instead of a hold</h3>${seList('hold_offers', 'Offer', c.hold_offers, 'Add an offer')}
      <h3>Cancellation reasons</h3><p class="muted small">For each reason, what you offer to keep them and what staff say. {student} is filled in.</p>
      ${seRows('cancel_reasons', [['label', 'Reason', 'text', 'e.g. Cost', 'm'], ['offer', 'What you offer', 'text', 'e.g. A smaller membership', 'm'], ['say', 'What staff say', 'long', '', 'w']], c.cancel_reasons || [], 'Add a reason')}`),
    payments: () => stripeCard(sid) + wrap('Memberships', 'Weekly memberships are set up with your billing provider. After signing, families go to its own sign-up page.',
      `<div class="two">${inp('billing_name', 'Your billing provider', 'text', 'For example the company that collects your direct debits.')}${inp('billing_link', 'Their sign-up page for new families', 'url', 'Starts with https://', 'https://')}</div>`),
    messages: () => { const ex = { parent: 'Sam', students: 'Ella and Jack', school: brandOf(sid), link: 'https://…' };
      const box = (k, l) => `<label>${l}<textarea name="${k}" rows="2" data-msg>${esc(c[k])}</textarea><small class="muted se-prev" data-prev="${k}">${esc(String(c[k]).replace(/\{(\w+)\}/g, (m, w) => ex[w] ?? m))}</small></label>`;
      return wrap('Messages with the links', 'Staff send these from their own phone or email: nothing is sent from MAM Hub. Tap a word to add it. No emoji.',
        `<div class="cks">${['parent', 'students', 'school', 'link'].map(w => `<button type="button" class="chip" data-act="se-word" data-w="{${w}}">{${w}}</button>`).join('')}</div>
        ${box('msg_enrol', 'Recommendation and enrolment')}${box('msg_hold', 'Hold')}${box('msg_cancel', 'Cancellation')}`); },
    terms: () => `<form data-form="terms" data-id="${sid}" class="card stack"><div class="row between"><h2>Your terms</h2><span class="muted small">${t ? `Version ${t.version}, ${esc(ago(t.created_at))}` : 'Not set up yet'}</span></div>
      <p class="muted small">Families read and sign these when they join. Saving makes a new version; anyone who already signed keeps the version they signed.</p>
      <textarea name="body" rows="16" required>${esc(t ? t.body : '')}</textarea><div class="row"><button class="btn pri" type="submit">Save as version ${t ? t.version + 1 : 1}</button></div></form>`,
  }[sec]();
  return `<div class="se"><nav class="se-nav" aria-label="Settings">${SETSEC.map(([k, l]) => `<button type="button" data-act="se-sec" data-v="${k}" aria-current="${k === sec}"><span>${esc(l)}</span>${done[k] ? '' : '<i class="se-todo">To do</i>'}</button>`).join('')}
      <button type="button" class="se-link" data-act="hub-tab" data-tk="ahubTab" data-v="forms">Recommendation and joining form ›</button></nav><div class="se-body">${body}</div></div>`;
}
const seRead = (f, key) => [...f.querySelectorAll(`.se-rows[data-key="${key}"] .se-row`)].map(r => Object.fromEntries([...r.querySelectorAll('[data-c]')].map(el => [el.dataset.c, el.value.trim()])));
async function saveSetSec(f) {
  const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, next = { ...cur }, has = k => !!f.querySelector(`.se-rows[data-key="${k}"]`);
  const num = v => (v === '' ? null : Math.max(0, Number(String(v).replace(/[$,]/g, ''))));
  for (const k of ['promos', 'reasons', 'timeframes', 'heard', 'hold_offers']) if (has(k)) next[k] = [...new Set(seRead(f, k).map(r => r.v).filter(Boolean))];
  if (has('locations')) { next.locations = seRead(f, 'locations').filter(r => r.name).map(r => ({ name: r.name.slice(0, 60), address: (r.address || '').slice(0, 160) }));
    if (new Set(next.locations.map(l => l.name.toLowerCase())).size < next.locations.length) throw new Error('Two locations have the same name.'); }
  if (has('classes')) next.classes = seRead(f, 'classes').filter(r => r.time || r.name).map(r => { if (!/^\d{1,2}:\d{2}$/.test(r.time)) throw new Error(`Add a start time for ${r.day} ${r.name || 'class'}.`);
    // a form without the location column (the setup guide) keeps each class's location
    const old = (cur.classes || []).find(x => x.day === r.day && x.time === r.time.padStart(5, '0') && x.name === r.name) || {};
    const loc = r.loc !== undefined ? r.loc : old.loc || '';
    return { day: r.day, time: r.time.padStart(5, '0'), name: r.name, cap: r.cap === '' ? null : Math.round(num(r.cap)), ...(loc ? { loc } : {}) }; }).sort((a, b) => SE_DAYS.indexOf(a.day) - SE_DAYS.indexOf(b.day) || a.time.localeCompare(b.time));
  if (has('memberships')) next.memberships = seRead(f, 'memberships').filter(r => r.name || r.weekly).map(r => { if (!r.name) throw new Error('Every membership needs a name.'); return { name: r.name, about: r.about || '', weekly: num(r.weekly), startup: num(r.startup), low: r.low === 'yes' }; });
  if (has('hold_reasons')) {
    next.hold_reasons = seRead(f, 'hold_reasons').filter(r => r.label).map(r => { if (r.label.length > 60) throw new Error('Keep each hold reason under 60 characters.');
      const w = num(r.weeks); return { label: r.label, weeks: w ? Math.round(w) : null, cert: r.cert === 'yes' }; });
    if (!next.hold_reasons.length) throw new Error('Add at least one hold reason.');
    if (new Set(next.hold_reasons.map(r => r.label.toLowerCase())).size < next.hold_reasons.length) throw new Error('Two hold reasons have the same name.');
  }
  if (has('cancel_reasons')) next.cancel_reasons = seRead(f, 'cancel_reasons').filter(r => r.label).map(r => ({ label: r.label, offer: r.offer, say: r.say }));
  if (f.elements.slug) {
    const v = f.elements.slug.value.trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(v)) throw new Error('Your address needs 2 to 40 lower-case letters, numbers or dashes, starting and ending with a letter or number.');
    if (SLUG_NO.includes(v)) throw new Error(`“${v}” is kept for the app. Try another address.`);
    if (v !== slugOf(sid)) {
      if (slugOf(sid) && !confirm(`Change your address to ${siteRoot()}${v}? The old address stops working.`)) return;
      try { await DB.upsert('school_setup', { school_id: sid, slug: v }, 'school_id'); }
      catch (e) { throw new Error(/duplicate|unique|23505/i.test(String(e.message || e)) ? 'Another school has that address. Try another.' : (e.message || String(e))); }
    }
  }
  for (const el of f.elements) {
    if (!el.name || el.name === 'slug') continue; const k = el.name, v = el.value.trim();
    if (['hold_max_weeks', 'notice_days', 'uniform_months'].includes(k)) next[k] = v === '' ? null : Math.round(Math.max(0, Number(v)));
    else if (k === 'billing_link' && v && !/^https:\/\//.test(v)) throw new Error('The billing link needs to start with https://');
    else if (/^msg_/.test(k)) { noEmoji(v, 'the messages'); if (v && !v.includes('{link}')) throw new Error('Each message needs {link} so families get the link.'); next[k] = v; }
    else next[k] = v;
  }
  await DB.upsert('hub_config', { school_id: sid, cfg: next }, 'school_id'); await refresh(); toast('Saved');
}

function settingsTab(sid, hub) {
  if (hub === 'admin') return adminSettings(sid);
  const c = cfgOf(sid), t = latestTerms(sid), list = hub === 'admin' ? SETTINGS_ADMIN : SETTINGS_INSTR;
  const ta = ([k, label, help]) => `<label>${esc(label)}<textarea name="${k}" rows="${Math.min(10, Math.max(3, cfgText(c, k).split('\n').length + 1))}">${esc(cfgText(c, k))}</textarea><small class="muted">${esc(help)}</small></label>`;
  const inp = (k, label, type = 'text', help = '') => `<label>${esc(label)}<input name="${k}" type="${type}" value="${esc(c[k] ?? '')}">${help ? `<small class="muted">${esc(help)}</small>` : ''}</label>`;
  return `<form data-form="deskcfg" data-id="${sid}" data-hub="${hub}" class="stack"><div class="card stack"><h2>Your settings</h2><p class="muted small">MAM’s suggestions are filled in. Change anything to suit your school.</p>
    ${hub === 'admin' ? `${list.map(ta).join('')}<div class="two">${inp('hold_max_weeks', 'Medical holds inside your terms: up to (weeks)', 'number')}${inp('notice_days', 'Cancellation notice (days)', 'number')}</div>
      ${inp('uniform_months', 'Uniform balance owing if they leave within (months)', 'number')}
      <h3>Payments</h3><div class="two">${inp('billing_name', 'Your billing provider', 'text', 'For example the company that collects your direct debits.')}${inp('billing_link', 'Their sign-up page for new families', 'url', 'Families go here after they sign. Starts with https://')}</div>
      <h3>Families contact you on</h3><div class="two">${inp('contact_phone', 'Phone', 'tel')}${inp('contact_email', 'Email', 'email')}</div>
      <h3>Messages with the links</h3><p class="muted small">Staff send these from their own phone or email. {parent}, {students}, {school} and {link} are filled in. No emoji.</p>
      <label>Enrolment<textarea name="msg_enrol" rows="2">${esc(c.msg_enrol)}</textarea></label><label>Hold<textarea name="msg_hold" rows="2">${esc(c.msg_hold)}</textarea></label><label>Cancellation<textarea name="msg_cancel" rows="2">${esc(c.msg_cancel)}</textarea></label>`
    : `${list.map(ta).join('')}<h3>Safety numbers</h3><div class="three">${inp('emergency', 'Emergency')}${inp('child_line', 'Child protection line')}${inp('regulator', 'Work safety regulator')}</div>
      <label>What to do when something happens<textarea name="protocol" rows="6">${esc(c.protocol)}</textarea></label>`}
    <div class="row"><button class="btn pri" type="submit">Save settings</button></div></div></form>
    ${hub === 'admin' ? `<form data-form="terms" data-id="${sid}" class="card stack gap-top"><div class="row between"><h2>Your terms</h2><span class="muted small">${t ? `Version ${t.version}, ${esc(ago(t.created_at))}` : 'Not set up yet'}</span></div>
      <p class="muted small">Families read and sign these when they enrol. Saving makes a new version; anyone who already signed keeps the version they signed.</p>
      <textarea name="body" rows="12" required>${esc(t ? t.body : '')}</textarea><div class="row"><button class="btn pri" type="submit">Save as version ${t ? t.version + 1 : 1}</button></div></form>` : ''}`;
}
async function saveCfg(f) {
  const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, next = { ...cur };
  for (const el of f.elements) {
    if (!el.name) continue; const k = el.name, v = el.value.trim();
    if (['classes', 'memberships', 'cancel_reasons', ...LISTKEYS].includes(k)) next[k] = cfgParse(k, v);
    else if (['hold_max_weeks', 'notice_days', 'uniform_months'].includes(k)) next[k] = v === '' ? null : Math.max(0, Number(v));
    else if (k === 'billing_link' && v && !/^https:\/\//.test(v)) throw new Error('The billing link needs to start with https://');
    else if (/^msg_/.test(k) && /[\u2600-\u27BF\uFE0F]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/.test(v)) throw new Error('Take the emoji out of the messages.');
    else next[k] = v;
  }
  await DB.upsert('hub_config', { school_id: sid, cfg: next }, 'school_id'); await refresh(); toast('Settings saved');
}

// ---------- Instructor Hub: curriculum ----------
function curriculumTab(sid) {
  const progs = ((setupOf(sid) || {}).programs || []).filter(p => p.name), lead = leads(sid);
  if (!progs.length) return '<div class="card"><p>Add your programs and belts in setup first.</p>' + (lead ? `<a class="btn" href="#setup/${sid}">Open setup</a>` : '') + '</div>';
  const prog = progs.find(p => p.name === S.curProg) || progs[0], rows = (S.ih_curriculum || []).filter(c => c.school_id === sid && c.program === prog.name && !c.archived);
  const belts = [...new Set([...(prog.belts || []), ...rows.map(r => r.belt)])], rowOf = b => rows.find(r => r.belt === b);
  const missing = (prog.belts || []).filter(b => !rowOf(b)).length;
  return `<div class="row between"><div class="seg">${progs.map(p => `<button class="${p.name === prog.name ? 'on' : ''}" data-act="cur-prog" data-v="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div>
      ${lead && missing ? `<button class="btn pri" data-act="cur-start" data-school="${sid}" data-prog="${esc(prog.name)}">Start from your ${plural(missing, 'belt')}</button>` : ''}</div>
    <div class="lessons gap-top">${belts.map(b => { const r = rowOf(b); if (!r) return lead ? `<div class="card lesson"><b>${esc(b)}</b><p class="muted small">Not written yet.</p></div>` : '';
      return `<div class="card lesson"><div class="row between"><b>${esc(b)}</b><span>${r.published ? '' : pill('Draft', 'warn')}${lead ? `<button class="link" data-act="cur-edit" data-id="${r.id}">Edit</button>` : ''}</span></div>
        <p class="small muted">${[r.min_classes != null ? `At least ${r.min_classes} classes` : '', r.next_belt ? 'Next: ' + r.next_belt : ''].filter(Boolean).map(esc).join(' · ')}</p>
        ${(r.sections || []).filter(s => (s.moves || []).length).map(s => `<h4>${esc(s.name)}</h4><ul class="moves">${s.moves.map(m => `<li>${esc(m.name)}${m.video && /^https:\/\//.test(m.video) ? ` <a href="${esc(m.video)}" target="_blank" rel="noopener">Video</a>` : ''}</li>`).join('')}</ul>`).join('') || '<p class="muted small">No moves yet.</p>'}</div>`; }).join('') || '<div class="card"><div class="empty">Nothing published yet.</div></div>'}</div>`;
}
const curText = r => (r.sections || []).map(s => `## ${s.name}\n${(s.moves || []).map(m => m.name + (m.video ? ' | ' + m.video : '')).join('\n')}`).join('\n');
function curParse(v) {
  const out = []; let cur = null;
  lines(v).forEach(l => { if (l.startsWith('#')) { cur = { name: l.replace(/^#+\s*/, ''), moves: [] }; out.push(cur); } else { if (!cur) { cur = { name: 'Moves', moves: [] }; out.push(cur); } const [name, video] = cells(l); cur.moves.push({ name, video: video && /^https:\/\//.test(video) ? video : '' }); } });
  return out;
}
function curForm(id) {
  const r = S.ih_curriculum.find(x => x.id === id);
  modal(`${r.program}: ${r.belt}`, `<form data-form="cur" data-id="${id}" class="stack"><div class="two"><label>Classes needed before grading<input type="number" min="0" name="min_classes" value="${esc(r.min_classes ?? '')}"></label><label>Next belt<input name="next_belt" value="${esc(r.next_belt || '')}"></label></div>
    <label>What they learn<textarea name="sections" rows="14">${esc(curText(r))}</textarea><small class="muted">A section starts with ## and its name. Then one move per line, with a video link after a | if you have one.</small></label>
    <label class="check"><input type="checkbox" name="published"${r.published ? ' checked' : ''}> Published: instructors can see it</label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}

// ---------- Instructor Hub: staff records (checks, onboarding, sign-offs, class audits) ----------
const staffRec = (sid, pid) => (S.ih_staff || []).find(x => x.school_id === sid && x.person_id === pid) || { school_id: sid, person_id: pid, onboarding: {}, signoffs: {} };
const expiry = d => !d ? pill('Not on file', 'warn') : d < today() ? pill('Expired ' + fmtShort(d), 'err') : daysBetween(today(), d) <= 60 ? pill('Expires ' + fmtShort(d), 'warn') : `<span class="small">${esc(fmtD(d))}</span>`;
const lastAudit = (sid, pid) => (S.ih_audits || []).filter(a => a.school_id === sid && a.person_id === pid).sort((a, b) => b.on_day.localeCompare(a.on_day))[0];
function staffCard(sid) {
  const c = cfgOf(sid), lead = leads(sid), progs = programsOf(sid);
  const staff = teamOf(sid).filter(x => ['owner', 'admin', 'instructor'].includes(x.role) && (lead || x.p.id === S.me.id));
  const done = (r, p) => c.signoff_steps.filter(s => (r.signoffs[p] || {})[s]).length;
  return `<div class="card stack gap-top"><h2>${lead ? 'Staff records' : 'Your record'}</h2><div class="tablewrap"><table class="nums"><thead><tr><th>Name</th><th>Level</th><th>Working with children check</th><th>First aid</th><th>Onboarding</th><th>Sign-offs</th><th>Last audit</th><th></th></tr></thead><tbody>
    ${staff.map(x => { const r = staffRec(sid, x.p.id), a = lastAudit(sid, x.p.id), ob = c.onboarding.filter(o => r.onboarding[o]).length;
      return `<tr><td>${esc(x.p.name)}</td><td>${esc(r.level || '–')}</td><td>${expiry(r.wwcc_expiry)}</td><td>${expiry(r.first_aid_expiry)}</td><td>${ob} of ${c.onboarding.length}</td>
        <td>${progs.map(p => `${esc(p)} ${done(r, p)}/${c.signoff_steps.length}`).join('<br>') || '–'}</td><td class="${a ? (a.pct >= 85 ? 'ok' : 'err') : ''}">${a ? a.pct + '%' : '–'}</td>
        <td><button class="link" data-act="staff-open" data-school="${sid}" data-person="${x.p.id}">${lead ? 'Open' : 'View'}</button></td></tr>`; }).join('')}</tbody></table></div></div>`;
}
function staffForm(sid, pid) {
  const c = cfgOf(sid), r = staffRec(sid, pid), lead = leads(sid), p = S._p[pid], dis = lead ? '' : ' disabled';
  const audits = (S.ih_audits || []).filter(a => a.school_id === sid && a.person_id === pid).sort((a, b) => b.on_day.localeCompare(a.on_day));
  const tick = (name, on) => `<input type="checkbox" name="${esc(name)}"${on ? ' checked' : ''}${dis}>`;
  modal(p.name, `<form data-form="staffrec" data-id="${sid}" data-person="${pid}" class="stack">
    <div class="three"><label>Level<select name="level"${dis}><option value=""></option>${c.levels.map(l => `<option${l === r.level ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label>Working with children check number<input name="wwcc_number" value="${esc(r.wwcc_number || '')}"${dis}></label><label>Check expires<input type="date" name="wwcc_expiry" value="${esc(r.wwcc_expiry || '')}"${dis}></label></div>
    <label>First aid certificate expires<input type="date" name="first_aid_expiry" value="${esc(r.first_aid_expiry || '')}"${dis}></label>
    <h3>Onboarding</h3><div class="list">${c.onboarding.map(o => `<label class="check">${tick('ob|' + o, r.onboarding[o])} ${esc(o)}${r.onboarding[o] ? ` <span class="muted small">${esc(fmtShort(r.onboarding[o]))}</span>` : ''}</label>`).join('')}</div>
    <h3>Program sign-off</h3>${programsOf(sid).map(pg => `<p class="small"><b>${esc(pg)}</b></p><div class="list">${c.signoff_steps.map(s => `<label class="check">${tick('so|' + pg + '|' + s, (r.signoffs[pg] || {})[s])} ${esc(s)}${(r.signoffs[pg] || {})[s] ? ` <span class="muted small">${esc(fmtShort(r.signoffs[pg][s]))}</span>` : ''}</label>`).join('')}</div>`).join('') || '<p class="muted small">Add programs in setup.</p>'}
    <h3>Class audits</h3>${audits.length ? `<div class="list">${audits.map(a => `<div class="item"><span class="grow"><span class="t">${esc(fmtD(a.on_day))}${a.class_label ? ' · ' + esc(a.class_label) : ''}</span>${a.notes ? `<span class="s">${esc(a.notes)}</span>` : ''}</span>${pill(a.pct + '%', a.pct >= 85 ? 'ok' : 'err')}</div>`).join('')}</div>` : '<p class="muted small">No audits yet.</p>'}
    <div class="row">${lead ? `<button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="audit-new" data-school="${sid}" data-person="${pid}">Audit a class</button>` : ''}<button class="btn" type="button" data-act="close">Close</button></div></form>`, true);
}
async function saveStaff(f, d) {
  const sid = f.dataset.id, pid = f.dataset.person, r = staffRec(sid, pid), c = cfgOf(sid), d0 = today();
  const onboarding = {}, signoffs = {};
  c.onboarding.forEach(o => { if (d['ob|' + o]) onboarding[o] = r.onboarding[o] || d0; });
  programsOf(sid).forEach(pg => c.signoff_steps.forEach(s => { if (d['so|' + pg + '|' + s]) (signoffs[pg] = signoffs[pg] || {})[s] = (r.signoffs[pg] || {})[s] || d0; }));
  await DB.upsert('ih_staff', { school_id: sid, person_id: pid, level: d.level || null, wwcc_number: d.wwcc_number || null, wwcc_expiry: d.wwcc_expiry || null, first_aid_expiry: d.first_aid_expiry || null, onboarding, signoffs }, 'school_id,person_id');
  close(); await refresh(); toast('Saved');
}
function auditForm(sid, pid) {
  const c = cfgOf(sid);
  modal('Class audit: ' + S._p[pid].name, `<form data-form="audit" data-id="${sid}" data-person="${pid}" class="stack"><div class="two"><label>Class<input name="class_label"></label><label>Date<input type="date" name="on_day" value="${today()}"></label></div>
    ${c.audit_items.map((a, i) => `<label>${esc(a)}<select name="a${i}">${opts({ 0: 'Not yet', 1: 'Partly', 2: 'Yes' }, '2')}</select></label>`).join('')}
    <label>Notes for them<textarea name="notes" rows="3"></textarea></label><p class="muted small">85% or more passes the full-class step of the sign-off.</p>
    <div class="row"><button class="btn pri" type="submit">Save the audit</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
}

// ---------- Instructor Hub: safety ----------
const INCST = { open: ['Open', 'warn'], reviewed: ['Reviewed', ''], closed: ['Closed', 'ok'], void: ['Void', 'gone'] };
function safetyTab(sid) {
  const c = cfgOf(sid), lead = leads(sid), inc = (S.ih_incidents || []).filter(i => i.school_id === sid).sort((a, b) => b.at.localeCompare(a.at));
  const soon = lead ? teamOf(sid).map(x => ({ x, r: staffRec(sid, x.p.id) })).filter(({ x, r }) => ['owner', 'admin', 'instructor'].includes(x.role) && [r.wwcc_expiry, r.first_aid_expiry].some(d => !d || daysBetween(today(), d) <= 60)) : [];
  return `<div class="card stack"><div class="row between"><h2>When something happens</h2><button class="btn pri" data-act="inc-new" data-school="${sid}">Report an incident</button></div>
      <div class="kpis">${[[c.emergency, 'Emergency'], [c.child_line, 'Child protection line'], [c.regulator, 'Work safety regulator']].filter(([v]) => v).map(([v, t]) => `<a class="kpi tap" href="tel:${esc(String(v).replace(/[^\d+]/g, ''))}"><b>${esc(v)}</b><span>${t}</span></a>`).join('')}</div>
      <ol class="small">${lines(c.protocol).map(l => `<li>${esc(l)}</li>`).join('')}</ol>${lead && !c.child_line ? '<p class="muted small">Add your state’s child protection line in Settings.</p>' : ''}</div>
    ${soon.length ? `<div class="card stack gap-top"><h2>Checks to renew</h2><div class="list">${soon.map(({ x, r }) => `<div class="item"><span class="grow t">${esc(x.p.name)}</span><span class="small">Children check ${expiry(r.wwcc_expiry)} First aid ${expiry(r.first_aid_expiry)}</span></div>`).join('')}</div></div>` : ''}
    <div class="card stack gap-top"><h2>${lead ? 'Incidents' : 'Incidents you reported'}</h2>${inc.length ? `<div class="list">${inc.map(i => `<button class="item tap" data-act="inc-open" data-id="${i.id}"><span class="grow"><span class="t">${esc(i.kind)}: ${esc(i.person_name)}</span><span class="s">${esc(fmtWhen(i.at))} · ${esc({ minor: 'Minor', moderate: 'Moderate', serious: 'Serious' }[i.severity])}${i.child_safety ? ' · child safety' : ''}${i.notifiable ? ' · notifiable' : ''}</span></span>${pill(...INCST[i.status])}</button>`).join('')}</div>` : '<div class="empty">No incidents.</div>'}
      <p class="muted small">Incident reports are never deleted. Only your team sees them.</p></div>`;
}
function incForm(sid, id) {
  const c = cfgOf(sid), i = id ? S.ih_incidents.find(x => x.id === id) : { at: new Date().toISOString(), severity: 'minor', person_type: 'student', parent_told: {} }, pt = i.parent_told || {};
  const yes = (n, v, t) => `<label class="check"><input type="checkbox" name="${n}"${v ? ' checked' : ''}> ${t}</label>`;
  modal(id ? 'Incident' : 'Report an incident', `<form data-form="inc" data-id="${id || ''}" data-school="${sid}" class="stack">
    <div class="three"><label>Type<select name="kind">${c.incident_kinds.map(k => `<option${k === i.kind ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></label><label>How serious<select name="severity">${opts({ minor: 'Minor', moderate: 'Moderate', serious: 'Serious' }, i.severity)}</select></label><label>When<input type="datetime-local" name="at" required value="${esc(localInput(i.at))}"></label></div>
    <label>Where or which class<input name="place" value="${esc(i.place || '')}"></label>
    <div class="three"><label>Who<input name="person_name" required value="${esc(i.person_name || '')}"></label><label>They are a<select name="person_type">${opts({ student: 'Student', parent: 'Parent or carer', staff: 'Staff member', visitor: 'Visitor' }, i.person_type)}</select></label><label>Age<input type="number" min="0" max="120" name="person_age" value="${esc(i.person_age ?? '')}"></label></div>
    <label>What happened<textarea name="what" rows="3" required>${esc(i.what || '')}</textarea></label>
    <div class="two"><label>Injury<input name="injury" value="${esc(i.injury || '')}"></label><label>Part of the body<input name="body_part" value="${esc(i.body_part || '')}"></label></div>
    <div class="two"><label>First aid given<input name="first_aid" value="${esc(i.first_aid || '')}"></label><label>By<input name="first_aid_by" value="${esc(i.first_aid_by || '')}"></label></div>
    <div class="row">${yes('ambulance', i.ambulance, 'Ambulance called')}${yes('hospital', i.hospital, 'Went to hospital')}</div>
    <label>Witnesses<input name="witnesses" value="${esc(i.witnesses || '')}"></label>
    <h3>Parent or carer told</h3><div class="three"><label>How<select name="pt_how">${opts({ '': 'Not yet', person: 'In person', phone: 'Phone', sms: 'Text', email: 'Email' }, pt.how || '')}</select></label><label>When<input type="datetime-local" name="pt_when" value="${esc(pt.when || '')}"></label><label>By<input name="pt_by" value="${esc(pt.by || '')}"></label></div>
    <label>What they said<input name="pt_said" value="${esc(pt.said || '')}"></label>
    ${yes('child_safety', i.child_safety, '<b>A child may be at risk of harm</b> (tell the owner now)')}${yes('notifiable', i.notifiable, 'Must be reported to the regulator')}
    <label>Regulator reference<input name="regulator_ref" value="${esc(i.regulator_ref || '')}"></label><label>What we did about it<textarea name="actions" rows="2">${esc(i.actions || '')}</textarea></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}
function incOpen(id) {
  const i = S.ih_incidents.find(x => x.id === id), sid = i.school_id, lead = leads(sid), pt = i.parent_told || {}, by = x => (S._p[x] || {}).name;
  const canEdit = lead ? i.status !== 'void' : i.status === 'open';
  modal(`${i.kind}: ${i.person_name}`, `<div class="stack"><dl class="facts">${[['Status', INCST[i.status][0]], ['When', fmtWhen(i.at)], ['Where', i.place], ['How serious', { minor: 'Minor', moderate: 'Moderate', serious: 'Serious' }[i.severity]], ['Who', `${i.person_name} (${{ student: 'Student', parent: 'Parent or carer', staff: 'Staff member', visitor: 'Visitor' }[i.person_type]}${i.person_age != null ? ', ' + i.person_age : ''})`],
    ['What happened', i.what], ['Injury', [i.injury, i.body_part].filter(Boolean).join(', ')], ['First aid', [i.first_aid, i.first_aid_by && 'by ' + i.first_aid_by].filter(Boolean).join(' ')], ['Ambulance', i.ambulance ? 'Yes' : ''], ['Hospital', i.hospital ? 'Yes' : ''], ['Witnesses', i.witnesses],
    ['Parent told', pt.how ? [pt.how, pt.when && fmtWhen(pt.when), pt.by && 'by ' + pt.by, pt.said && '“' + pt.said + '”'].filter(Boolean).join(', ') : 'Not yet'], ['Child safety', i.child_safety ? 'Yes' : ''], ['Notifiable', i.notifiable ? 'Yes' + (i.regulator_ref ? ', ref ' + i.regulator_ref : '') : ''],
    ['Actions', i.actions], ['Reported by', `${by(i.created_by) || ''} ${fmtWhen(i.created_at)}`], ['Reviewed', i.reviewed_by ? `${by(i.reviewed_by)}, ${fmtWhen(i.reviewed_at)}` : ''], ['Void because', i.void_reason]].filter(([, v]) => v).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
    <div class="row">${canEdit ? `<button class="btn" data-act="inc-edit" data-id="${id}">Add to it</button>` : ''}${lead && i.status === 'open' ? `<button class="btn pri" data-act="inc-status" data-id="${id}" data-v="reviewed">Mark reviewed</button>` : ''}
      ${lead && ['open', 'reviewed'].includes(i.status) ? `<button class="btn" data-act="inc-status" data-id="${id}" data-v="closed">Close</button><button class="btn" data-act="inc-void" data-id="${id}">Void</button>` : ''}</div></div>`, true);
}

// ---------- wiring ----------
const setStudents = (ids, patch) => Promise.all(ids.map(id => DB.update('os_students', { id }, patch)));
const decided = () => ({ decided_by: S.me.id, decided_at: new Date().toISOString() });
Object.assign(HUB_ACT, {
  'link-send': el => { const t = ($('#linkText') || {}).value || '', L = S.linkTo;
    if (el.dataset.v === 'copy') return navigator.clipboard.writeText(t).then(() => toast('Copied'), () => toast('Couldn’t copy'));
    location.href = el.dataset.v === 'sms' ? `sms:${encodeURIComponent(L.mobile.replace(/\s/g, ''))}?&body=${encodeURIComponent(t)}` : `mailto:${encodeURIComponent(L.email)}?subject=${encodeURIComponent(L.subject)}&body=${encodeURIComponent(t)}`; },
  'enq-new': el => deskOpen('book', el.dataset.school),
  'fam-new': el => famForm(el.dataset.school, null),
  'fam-edit': el => famForm(el.dataset.school, el.dataset.id),
  'fam-archive': el => busy(el, async () => { if (!confirm('Archive this family? Their records stay; they no longer show in lists.')) return; await DB.update('fd_families', { id: el.dataset.id }, { archived: true }); close(); await refresh(); go('ahub'); }),
  'fam-note': el => { const f = famOf(el.dataset.fam); modal('Add a note', `<form data-form="famnote" data-id="${f.id}" class="stack"><label>Note<textarea name="note" rows="3" required></textarea></label><label>Call again on<input type="date" name="next_on"></label><div class="row"><button class="btn pri" type="submit">Save</button></div></form>`); },
  'tr-mark': el => busy(el, async () => { const t = S.fd_trials.find(x => x.id === el.dataset.id); await DB.update('fd_trials', { id: t.id }, { status: el.dataset.v, next_on: today() }); await DB.update('os_students', { id: t.student_id }, { status: el.dataset.v === 'attended' ? 'came' : 'lead' }); await refresh(); }),
  'tr-rebook': el => { const t = S.fd_trials.find(x => x.id === el.dataset.id); deskOpen('book', t.school_id, t.family_id, { from: t.id, kids: [t.student_id] }); },
  'tr-book': el => deskOpen('book', famOf(el.dataset.fam).school_id, el.dataset.fam),
  'tr-remove': el => removeForm(el.dataset.id),
  'tr-follow': el => { S.chk = 'f:' + el.dataset.id; draw(); },
  'set-date': el => { const i = el.form.elements[el.dataset.name]; if (i) { i.value = el.dataset.v; delete i.dataset.auto; } deskLive(el.form); },
  'fenrol-new': el => deskOpen('enrol', el.dataset.school, el.dataset.fam),
  'enrol-send': el => { const e = S.fd_enrolments.find(x => x.id === el.dataset.id); sendLink(e.school_id, 'enrol', e.token, famOf(e.family_id), ((e.plan || {}).students || []).map(s => s.id)); },
  'enrol-view': el => enrolView(el.dataset.id),
  'enrol-paid': el => busy(el, () => enrolPaid(el.dataset.id)),
  'mh-open': el => busy(el, async () => { const sid = el.dataset.school, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {};
    const was = cur.mh_open !== false; // open unless the school closed it
    if (was && !confirm('Close the app? Families who are signed in can’t open it until you open it again.')) return;
    await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, mh_open: !was } }, 'school_id'); await refresh(); toast(was ? 'App closed' : 'App open to families'); }),
  'mh-req': el => busy(el, async () => { await DB.update('mh_requests', { id: el.dataset.id }, { status: el.dataset.v }); await refresh(); }),
  'mh-code': el => busy(el, () => mhCode(el.dataset.school, el.dataset.fam)),
  'mh-signout': el => busy(el, async () => { if (!confirm('Sign this phone out of the app? They’ll need a new code to get back in.')) return; await DB.update('mh_devices', { id: el.dataset.id }, { ended_at: new Date().toISOString() }); await refresh(); toast('Signed out'); }),
  'join-set': el => busy(el, () => joinSet(el.dataset.school, el.dataset.v)),
  'recb-preview': el => recPreview(el.dataset.school, el.closest('form')),
  'fq-add': el => { const l = el.closest('form').querySelector('.fq-list'); if (l.children.length >= MHForms.MAXQ) return toast(`Up to ${MHForms.MAXQ} questions.`); l.insertAdjacentHTML('beforeend', fqRow({ id: qid(), type: 'text', who: 'fam' })); l.lastElementChild.querySelector('.fq-label').focus(); },
  'fq-del': el => el.closest('.fq-row').remove(),
  'se-sec': el => { S.setSec = el.dataset.v; draw(); scrollTo(0, 0); },
  'se-add': el => { const box = el.parentElement.querySelector(`.se-rows[data-key="${el.dataset.key}"]`), tpl = el.parentElement.querySelector(`template[data-for="${el.dataset.key}"]`);
    box.insertAdjacentHTML('beforeend', tpl.innerHTML); const i = box.lastElementChild.querySelector('input:not([type=time]),textarea,select'); if (i) i.focus(); },
  'se-del': el => el.closest('.se-row').remove(),
  'se-word': el => { const t = seMsg && seMsg.isConnected ? seMsg : el.form.querySelector('[data-msg]'), a = t.selectionStart ?? t.value.length;
    t.value = t.value.slice(0, a) + el.dataset.w + t.value.slice(t.selectionEnd ?? a); t.focus(); t.selectionStart = t.selectionEnd = a + el.dataset.w.length; deskLive(t.form); },
  'fq-move': el => { const r = el.closest('.fq-row'), o = el.dataset.v === '-1' ? r.previousElementSibling : r.nextElementSibling; if (o) (el.dataset.v === '-1' ? o.before(r) : o.after(r)); },
  'enrol-cancel': el => busy(el, async () => { if (!confirm('Cancel this link? The family won’t be able to use it.')) return; await DB.update('fd_enrolments', { id: el.dataset.id }, { status: 'cancelled' }); close(); await refresh(); }),
  'hold-new': el => deskOpen('hold', famOf(el.dataset.fam).school_id, el.dataset.fam),
  'hold-weeks': el => { const f = el.form; if (!f.elements.start_on.value) f.elements.start_on.value = today(); f.elements.back_on.value = addDays(f.elements.start_on.value, 7 * Number(el.dataset.n)); deskLive(f); },
  'hold-open': el => holdOpen(el.dataset.id),
  'hold-approve': el => busy(el, async () => { await DB.update('fd_holds', { id: el.dataset.id }, { status: 'approved', ...decided() }); await refresh(); const h = S.fd_holds.find(x => x.id === el.dataset.id); sendLink(h.school_id, 'hold', h.token, famOf(h.family_id), h.student_ids); }),
  'hold-decline': el => busy(el, async () => { if (!confirm('Decline this hold?')) return; await DB.update('fd_holds', { id: el.dataset.id }, { status: 'declined', ...decided() }); close(); await refresh(); }),
  'hold-send': el => { const h = S.fd_holds.find(x => x.id === el.dataset.id); sendLink(h.school_id, 'hold', h.token, famOf(h.family_id), h.student_ids); },
  'hold-paused': el => busy(el, async () => { const h = S.fd_holds.find(x => x.id === el.dataset.id), now = h.start_on <= today();
    await DB.update('fd_holds', { id: h.id }, { status: now ? 'on_hold' : 'paused' }); if (now) await setStudents(h.student_ids, { status: 'hold', reason: 'Hold until ' + fmtD(h.back_on) }); close(); await refresh(); toast(now ? 'On hold' : 'Billing paused: the hold starts ' + fmtShort(h.start_on)); }),
  'hold-start': el => busy(el, async () => { const h = S.fd_holds.find(x => x.id === el.dataset.id); await DB.update('fd_holds', { id: h.id }, { status: 'on_hold' }); await setStudents(h.student_ids, { status: 'hold', reason: 'Hold until ' + fmtD(h.back_on) }); close(); await refresh(); }),
  'hold-back': el => busy(el, async () => { const h = S.fd_holds.find(x => x.id === el.dataset.id); if (!confirm('Are they back, with billing started again?')) return; await DB.update('fd_holds', { id: h.id }, { status: 'resumed' }); await setStudents(h.student_ids, { status: 'active', reason: null }); close(); await refresh(); toast('Welcome back'); }),
  'cancel-new': el => deskOpen('cancel', famOf(el.dataset.fam).school_id, el.dataset.fam),
  'cancel-open': el => cancelOpen(el.dataset.id),
  'cancel-send': el => { const c = S.fd_cancels.find(x => x.id === el.dataset.id); sendLink(c.school_id, 'cancel', c.token, famOf(c.family_id), c.student_ids); },
  'cancel-approve': el => busy(el, async () => { await DB.update('fd_cancels', { id: el.dataset.id }, { status: 'approved_early', ...decided() }); close(); await refresh(); }),
  'cancel-notice': el => busy(el, async () => { await DB.update('fd_cancels', { id: el.dataset.id }, { status: 'notice', early_stop: false, ...decided() }); close(); await refresh(); }),
  'cancel-withdraw': el => busy(el, async () => { await DB.update('fd_cancels', { id: el.dataset.id }, { status: 'withdrawn' }); close(); await refresh(); toast('Saved: they’re staying'); }),
  'cancel-dup': el => busy(el, async () => { await DB.update('fd_cancels', { id: el.dataset.id }, { status: 'duplicate' }); close(); await refresh(); }),
  'cancel-stopped': el => busy(el, async () => { const c = S.fd_cancels.find(x => x.id === el.dataset.id); if (!confirm('Have you stopped their billing? They’ll show as cancelled.')) return;
    await DB.update('fd_cancels', { id: c.id }, { status: 'stopped' }); await setStudents(c.student_ids, { status: 'ended', reason: c.reason }); close(); await refresh(); toast('Cancelled'); }),
  'cur-prog': el => { S.curProg = el.dataset.v; draw(); },
  'cur-start': el => busy(el, async () => {
    const sid = el.dataset.school, prog = ((setupOf(sid) || {}).programs || []).find(p => p.name === el.dataset.prog), c = cfgOf(sid);
    for (const [i, b] of (prog.belts || []).entries()) { if ((S.ih_curriculum || []).some(r => r.school_id === sid && r.program === prog.name && r.belt === b)) continue;
      await DB.insert('ih_curriculum', { school_id: sid, program: prog.name, belt: b, ord: i, next_belt: prog.belts[i + 1] || null, min_classes: null, sections: c.curriculum_sections.map(n => ({ name: n, moves: [] })), published: false }); }
    await refresh(); toast('Drafts added: fill in the moves, then publish');
  }),
  'cur-edit': el => curForm(el.dataset.id),
  'staff-open': el => staffForm(el.dataset.school, el.dataset.person),
  'audit-new': el => auditForm(el.dataset.school, el.dataset.person),
  'inc-new': el => incForm(el.dataset.school, null),
  'inc-open': el => incOpen(el.dataset.id),
  'inc-edit': el => { const i = S.ih_incidents.find(x => x.id === el.dataset.id); incForm(i.school_id, i.id); },
  'inc-status': el => busy(el, async () => { await DB.update('ih_incidents', { id: el.dataset.id }, { status: el.dataset.v, ...(el.dataset.v === 'reviewed' ? { reviewed_by: S.me.id, reviewed_at: new Date().toISOString() } : {}) }); close(); await refresh(); }),
  'inc-void': el => busy(el, async () => { const why = prompt('Why is this report void? (It stays on record.)'); if (!why || !why.trim()) return; await DB.update('ih_incidents', { id: el.dataset.id }, { status: 'void', void_reason: why.trim() }); close(); await refresh(); })
});
Object.assign(HUB_CHANGE, {
  'gr-slot': el => busy(el, async () => { await DB.update('gr_entries', { id: el.dataset.id }, { slot: el.value || null }); await refresh(); grEntry(el.dataset.id); toast('Time slot saved'); })
});
Object.assign(HUB_ACT, {
  'hub-tab': el => { S.desk = null; S.chk = null; S[el.dataset.tk] = el.dataset.v; draw(); },
  'desk-new': el => deskOpen(el.dataset.k, el.dataset.school, el.dataset.fam || null),
  'desk-close': () => { pageForms().forEach(f => { f._dirty = false; }); S.desk = null; draw(); },
  'desk-fam': el => { S.desk.fid = el.dataset.id || null; S.desk.q = ''; S.desk.kids = null; draw(); },
  'desk-go': el => { S.desk = null; S.ahubTab = el.dataset.v; if (el.dataset.v === 'trials') S.trF = el.dataset.f; else S.hcF = el.dataset.f; draw(); },
  'tr-mode': el => { S.trMode = el.dataset.v; draw(); },
  'tr-filter': el => { S.trF = el.dataset.v; S.chk = null; draw(); },
  'hc-filter': el => { S.hcF = el.dataset.v; draw(); },
  'tr-chk': el => { S.chk = el.dataset.id || null; draw(); },
  'fp-go': el => { const f = el.closest('form'); f.dataset.ok = '1'; f.querySelector('.hf-foot').hidden = false; el.closest('.fp-box').remove(); f.requestSubmit(); },
  'fp-back': el => { const f = el.closest('form'); el.closest('.fp-box').remove(); f.querySelector('.hf-foot').hidden = false; }
});
Object.assign(HUB_FORMS, {
  mhcfg: saveMhCfg,
  recb: saveRecB, formb: saveFormB, setsec: saveSetSec,
  joincfg: async f => { const v = f.elements.join_intro.value.trim(); if (/[\u2600-\u27BF\uFE0F]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/.test(v)) throw new Error('Take the emoji out.');
    const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}; await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, join_intro: v } }, 'school_id'); await refresh(); toast('Saved'); },
  enquiry: saveEnquiry, trcheck: saveCheck, trcall: saveFollow, follow: saveFollow, fenrol: saveEnrol, fam: saveFam, hold: saveHold, cancel: saveCancel, deskcfg: saveCfg, staffrec: saveStaff,
  famnote: async (f, d) => { const fam = famOf(f.dataset.id); await DB.insert('fd_contacts', { school_id: fam.school_id, family_id: fam.id, outcome: 'note', note: d.note, next_on: d.next_on || null }); close(); await refresh(); toast('Saved'); },
  'tr-remove': async (f, d) => { if (d.reason === 'other' && !d.note) throw new Error('Add a note for Other.'); const t = S.fd_trials.find(x => x.id === f.dataset.id);
    await DB.update('fd_trials', { id: t.id }, { status: 'removed', remove_reason: d.reason, remove_note: d.note || null }); await DB.update('os_students', { id: t.student_id }, { status: 'lost', reason: 'Trial removed: ' + d.reason.replace('_', ' ') }); close(); await refresh(); toast('Removed'); },
  terms: async (f, d) => { const t = latestTerms(f.dataset.id); if (t && t.body === d.body) return toast('No change'); await DB.insert('fd_terms', { school_id: f.dataset.id, version: t ? t.version + 1 : 1, body: d.body }); await refresh(); toast('Terms saved as a new version'); },
  cur: async (f, d) => { await DB.update('ih_curriculum', { id: f.dataset.id }, { min_classes: d.min_classes === '' ? null : Number(d.min_classes), next_belt: d.next_belt || null, sections: curParse(d.sections), published: !!d.published }); close(); await refresh(); toast('Saved'); },
  audit: async (f, d) => { const c = cfgOf(f.dataset.id), sc = {}; let n = 0; c.audit_items.forEach((a, i) => { sc[a] = Number(d['a' + i]); n += sc[a]; });
    const pct = c.audit_items.length ? Math.round(n / (2 * c.audit_items.length) * 100) : 0;
    await DB.insert('ih_audits', { school_id: f.dataset.id, person_id: f.dataset.person, class_label: d.class_label || null, on_day: d.on_day || today(), scores: sc, pct, notes: d.notes || null }); await refresh(); staffForm(f.dataset.id, f.dataset.person); toast(`Audit saved: ${pct}%`); },
  inc: async (f, d) => {
    const row = { kind: d.kind, severity: d.severity, at: new Date(d.at).toISOString(), place: d.place || null, person_name: d.person_name, person_type: d.person_type, person_age: d.person_age === '' ? null : Number(d.person_age), what: d.what,
      injury: d.injury || null, body_part: d.body_part || null, first_aid: d.first_aid || null, first_aid_by: d.first_aid_by || null, ambulance: !!d.ambulance, hospital: !!d.hospital, witnesses: d.witnesses || null,
      parent_told: d.pt_how ? { how: d.pt_how, when: d.pt_when || '', by: d.pt_by || '', said: d.pt_said || '' } : {}, child_safety: !!d.child_safety, notifiable: !!d.notifiable, regulator_ref: d.regulator_ref || null, actions: d.actions || null };
    if (f.dataset.id) await DB.update('ih_incidents', { id: f.dataset.id }, row); else await DB.insert('ih_incidents', { school_id: f.dataset.school, status: 'open', ...row });
    close(); await refresh(); toast(row.child_safety ? 'Saved. Tell the owner about the child safety concern now.' : 'Saved');
  }
});

// ---------- Birthday Party System (birthday_party) ----------
// Families book on the school's own page (/<slug>/party), which adds a request. Staff confirm it, put the team on it,
// tick off the run sheet and mark the deposit and balance paid. Nothing is sent from MAM Hub: staff send the
// confirmation from their own phone or email. No card details: families pay on the school's own payment page.
const PARTY_DEFAULTS = {
  on: false, lead_days: 7, weeks_ahead: 12, deposit_link: '', blackouts: [],
  packages: [
    { name: 'Party Starter', minutes: 60, kids: 12, price: 249, deposit: 100, about: 'An hour of martial arts games and drills led by our instructors, then time in the party area for food and cake.' },
    { name: 'Black Belt Party', minutes: 90, kids: 20, price: 349, deposit: 100, about: 'Ninety minutes with two instructors: games, board breaking for the birthday child, a certificate, and time in the party area.' }],
  slots: [{ day: 'Sat', time: '11:00' }, { day: 'Sat', time: '13:30' }, { day: 'Sun', time: '10:00' }, { day: 'Sun', time: '12:30' }],
  rules: 'Your booking is held once the deposit is paid. The balance is due on the day.\nPlease tell us the final number of children and any allergies three days before.\nAn adult stays with the group for the whole party.\nYou bring the food and cake; we look after the activities and clean up the mats.\nIf you need to move the date, let us know at least seven days before and we will move your deposit.',
  checklist: ['Numbers and allergies confirmed 3 days before', 'Instructors rostered', 'Mats and party area clean', 'Guest list printed', 'Games and pads ready', 'Free trial offer for every guest', 'Thank-you message sent with the trial offer'],
  msg_confirm: 'Hi {parent}, {child}’s party at {school} is booked for {date} at {time} ({package}). Your booking details are here: {link}',
  msg_thanks: 'Hi {parent}, thank you for having {child}’s party with us at {school}. If any of the guests would like to try a class, we would love to have them. Just reply to this message.'
};
const PARTY_LISTS = ['packages', 'slots', 'blackouts', 'checklist'];
const partyCfg = sid => { const p = cfgOf(sid).party || {}, out = { ...PARTY_DEFAULTS };
  Object.entries(p).forEach(([k, v]) => { if (v !== '' && v != null && !(PARTY_LISTS.includes(k) && Array.isArray(v) && !v.length && k !== 'blackouts')) out[k] = v; }); return out; };
const partySchools = () => (isMam() ? [] : schoolsOf(S.me.id).filter(x => x.s.status !== 'ended' && hasSys(x.s.id, 'birthday_party') && can(x.s.id, 'birthday_party')).map(x => x.s));
const partyLink = (sid, token) => `${siteRoot()}${slugOf(sid) ? slugOf(sid) + '/party' + (token ? '/' + token : '') : 'party.html?s=' + sid + (token ? '&t=' + token : '')}${DB.demo ? (slugOf(sid) ? '?' : '&') + 'demo=1' : ''}`;
const partiesOf = sid => (S.bp_bookings || []).filter(b => b.school_id === sid && !b.archived);
const PARTYST = { requested: ['New request', 'warn'], confirmed: ['Booked', 'ok'], done: ['Done', ''], cancelled: ['Cancelled', 'err'] };
const partyMoney = b => { const p = b.package || {}; return b.paid_at ? 'Paid in full' : b.deposit_paid_at ? `Deposit paid${p.price ? ', ' + dollars(Math.max(0, (p.price || 0) - (p.deposit || 0))) + ' to pay' : ''}` : p.deposit ? `Deposit of ${dollars(p.deposit)} to pay` : 'Not paid'; };
// The times families can still pick: each weekly time from lead_days ahead to weeks_ahead out, less blackouts and taken times.
function partyFree(sid, from = today()) {
  const c = partyCfg(sid), taken = new Set(partiesOf(sid).filter(b => b.status !== 'cancelled').map(b => b.party_on + ' ' + b.start_time)), out = [];
  for (let i = Number(c.lead_days) || 0; i <= (Number(c.weeks_ahead) || 12) * 7; i++) {
    const d = addDays(from, i), day = DAYS[parse(d).getDay()];
    if ((c.blackouts || []).includes(d)) continue;
    c.slots.filter(s => s.day === day).forEach(s => { if (!taken.has(d + ' ' + s.time)) out.push({ date: d, time: s.time }); });
  }
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
const hm = t => { const [h, m] = String(t || '').split(':').map(Number); return isNaN(h) ? t : `${h % 12 || 12}${m ? ':' + p2(m) : ''}${h < 12 ? 'am' : 'pm'}`; };

function vParty(arg, tab) {
  const list = partySchools();
  if (!list.length) return head('Birthday parties') + '<div class="card"><p>Your school doesn’t have the Birthday Party System yet. Ask MAM to switch it on.</p></div>';
  const s = pickSchool(list, arg), sid = s.id, lead = leads(sid);
  if (tab) { S.partyTab = tab; history.replaceState(null, '', '#party/' + sid); }
  const tabs = [['list', 'Parties'], ['page', 'Booking page'], ...(lead ? [['settings', 'Settings']] : [])];
  if (!tabs.some(([k]) => k === S.partyTab)) S.partyTab = 'list';
  const all = partiesOf(sid), asks = all.filter(b => b.status === 'requested').length, c = partyCfg(sid);
  const body = { list: () => partyList(sid), page: () => partyPage(sid), settings: () => partySettings(sid) }[S.partyTab]();
  return head('Birthday parties', `${esc(brandOf(sid))} · ${c.on ? 'Taking bookings' : 'Booking page closed'}${asks ? ` · <b>${asks} new request${asks === 1 ? '' : 's'}</b>` : ''}`,
    `${schoolSwitch(list, sid, 'party')}<button class="btn pri" data-act="party-new" data-school="${sid}">Add a booking</button>`, ['hub/' + sid, 'My Hub'])
    + `<nav class="ih-tabs" role="tablist" aria-label="Birthday parties">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${S.partyTab === k}" data-act="hub-tab" data-tk="partyTab" data-v="${k}">${t}</button>`).join('')}</nav><div>${body}</div>`;
}
function partyRow(b) {
  const [st, k] = PARTYST[b.status], p = b.package || {}, staff = (b.staff_ids || []).map(id => (S._p[id] || {}).name).filter(Boolean);
  const ticks = Object.values(b.checklist || {}).filter(Boolean).length, items = partyCfg(b.school_id).checklist.length;
  return `<div class="trial"><div class="t">${esc(fmtShort(b.party_on))}<br><span class="muted small">${esc(hm(b.start_time))}</span></div>
    <div class="w"><b><a href="#" data-act="party-open" data-id="${b.id}">${esc(b.child_name)}${b.child_age ? ` turns ${b.child_age}` : ''}</a></b>
      <span>${esc([p.name, b.kids && b.kids + ' kids', b.parent_name].filter(Boolean).join(' · '))}</span>
      <span>${esc(partyMoney(b))}${b.status === 'confirmed' ? ` · ${staff.length ? 'Staff: ' + esc(staff.join(', ')) : 'No staff yet'} · Run sheet ${ticks} of ${items}` : ''}</span></div>
    <div class="tright"><span class="st ${k}">${esc(st)}</span><button type="button" class="chip" data-act="party-open" data-id="${b.id}">Open</button></div></div>`;
}
function partyList(sid) {
  const all = partiesOf(sid), d = today(), by = (a, b) => (a.party_on + a.start_time).localeCompare(b.party_on + b.start_time);
  const asks = all.filter(b => b.status === 'requested').sort(by), next = all.filter(b => b.status === 'confirmed' && b.party_on >= d).sort(by);
  const late = all.filter(b => b.status === 'confirmed' && b.party_on < d).sort(by), past = all.filter(b => ['done', 'cancelled'].includes(b.status)).sort(by).reverse().slice(0, 20);
  const month = next.filter(b => b.party_on <= addDays(d, 30)), money = next.reduce((n, b) => n + (Number((b.package || {}).price) || 0), 0);
  const sec = (t, rows, empty, help = '') => `<section class="card"><h2>${t}</h2>${help ? `<p class="muted small">${help}</p>` : ''}${rows.length ? `<div class="trials">${rows.map(partyRow).join('')}</div>` : `<p class="muted small">${empty}</p>`}</section>`;
  return `<div class="kpis">${[[asks.length, 'New requests'], [month.length, 'Next 30 days'], [next.length, 'Booked ahead'], [dollars(money) || '$0', 'Booked ahead, value']].map(([n, l]) => `<div class="kpi"><b>${n}</b><span>${l}</span></div>`).join('')}</div>`
    + (asks.length ? sec('New requests', asks, '', 'Call or text the family, take the deposit on your payment page, then confirm. A request holds the time so nobody else can book it.') : '')
    + (late.length ? sec('Finished? Mark these done', late, '') : '')
    + sec('Coming up', next, 'No parties booked yet. Share your booking page, or add one you took over the phone.')
    + (past.length ? `<details class="card"><summary><b>Past and cancelled</b></summary><div class="trials">${past.map(partyRow).join('')}</div></details>` : '');
}
function partyPage(sid) {
  const c = partyCfg(sid), lead = leads(sid), link = partyLink(sid), free = partyFree(sid).length;
  const warn = [!slugOf(sid) && 'Your school needs its own web address first (Admin Hub > Settings > Address and contact).', !c.deposit_link && 'Add your payment page for deposits in Settings so families can pay straight after booking.',
    !c.slots.length && 'Add the times you run parties in Settings.'].filter(Boolean);
  return `<section class="card stack"><div class="row between"><h2>${c.on ? 'Your booking page is open' : 'Your booking page is closed'}</h2><span class="fr-tag ${c.on ? 'ok' : ''}">${c.on ? 'Open' : 'Closed'}</span></div>
    <p class="muted small">Families pick a package and a free time, tell you about the birthday child and agree to your party rules. It comes in here as a request. Then they go to your payment page for the deposit. Nothing about their card is taken here.</p>
    ${slugOf(sid) ? `<label>Link for your website, socials or a text<input readonly value="${esc(link)}" data-pick></label>
      <div class="row"><button type="button" class="btn pri" data-act="copy" data-text="${esc(link)}">Copy the link</button><a class="btn" href="${esc(link)}" target="_blank" rel="noopener">See what families see</a></div>` : ''}
    <p class="muted small">${free} free time${free === 1 ? '' : 's'} in the next ${c.weeks_ahead} weeks.</p>
    ${lead ? `<div class="row"><button type="button" class="btn${c.on ? '' : ' pri'}" data-act="party-onoff" data-school="${sid}">${c.on ? 'Close the booking page' : 'Open the booking page'}</button></div>` : '<p class="muted small">The owner or an admin opens and closes it.</p>'}
    ${warn.length ? `<div class="hf-warn">${warn.map(esc).join('<br>')}</div>` : ''}</section>`;
}
function partySettings(sid) {
  const c = partyCfg(sid), has = !!(cfgOf(sid).party || {}).packages;
  const box = (k, l) => `<label>${l}<textarea name="${k}" rows="3">${esc(c[k])}</textarea></label>`;
  return `<form class="card stack" data-form="party-cfg" data-id="${sid}">
    ${has ? '' : '<div class="nudge">These are MAM’s starter packages and times. Change anything, then save to make them yours.</div>'}
    <h2>Packages</h2><p class="muted small">What families choose from. Prices include GST.</p>
    ${seRows('packages', [['name', 'Name', 'text', 'e.g. Party Starter', 'm'], ['minutes', 'Minutes', 'number', '60', 's'], ['kids', 'Up to (kids)', 'number', '12', 's'], ['price', 'Price ($)', 'number', '249', 's'], ['deposit', 'Deposit ($)', 'number', '100', 's'], ['about', 'What’s included', 'long', '', 'w']], c.packages, 'Add a package')}
    <h2>Party times</h2><p class="muted small">The times you run parties each week. A time is taken once someone books it.</p>
    ${seRows('slots', [['day', 'Day', 'day', '', 's'], ['time', 'Start', 'time', '', 's']], c.slots, 'Add a time')}
    <div class="two"><label>Book at least (days ahead)<input name="lead_days" type="number" min="0" max="60" value="${esc(c.lead_days)}"></label><label>Show times up to (weeks ahead)<input name="weeks_ahead" type="number" min="1" max="52" value="${esc(c.weeks_ahead)}"></label></div>
    <h3>Days you’re closed</h3>${seRows('blackouts', [['v', 'Date', 'date', '', 'm']], (c.blackouts || []).map(v => ({ v })), 'Add a date')}
    <h2>Deposit</h2><label>Your payment page for deposits<input name="deposit_link" type="url" value="${esc(c.deposit_link)}" placeholder="https://"><small class="muted">For example a payment link from your billing provider or Stripe. Starts with https:// ${payNote(sid)}</small></label>
    <h2>Party rules</h2><p class="muted small">Families tick that they agree before booking.</p><textarea name="rules" rows="6">${esc(c.rules)}</textarea>
    <h2>Run sheet</h2><p class="muted small">What staff tick off for every party.</p>${seList('checklist', 'Step', c.checklist, 'Add a step')}
    <h2>Messages</h2><p class="muted small">Staff send these from their own phone or email. {parent}, {child}, {school}, {date}, {time}, {package} and {link} are filled in. No emoji.</p>
    ${box('msg_confirm', 'Booking confirmed')}${box('msg_thanks', 'After the party')}
    <div class="row"><button class="btn pri" type="submit">Save</button></div></form>`;
}
async function savePartyCfg(f, d) {
  const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, num = v => (v === '' || v == null ? null : Math.max(0, Number(String(v).replace(/[$,]/g, ''))));
  const packages = seRead(f, 'packages').filter(r => r.name || r.price).map(r => { if (!r.name) throw new Error('Every package needs a name.');
    return { name: r.name.slice(0, 80), minutes: Math.round(num(r.minutes) || 60), kids: num(r.kids) ? Math.round(num(r.kids)) : null, price: num(r.price), deposit: num(r.deposit), about: r.about.slice(0, 600) }; });
  if (!packages.length) throw new Error('Add at least one package.');
  const slots = seRead(f, 'slots').filter(r => r.time).map(r => ({ day: r.day, time: r.time.padStart(5, '0') })).sort((a, b) => SE_DAYS.indexOf(a.day) - SE_DAYS.indexOf(b.day) || a.time.localeCompare(b.time));
  if (!slots.length) throw new Error('Add at least one party time.');
  if (d.deposit_link && !/^https:\/\//.test(d.deposit_link)) throw new Error('The payment page needs to start with https://');
  if (hasEmoji(d.msg_confirm + d.msg_thanks + d.rules)) throw new Error('Take out the emoji: they can’t be saved.');
  const party = { ...(cur.party || {}), packages, slots, blackouts: [...new Set(seRead(f, 'blackouts').map(r => r.v).filter(Boolean))].sort(), checklist: [...new Set(seRead(f, 'checklist').map(r => r.v).filter(Boolean))],
    lead_days: Math.min(60, Math.round(num(d.lead_days) || 0)), weeks_ahead: Math.min(52, Math.max(1, Math.round(num(d.weeks_ahead) || 12))), deposit_link: d.deposit_link, rules: d.rules, msg_confirm: d.msg_confirm, msg_thanks: d.msg_thanks };
  await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, party } }, 'school_id'); await refresh(); toast('Party settings saved');
}
function partyOpen(id) {
  const b = S.bp_bookings.find(x => x.id === id); if (!b) return;
  const sid = b.school_id, c = partyCfg(sid), p = b.package || {}, [st, k] = PARTYST[b.status], team = teamOf(sid), lead = leads(sid);
  const fact = (t, v) => (v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '');
  modal(`${b.child_name}’s party`, `<div class="stack"><div class="row between"><span class="st ${k}">${esc(st)}</span><span class="muted small">${b.source === 'online' ? 'Booked online' : 'Added by staff'} ${esc(ago(b.created_at))}</span></div>
    <dl class="facts">${fact('When', esc(fmtD(b.party_on) + ', ' + hm(b.start_time)))}${fact('Package', esc([p.name, p.minutes && p.minutes + ' min', p.price != null && dollars(p.price)].filter(Boolean).join(', ')))}
      ${fact('Birthday child', esc(b.child_name + (b.child_age ? ', turning ' + b.child_age : '')))}${fact('Kids coming', esc(b.kids || ''))}
      ${fact('Parent', esc(b.parent_name))}${fact('Mobile', `<a href="tel:${esc(b.mobile)}">${esc(b.mobile)}</a>`)}${fact('Email', b.email ? `<a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : '')}
      ${fact('Money', esc(partyMoney(b)))}${fact('Rules', b.agreed_at ? 'Agreed ' + esc(fmtShort(b.agreed_at.slice(0, 10))) : '')}</dl>
    ${b.notes ? `<p><b>From the family:</b> ${esc(b.notes)}</p>` : ''}
    <div class="row">${b.status === 'requested' ? `<button class="btn pri" data-act="party-set" data-id="${id}" data-v="confirmed">Confirm the booking</button>` : ''}
      ${b.status === 'confirmed' ? `<button class="btn pri" data-act="party-set" data-id="${id}" data-v="done">Mark the party done</button>` : ''}
      ${!b.deposit_paid_at && !b.paid_at && b.status !== 'cancelled' ? `<button class="btn" data-act="party-pay" data-id="${id}" data-v="deposit">Deposit paid</button>` : ''}
      ${!b.paid_at && b.status !== 'cancelled' ? `<button class="btn" data-act="party-pay" data-id="${id}" data-v="all">Paid in full</button>` : ''}
      <button class="btn" data-act="party-msg" data-id="${id}" data-v="${b.status === 'done' ? 'thanks' : 'confirm'}">${b.status === 'done' ? 'Send a thank-you' : 'Send the details'}</button></div>
    ${['confirmed', 'done'].includes(b.status) ? `<form class="stack" data-form="party-run" data-id="${id}">
      <h3>Who’s running it</h3><div class="cks">${team.map(m => ck('staff', m.person_id, esc(m.p.name), (b.staff_ids || []).includes(m.person_id), 'checkbox')).join('') || '<span class="muted small">Add your team in the Admin Hub first.</span>'}</div>
      <h3>Run sheet</h3><div class="cks">${c.checklist.map((t, i) => ck('ck' + i, '1', esc(t), !!(b.checklist || {})[t], 'checkbox')).join('')}</div>
      <label>Staff notes<textarea name="staff_notes" rows="2">${esc(b.staff_notes || '')}</textarea></label>
      <div class="row"><button class="btn" type="submit">Save</button></div></form>` : `<form class="stack" data-form="party-run" data-id="${id}"><label>Staff notes<textarea name="staff_notes" rows="2">${esc(b.staff_notes || '')}</textarea></label><div class="row"><button class="btn" type="submit">Save notes</button></div></form>`}
    ${['confirmed', 'done'].includes(b.status) ? `<details><summary><b>Add a guest as an enquiry</b></summary><form class="stack" data-form="party-guest" data-id="${id}"><p class="muted small">For a guest whose parent asked about classes. They go on your enquiry list with “Birthday party” as where they heard about you.</p>
      <div class="two"><label>Child’s name<input name="name" required></label><label>Parent’s name<input name="parent"></label></div><div class="two"><label>Mobile<input name="phone" type="tel" required></label><label>Email<input name="email" type="email"></label></div>
      <div class="row"><button class="btn" type="submit">Add the enquiry</button></div></form></details>` : ''}
    <div class="row between"><a class="small" href="${esc(partyLink(sid, b.token))}" target="_blank" rel="noopener">The family’s booking page</a>
      ${b.status !== 'cancelled' && b.status !== 'done' ? `<button class="link" data-act="party-set" data-id="${id}" data-v="cancelled">Cancel the booking</button>` : lead ? `<button class="link" data-act="party-archive" data-id="${id}">Archive</button>` : ''}</div></div>`, true);
}
function partyMsg(b, kind) {
  const sid = b.school_id, c = partyCfg(sid), p = b.package || {}, link = partyLink(sid, b.token);
  const text = String(kind === 'thanks' ? c.msg_thanks : c.msg_confirm).replace(/\{parent\}/g, String(b.parent_name || '').split(' ')[0]).replace(/\{child\}/g, b.child_name).replace(/\{school\}/g, brandOf(sid))
    .replace(/\{date\}/g, fmtD(b.party_on)).replace(/\{time\}/g, hm(b.start_time)).replace(/\{package\}/g, p.name || '').replace(/\{link\}/g, link);
  S.linkTo = { mobile: b.mobile || '', email: b.email || '', subject: brandOf(sid), link };
  modal('Send a message', `<div class="stack"><p class="muted small">Send it from your own phone or email. Nothing is sent from MAM Hub. You can change the words before you send.</p>
    <label>Message<textarea id="linkText" rows="4">${esc(text)}</textarea></label>
    <div class="row">${b.mobile ? `<button class="btn pri" data-act="link-send" data-v="sms">Text ${esc(b.mobile)}</button>` : ''}${b.email ? '<button class="btn" data-act="link-send" data-v="mail">Email</button>' : ''}
      <button class="btn" data-act="link-send" data-v="copy">Copy message</button></div></div>`);
}
function partyNew(sid) {
  const c = partyCfg(sid), free = partyFree(sid, today()).slice(0, 200);
  modal('Add a booking', `<form class="stack" data-form="party-add" data-id="${sid}"><p class="muted small">For a party booked over the phone or at the desk. Pick a free time, or type another date and time.</p>
    <label>Package<select name="pkg">${c.packages.map((p, i) => `<option value="${i}">${esc(p.name)}${p.price != null ? ' · ' + dollars(p.price) : ''}</option>`).join('')}</select></label>
    <label>Free time<select name="slot"><option value="">Another date and time</option>${free.map(s => `<option value="${s.date} ${s.time}">${esc(DAYS[parse(s.date).getDay()] + ' ' + fmtD(s.date) + ', ' + hm(s.time))}</option>`).join('')}</select></label>
    <div class="two"><label>Or a date<input name="date" type="date"></label><label>Start<input name="time" type="time"></label></div>
    <div class="two"><label>Birthday child<input name="child_name" required></label><label>Turning<input name="child_age" type="number" min="1" max="18"></label></div>
    <div class="two"><label>Parent<input name="parent_name" required></label><label>Kids coming<input name="kids" type="number" min="1" max="60"></label></div>
    <div class="two"><label>Mobile<input name="mobile" type="tel" required></label><label>Email<input name="email" type="email"></label></div>
    <label>Notes<textarea name="notes" rows="2" placeholder="Allergies, theme, anything else"></textarea></label>
    <div class="row"><button class="btn pri" type="submit">Add the booking</button></div></form>`);
}
Object.assign(HUB_ACT, {
  'party-new': el => partyNew(el.dataset.school),
  'party-open': el => partyOpen(el.dataset.id),
  'party-msg': el => partyMsg(S.bp_bookings.find(x => x.id === el.dataset.id), el.dataset.v),
  'party-set': el => busy(el, async () => {
    const v = el.dataset.v, b = S.bp_bookings.find(x => x.id === el.dataset.id);
    if (v === 'cancelled' && !confirm(`Cancel ${b.child_name}’s party? The time becomes free again. Refund any deposit on your payment system.`)) return;
    await DB.update('bp_bookings', { id: b.id }, { status: v }); await refresh();
    toast({ confirmed: 'Booked. Send the family the details.', done: 'Marked done', cancelled: 'Cancelled' }[v]);
    if (v === 'confirmed') partyMsg(S.bp_bookings.find(x => x.id === b.id), 'confirm'); else partyOpen(b.id);
  }),
  'party-pay': el => busy(el, async () => { const now = new Date().toISOString(), b = S.bp_bookings.find(x => x.id === el.dataset.id);
    await DB.update('bp_bookings', { id: b.id }, el.dataset.v === 'all' ? { paid_at: now, deposit_paid_at: b.deposit_paid_at || now } : { deposit_paid_at: now }); await refresh(); partyOpen(b.id); toast('Saved'); }),
  'party-archive': el => busy(el, async () => { if (!confirm('Archive this booking? It stays in your records but leaves the list.')) return; await DB.update('bp_bookings', { id: el.dataset.id }, { archived: true }); close(); await refresh(); }),
  'party-onoff': el => busy(el, async () => { const sid = el.dataset.school, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, on = !partyCfg(sid).on;
    if (on && !slugOf(sid)) throw new Error('Give your school its own web address first (Admin Hub > Settings).');
    const party = { ...PARTY_DEFAULTS, ...(cur.party || {}), on }; await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, party } }, 'school_id'); await refresh(); toast(on ? 'Your booking page is open' : 'Booking page closed'); })
});
Object.assign(HUB_FORMS, {
  'party-cfg': savePartyCfg,
  'party-run': async (f, d) => { const b = S.bp_bookings.find(x => x.id === f.dataset.id), items = partyCfg(b.school_id).checklist, ch = {};
    items.forEach((t, i) => { if (f.elements['ck' + i] && f.elements['ck' + i].checked) ch[t] = true; });
    const row = { staff_notes: d.staff_notes || null }; if (f.elements.staff || f.querySelector('[name=ck0]')) Object.assign(row, { checklist: ch, staff_ids: [...f.querySelectorAll('[name=staff]:checked')].map(x => x.value) });
    await DB.update('bp_bookings', { id: b.id }, row); await refresh(); toast('Saved'); },
  'party-guest': async (f, d) => { const b = S.bp_bookings.find(x => x.id === f.dataset.id);
    await DB.rpc('party_lead', { p_school: b.school_id, p_name: d.name, p_parent: d.parent || '', p_phone: d.phone || '', p_email: d.email || '' });
    f.reset(); await refresh(); toast(`${d.name} added as an enquiry`); },
  'party-add': async (f, d) => { const sid = f.dataset.id, c = partyCfg(sid), p = c.packages[Number(d.pkg)] || c.packages[0];
    const [date, time] = d.slot ? d.slot.split(' ') : [d.date, d.time]; if (!date || !/^\d{1,2}:\d{2}$/.test(time || '')) throw new Error('Pick a free time, or type a date and start time.');
    if (partiesOf(sid).some(b => b.status !== 'cancelled' && b.party_on === date && b.start_time === time.padStart(5, '0')) && !confirm('There’s already a party at that time. Book this one too?')) return;
    const b = await DB.insert('bp_bookings', { school_id: sid, status: 'confirmed', source: 'staff', package: p, party_on: date, start_time: time.padStart(5, '0'), child_name: d.child_name, child_age: d.child_age ? Number(d.child_age) : null,
      kids: d.kids ? Number(d.kids) : null, parent_name: d.parent_name, mobile: d.mobile, email: d.email || null, notes: d.notes || null });
    close(); await refresh(); toast('Party booked'); partyMsg(S.bp_bookings.find(x => x.id === b.id) || b, 'confirm'); }
});

// ---------- Holiday Camp System (holiday_camp) ----------
// Staff set up each camp: its days, times, places a day and prices. Families book on the school's own page (/<slug>/camp)
// for one or more children, by the day or the whole camp. Staff mark it paid and sign each child in and out every day.
// Nothing is sent from MAM Hub, and no card details: families pay on the school's own payment page.
const CAMP_DEFAULTS = {
  rules: 'Drop off from 15 minutes before the start, and pick up by 15 minutes after the finish.\nPack a lunch, two snacks and a water bottle. We are a nut-free space.\nWear comfortable clothes. No shoes on the mats.\nOnly you and the people you list can collect your child. We will ask for ID if we do not know them.\nTell us about any medical needs or allergies before the first day.\nPlease pay in full before the camp starts.',
  msg_confirm: 'Hi {parent}, {kids} {are} booked into {camp} at {school}: {days}. The total is {total}. Your booking details are here: {link}',
  msg_remind: 'Hi {parent}, a reminder that {camp} at {school} starts {first} at {start}. Please pack a lunch, snacks and a water bottle. See you then.'
};
const STARTER_CAMP = { name: 'Holiday Ninja Camp', about: 'Martial arts, games, team challenges and crafts, run by our instructors. An active, fun day where kids build confidence and make friends.',
  start_time: '09:00', end_time: '15:00', ages: '5 to 12', places: 30, price_day: 69, price_all: 299 };
const campCfg = sid => { const c = cfgOf(sid).camp || {}, out = { ...CAMP_DEFAULTS }; Object.entries(c).forEach(([k, v]) => { if (v !== '' && v != null) out[k] = v; }); return out; };
const campSchools = () => (isMam() ? [] : schoolsOf(S.me.id).filter(x => x.s.status !== 'ended' && hasSys(x.s.id, 'holiday_camp') && can(x.s.id, 'holiday_camp')).map(x => x.s));
const campsOf = sid => (S.hc_camps || []).filter(c => c.school_id === sid && !c.archived).sort((a, b) => String(a.days[0]).localeCompare(String(b.days[0])));
const campBookings = cid => (S.hc_bookings || []).filter(b => b.camp_id === cid && b.status === 'booked' && !b.archived);
const campLink = (sid, token) => `${siteRoot()}${slugOf(sid) ? slugOf(sid) + '/camp' + (token ? '/' + token : '') : 'camp.html?s=' + sid + (token ? '&t=' + token : '')}${DB.demo ? (slugOf(sid) ? '?' : '&') + 'demo=1' : ''}`;
const campOn = (cid, d) => campBookings(cid).filter(b => b.days.includes(d)).reduce((n, b) => n + b.kids.length, 0);
const campRange = c => { const a = c.days[0], z = c.days[c.days.length - 1]; return a === z ? fmtD(a) : `${fmtShort(a)} to ${fmtD(z)}`; };
const campDay = d => `${DAYS[parse(d).getDay()]} ${fmtShort(d)}`;
const kidList = kids => { const n = kids.map(k => k.name.split(' ')[0]); return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || ''; };
// What one child costs: the whole-camp price for every day, otherwise the day price for each day.
const campEach = (c, days) => (c.price_all != null && days.length === c.days.length ? Number(c.price_all) : (Number(c.price_day) || 0) * days.length);
function campDaysBetween(from, to, weekdays) {
  const out = []; if (!from || !to || to < from) return out;
  for (let d = from; d <= to && out.length < 31; d = addDays(d, 1)) { const w = parse(d).getDay(); if (!weekdays || (w > 0 && w < 6)) out.push(d); }
  return out;
}

function vCamp(arg, cid) {
  const list = campSchools();
  if (!list.length) return head('Holiday camps') + '<div class="card"><p>Your school doesn’t have the Holiday Camp System yet. Ask MAM to switch it on.</p></div>';
  const s = pickSchool(list, arg), sid = s.id, lead = leads(sid);
  if (cid) { S.campOpen = cid; S.campTab = 'camps'; history.replaceState(null, '', '#camp/' + sid); }
  const tabs = [['camps', 'Camps'], ['today', 'Sign in and out'], ...(lead ? [['settings', 'Settings']] : [])];
  if (!tabs.some(([k]) => k === S.campTab)) S.campTab = 'camps';
  const open = S.campTab === 'camps' && S.campOpen && campsOf(sid).find(c => c.id === S.campOpen);
  const body = open ? campView(open) : { camps: () => campList(sid), today: () => campToday(sid), settings: () => campSettings(sid) }[S.campTab]();
  return head('Holiday camps', esc(brandOf(sid)), `${schoolSwitch(list, sid, 'camp')}${lead ? `<button class="btn pri" data-act="camp-edit" data-school="${sid}">New camp</button>` : ''}`, ['hub/' + sid, 'My Hub'])
    + `<nav class="ih-tabs" role="tablist" aria-label="Holiday camps">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${S.campTab === k}" data-act="camp-tab" data-v="${k}">${t}</button>`).join('')}</nav><div>${body}</div>`;
}
function campList(sid) {
  const d = today(), all = campsOf(sid), now = all.filter(c => c.days[c.days.length - 1] >= d), past = all.filter(c => c.days[c.days.length - 1] < d).reverse();
  const card = c => { const bs = campBookings(c.id), kids = bs.reduce((n, b) => n + b.kids.length, 0), fills = c.days.map(x => campOn(c.id, x)), money = bs.reduce((n, b) => n + (Number(b.total) || 0), 0), unpaid = bs.filter(b => !b.paid_at).length;
    return `<div class="trial"><div class="t">${esc(fmtShort(c.days[0]))}<br><span class="muted small">${c.days.length} day${c.days.length === 1 ? '' : 's'}</span></div>
      <div class="w"><b><a href="#" data-act="camp-open" data-id="${c.id}">${esc(c.name)}</a></b><span>${esc(campRange(c))} · ${esc(hm(c.start_time))} to ${esc(hm(c.end_time))}${c.ages ? ' · ages ' + esc(c.ages) : ''}</span>
        <span>${plural(bs.length, 'booking')}, ${plural(kids, 'child', 'children')} · busiest day ${Math.max(0, ...fills)} of ${c.places} · ${dollars(money) || '$0'}${unpaid ? ` · ${unpaid} not paid` : ''}</span></div>
      <div class="tright"><span class="st ${c.open ? 'ok' : ''}">${c.open ? 'Taking bookings' : 'Closed'}</span><button type="button" class="chip" data-act="camp-open" data-id="${c.id}">Open</button></div></div>`; };
  const link = campLink(sid);
  return (slugOf(sid) ? `<section class="card"><div class="row between"><div><b>Your camp booking page</b><div class="muted small">Shows every camp you’ve opened for bookings.</div></div>
      <div class="row"><button type="button" class="btn" data-act="copy" data-text="${esc(link)}">Copy the link</button><a class="btn" href="${esc(link)}" target="_blank" rel="noopener">See what families see</a></div></div></section>`
      : `<div class="hf-warn">Your school needs its own web address before families can book online (Admin Hub > Settings > Address and contact).</div>`)
    + `<section class="card"><h2>Camps</h2>${now.length ? `<div class="trials">${now.map(card).join('')}</div>` : `<p class="muted small">No camps coming up.${leads(sid) ? ' Add your next one with “New camp”.' : ''}</p>`}</section>`
    + (past.length ? `<details class="card"><summary><b>Past camps</b></summary><div class="trials">${past.map(card).join('')}</div></details>` : '');
}
function campView(c) {
  const sid = c.school_id, lead = leads(sid), bs = campBookings(c.id), gone = (S.hc_bookings || []).filter(b => b.camp_id === c.id && b.status === 'cancelled');
  const kids = bs.reduce((n, b) => n + b.kids.length, 0), money = bs.reduce((n, b) => n + (Number(b.total) || 0), 0), paid = bs.filter(b => b.paid_at).reduce((n, b) => n + (Number(b.total) || 0), 0);
  const fact = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
  return `<a class="back" href="#" data-act="camp-back">← All camps</a><section class="card stack"><div class="row between"><h2>${esc(c.name)}</h2><span class="fr-tag ${c.open ? 'ok' : ''}">${c.open ? 'Taking bookings' : 'Closed'}</span></div>
    <dl class="facts">${fact('When', esc(campRange(c)))}${fact('Times', esc(hm(c.start_time) + ' to ' + hm(c.end_time)))}${fact('Ages', esc(c.ages || ''))}${fact('Places a day', c.places)}
      ${fact('Price', esc([c.price_day != null && dollars(c.price_day) + ' a day', c.price_all != null && dollars(c.price_all) + ' whole camp'].filter(Boolean).join(', ')))}${fact('Booked', `${plural(kids, 'child', 'children')}, ${dollars(money) || '$0'} (${dollars(paid) || '$0'} paid)`)}</dl>
    ${c.about ? `<p class="muted small">${esc(c.about)}</p>` : ''}
    <div class="row">${lead ? `<button class="btn${c.open ? '' : ' pri'}" data-act="camp-openclose" data-id="${c.id}">${c.open ? 'Stop taking bookings' : 'Take bookings online'}</button><button class="btn" data-act="camp-edit" data-id="${c.id}" data-school="${sid}">Edit</button>` : ''}
      <button class="btn" data-act="camp-book" data-id="${c.id}">Add a booking</button><button class="btn" data-act="camp-tab" data-v="today" data-camp="${c.id}">Sign in and out</button>
      ${lead ? `<button class="link" data-act="camp-archive" data-id="${c.id}">Archive</button>` : ''}</div>
    ${c.open && !c.pay_link ? '<div class="hf-warn">Add your payment page (Edit) so families can pay straight after booking.</div>' : ''}</section>
    <section class="card"><h2>Each day</h2><div class="trials">${c.days.map(d => { const n = campOn(c.id, d), left = c.places - n;
      return `<div class="trial"><div class="t">${esc(campDay(d))}</div><div class="w">${bar(Math.min(100, Math.round(100 * n / c.places)))}<span>${n} of ${c.places}${left <= 0 ? ' · full' : ` · ${left} left`}</span></div>
        <div class="tright"><button type="button" class="chip" data-act="camp-tab" data-v="today" data-camp="${c.id}" data-day="${d}">Roll</button></div></div>`; }).join('')}</div></section>
    <section class="card"><h2>Bookings</h2>${bs.length ? `<div class="trials">${bs.sort((a, b) => a.parent_name.localeCompare(b.parent_name)).map(b => `<div class="trial"><div class="t">${b.whole ? 'All days' : plural(b.days.length, 'day')}</div>
      <div class="w"><b><a href="#" data-act="camp-bk" data-id="${b.id}">${esc(b.kids.map(k => k.name).join(', '))}</a></b><span>${esc(b.parent_name)} · ${esc(b.mobile)}${b.kids.some(k => k.medical) ? ' · <b>medical notes</b>' : ''}</span>
        ${b.whole ? '' : `<span>${esc(b.days.map(campDay).join(', '))}</span>`}</div>
      <div class="tright"><span class="st ${b.paid_at ? 'ok' : 'warn'}">${b.paid_at ? 'Paid' : (dollars(b.total) || '$0') + ' to pay'}</span><button type="button" class="chip" data-act="camp-bk" data-id="${b.id}">Open</button></div></div>`).join('')}</div>`
      : '<p class="muted small">No bookings yet.</p>'}${gone.length ? `<p class="muted small">${plural(gone.length, 'cancelled booking')}.</p>` : ''}</section>`;
}
function campToday(sid) {
  const camps = campsOf(sid), d = today(), runs = camps.filter(c => c.days.some(x => x >= d));
  let c = camps.find(x => x.id === S.campRoll) || runs.find(x => x.days.includes(d)) || runs[0] || camps[camps.length - 1];
  if (!c) return '<div class="card"><p class="muted">No camps yet.</p></div>';
  const day = c.days.includes(S.campDay) ? S.campDay : c.days.includes(d) ? d : c.days.find(x => x >= d) || c.days[c.days.length - 1];
  const rows = []; campBookings(c.id).filter(b => b.days.includes(day)).forEach(b => b.kids.forEach((k, i) => rows.push({ b, k, i, a: (b.attendance || {})[i + '|' + day] || {} })));
  rows.sort((x, y) => x.k.name.localeCompare(y.k.name));
  const inn = rows.filter(r => r.a.in && !r.a.out).length, out = rows.filter(r => r.a.out).length, t = s => new Date(s).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
  return `<section class="card stack"><div class="row"><label>Camp<select data-act="camp-roll">${camps.map(x => `<option value="${x.id}"${x.id === c.id ? ' selected' : ''}>${esc(x.name)} (${esc(fmtShort(x.days[0]))})</option>`).join('')}</select></label>
      <label>Day<select data-act="camp-day">${c.days.map(x => `<option value="${x}"${x === day ? ' selected' : ''}>${esc(campDay(x))}${x === d ? ' (today)' : ''}</option>`).join('')}</select></label></div>
    <div class="kpis">${[[rows.length, 'Booked'], [inn, 'Here now'], [out, 'Gone home'], [rows.length - inn - out, 'Not in yet']].map(([n, l]) => `<div class="kpi"><b>${n}</b><span>${l}</span></div>`).join('')}</div></section>
    <section class="card">${rows.length ? `<div class="trials">${rows.map(r => `<div class="trial"><div class="t">${r.a.out ? 'Gone' : r.a.in ? 'Here' : '—'}</div>
      <div class="w"><b>${esc(r.k.name)}${r.k.age ? ` <span class="muted small">${esc(r.k.age)}</span>` : ''}</b><span>${esc(r.b.parent_name)} · <a href="tel:${esc(r.b.mobile)}">${esc(r.b.mobile)}</a>${r.b.pickup ? ' · also collects: ' + esc(r.b.pickup) : ''}</span>
        ${r.k.medical ? `<span style="color:var(--err)"><b>Medical:</b> ${esc(r.k.medical)}</span>` : ''}${r.b.photo_ok ? '' : '<span class="muted small">No photos</span>'}
        ${r.a.in ? `<span class="muted small">In ${esc(t(r.a.in))}${r.a.in_by ? ' (' + esc(r.a.in_by) + ')' : ''}${r.a.out ? ` · out ${esc(t(r.a.out))} with ${esc(r.a.collected_by || '')}` : ''}</span>` : ''}</div>
      <div class="tright">${!r.a.in ? `<button class="chip pri" data-act="camp-in" data-id="${r.b.id}" data-i="${r.i}" data-day="${day}">Sign in</button>` : !r.a.out ? `<button class="chip pri" data-act="camp-out" data-id="${r.b.id}" data-i="${r.i}" data-day="${day}">Sign out</button>` : `<button class="chip" data-act="camp-undo" data-id="${r.b.id}" data-i="${r.i}" data-day="${day}">Undo</button>`}</div></div>`).join('')}</div>`
      : '<p class="muted small">Nobody booked for this day.</p>'}</section>`;
}
function campSettings(sid) {
  const c = campCfg(sid), box = (k, l, n = 3) => `<label>${l}<textarea name="${k}" rows="${n}">${esc(c[k])}</textarea></label>`;
  return `<form class="card stack" data-form="camp-cfg" data-id="${sid}"><h2>Camp rules</h2><p class="muted small">Families tick that they agree before booking. They show on every camp.</p>${box('rules', 'Rules', 8)}
    <h2>Messages</h2><p class="muted small">Staff send these from their own phone or email. {parent}, {kids}, {are}, {camp}, {school}, {days}, {first}, {start}, {total} and {link} are filled in. No emoji.</p>
    ${box('msg_confirm', 'Booking confirmed')}${box('msg_remind', 'Reminder before it starts')}<div class="row"><button class="btn pri" type="submit">Save</button></div></form>`;
}
function campForm(sid, id) {
  const c = id ? S.hc_camps.find(x => x.id === id) : { ...STARTER_CAMP, days: [] }, wk = !c.days.length || c.days.every(d => { const w = parse(d).getDay(); return w > 0 && w < 6; });
  modal(id ? 'Edit the camp' : 'New camp', `<form class="stack" data-form="camp-save" data-id="${id || ''}" data-school="${sid}">${id ? '' : '<p class="muted small">Filled in with MAM’s starter camp. Change anything.</p>'}
    <label>Name<input name="name" value="${esc(c.name)}" required maxlength="80"></label><label>What happens<textarea name="about" rows="3">${esc(c.about || '')}</textarea></label>
    <div class="two"><label>First day<input name="from" type="date" value="${esc(c.days[0] || '')}" required></label><label>Last day<input name="to" type="date" value="${esc(c.days[c.days.length - 1] || '')}" required></label></div>
    ${ck('weekdays', '1', 'Weekdays only', wk, 'checkbox')}
    <div class="two"><label>Starts<input name="start_time" type="time" value="${esc(c.start_time)}" required></label><label>Finishes<input name="end_time" type="time" value="${esc(c.end_time)}" required></label></div>
    <div class="two"><label>Ages<input name="ages" value="${esc(c.ages || '')}" placeholder="5 to 12"></label><label>Places a day<input name="places" type="number" min="1" max="500" value="${esc(c.places)}" required></label></div>
    <div class="two"><label>Price a day ($)<input name="price_day" type="number" min="0" step="0.01" value="${esc(c.price_day ?? '')}"></label><label>Whole camp ($)<input name="price_all" type="number" min="0" step="0.01" value="${esc(c.price_all ?? '')}"><small class="muted">Blank: the day price for each day.</small></label></div>
    <label>Your payment page<input name="pay_link" type="url" value="${esc(c.pay_link || '')}" placeholder="https://"><small class="muted">Families go here to pay after booking, for example a payment link from your billing provider or Stripe. ${payNote(sid)}</small></label>
    <div class="row"><button class="btn pri" type="submit">${id ? 'Save' : 'Add the camp'}</button></div></form>`);
}
function campBk(id) {
  const b = S.hc_bookings.find(x => x.id === id); if (!b) return;
  const c = S.hc_camps.find(x => x.id === b.camp_id) || { days: [] }, fact = (t, v) => (v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '');
  modal(kidList(b.kids) + ' at ' + c.name, `<div class="stack"><div class="row between"><span class="st ${b.status === 'cancelled' ? 'err' : b.paid_at ? 'ok' : 'warn'}">${b.status === 'cancelled' ? 'Cancelled' : b.paid_at ? 'Paid' : 'Not paid yet'}</span><span class="muted small">${b.source === 'online' ? 'Booked online' : 'Added by staff'} ${esc(ago(b.created_at))}</span></div>
    <dl class="facts">${fact('Days', esc(b.whole ? 'The whole camp' : b.days.map(campDay).join(', ')))}${fact('Total', esc(dollars(b.total) || '$0'))}${fact('Parent', esc(b.parent_name))}${fact('Mobile', `<a href="tel:${esc(b.mobile)}">${esc(b.mobile)}</a>`)}
      ${fact('Email', b.email ? `<a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : '')}${fact('Also collects', esc(b.pickup || ''))}${fact('Photos', b.photo_ok ? 'Yes' : 'No')}${fact('Rules', b.agreed_at ? 'Agreed' : '')}</dl>
    <div class="trials">${b.kids.map(k => `<div class="trial"><div class="t">${esc(k.age || '')}</div><div class="w"><b>${esc(k.name)}</b>${k.medical ? `<span><b>Medical:</b> ${esc(k.medical)}</span>` : '<span class="muted small">No medical notes</span>'}</div><div></div></div>`).join('')}</div>
    ${b.notes ? `<p><b>From the family:</b> ${esc(b.notes)}</p>` : ''}
    ${b.status === 'booked' ? `<div class="row">${b.paid_at ? '' : `<button class="btn pri" data-act="camp-paid" data-id="${id}">Paid</button>`}<button class="btn" data-act="camp-msg" data-id="${id}" data-v="confirm">Send the details</button><button class="btn" data-act="camp-msg" data-id="${id}" data-v="remind">Send a reminder</button></div>` : ''}
    <form class="stack" data-form="camp-note" data-id="${id}"><label>Staff notes<textarea name="staff_notes" rows="2">${esc(b.staff_notes || '')}</textarea></label><div class="row"><button class="btn" type="submit">Save notes</button></div></form>
    <div class="row between"><a class="small" href="${esc(campLink(b.school_id, b.token))}" target="_blank" rel="noopener">The family’s booking page</a>${b.status === 'booked' ? `<button class="link" data-act="camp-cancel" data-id="${id}">Cancel the booking</button>` : ''}</div></div>`, true);
}
function campMsg(b, kind) {
  const sid = b.school_id, c = S.hc_camps.find(x => x.id === b.camp_id), link = campLink(sid, b.token);
  const text = String(campCfg(sid)[kind === 'remind' ? 'msg_remind' : 'msg_confirm']).replace(/\{parent\}/g, b.parent_name.split(' ')[0]).replace(/\{kids\}/g, kidList(b.kids)).replace(/\{are\}/g, b.kids.length > 1 ? 'are' : 'is')
    .replace(/\{camp\}/g, c.name).replace(/\{school\}/g, brandOf(sid)).replace(/\{days\}/g, b.whole ? 'every day, ' + campRange(c) : b.days.map(campDay).join(', ')).replace(/\{first\}/g, campDay(b.days[0]))
    .replace(/\{start\}/g, hm(c.start_time)).replace(/\{total\}/g, dollars(b.total) || '$0').replace(/\{link\}/g, link);
  S.linkTo = { mobile: b.mobile || '', email: b.email || '', subject: brandOf(sid), link };
  modal('Send a message', `<div class="stack"><p class="muted small">Send it from your own phone or email. Nothing is sent from MAM Hub. You can change the words before you send.</p>
    <label>Message<textarea id="linkText" rows="4">${esc(text)}</textarea></label>
    <div class="row">${b.mobile ? `<button class="btn pri" data-act="link-send" data-v="sms">Text ${esc(b.mobile)}</button>` : ''}${b.email ? '<button class="btn" data-act="link-send" data-v="mail">Email</button>' : ''}<button class="btn" data-act="link-send" data-v="copy">Copy message</button></div></div>`);
}
function campBookForm(cid) {
  const c = S.hc_camps.find(x => x.id === cid);
  modal('Add a booking', `<form class="stack" data-form="camp-add" data-id="${cid}"><p class="muted small">For a booking taken over the phone or at the desk.</p>
    <h3>Days</h3><div class="cks">${c.days.map(d => { const left = c.places - campOn(cid, d); return ck('day', d, esc(campDay(d)) + ` <small>${left > 0 ? left + ' left' : 'full'}</small>`, false, 'checkbox'); }).join('')}</div>
    <h3>Children</h3>${[0, 1, 2].map(i => `<div class="two"><label>${i ? 'Another child' : 'Child'}<input name="k${i}_name"${i ? '' : ' required'}></label><label>Age<input name="k${i}_age" type="number" min="1" max="18"></label></div><label>Medical or allergies<input name="k${i}_medical"></label>`).join('')}
    <div class="two"><label>Parent<input name="parent_name" required></label><label>Mobile<input name="mobile" type="tel" required></label></div>
    <div class="two"><label>Email<input name="email" type="email"></label><label>Also collects<input name="pickup" placeholder="Name and how they’re related"></label></div>
    ${ck('photo_ok', '1', 'Photos are OK', false, 'checkbox')} ${ck('paid', '1', 'Already paid', false, 'checkbox')}
    <div class="row"><button class="btn pri" type="submit">Add the booking</button></div></form>`);
}
const campAtt = async (el, fn) => busy(el, async () => { const b = S.hc_bookings.find(x => x.id === el.dataset.id), k = el.dataset.i + '|' + el.dataset.day, att = { ...(b.attendance || {}) };
  att[k] = fn({ ...(att[k] || {}) }, b); if (!att[k]) delete att[k]; await DB.update('hc_bookings', { id: b.id }, { attendance: att }); close(); await refresh(); });
Object.assign(HUB_ACT, {
  'camp-tab': el => { S.campTab = el.dataset.v; if (el.dataset.v !== 'camps') S.campOpen = null; if (el.dataset.camp) S.campRoll = el.dataset.camp; if (el.dataset.day) S.campDay = el.dataset.day; draw(); },
  'camp-open': el => { S.campOpen = el.dataset.id; draw(); scrollTo(0, 0); },
  'camp-back': () => { S.campOpen = null; draw(); },
  'camp-edit': el => campForm(el.dataset.school, el.dataset.id),
  'camp-book': el => campBookForm(el.dataset.id),
  'camp-bk': el => campBk(el.dataset.id),
  'camp-msg': el => campMsg(S.hc_bookings.find(x => x.id === el.dataset.id), el.dataset.v),
  'camp-openclose': el => busy(el, async () => { const c = S.hc_camps.find(x => x.id === el.dataset.id);
    if (!c.open && !slugOf(c.school_id)) throw new Error('Give your school its own web address first (Admin Hub > Settings).');
    await DB.update('hc_camps', { id: c.id }, { open: !c.open }); await refresh(); toast(c.open ? 'No longer taking bookings' : 'Families can book this camp now'); }),
  'camp-archive': el => busy(el, async () => { if (!confirm('Archive this camp? Its bookings stay in your records.')) return; await DB.update('hc_camps', { id: el.dataset.id }, { archived: true, open: false }); S.campOpen = null; await refresh(); }),
  'camp-paid': el => busy(el, async () => { await DB.update('hc_bookings', { id: el.dataset.id }, { paid_at: new Date().toISOString() }); await refresh(); campBk(el.dataset.id); toast('Marked paid'); }),
  'camp-cancel': el => busy(el, async () => { if (!confirm('Cancel this booking? Their places become free again. Refund any payment on your payment system.')) return;
    await DB.update('hc_bookings', { id: el.dataset.id }, { status: 'cancelled' }); close(); await refresh(); toast('Cancelled'); }),
  'camp-in': el => campAtt(el, a => ({ ...a, in: new Date().toISOString(), in_by: S.me.name })),
  'camp-undo': el => campAtt(el, a => (a.out ? { in: a.in, in_by: a.in_by } : null)),
  'camp-out': el => { const b = S.hc_bookings.find(x => x.id === el.dataset.id), k = b.kids[Number(el.dataset.i)], who = [b.parent_name, ...String(b.pickup || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean)];
    modal('Sign out ' + k.name, `<form class="stack" data-form="camp-out" data-id="${b.id}" data-i="${el.dataset.i}" data-day="${el.dataset.day}"><p class="muted small">Only the people the family listed can collect. Ask for ID if you don’t know them.</p>
      <div class="cks">${who.map((w, i) => ck('who', w, esc(w), i === 0)).join('')}${ck('who', '', 'Someone else', false)}</div><label>If someone else, who<input name="other"></label>
      <div class="row"><button class="btn pri" type="submit">Sign out</button></div></form>`); }
});
Object.assign(HUB_CHANGE, {
  'camp-roll': el => { S.campRoll = el.value; S.campDay = null; draw(); },
  'camp-day': el => { S.campDay = el.value; draw(); }
});
Object.assign(HUB_FORMS, {
  'camp-cfg': async (f, d) => { const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {};
    if (hasEmoji(d.rules + d.msg_confirm + d.msg_remind)) throw new Error('Take out the emoji: they can’t be saved.');
    await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, camp: { ...(cur.camp || {}), rules: d.rules, msg_confirm: d.msg_confirm, msg_remind: d.msg_remind } } }, 'school_id'); await refresh(); toast('Camp settings saved'); },
  'camp-save': async (f, d) => { const sid = f.dataset.school, id = f.dataset.id, days = campDaysBetween(d.from, d.to, !!d.weekdays), money = v => (v === '' ? null : Math.max(0, Number(v)));
    if (!days.length) throw new Error('Check the first and last day: no camp days fall between them.');
    if (days.length > 30) throw new Error('A camp can run up to 30 days. Make two camps for longer.');
    if (d.end_time <= d.start_time) throw new Error('The finish time needs to be after the start.');
    if (d.pay_link && !/^https:\/\//.test(d.pay_link)) throw new Error('The payment page needs to start with https://');
    if (id) { const gone = [...new Set(campBookings(id).flatMap(b => b.days))].filter(x => !days.includes(x)); if (gone.length) throw new Error(`Families are booked on ${gone.map(campDay).join(', ')}. Keep those days, or cancel those bookings first.`); }
    const row = { name: d.name, about: d.about || null, days, start_time: d.start_time, end_time: d.end_time, ages: d.ages || null, places: Math.max(1, Math.round(Number(d.places) || 30)), price_day: money(d.price_day), price_all: money(d.price_all), pay_link: d.pay_link || null };
    const c = id ? (await DB.update('hc_camps', { id }, row), { id }) : await DB.insert('hc_camps', { school_id: sid, ...row });
    close(); S.campOpen = c.id; S.campTab = 'camps'; await refresh(); toast(id ? 'Camp saved' : 'Camp added. Open it for bookings when you’re ready.'); },
  'camp-add': async (f, d) => { const c = S.hc_camps.find(x => x.id === f.dataset.id), days = [...f.querySelectorAll('[name=day]:checked')].map(x => x.value).sort();
    const kids = [0, 1, 2].map(i => ({ name: d['k' + i + '_name'], age: d['k' + i + '_age'] ? Number(d['k' + i + '_age']) : null, medical: d['k' + i + '_medical'] || '' })).filter(k => k.name);
    if (!days.length) throw new Error('Choose at least one day.'); if (!kids.length) throw new Error('Add a child.');
    const full = days.filter(x => campOn(c.id, x) + kids.length > c.places); if (full.length && !confirm(`${full.map(campDay).join(', ')} ${full.length > 1 ? 'are' : 'is'} full. Book anyway?`)) return;
    const b = await DB.insert('hc_bookings', { school_id: c.school_id, camp_id: c.id, kids, days, whole: days.length === c.days.length, total: campEach(c, days) * kids.length, parent_name: d.parent_name, mobile: d.mobile,
      email: d.email || null, pickup: d.pickup || null, photo_ok: !!d.photo_ok, paid_at: d.paid ? new Date().toISOString() : null, source: 'staff' });
    close(); await refresh(); toast('Booked'); campMsg(S.hc_bookings.find(x => x.id === b.id) || b, 'confirm'); },
  'camp-note': async (f, d) => { await DB.update('hc_bookings', { id: f.dataset.id }, { staff_notes: d.staff_notes || null }); await refresh(); toast('Saved'); },
  'camp-out': async (f, d) => { const who = d.who || d.other; if (!who) throw new Error('Who is collecting?');
    await campAtt(f, a => ({ ...a, out: new Date().toISOString(), out_by: S.me.name, collected_by: who })); }
});

// ---------- Private Lesson Booking (private_lessons) ----------
// Each instructor who teaches privates sets their weekly hours. Families book a lesson type with an instructor at a
// free time on the school's own page (/<slug>/lessons). Staff mark lessons done (with what they worked on), no-show or
// paid. Nothing is sent from MAM Hub, and no card details: families pay on the school's own payment page.
const PL_DEFAULTS = {
  on: false, lead_days: 1, weeks_ahead: 4, step: 30, pay_link: '',
  types: [{ name: 'Private lesson', minutes: 30, price: 45 }, { name: 'Extended private lesson', minutes: 60, price: 80 }, { name: 'Grading preparation', minutes: 30, price: 50 }],
  rules: 'Please arrive five minutes early, in uniform.\nIf you need to change or cancel, let us know at least 24 hours before so we can offer the time to someone else.\nLessons missed without 24 hours notice are charged in full.\nPlease pay before the lesson.',
  msg_confirm: 'Hi {parent}, {student}’s {lesson} with {instructor} at {school} is booked for {date} at {time}. Your booking details are here: {link}',
  msg_after: 'Hi {parent}, thanks for bringing {student} in today. We worked on: {worked}. Keep practising and we will see you soon.'
};
const plCfg = sid => { const p = cfgOf(sid).privates || {}, out = { ...PL_DEFAULTS }; Object.entries(p).forEach(([k, v]) => { if (v !== '' && v != null && !(k === 'types' && Array.isArray(v) && !v.length)) out[k] = v; }); return out; };
const plSchools = () => (isMam() ? [] : schoolsOf(S.me.id).filter(x => x.s.status !== 'ended' && hasSys(x.s.id, 'private_lessons') && can(x.s.id, 'private_lessons')).map(x => x.s));
const plTeachers = sid => (S.pl_teachers || []).filter(t => t.school_id === sid && t.active && S._p[t.person_id]);
const plLessons = sid => (S.pl_lessons || []).filter(l => l.school_id === sid && !l.archived);
const plLink = (sid, token) => `${siteRoot()}${slugOf(sid) ? slugOf(sid) + '/lessons' + (token ? '/' + token : '') : 'lessons.html?s=' + sid + (token ? '&t=' + token : '')}${DB.demo ? (slugOf(sid) ? '?' : '&') + 'demo=1' : ''}`;
const plWho = pid => String((S._p[pid] || {}).name || '').replace(/\s*\(sample\)/, '');
const PLST = { booked: ['Booked', 'ok'], done: ['Done', ''], no_show: ['No-show', 'warn'], cancelled: ['Cancelled', 'err'] };
const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const toHM = n => p2(Math.floor(n / 60)) + ':' + p2(n % 60);
// The times a family could book: each instructor's weekly hours, in steps, where the lesson fits and doesn't clash. As mb-lessons.
function plFree(sid, minutes, pid = '') {
  const c = plCfg(sid), out = [], now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes(), step = Math.max(10, Number(c.step) || 30);
  const busy = plLessons(sid).filter(l => ['booked', 'done'].includes(l.status));
  for (let i = Number(c.lead_days) || 0; i <= (Number(c.weeks_ahead) || 4) * 7; i++) {
    const d = addDays(today(), i), day = DAYS[parse(d).getDay()];
    plTeachers(sid).filter(t => !pid || t.person_id === pid).forEach(t => (t.hours || []).filter(h => h.day === day).forEach(h => {
      for (let a = toMin(h.from); a + minutes <= toMin(h.to); a += step) {
        if (i === 0 && a <= nowMin) continue;
        const s = toHM(a), e = toHM(a + minutes);
        if (!busy.some(l => l.person_id === t.person_id && l.on_date === d && l.start_time < e && l.end_time > s)) out.push({ date: d, time: s, end: e, person_id: t.person_id });
      }
    }));
  }
  return out.sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
}

function vLessons(arg, tab) {
  const list = plSchools();
  if (!list.length) return head('Private lessons') + '<div class="card"><p>Your school doesn’t have Private Lesson Booking yet. Ask MAM to switch it on.</p></div>';
  const s = pickSchool(list, arg), sid = s.id, lead = leads(sid);
  if (tab) { S.plTab = tab; history.replaceState(null, '', '#lessons/' + sid); }
  const tabs = [['lessons', 'Lessons'], ['hours', lead ? 'Instructors and hours' : 'My hours'], ...(lead ? [['settings', 'Settings']] : [])];
  if (!tabs.some(([k]) => k === S.plTab)) S.plTab = 'lessons';
  const c = plCfg(sid), body = { lessons: () => plList(sid), hours: () => plHours(sid), settings: () => plSettings(sid) }[S.plTab]();
  return head('Private lessons', `${esc(brandOf(sid))} · ${c.on ? 'Taking bookings online' : 'Online booking closed'}`, `${schoolSwitch(list, sid, 'lessons')}<button class="btn pri" data-act="pl-new" data-school="${sid}">Book a lesson</button>`, ['hub/' + sid, 'My Hub'])
    + `<nav class="ih-tabs" role="tablist" aria-label="Private lessons">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${S.plTab === k}" data-act="hub-tab" data-tk="plTab" data-v="${k}">${t}</button>`).join('')}</nav><div>${body}</div>`;
}
function plRow(l) {
  const [st, k] = PLST[l.status], x = l.lesson || {};
  return `<div class="trial"><div class="t">${esc(hm(l.start_time))}<br><span class="muted small">${esc(x.minutes ? x.minutes + ' min' : '')}</span></div>
    <div class="w"><b><a href="#" data-act="pl-open" data-id="${l.id}">${esc(l.student_name)}${l.student_age ? ` <span class="muted small">${l.student_age}</span>` : ''}</a></b>
      <span>${esc([x.name, plWho(l.person_id), l.parent_name].filter(Boolean).join(' · '))}</span>${l.worked_on ? `<span class="muted small">Worked on: ${esc(l.worked_on)}</span>` : ''}</div>
    <div class="tright"><span class="st ${k}">${esc(st)}</span>${l.status !== 'cancelled' ? `<span class="st ${l.paid_at ? 'ok' : 'warn'}">${l.paid_at ? 'Paid' : (dollars(x.price) || '') + ' to pay'}</span>` : ''}<button type="button" class="chip" data-act="pl-open" data-id="${l.id}">Open</button></div></div>`;
}
function plList(sid) {
  const d = today(), mine = plTeachers(sid).some(t => t.person_id === S.me.id), who = S.plWho ?? (mine && !leads(sid) ? S.me.id : '');
  const all = plLessons(sid).filter(l => !who || l.person_id === who), by = (a, b) => (a.on_date + a.start_time).localeCompare(b.on_date + b.start_time);
  const next = all.filter(l => l.status === 'booked' && l.on_date >= d).sort(by), late = all.filter(l => l.status === 'booked' && l.on_date < d).sort(by);
  const past = all.filter(l => l.status !== 'booked').sort(by).reverse().slice(0, 30), week = next.filter(l => l.on_date <= addDays(d, 6));
  const days = [...new Set(next.map(l => l.on_date))].slice(0, 21);
  const chips = `<div class="cks">${[['', 'Everyone'], ...plTeachers(sid).map(t => [t.person_id, plWho(t.person_id)])].map(([k, n]) => `<button type="button" class="chip${k === who ? ' pri' : ''}" data-act="pl-who" data-v="${k}">${esc(n)}</button>`).join('')}</div>`;
  return `<div class="kpis">${[[week.length, 'Next 7 days'], [next.length, 'Booked ahead'], [late.length, 'To finish'], [dollars(all.filter(l => l.status !== 'cancelled' && !l.paid_at && l.on_date <= addDays(d, 7)).reduce((n, l) => n + (Number((l.lesson || {}).price) || 0), 0)) || '$0', 'Not paid yet']].map(([n, t]) => `<div class="kpi"><b>${n}</b><span>${t}</span></div>`).join('')}</div>
    ${plTeachers(sid).length ? chips : `<div class="hf-warn">Nobody is set up to teach privates yet. Add hours in “${leads(sid) ? 'Instructors and hours' : 'My hours'}”.</div>`}
    ${late.length ? `<section class="card"><h2>To finish</h2><p class="muted small">Mark each one done, with what you worked on, or a no-show.</p><div class="trials">${late.map(plRow).join('')}</div></section>` : ''}
    ${days.length ? days.map(x => `<section class="card"><h2>${esc(DAYS[parse(x).getDay()] + ' ' + fmtD(x))}${x === d ? ' · today' : ''}</h2><div class="trials">${next.filter(l => l.on_date === x).map(plRow).join('')}</div></section>`).join('')
      : '<section class="card"><p class="muted small">No lessons booked ahead.</p></section>'}
    ${past.length ? `<details class="card"><summary><b>Past lessons</b></summary><div class="trials">${past.map(plRow).join('')}</div></details>` : ''}`;
}
function plHours(sid) {
  const lead = leads(sid), team = teamOf(sid).filter(m => lead || m.person_id === S.me.id), link = plLink(sid), c = plCfg(sid);
  const row = t => ({ day: t.day, from: t.from, to: t.to });
  return (lead ? `<section class="card stack"><div class="row between"><h2>${c.on ? 'Families can book online' : 'Online booking is closed'}</h2><span class="fr-tag ${c.on ? 'ok' : ''}">${c.on ? 'Open' : 'Closed'}</span></div>
      <p class="muted small">Families pick a lesson, an instructor and a free time from the hours below. A time is gone once it’s booked.</p>
      ${slugOf(sid) ? `<div class="row"><button type="button" class="btn" data-act="copy" data-text="${esc(link)}">Copy the booking link</button><a class="btn" href="${esc(link)}" target="_blank" rel="noopener">See what families see</a>
        <button type="button" class="btn${c.on ? '' : ' pri'}" data-act="pl-onoff" data-school="${sid}">${c.on ? 'Close online booking' : 'Open online booking'}</button></div>` : '<div class="hf-warn">Your school needs its own web address first (Admin Hub > Settings > Address and contact).</div>'}</section>` : '')
    + team.map(m => { const t = (S.pl_teachers || []).find(x => x.school_id === sid && x.person_id === m.person_id) || { active: false, hours: [] };
      return `<form class="card stack" data-form="pl-hours" data-id="${sid}" data-p="${m.person_id}"><div class="row between"><h2>${esc(plWho(m.person_id))}</h2>${ck('active', '1', 'Teaches privates', !!t.active, 'checkbox')}</div>
        ${seRows('hours', [['day', 'Day', 'day', '', 's'], ['from', 'From', 'time', '', 's'], ['to', 'To', 'time', '', 's']], (t.hours || []).map(row), 'Add hours')}
        <label>A line about them for families <span class="muted small">(optional)</span><input name="bio" value="${esc(t.bio || '')}" maxlength="200" placeholder="e.g. 3rd dan black belt, great with beginners"></label>
        <div class="row"><button class="btn" type="submit">Save</button></div></form>`; }).join('');
}
function plSettings(sid) {
  const c = plCfg(sid), box = (k, l, n = 3) => `<label>${l}<textarea name="${k}" rows="${n}">${esc(c[k])}</textarea></label>`;
  return `<form class="card stack" data-form="pl-cfg" data-id="${sid}"><h2>Lessons you offer</h2><p class="muted small">Prices include GST.</p>
    ${seRows('types', [['name', 'Name', 'text', 'e.g. Private lesson', 'w'], ['minutes', 'Minutes', 'number', '30', 's'], ['price', 'Price ($)', 'number', '45', 's']], c.types, 'Add a lesson')}
    <div class="two"><label>Book at least (days ahead)<input name="lead_days" type="number" min="0" max="30" value="${esc(c.lead_days)}"></label><label>Show times up to (weeks ahead)<input name="weeks_ahead" type="number" min="1" max="12" value="${esc(c.weeks_ahead)}"></label></div>
    <label>Start times every<select name="step">${[15, 30, 60].map(n => `<option value="${n}"${Number(c.step) === n ? ' selected' : ''}>${n} minutes</option>`).join('')}</select></label>
    <label>Your payment page<input name="pay_link" type="url" value="${esc(c.pay_link)}" placeholder="https://"><small class="muted">Families go here to pay after booking. Starts with https:// ${payNote(sid)}</small></label>
    <h2>Rules</h2><p class="muted small">Families tick that they agree before booking.</p>${box('rules', 'Rules', 5)}
    <h2>Messages</h2><p class="muted small">Staff send these from their own phone or email. {parent}, {student}, {lesson}, {instructor}, {school}, {date}, {time}, {worked} and {link} are filled in. No emoji.</p>
    ${box('msg_confirm', 'Lesson booked')}${box('msg_after', 'After the lesson')}<div class="row"><button class="btn pri" type="submit">Save</button></div></form>`;
}
function plOpen(id) {
  const l = S.pl_lessons.find(x => x.id === id); if (!l) return;
  const x = l.lesson || {}, [st, k] = PLST[l.status], fact = (t, v) => (v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '');
  modal(`${l.student_name}: ${x.name || 'lesson'}`, `<div class="stack"><div class="row between"><span class="st ${k}">${esc(st)}</span><span class="muted small">${l.source === 'online' ? 'Booked online' : 'Booked by staff'} ${esc(ago(l.created_at))}</span></div>
    <dl class="facts">${fact('When', esc(DAYS[parse(l.on_date).getDay()] + ' ' + fmtD(l.on_date) + ', ' + hm(l.start_time) + ' to ' + hm(l.end_time)))}${fact('Instructor', esc(plWho(l.person_id)))}
      ${fact('Price', esc((dollars(x.price) || '') + (l.paid_at ? ', paid' : '')))}${fact('Student', esc(l.student_name + (l.student_age ? ', ' + l.student_age : '')))}${fact('Parent', esc(l.parent_name))}
      ${fact('Mobile', `<a href="tel:${esc(l.mobile)}">${esc(l.mobile)}</a>`)}${fact('Email', l.email ? `<a href="mailto:${esc(l.email)}">${esc(l.email)}</a>` : '')}</dl>
    ${l.notes ? `<p><b>From the family:</b> ${esc(l.notes)}</p>` : ''}
    ${l.status !== 'cancelled' ? `<form class="stack" data-form="pl-done" data-id="${id}"><label>What you worked on<textarea name="worked_on" rows="2" placeholder="e.g. Front kick technique and the first half of the yellow belt form">${esc(l.worked_on || '')}</textarea></label>
      <label>Staff notes<textarea name="staff_notes" rows="2">${esc(l.staff_notes || '')}</textarea></label>
      <div class="row">${l.status === 'booked' ? '<button class="btn pri" type="submit">Mark done</button>' : '<button class="btn" type="submit">Save notes</button>'}${l.status === 'booked' ? `<button type="button" class="btn" data-act="pl-set" data-id="${id}" data-v="no_show">No-show</button>` : ''}
        ${l.paid_at ? '' : `<button type="button" class="btn" data-act="pl-paid" data-id="${id}">Paid</button>`}</div></form>
    <div class="row"><button class="btn" data-act="pl-msg" data-id="${id}" data-v="${l.status === 'done' ? 'after' : 'confirm'}">${l.status === 'done' ? 'Send a note to the family' : 'Send the details'}</button></div>` : ''}
    <div class="row between"><a class="small" href="${esc(plLink(l.school_id, l.token))}" target="_blank" rel="noopener">The family’s booking page</a>
      ${l.status === 'booked' ? `<button class="link" data-act="pl-set" data-id="${id}" data-v="cancelled">Cancel the lesson</button>` : l.status === 'cancelled' && leads(l.school_id) ? `<button class="link" data-act="pl-archive" data-id="${id}">Archive</button>` : ''}</div></div>`, true);
}
function plMsg(l, kind) {
  const sid = l.school_id, x = l.lesson || {}, link = plLink(sid, l.token);
  const text = String(plCfg(sid)[kind === 'after' ? 'msg_after' : 'msg_confirm']).replace(/\{parent\}/g, l.parent_name.split(' ')[0]).replace(/\{student\}/g, l.student_name.split(' ')[0]).replace(/\{lesson\}/g, (x.name || 'lesson').toLowerCase())
    .replace(/\{instructor\}/g, plWho(l.person_id).split(' ')[0]).replace(/\{school\}/g, brandOf(sid)).replace(/\{date\}/g, DAYS[parse(l.on_date).getDay()] + ' ' + fmtD(l.on_date)).replace(/\{time\}/g, hm(l.start_time))
    .replace(/\{worked\}/g, (l.worked_on || '').replace(/\.$/, '')).replace(/\{link\}/g, link);
  S.linkTo = { mobile: l.mobile || '', email: l.email || '', subject: brandOf(sid), link };
  modal('Send a message', `<div class="stack"><p class="muted small">Send it from your own phone or email. Nothing is sent from MAM Hub. You can change the words before you send.</p>
    <label>Message<textarea id="linkText" rows="4">${esc(text)}</textarea></label>
    <div class="row">${l.mobile ? `<button class="btn pri" data-act="link-send" data-v="sms">Text ${esc(l.mobile)}</button>` : ''}${l.email ? '<button class="btn" data-act="link-send" data-v="mail">Email</button>' : ''}<button class="btn" data-act="link-send" data-v="copy">Copy message</button></div></div>`);
}
function plNew(sid) {
  const c = plCfg(sid), ts = plTeachers(sid);
  if (!ts.length) return toast('Set up who teaches privates first, with their hours.');
  modal('Book a lesson', `<form class="stack" data-form="pl-add" data-id="${sid}" data-live="pl-add"><p class="muted small">For a lesson booked over the phone or at the desk.</p>
    <div class="two"><label>Lesson<select name="type">${c.types.map((t, i) => `<option value="${i}">${esc(t.name)} · ${t.minutes} min${t.price != null ? ' · ' + dollars(t.price) : ''}</option>`).join('')}</select></label>
      <label>Instructor<select name="person_id">${ts.map(t => `<option value="${t.person_id}"${t.person_id === S.me.id ? ' selected' : ''}>${esc(plWho(t.person_id))}</option>`).join('')}</select></label></div>
    <label>Free time<select name="slot" data-pl-slots></select></label>
    <div class="two"><label>Or a date<input name="date" type="date"></label><label>Start<input name="time" type="time"></label></div>
    <div class="two"><label>Student<input name="student_name" required></label><label>Age<input name="student_age" type="number" min="1" max="99"></label></div>
    <div class="two"><label>Parent or contact<input name="parent_name" required></label><label>Mobile<input name="mobile" type="tel" required></label></div>
    <label>Email<input name="email" type="email"></label><label>Notes<textarea name="notes" rows="2"></textarea></label>
    <div class="row"><button class="btn pri" type="submit">Book the lesson</button></div></form>`);
  LIVE['pl-add']($('#modal form'));
}
LIVE['pl-add'] = f => { const sid = f.dataset.id, t = plCfg(sid).types[Number(f.elements.type.value)] || {}, sel = f.querySelector('[data-pl-slots]'), keep = sel.value;
  const free = plFree(sid, Number(t.minutes) || 30, f.elements.person_id.value).slice(0, 150);
  sel.innerHTML = `<option value="">Another date and time</option>${free.map(s => `<option value="${s.date} ${s.time}">${esc(DAYS[parse(s.date).getDay()] + ' ' + fmtShort(s.date) + ', ' + hm(s.time))}</option>`).join('')}`;
  if ([...sel.options].some(o => o.value === keep)) sel.value = keep; };
Object.assign(HUB_ACT, {
  'pl-new': el => plNew(el.dataset.school),
  'pl-open': el => plOpen(el.dataset.id),
  'pl-who': el => { S.plWho = el.dataset.v; draw(); },
  'pl-msg': el => plMsg(S.pl_lessons.find(x => x.id === el.dataset.id), el.dataset.v),
  'pl-set': el => busy(el, async () => { const v = el.dataset.v, l = S.pl_lessons.find(x => x.id === el.dataset.id);
    if (v === 'cancelled' && !confirm(`Cancel ${l.student_name}’s lesson? The time becomes free again. Refund any payment on your payment system.`)) return;
    await DB.update('pl_lessons', { id: l.id }, { status: v }); await refresh(); plOpen(l.id); toast(v === 'no_show' ? 'Marked as a no-show' : 'Cancelled'); }),
  'pl-paid': el => busy(el, async () => { await DB.update('pl_lessons', { id: el.dataset.id }, { paid_at: new Date().toISOString() }); await refresh(); plOpen(el.dataset.id); toast('Marked paid'); }),
  'pl-archive': el => busy(el, async () => { await DB.update('pl_lessons', { id: el.dataset.id }, { archived: true }); close(); await refresh(); }),
  'pl-onoff': el => busy(el, async () => { const sid = el.dataset.school, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, on = !plCfg(sid).on;
    if (on && !plTeachers(sid).some(t => (t.hours || []).length)) throw new Error('Add at least one instructor’s hours first.');
    await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, privates: { ...PL_DEFAULTS, ...(cur.privates || {}), on } } }, 'school_id'); await refresh(); toast(on ? 'Families can book online now' : 'Online booking closed'); })
});
Object.assign(HUB_FORMS, {
  'pl-hours': async (f, d) => { const sid = f.dataset.id, pid = f.dataset.p;
    const hours = seRead(f, 'hours').filter(r => r.from || r.to).map(r => { if (!/^\d{1,2}:\d{2}$/.test(r.from) || !/^\d{1,2}:\d{2}$/.test(r.to)) throw new Error('Add a from and to time on every row.');
      const h = { day: r.day, from: r.from.padStart(5, '0'), to: r.to.padStart(5, '0') }; if (h.to <= h.from) throw new Error(`${h.day}: the end time needs to be after the start.`); return h; })
      .sort((a, b) => SE_DAYS.indexOf(a.day) - SE_DAYS.indexOf(b.day) || a.from.localeCompare(b.from));
    await DB.upsert('pl_teachers', { school_id: sid, person_id: pid, active: !!d.active, hours, bio: d.bio || null }, 'school_id,person_id'); await refresh(); toast('Hours saved'); },
  'pl-cfg': async (f, d) => { const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {}, num = v => (v === '' ? null : Math.max(0, Number(String(v).replace(/[$,]/g, ''))));
    const types = seRead(f, 'types').filter(r => r.name || r.price).map(r => { if (!r.name) throw new Error('Every lesson needs a name.'); const m = Math.round(num(r.minutes) || 0);
      if (m < 10 || m > 240) throw new Error(`${r.name}: lessons run 10 to 240 minutes.`); return { name: r.name.slice(0, 80), minutes: m, price: num(r.price) }; });
    if (!types.length) throw new Error('Add at least one lesson.');
    if (d.pay_link && !/^https:\/\//.test(d.pay_link)) throw new Error('The payment page needs to start with https://');
    if (hasEmoji(d.rules + d.msg_confirm + d.msg_after)) throw new Error('Take out the emoji: they can’t be saved.');
    const privates = { ...(cur.privates || {}), types, lead_days: Math.min(30, Math.round(num(d.lead_days) || 0)), weeks_ahead: Math.min(12, Math.max(1, Math.round(num(d.weeks_ahead) || 4))), step: Number(d.step) || 30,
      pay_link: d.pay_link, rules: d.rules, msg_confirm: d.msg_confirm, msg_after: d.msg_after };
    await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, privates } }, 'school_id'); await refresh(); toast('Lesson settings saved'); },
  'pl-done': async (f, d) => { const l = S.pl_lessons.find(x => x.id === f.dataset.id), was = l.status;
    await DB.update('pl_lessons', { id: l.id }, { worked_on: d.worked_on || null, staff_notes: d.staff_notes || null, ...(was === 'booked' ? { status: 'done' } : {}) }); await refresh();
    if (was === 'booked') { toast('Done'); plMsg(S.pl_lessons.find(x => x.id === l.id), 'after'); } else { toast('Saved'); plOpen(l.id); } },
  'pl-add': async (f, d) => { const sid = f.dataset.id, t = plCfg(sid).types[Number(d.type)]; const [date, time] = d.slot ? d.slot.split(' ') : [d.date, (d.time || '').padStart(5, '0')];
    if (!date || !/^\d{2}:\d{2}$/.test(time || '')) throw new Error('Pick a free time, or type a date and start time.');
    const end = toHM(toMin(time) + t.minutes); if (end <= time) throw new Error('That lesson would run past midnight.');
    if (plLessons(sid).some(l => l.person_id === d.person_id && l.on_date === date && ['booked', 'done'].includes(l.status) && l.start_time < end && l.end_time > time) && !confirm(`${plWho(d.person_id)} already has a lesson then. Book anyway?`)) return;
    const l = await DB.insert('pl_lessons', { school_id: sid, person_id: d.person_id, lesson: t, on_date: date, start_time: time, end_time: end, student_name: d.student_name, student_age: d.student_age ? Number(d.student_age) : null,
      parent_name: d.parent_name, mobile: d.mobile, email: d.email || null, notes: d.notes || null, source: 'staff' });
    close(); await refresh(); toast('Lesson booked'); plMsg(S.pl_lessons.find(x => x.id === l.id) || l, 'confirm'); }
});

// ---------- Grading System (grading) ----------
// Plan a grading day, see who is ready (classes since their last grading against the minimum for their belt), invite the
// students you choose (each family gets its own page to say yes or no), record each result on the day with a tick for each
// part of the syllabus, then finish: students who passed move up a belt. Certificates and the grading sheet print from here.
// Nothing is sent from MAM Hub, and no card details: families pay on the school's own payment page.
const GR_DEFAULTS = {
  fee: null, pay_link: '', nearly: 75, per_row: 6, panel: 3,
  bring: 'Full uniform, clean, with your current belt. Please arrive 15 minutes early. Family are welcome to watch.',
  msg_invite: 'Hi {parent}, {student} is ready to grade for {belt} at {school} on {date} at {time}. Please let us know if they can make it: {link}',
  msg_pass: 'Hi {parent}, congratulations: {student} passed their grading and has earned their {belt}. {note} Their result is here: {link}',
  msg_not_yet: 'Hi {parent}, thanks for bringing {student} to the grading. They are not quite ready for {belt} yet, and we will help them get there for the next one. {note} Their result is here: {link}'
};
const grCfg = sid => { const g = cfgOf(sid).grading || {}, out = { ...GR_DEFAULTS }; Object.entries(g).forEach(([k, v]) => { if (v !== '' && v != null) out[k] = v; }); return out; };
const grSchools = () => (isMam() ? [] : schoolsOf(S.me.id).filter(x => x.s.status !== 'ended' && hasSys(x.s.id, 'grading') && can(x.s.id, 'grading')).map(x => x.s));
const grEvents = sid => (S.gr_events || []).filter(e => e.school_id === sid && !e.archived).sort((a, b) => (a.on_date + a.start_time).localeCompare(b.on_date + b.start_time));
const grEntries = eid => (S.gr_entries || []).filter(x => x.event_id === eid && !x.archived).sort((a, b) => String(a.program).localeCompare(String(b.program)) || String(a.from_belt).localeCompare(String(b.from_belt)) || a.student_name.localeCompare(b.student_name));
const grLink = (sid, token) => `${siteRoot()}${slugOf(sid) ? slugOf(sid) + '/grading/' + token : 'grading.html?s=' + sid + '&t=' + token}${DB.demo ? (slugOf(sid) ? '?' : '&') + 'demo=1' : ''}`;
const grBelt = b => (!b ? '' : /belt|stripe|tip|dan|kyu|grade/i.test(b) ? b : b + ' belt');
// Time slots (0029): each slot is for chosen belts ('Program|Belt'); a student goes in their belt's slot unless moved.
const grKey = x => (x.program || '') + '|' + (x.from_belt || '');
const grKeyName = k => { const [p, b] = k.split('|'); return (p ? p + ': ' : '') + (b || 'No belt'); };
const grSlotOf = (e, x) => (e.slots || []).find(v => x.slot && v.id === x.slot) || (e.slots || []).find(v => (v.belts || []).includes(grKey(x)));
const grSlotName = v => hm(v.start) + (v.end ? ' to ' + hm(v.end) : '') + (v.label ? ' · ' + v.label : '');
const grWhen = (e, x) => { const v = x && grSlotOf(e, x); return v ? v.start : e.start_time; };
const grBeltKeys = (sid, e) => ((setupOf(sid) || {}).programs || []).filter(p => p.name && (!(e && (e.programs || []).length) || e.programs.includes(p.name)))
  .flatMap(p => ['', ...(p.belts || []).filter(Boolean)].filter((b, i) => i > 0 || !(p.belts || []).length).map(b => p.name + '|' + b));
// Where a belt sits in its program, for lining students up (highest first).
const grRankI = (sid, x) => { const p = ((setupOf(sid) || {}).programs || []).find(q => q.name === x.program); return p ? (p.belts || []).indexOf(x.from_belt) : -1; };
const GRREPLY = { waiting: ['No reply yet', 'warn'], yes: ['Coming', 'ok'], no: ['Can’t come', 'err'] };
const GRRES = { pass: ['Passed', 'ok'], not_yet: ['Not yet', 'warn'], absent: ['Absent', 'err'] };
// Class counts read further back than the rest of the hub (a year and a half), once per school.
function grNeed(sid) {
  S.grCk = S.grCk || {}; S.grCkBusy = S.grCkBusy || {};
  if (S.grCk[sid] || S.grCkBusy[sid]) return;
  S.grCkBusy[sid] = true;
  DB.all('os_checkins', { eq: { school_id: sid }, gte: { day: addDays(today(), -540) } }).then(r => { S.grCk[sid] = r; S.grCkBusy[sid] = false; if (S.view === 'grading') draw(); }).catch(() => { S.grCkBusy[sid] = false; });
}
// The last grading a student passed in MAM Hub, and the classes they've come to since.
const grLast = kid => (S.gr_entries || []).filter(x => x.student_id === kid && x.result === 'pass').map(x => ((S.gr_events || []).find(e => e.id === x.event_id) || {}).on_date).filter(Boolean).sort().pop() || '';
const grClasses = (sid, kid) => { const last = grLast(kid); return ((S.grCk || {})[sid] || S.osCheck || []).filter(c => c.student_id === kid && (!last || c.day > last)).length; };
function grReady(sid, k) {
  const cur = (S.ih_curriculum || []).find(c => c.school_id === sid && c.program === k.program && c.belt === k.rank), min = cur && cur.min_classes != null ? Number(cur.min_classes) : null;
  const n = grClasses(sid, k.id), next = nextBelt(sid, k), nearly = Number(grCfg(sid).nearly) || 75;
  const state = !next ? 'top' : min == null ? 'unset' : n >= min ? 'ready' : n * 100 >= min * nearly ? 'nearly' : 'not';
  return { n, min, next, state, last: grLast(k.id) };
}
// The planned grading a student is already invited to, if any.
const grInvited = kid => { const x = (S.gr_entries || []).find(r => r.student_id === kid && !r.archived && !r.result && ((S.gr_events || []).find(e => e.id === r.event_id) || {}).status === 'planned');
  return x ? (S.gr_events || []).find(e => e.id === x.event_id && !e.archived) : null; };
const GRSTATE = { ready: ['Ready', 'ok'], nearly: ['Nearly', 'warn'], not: ['Not yet', ''], unset: ['No minimum set', ''], top: ['Top belt', ''] };
const grStudents = sid => S.osStudents.filter(k => k.school_id === sid && k.status === 'active');

function vGrading(arg, eid) {
  const list = grSchools();
  if (!list.length) return head('Gradings') + '<div class="card"><p>Your school doesn’t have the Grading System yet. Ask MAM to switch it on.</p></div>';
  const s = pickSchool(list, arg), sid = s.id, lead = leads(sid);
  grNeed(sid);
  if (eid) { S.grOpen = eid; S.grTab = 'gradings'; history.replaceState(null, '', '#grading/' + sid); }
  const tabs = [['gradings', 'Gradings'], ['ready', 'Who’s ready'], ...(lead ? [['settings', 'Settings']] : [])];
  if (!tabs.some(([k]) => k === S.grTab)) S.grTab = 'gradings';
  const open = S.grTab === 'gradings' && S.grOpen && grEvents(sid).find(e => e.id === S.grOpen);
  const body = open ? grView(open) : { gradings: () => grList(sid), ready: () => grReadyList(sid), settings: () => grSettings(sid) }[S.grTab]();
  return head('Gradings', esc(brandOf(sid)), `${schoolSwitch(list, sid, 'grading')}${lead ? `<button class="btn pri" data-act="gr-edit" data-school="${sid}">Plan a grading</button>` : ''}`, ['hub/' + sid, 'My Hub'])
    + `<nav class="ih-tabs" role="tablist" aria-label="Gradings">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${S.grTab === k}" data-act="gr-tab" data-v="${k}">${t}</button>`).join('')}</nav><div>${body}</div>`;
}
function grList(sid) {
  const d = today(), all = grEvents(sid), next = all.filter(e => e.status === 'planned'), past = all.filter(e => e.status === 'done').reverse();
  const ready = grStudents(sid).filter(k => grReady(sid, k).state === 'ready' && !grInvited(k.id)).length;
  const card = e => { const xs = grEntries(e.id), yes = xs.filter(x => x.reply === 'yes').length, pass = xs.filter(x => x.result === 'pass').length;
    return `<div class="trial"><div class="t">${esc(fmtShort(e.on_date))}<br><span class="muted small">${esc(hm(e.start_time))}</span></div>
      <div class="w"><b><a href="#" data-act="gr-open" data-id="${e.id}">${esc(e.name)}</a></b><span>${esc([e.place, (e.programs || []).join(', ') || 'All programs', e.fee != null ? dollars(e.fee) : ''].filter(Boolean).join(' · '))}</span>
        <span class="muted small">${e.status === 'done' ? `${plural(pass, 'student')} passed` : `${plural(xs.length, 'student')} invited · ${yes} coming`}${e.status === 'planned' && e.on_date < d ? ' · results to finish' : ''}</span></div>
      <div class="tright"><span class="st ${e.status === 'done' ? '' : e.on_date < d ? 'warn' : 'ok'}">${e.status === 'done' ? 'Finished' : e.on_date < d ? 'To finish' : 'Coming up'}</span><button type="button" class="chip" data-act="gr-open" data-id="${e.id}">Open</button></div></div>`; };
  return `<div class="kpis">${[[next.length, 'Coming up'], [ready, 'Ready, not invited yet'], [next.reduce((n, e) => n + grEntries(e.id).filter(x => x.reply === 'waiting').length, 0), 'Waiting on a reply'], [past.reduce((n, e) => n + grEntries(e.id).filter(x => x.result === 'pass').length, 0), 'Passed so far']].map(([n, t]) => `<div class="kpi"><b>${n}</b><span>${t}</span></div>`).join('')}</div>
    <section class="card"><h2>Coming up</h2>${next.length ? `<div class="trials">${next.map(card).join('')}</div>` : `<p class="muted small">No grading planned.${leads(sid) ? ' Plan one, then invite the students who are ready.' : ''}</p>`}</section>
    ${past.length ? `<details class="card"><summary><b>Past gradings</b></summary><div class="trials">${past.map(card).join('')}</div></details>` : ''}`;
}
function grReadyList(sid) {
  const progs = [...new Set(grStudents(sid).map(k => k.program).filter(Boolean))], prog = progs.includes(S.grProg) ? S.grProg : '';
  const ks = grStudents(sid).filter(k => !prog || k.program === prog).map(k => ({ k, r: grReady(sid, k) }));
  const order = ['ready', 'nearly', 'not', 'unset', 'top'], loading = !(S.grCk || {})[sid];
  const row = ({ k, r }) => { const [t, c] = GRSTATE[r.state], pct = r.min ? Math.min(100, Math.round(r.n / r.min * 100)) : null, inv = grInvited(k.id);
    return `<div class="item"><span class="grow"><span class="t">${esc(k.name)}</span><span class="s">${esc([k.program, (k.rank || 'No belt yet') + (r.next ? ' to ' + r.next : '')].filter(Boolean).join(' · '))}</span>
      ${pct != null ? `${bar(pct)}<span class="s">${r.n} of at least ${r.min} classes${r.last ? ' since ' + fmtShort(r.last) : ''}</span>` : `<span class="s">${plural(r.n, 'class', 'classes')}${r.last ? ' since ' + fmtShort(r.last) : ''}</span>`}${inv ? `<span class="s">Invited to <a href="#" data-act="gr-open" data-id="${inv.id}">${esc(inv.name)}</a></span>` : ''}</span>${pill(t, c)}</div>`; };
  const groups = order.map(st => [st, ks.filter(x => x.r.state === st).sort((a, b) => b.r.n - a.r.n)]).filter(([, xs]) => xs.length);
  return `<p class="muted small">Classes since their last grading in MAM Hub, from the roll, against the minimum for their belt in the curriculum. ${leads(sid) ? `<a href="#ihub/${sid}">Set the minimums in the curriculum</a>.` : ''}${loading ? ' Counting classes...' : ''}</p>
    ${progs.length > 1 ? `<div class="cks">${[['', 'All programs'], ...progs.map(p => [p, p])].map(([k, n]) => `<button type="button" class="chip${k === prog ? ' pri' : ''}" data-act="gr-prog" data-v="${esc(k)}">${esc(n)}</button>`).join('')}</div>` : ''}
    ${groups.length ? groups.map(([st, xs]) => `<section class="card stack"><h2>${GRSTATE[st][0]} <span class="muted small">${xs.length}</span></h2><div class="list">${xs.map(row).join('')}</div></section>`).join('') : '<section class="card"><p class="muted small">No active students yet.</p></section>'}`;
}
function grSettings(sid) {
  const c = grCfg(sid), box = (k, l, n = 3) => `<label>${l}<textarea name="${k}" rows="${n}">${esc(c[k])}</textarea></label>`;
  return `<form class="card stack" data-form="gr-cfg" data-id="${sid}"><h2>Grading fee and payment</h2>
    <div class="two"><label>Usual fee ($)<input name="fee" type="number" min="0" step="0.01" value="${esc(c.fee ?? '')}"><small class="muted">Each grading can have its own. Includes GST.</small></label>
      <label>Show “nearly ready” at (% of the minimum)<input name="nearly" type="number" min="10" max="99" value="${esc(c.nearly)}"></label></div>
    <label>Your payment page<input name="pay_link" type="url" value="${esc(c.pay_link)}" placeholder="https://"><small class="muted">Families go here to pay the fee. Starts with https:// ${payNote(sid)}</small></label>
    ${box('bring', 'What to bring and when to arrive (new gradings start with this)', 3)}
    <h2>Floor plan</h2><div class="two"><label>Students in each row<input name="per_row" type="number" min="2" max="12" value="${esc(c.per_row)}"></label><label>Seats on the panel<input name="panel" type="number" min="1" max="8" value="${esc(c.panel)}"></label></div>
    <h2>Messages</h2><p class="muted small">Staff send these from their own phone or email. {parent}, {student}, {belt}, {school}, {date}, {time}, {place}, {fee}, {note} and {link} are filled in. No emoji.</p>
    ${box('msg_invite', 'Invitation')}${box('msg_pass', 'Passed')}${box('msg_not_yet', 'Not yet')}<div class="row"><button class="btn pri" type="submit">Save</button></div></form>`;
}
function grView(e) {
  const sid = e.school_id, lead = leads(sid), xs = grEntries(e.id), d = today(), done = e.status === 'done';
  const toMove = xs.filter(x => x.result === 'pass' && !x.belt_done), noResult = xs.filter(x => x.reply !== 'no' && !x.result).length;
  const row = x => { const [rt, rc] = GRREPLY[x.reply], res = x.result && GRRES[x.result];
    return `<div class="trial"><div class="t">${esc(x.from_belt || '')}<br><span class="muted small">to ${esc(x.to_belt)}</span></div>
      <div class="w"><b><a href="#" data-act="gr-entry" data-id="${x.id}">${esc(x.student_name)}</a></b><span>${esc([x.program, x.parent_name, x.classes != null ? plural(x.classes, 'class', 'classes') : ''].filter(Boolean).join(' · '))}</span>${x.result_note ? `<span class="muted small">${esc(x.result_note)}</span>` : ''}</div>
      <div class="tright">${res ? `<span class="st ${res[1]}">${res[0]}</span>` : `<span class="st ${rc}">${rt}</span>`}${x.reply !== 'no' && e.fee != null && Number(e.fee) > 0 ? `<span class="st ${x.paid_at ? 'ok' : 'warn'}">${x.paid_at ? 'Paid' : 'To pay'}</span>` : ''}
        <button type="button" class="chip" data-act="gr-entry" data-id="${x.id}">${!x.result && e.on_date <= d && x.reply !== 'no' ? 'Result' : 'Open'}</button></div></div>`; };
  return `<div class="row"><button class="link" data-act="gr-back">&larr; All gradings</button></div>
    <section class="card stack"><div class="row between"><h2>${esc(e.name)}</h2><span class="st ${done ? '' : 'ok'}">${done ? 'Finished' : 'Planned'}</span></div>
      <dl class="facts"><div><dt>When</dt><dd>${esc(DAYS[parse(e.on_date).getDay()] + ' ' + fmtD(e.on_date) + ', ' + hm(e.start_time) + (e.end_time ? ' to ' + hm(e.end_time) : ''))}</dd></div>
        ${e.place ? `<div><dt>Where</dt><dd>${esc(e.place)}</dd></div>` : ''}<div><dt>Programs</dt><dd>${esc((e.programs || []).join(', ') || 'All')}</dd></div>${(e.slots || []).length ? `<div><dt>Time slots</dt><dd>${e.slots.map(v => esc(grSlotName(v)) + '<br><span class="muted small">' + esc(v.belts.map(grKeyName).join(', ') || 'No belts ticked') + '</span>').join('<br>')}</dd></div>` : ''}<div><dt>Fee</dt><dd>${e.fee != null ? esc(dollars(e.fee)) : 'None'}</dd></div></dl>
      ${e.notes ? `<p class="muted small">${esc(e.notes)}</p>` : ''}
      <div class="row">${!done ? `<button class="btn pri" data-act="gr-invite" data-id="${e.id}">Invite students</button>` : ''}${xs.length ? `<button class="btn" data-act="gr-sheet" data-id="${e.id}">Print the grading sheet</button><button class="btn" data-act="gr-floor" data-id="${e.id}">Print the floor plan</button>` : ''}
        ${xs.some(x => x.result === 'pass') ? `<button class="btn" data-act="gr-certs" data-id="${e.id}">Print certificates</button>` : ''}${lead && !done ? `<button class="btn" data-act="gr-edit" data-id="${e.id}">Edit</button>` : ''}</div></section>
    ${xs.length ? ((e.slots || []).length ? [...e.slots.map(v => [grSlotName(v), xs.filter(x => grSlotOf(e, x) === v)]), ['No time slot yet', xs.filter(x => !grSlotOf(e, x))]].filter(([, ys], i) => ys.length || i < e.slots.length)
        .map(([t, ys]) => `<section class="card"><div class="row between"><h2>${esc(t)} <span class="muted small">${ys.length}</span></h2><span class="muted small">${ys.filter(x => x.reply === 'yes').length} coming · ${ys.filter(x => x.reply === 'waiting').length} no reply yet</span></div>${ys.length ? `<div class="trials">${ys.map(row).join('')}</div>` : '<p class="muted small">Nobody in this slot yet.</p>'}</section>`).join('')
      : `<section class="card"><div class="row between"><h2>Students <span class="muted small">${xs.length}</span></h2><span class="muted small">${xs.filter(x => x.reply === 'yes').length} coming · ${xs.filter(x => x.reply === 'waiting').length} no reply yet</span></div><div class="trials">${xs.map(row).join('')}</div></section>`)
      : '<section class="card"><p class="muted small">Nobody invited yet. Invite the students who are ready.</p></section>'}
    ${lead && (toMove.length || (!done && e.on_date <= d)) ? `<section class="card stack"><h2>Finish the grading</h2>
      <p class="muted small">${toMove.length ? `${plural(toMove.length, 'student')} passed and will move up to their new belt.` : 'No passes recorded yet.'}${noResult ? ` ${plural(noResult, 'student')} still ${noResult === 1 ? 'has' : 'have'} no result.` : ''} Then send each family their result.</p>
      <div class="row"><button class="btn pri" data-act="gr-finish" data-id="${e.id}">${toMove.length ? 'Move them up and finish' : 'Finish the grading'}</button></div></section>` : ''}
    ${lead && !xs.length ? `<div class="row"><button class="link" data-act="gr-archive" data-id="${e.id}">Archive this grading</button></div>` : ''}`;
}
function grEdit(sid, id) {
  const e = id ? S.gr_events.find(x => x.id === id) : null, c = grCfg(sid), progs = ((setupOf(sid) || {}).programs || []).filter(p => p.name);
  const d = e ? e.on_date : addDays(today(), 28), when = parse(d);
  modal(e ? 'Edit the grading' : 'Plan a grading', `<form class="stack" data-form="gr-save" data-school="${sid}" data-id="${e ? e.id : ''}">
    <label>Name<input name="name" required maxlength="120" value="${esc(e ? e.name : 'Grading: ' + when.toLocaleString('en-AU', { month: 'long', year: 'numeric' }))}"></label>
    <div class="two"><label>Date<input name="on_date" type="date" required value="${esc(d)}"></label><label>Where<input name="place" value="${esc(e ? e.place || '' : '')}" placeholder="e.g. Main dojo"></label></div>
    <div class="two"><label>Starts<input name="start_time" type="time" required value="${esc(e ? e.start_time : '09:00')}"></label><label>Finishes<input name="end_time" type="time" value="${esc(e ? e.end_time || '' : '12:00')}"></label></div>
    <label>Fee ($)<input name="fee" type="number" min="0" step="0.01" value="${esc(e ? e.fee ?? '' : c.fee ?? '')}"></label>
    ${progs.length ? `<fieldset class="stack"><legend>Programs grading that day <span class="muted small">(none ticked means all)</span></legend><div class="cks">${progs.map((p, i) => ck('prog_' + i, p.name, p.name, !!(e && (e.programs || []).includes(p.name)), 'checkbox')).join('')}</div></fieldset>` : ''}
    <label>For families: what to bring and when to arrive<textarea name="notes" rows="3">${esc(e ? e.notes || '' : c.bring)}</textarea></label>
    ${grSlotFields(sid, e)}
    <div class="row"><button class="btn pri" type="submit">${e ? 'Save' : 'Plan it'}</button></div></form>`, true);
}
function grSlotFields(sid, e) {
  const keys = grBeltKeys(sid, e), have = (e && e.slots) || [], rows = [...have, ...Array.from({ length: Math.max(2, 4 - have.length) }, () => ({}))];
  if (!keys.length) return '';
  return `<details class="stack"${have.length ? ' open' : ''}><summary><b>Time slots by belt</b> <span class="muted small">(optional)</span></summary>
    <p class="muted small">Split the day into slots and tick the belts in each. Each family is told their child’s time. Leave a slot’s start time empty to remove it.</p>
    ${rows.map((v, i) => `<fieldset class="stack"><legend>Slot ${i + 1}</legend><input type="hidden" name="sl_${i}_id" value="${esc(v.id || '')}">
      <div class="two"><label>Starts<input type="time" name="sl_${i}_start" value="${esc(v.start || '')}"></label><label>Finishes<input type="time" name="sl_${i}_end" value="${esc(v.end || '')}"></label></div>
      <label>Name <span class="muted small">(optional, e.g. Juniors)</span><input name="sl_${i}_label" maxlength="40" value="${esc(v.label || '')}"></label>
      <div class="cks">${keys.map((k, j) => ck(`sl_${i}_b_${j}`, k, grKeyName(k), (v.belts || []).includes(k), 'checkbox')).join('')}</div></fieldset>`).join('')}</details>`;
}
function grInvite(eid) {
  const e = S.gr_events.find(x => x.id === eid), sid = e.school_id, have = new Set(grEntries(eid).map(x => x.student_id));
  const ks = grStudents(sid).filter(k => !have.has(k.id) && (!(e.programs || []).length || e.programs.includes(k.program))).map(k => ({ k, r: grReady(sid, k) })).filter(x => x.r.next);
  const order = { ready: 0, nearly: 1, unset: 2, not: 3 };
  ks.sort((a, b) => order[a.r.state] - order[b.r.state] || String(a.k.program).localeCompare(String(b.k.program)) || a.k.name.localeCompare(b.k.name));
  if (!ks.length) return toast('Everyone in these programs is already invited, or there’s nobody to invite.');
  modal('Invite students', `<form class="stack" data-form="gr-add" data-id="${eid}"><p class="muted small">Students who are ready are ticked. Tick anyone else your instructors say is ready.</p>
    <div class="list">${ks.map(({ k, r }) => `<label class="item"><input type="checkbox" name="k_${k.id}"${r.state === 'ready' ? ' checked' : ''}><span class="grow"><span class="t">${esc(k.name)}</span><span class="s">${esc([k.program, (k.rank || 'No belt yet') + ' to ' + r.next, r.min != null ? r.n + ' of ' + r.min + ' classes' : plural(r.n, 'class', 'classes')].filter(Boolean).join(' · '))}</span></span>${pill(...GRSTATE[r.state])}</label>`).join('')}</div>
    <div class="row"><button class="btn pri" type="submit">Invite the ticked students</button></div></form>`, true);
}
function grEntry(id) {
  const x = S.gr_entries.find(r => r.id === id); if (!x) return;
  const e = S.gr_events.find(v => v.id === x.event_id) || {}, sid = x.school_id, locked = x.belt_done, [rt, rc] = GRREPLY[x.reply];
  const cur = (S.ih_curriculum || []).find(c => c.school_id === sid && c.program === x.program && c.belt === x.from_belt), parts = ((cur && cur.sections) || []).map(s => s.name).filter(Boolean);
  const fact = (t, v) => (v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '');
  modal(`${x.student_name}: ${x.from_belt || 'No belt'} to ${x.to_belt}`, `<div class="stack"><div class="row between"><span class="st ${rc}">${rt}</span>${x.result ? `<span class="st ${GRRES[x.result][1]}">${GRRES[x.result][0]}</span>` : ''}</div>
    <dl class="facts">${fact('Grading', esc(e.name + ', ' + fmtD(e.on_date) + ', ' + hm(grWhen(e, x))))}${fact('Program', esc(x.program))}${fact('Classes', x.classes != null ? esc(String(x.classes)) + ' since their last grading' : '')}
      ${fact('Parent', esc(x.parent_name))}${fact('Mobile', x.mobile ? `<a href="tel:${esc(x.mobile)}">${esc(x.mobile)}</a>` : '')}${fact('Email', x.email ? `<a href="mailto:${esc(x.email)}">${esc(x.email)}</a>` : '')}${fact('Fee', e.fee != null && Number(e.fee) > 0 ? esc(dollars(e.fee) + (x.paid_at ? ', paid' : ', not paid yet')) : '')}</dl>
    ${(e.slots || []).length && !x.result ? `<label>Time slot<select data-act="gr-slot" data-id="${id}"><option value="">${esc((((e.slots || []).find(v => (v.belts || []).includes(grKey(x)))) ? 'For their belt: ' + grSlotName(e.slots.find(v => v.belts.includes(grKey(x)))) : 'None for their belt'))}</option>${e.slots.map(v => `<option value="${esc(v.id)}"${x.slot === v.id ? ' selected' : ''}>${esc(grSlotName(v))}</option>`).join('')}</select></label>` : ''}
    ${!x.result ? `<div class="row"><button class="btn" data-act="gr-msg" data-id="${id}" data-v="invite">Send the invitation</button>${x.reply !== 'yes' ? `<button class="btn" data-act="gr-reply" data-id="${id}" data-v="yes">They’re coming</button>` : ''}${x.reply !== 'no' ? `<button class="btn" data-act="gr-reply" data-id="${id}" data-v="no">They can’t come</button>` : ''}
      ${!x.paid_at && e.fee != null && Number(e.fee) > 0 ? `<button class="btn" data-act="gr-paid" data-id="${id}">Paid</button>` : ''}</div>` : ''}
    <form class="stack" data-form="gr-result" data-id="${id}"><h3>Result</h3>
      ${locked ? `<p class="muted small">${esc(x.student_name)} has moved up to ${esc(x.to_belt)}. The result can’t be changed now.</p>` : `<div class="cks">${Object.entries(GRRES).map(([k, [t]]) => ck('result', k, t, x.result === k, 'radio')).join('')}</div>`}
      ${parts.length ? `<div class="stack"><span class="muted small">The syllabus for ${esc(x.from_belt)}</span>${parts.map((p, i) => `<label class="two">${esc(p)}<select name="part_${i}" data-part="${esc(p)}"${locked ? ' disabled' : ''}><option value="">Not marked</option><option value="ok"${(x.scores || {})[p] === 'ok' ? ' selected' : ''}>Good</option><option value="work"${(x.scores || {})[p] === 'work' ? ' selected' : ''}>Keep working on it</option></select></label>`).join('')}</div>` : ''}
      <label>A note for the family <span class="muted small">(shows on their page and in the message)</span><textarea name="result_note" rows="2"${locked ? ' readonly' : ''}>${esc(x.result_note || '')}</textarea></label>
      <label>Staff notes<textarea name="staff_notes" rows="2">${esc(x.staff_notes || '')}</textarea></label>
      <div class="row"><button class="btn pri" type="submit">Save</button>${x.result && x.result !== 'absent' ? `<button type="button" class="btn" data-act="gr-msg" data-id="${id}" data-v="result">Send the result</button>` : ''}</div></form>
    <div class="row between"><a class="small" href="${esc(grLink(sid, x.token))}" target="_blank" rel="noopener">The family’s page</a>${!x.result ? `<button class="link" data-act="gr-drop" data-id="${id}">Take off this grading</button>` : ''}</div></div>`, true);
}
function grMsg(x, kind) {
  const sid = x.school_id, e = S.gr_events.find(v => v.id === x.event_id) || {}, link = grLink(sid, x.token), c = grCfg(sid);
  const key = kind === 'invite' ? 'msg_invite' : x.result === 'pass' ? 'msg_pass' : 'msg_not_yet';
  const text = String(c[key]).replace(/\{parent\}/g, String(x.parent_name || '').split(' ')[0] || 'there').replace(/\{student\}/g, x.student_name.split(' ')[0]).replace(/\{belt\}/g, grBelt(x.to_belt))
    .replace(/\{school\}/g, brandOf(sid)).replace(/\{date\}/g, DAYS[parse(e.on_date).getDay()] + ' ' + fmtD(e.on_date)).replace(/\{time\}/g, hm(grWhen(e, x))).replace(/\{place\}/g, e.place || '')
    .replace(/\{fee\}/g, e.fee != null ? dollars(e.fee) : '').replace(/\{note\}/g, (x.result_note || '').trim()).replace(/\{link\}/g, link).replace(/[ \t]{2,}/g, ' ').replace(/ ([.,])/g, '$1');
  S.linkTo = { mobile: x.mobile || '', email: x.email || '', subject: brandOf(sid), link };
  modal('Send a message', `<div class="stack"><p class="muted small">Send it from your own phone or email. Nothing is sent from MAM Hub. You can change the words before you send.</p>
    <label>Message<textarea id="linkText" rows="4">${esc(text)}</textarea></label>
    <div class="row">${x.mobile ? `<button class="btn pri" data-act="link-send" data-v="sms">Text ${esc(x.mobile)}</button>` : ''}${x.email ? '<button class="btn" data-act="link-send" data-v="mail">Email</button>' : ''}<button class="btn" data-act="link-send" data-v="copy">Copy message</button></div></div>`);
}
// Printing: a page of its own, with the school's name and logo (never MAM's).
function grPrint(title, css, body) {
  const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print.');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:system-ui,sans-serif;color:#111;margin:0}${css}</style></head><body>${body}</body></html>`);
  w.document.close();
  const go = () => setTimeout(() => w.print(), 200); if (w.document.readyState === 'complete') go(); else w.addEventListener('load', go);
}
function grCerts(eid) {
  const e = S.gr_events.find(v => v.id === eid), sid = e.school_id, st = setupOf(sid) || {}, xs = grEntries(eid).filter(x => x.result === 'pass');
  grPrint('Certificates', '@page{size:A4 landscape;margin:0}.c{box-sizing:border-box;width:297mm;height:210mm;padding:22mm;page-break-after:always;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;border:6mm solid ' + esc(st.colour || '#111') + '}.c img{max-height:30mm;margin-bottom:8mm}.c h1{font-size:34pt;margin:0 0 6mm;letter-spacing:.04em}.c .n{font-size:30pt;font-weight:700;margin:6mm 0}.c .b{font-size:24pt;font-weight:700;margin:4mm 0 10mm}.c p{font-size:14pt;margin:2mm}.sig{display:flex;gap:30mm;margin-top:16mm}.sig div{border-top:1px solid #111;width:70mm;padding-top:2mm;font-size:11pt}',
    xs.map(x => `<div class="c">${st.logo_url ? `<img src="${esc(st.logo_url)}" alt="">` : ''}<h1>${esc(brandOf(sid))}</h1><p>This certifies that</p><div class="n">${esc(x.student_name)}</div><p>has been awarded the rank of</p><div class="b">${esc(grBelt(x.to_belt))}</div>
      <p>${esc(x.program ? x.program + ', ' : '')}${esc(fmtD(e.on_date))}</p><div class="sig"><div>Chief instructor</div><div>Date</div></div></div>`).join(''));
}
// The floor plan: one page per time slot. The panel at the front, students lined up in rows facing the panel,
// highest belt at the right end of the front row (as the students face the panel), families at the back. Printed with the school's name only.
const GR_COLOURS = [['white', '#ffffff'], ['yellow', '#f5d000'], ['orange', '#f08a00'], ['green', '#1f9d3a'], ['blue', '#1f5fd1'], ['purple', '#7b3fc4'], ['red', '#d1271f'], ['brown', '#7a4a1f'], ['grey', '#8a8a8a'], ['gray', '#8a8a8a'], ['black', '#111111'], ['pink', '#ef7fb0']];
const grColour = b => { const m = GR_COLOURS.find(([k]) => new RegExp('\\b' + k + '\\b', 'i').test(b || '')); return m ? m[1] : '#cccccc'; };
function grFloor(eid) {
  const e = S.gr_events.find(v => v.id === eid), sid = e.school_id, c = grCfg(sid), per = Math.min(12, Math.max(2, Number(c.per_row) || 6)), panel = Math.min(8, Math.max(1, Number(c.panel) || 3));
  const xs = grEntries(eid).filter(x => x.reply !== 'no' && x.result !== 'absent');
  const groups = (e.slots || []).length ? [...e.slots.map(v => [grSlotName(v), xs.filter(x => grSlotOf(e, x) === v)]), ['No time slot', xs.filter(x => !grSlotOf(e, x))]].filter(([, ys]) => ys.length) : [[hm(e.start_time), xs]];
  const page = ([t, ys]) => {
    const order = ys.slice().sort((a, b) => (a.program || '').localeCompare(b.program || '') || grRankI(sid, b) - grRankI(sid, a) || a.student_name.localeCompare(b.student_name));
    const rows = []; for (let i = 0; i < order.length; i += per) rows.push(order.slice(i, i + per));
    return `<section class="pg"><div class="top"><h1>${esc(brandOf(sid))}: ${esc(e.name)}</h1><p>${esc(DAYS[parse(e.on_date).getDay()] + ' ' + fmtD(e.on_date))} · ${esc(t)}${e.place ? ' · ' + esc(e.place) : ''} · ${plural(ys.length, 'student')}</p></div>
      <div class="panel">${Array.from({ length: panel }, (_, i) => `<span>Panel ${i + 1}</span>`).join('')}</div><div class="table">Panel table</div>
      <div class="mat"><div class="flag">Front of the mat</div>${rows.map((r, i) => `<div class="row"><b class="rn">Row ${i + 1}</b>${r.slice().reverse().map((x, j) => `<div class="st"><span class="belt" style="background:${grColour(x.from_belt)}"></span><em>${i * per + r.length - j}</em><b>${esc(x.student_name)}</b><span>${esc(x.from_belt || 'No belt')} to ${esc(x.to_belt)}</span>${x.program ? `<i>${esc(x.program)}</i>` : ''}</div>`).join('')}</div>`).join('') || '<p>No students.</p>'}</div>
      <div class="wait">Waiting and warm-up area</div><div class="fam">Families watching</div><p class="key">Students face the panel. Highest belt at the right end of the front row, as the students see it; each row lines up behind the one in front.</p></section>`; };
  grPrint('Floor plan', `@page{size:A4 landscape;margin:10mm}.pg{page-break-after:always;font-size:10pt}.pg:last-child{page-break-after:auto}h1{font-size:16pt;margin:0}.top p{margin:1mm 0 4mm;color:#444}
    .panel{display:flex;justify-content:center;gap:6mm}.panel span{border:1px solid #333;border-radius:50%;width:18mm;height:18mm;display:flex;align-items:center;justify-content:center;font-size:8pt}
    .table{margin:2mm auto 4mm;width:${Math.max(60, panel * 26)}mm;border:2px solid #111;text-align:center;padding:2mm;font-weight:700}
    .mat{border:2px dashed #555;padding:4mm;position:relative;min-height:60mm}.flag{position:absolute;top:-3mm;left:50%;transform:translateX(-50%);background:#fff;padding:0 2mm;font-size:8pt;color:#555}
    .row{display:flex;justify-content:center;gap:3mm;margin:3mm 0;align-items:stretch}.rn{width:14mm;font-size:8pt;color:#555;align-self:center}
    .st{border:1.5px solid #222;border-radius:2mm;padding:1.5mm 1.5mm 1.5mm 4mm;width:32mm;display:flex;flex-direction:column;font-size:8pt;position:relative;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .st .belt{position:absolute;left:0;top:0;bottom:0;width:2.5mm;border-right:1px solid #222}.st em{position:absolute;right:1.5mm;top:1mm;font-style:normal;font-weight:700;color:#777}.st b{font-size:9.5pt;padding-right:5mm}.st i{color:#555}
    .wait{margin-top:4mm;border:1px solid #999;padding:2mm;text-align:center;color:#555}.fam{margin-top:3mm;border:1px solid #999;padding:4mm;text-align:center;font-weight:700;background:#f3f3f3}.key{color:#555;font-size:8pt}`,
    groups.map(page).join(''));
}
function grSheet(eid) {
  const e = S.gr_events.find(v => v.id === eid), sid = e.school_id, xs = grEntries(eid).filter(x => x.reply !== 'no');
  const groups = groupBy(xs.slice().sort((a, b) => ((grSlotOf(e, a) || {}).start || '').localeCompare((grSlotOf(e, b) || {}).start || '')), x => ((grSlotOf(e, x) || {}).start || '') + '|' + (x.program || '') + '|' + (x.from_belt || ''));
  grPrint('Grading sheet', '@page{size:A4;margin:12mm}h1{font-size:18pt;margin:0}h2{font-size:13pt;margin:8mm 0 2mm}p{margin:1mm 0 4mm;color:#444}table{width:100%;border-collapse:collapse;font-size:10pt}th,td{border:1px solid #999;padding:2mm;text-align:left;vertical-align:top}th{background:#eee}td.x{width:16mm}',
    `<h1>${esc(brandOf(sid))}: ${esc(e.name)}</h1><p>${esc(DAYS[parse(e.on_date).getDay()] + ' ' + fmtD(e.on_date) + ', ' + hm(e.start_time))}${e.place ? ', ' + esc(e.place) : ''}</p>`
    + Object.entries(groups).map(([k, rows]) => { const [at, prog, belt] = k.split('|'), cur = (S.ih_curriculum || []).find(c => c.school_id === sid && c.program === prog && c.belt === belt), parts = ((cur && cur.sections) || []).map(s => s.name).filter(Boolean);
      return `<h2>${at ? esc(hm(at)) + ' · ' : ''}${esc([prog, (belt || 'No belt') + ' to ' + rows[0].to_belt].filter(Boolean).join(': '))}</h2><table><tr><th>Student</th>${parts.map(p => `<th>${esc(p)}</th>`).join('')}<th>Result</th><th>Notes</th></tr>
        ${rows.map(x => `<tr><td>${esc(x.student_name)}</td>${parts.map(() => '<td class="x"></td>').join('')}<td class="x"></td><td style="width:45mm"></td></tr>`).join('')}</table>`; }).join(''));
}
Object.assign(HUB_ACT, {
  'gr-tab': el => { S.grTab = el.dataset.v; S.grOpen = null; draw(); },
  'gr-open': el => { S.grOpen = el.dataset.id; S.grTab = 'gradings'; draw(); scrollTo(0, 0); },
  'gr-back': () => { S.grOpen = null; draw(); },
  'gr-prog': el => { S.grProg = el.dataset.v; draw(); },
  'gr-edit': el => grEdit(el.dataset.school || (S.gr_events.find(x => x.id === el.dataset.id) || {}).school_id, el.dataset.id),
  'gr-invite': el => grInvite(el.dataset.id),
  'gr-entry': el => grEntry(el.dataset.id),
  'gr-msg': el => grMsg(S.gr_entries.find(x => x.id === el.dataset.id), el.dataset.v),
  'gr-sheet': el => grSheet(el.dataset.id),
  'gr-floor': el => grFloor(el.dataset.id),
  'gr-certs': el => grCerts(el.dataset.id),
  'gr-reply': el => busy(el, async () => { await DB.update('gr_entries', { id: el.dataset.id }, { reply: el.dataset.v, replied_at: new Date().toISOString() }); await refresh(); grEntry(el.dataset.id); toast('Saved'); }),
  'gr-paid': el => busy(el, async () => { await DB.update('gr_entries', { id: el.dataset.id }, { paid_at: new Date().toISOString() }); await refresh(); grEntry(el.dataset.id); toast('Marked paid'); }),
  'gr-drop': el => busy(el, async () => { const x = S.gr_entries.find(r => r.id === el.dataset.id); if (!confirm(`Take ${x.student_name} off this grading?`)) return;
    await DB.update('gr_entries', { id: x.id }, { archived: true }); close(); await refresh(); toast('Taken off'); }),
  'gr-archive': el => busy(el, async () => { if (!confirm('Archive this grading?')) return; await DB.update('gr_events', { id: el.dataset.id }, { archived: true }); S.grOpen = null; await refresh(); toast('Archived'); }),
  'gr-finish': el => busy(el, async () => { const e = S.gr_events.find(v => v.id === el.dataset.id), up = grEntries(e.id).filter(x => x.result === 'pass' && !x.belt_done);
    if (!confirm(up.length ? `Move ${plural(up.length, 'student')} up to their new belt and finish the grading?` : 'Finish the grading?')) return;
    for (const x of up) await DB.rpc('grade_up', { p_entry: x.id });
    await DB.update('gr_events', { id: e.id }, { status: 'done', done_at: new Date().toISOString() }); await refresh(); toast(up.length ? `${plural(up.length, 'student')} moved up` : 'Finished'); })
});
Object.assign(HUB_FORMS, {
  'gr-cfg': async (f, d) => { const sid = f.dataset.id, cur = ((S.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {};
    if (d.pay_link && !/^https:\/\//.test(d.pay_link)) throw new Error('The payment page needs to start with https://');
    if (hasEmoji(d.bring + d.msg_invite + d.msg_pass + d.msg_not_yet)) throw new Error('Take out the emoji: they can’t be saved.');
    const grading = { ...(cur.grading || {}), fee: d.fee === '' ? null : Math.max(0, Number(d.fee)), nearly: Math.min(99, Math.max(10, Math.round(Number(d.nearly) || 75))), pay_link: d.pay_link, per_row: Math.min(12, Math.max(2, Math.round(Number(d.per_row) || 6))), panel: Math.min(8, Math.max(1, Math.round(Number(d.panel) || 3))), bring: d.bring, msg_invite: d.msg_invite, msg_pass: d.msg_pass, msg_not_yet: d.msg_not_yet };
    await DB.upsert('hub_config', { school_id: sid, cfg: { ...cur, grading } }, 'school_id'); await refresh(); toast('Grading settings saved'); },
  'gr-save': async (f, d) => { const sid = f.dataset.school, programs = Object.keys(d).filter(k => k.startsWith('prog_')).map(k => d[k]);
    if (d.end_time && d.end_time <= d.start_time) throw new Error('The finish time needs to be after the start.');
    if (hasEmoji(d.name + d.notes)) throw new Error('Take out the emoji: they can’t be saved.');
    const slots = [], seen = {};
    for (let i = 0; d['sl_' + i + '_id'] !== undefined; i++) {
      const st = d[`sl_${i}_start`], en = d[`sl_${i}_end`]; if (!st) continue;
      if (en && en <= st) throw new Error(`Slot ${i + 1} needs to finish after it starts.`);
      const belts = Object.keys(d).filter(k => k.startsWith(`sl_${i}_b_`)).map(k => d[k]);
      belts.forEach(b => { if (seen[b]) throw new Error(`${grKeyName(b)} is in two slots. Tick it in one.`); seen[b] = 1; });
      slots.push({ id: d[`sl_${i}_id`] || Math.random().toString(36).slice(2, 10), start: st.padStart(5, '0'), end: en ? en.padStart(5, '0') : null, label: (d[`sl_${i}_label`] || '').trim(), belts });
    }
    slots.sort((a, b) => a.start.localeCompare(b.start));
    if (hasEmoji(slots.map(v => v.label).join(' '))) throw new Error('Take out the emoji: they can’t be saved.');
    const row = { name: d.name, on_date: d.on_date, start_time: (slots[0] ? slots[0].start : d.start_time).padStart(5, '0'), end_time: d.end_time ? d.end_time.padStart(5, '0') : null, place: d.place || null, fee: d.fee === '' ? null : Math.max(0, Number(d.fee)), programs, notes: d.notes || null, slots };
    const e = f.dataset.id ? (await DB.update('gr_events', { id: f.dataset.id }, row))[0] : await DB.insert('gr_events', { school_id: sid, ...row });
    close(); S.grOpen = e.id; S.grTab = 'gradings'; await refresh(); toast(f.dataset.id ? 'Saved' : 'Grading planned'); },
  'gr-add': async (f, d) => { const e = S.gr_events.find(v => v.id === f.dataset.id), sid = e.school_id, ids = Object.keys(d).filter(k => k.startsWith('k_')).map(k => k.slice(2));
    if (!ids.length) throw new Error('Tick at least one student.');
    for (const kid of ids) { const k = S.osStudents.find(x => x.id === kid), r = grReady(sid, k), fam = famOf(k.family_id);
      const old = (S.gr_entries || []).find(x => x.event_id === e.id && x.student_id === k.id); // taken off before: put them back
      if (old) { await DB.update('gr_entries', { id: old.id }, { archived: false, from_belt: k.rank || null, to_belt: r.next, classes: r.n }); continue; }
      await DB.insert('gr_entries', { school_id: sid, event_id: e.id, student_id: k.id, student_name: k.name.replace(/\s*\(sample\)$/, ''), parent_name: famName(fam) || k.parent_name || null,
        mobile: (fam && fam.mobile) || k.phone || null, email: (fam && fam.email) || k.email || null, program: k.program || null, from_belt: k.rank || null, to_belt: r.next, classes: r.n }); }
    close(); await refresh(); toast(`${plural(ids.length, 'student')} invited. Send each family their invitation.`); },
  'gr-result': async (f, d) => { const x = S.gr_entries.find(r => r.id === f.dataset.id);
    if (hasEmoji((d.result_note || '') + (d.staff_notes || ''))) throw new Error('Take out the emoji: they can’t be saved.');
    if (x.belt_done) { await DB.update('gr_entries', { id: x.id }, { staff_notes: d.staff_notes || null }); await refresh(); toast('Saved'); return grEntry(x.id); }
    const scores = {}; f.querySelectorAll('[data-part]').forEach(s => { if (s.value) scores[s.dataset.part] = s.value; });
    await DB.update('gr_entries', { id: x.id }, { result: d.result || null, scores, result_note: d.result_note || null, staff_notes: d.staff_notes || null, ...(d.result && d.result !== 'absent' && x.reply === 'waiting' ? { reply: 'yes' } : {}) });
    await refresh(); toast('Saved'); grEntry(x.id); }
});

// ---------- Kids Curriculum Library (done for you): MAM's full-year kids plans, set up for each school ----------
const KC_AGES = [['little', 'Ages 3 to 5'], ['kids', 'Ages 6 to 9'], ['juniors', 'Ages 10 to 13']];
const KC_PARTS = [['warmup', 'Warm-up'], ['drills', 'Skill and drills'], ['game', 'Game'], ['chat', 'Mat chat'], ['cooldown', 'Cool-down'], ['gear', 'Gear']];
const kcAge = a => (KC_AGES.find(x => x[0] === a) || [, a])[1];
const kcSchools = () => (isMam() ? [] : schoolsOf(S.me.id).filter(x => x.s.status !== 'ended' && hasSys(x.s.id, 'kids_curriculum') && can(x.s.id, 'kids_curriculum')).map(x => x.s));
const kcSetup = sid => (S.kc_setup || []).find(x => x.school_id === sid);
const kcPlans = (sid, prog) => (S.kc_plans || []).filter(p => p.school_id === sid && !p.archived && (!prog || p.program === prog));
const kcProgs = sid => { const st = kcSetup(sid); return st && st.loaded_at ? Object.entries(st.map || {}).filter(([, a]) => KC_AGES.some(x => x[0] === a)).map(([name, age]) => ({ name, age })) : []; };
const kcMon = d => addDays(d, (8 - parse(d).getDay()) % 7);
const kcTermsDefault = () => { const t = today(), y = Number(t.slice(0, 4)) + (Number(t.slice(5, 7)) >= 11 ? 1 : 0);
  return ['02-01', '04-26', '07-19', '10-11'].map(md => ({ start: kcMon(`${y}-${md}`), weeks: 10 })); };
const kcDate = (sid, term, week) => { const t = ((kcSetup(sid) || {}).terms || [])[term - 1]; return t ? addDays(t.start, (week - 1) * 7) : ''; };
// Which term and week it is now, from the school's term dates. In the holidays: week 1 of the next term.
function kcNow(sid) {
  const ts = (kcSetup(sid) || {}).terms || [], d = today();
  for (let i = 0; i < ts.length; i++) { const end = addDays(ts[i].start, ts[i].weeks * 7);
    if (d < ts[i].start) return { term: i + 1, week: 1, gap: ts[i].start };
    if (d < end) return { term: i + 1, week: Math.floor((parse(d) - parse(ts[i].start)) / 6048e5) + 1 }; }
  return { term: ts.length || 1, week: (ts[ts.length - 1] || {}).weeks || 1, after: true };
}
const kcPos = sid => (S.kcPos || {})[sid] || kcNow(sid);
function kcStep(sid, n) {
  const ts = (kcSetup(sid) || {}).terms || [], p = { ...kcPos(sid) }; p.gap = p.after = undefined; p.week += n;
  if (p.week < 1) { if (p.term > 1) { p.term--; p.week = ts[p.term - 1].weeks; } else p.week = 1; }
  if (p.week > ts[p.term - 1].weeks) { if (p.term < ts.length) { p.term++; p.week = 1; } else p.week = ts[p.term - 1].weeks; }
  S.kcPos = { ...(S.kcPos || {}), [sid]: p };
}
const kcCard = (p, sid, edit) => `<section class="card stack kc-plan"><div class="row between"><div><h2>${esc(p.program)}: ${esc(p.title)}</h2>
    <span class="muted small">${esc(kcAge(p.age))} · Term ${p.term}, week ${p.week}${kcDate(sid, p.term, p.week) ? ' · week of ' + esc(fmtShort(kcDate(sid, p.term, p.week))) : ''}${p.focus ? ' · ' + esc(p.focus) : ''}</span></div>
    ${edit ? `<button type="button" class="chip" data-act="kc-edit" data-id="${p.id}">Edit</button>` : ''}</div>
  <dl class="facts kc">${KC_PARTS.filter(([k]) => p[k]).map(([k, l]) => `<div><dt>${l}</dt><dd>${esc(p[k])}</dd></div>`).join('')}</dl>
  ${p.notes ? `<p class="small"><b>Our notes:</b> ${esc(p.notes)}</p>` : ''}</section>`;

function vKc(arg) {
  const list = kcSchools();
  if (!list.length) return head('Kids curriculum') + '<div class="card"><p>Your school doesn’t have the Kids Curriculum Library yet. Ask MAM about it on the Add-ons page.</p></div>';
  const s = pickSchool(list, arg), sid = s.id, lead = leads(sid), st = kcSetup(sid), progs = kcProgs(sid);
  const tabs = [['week', 'This week'], ['year', 'Full year'], ...(lead ? [['setup', 'Setup']] : [])];
  if (!st || !st.loaded_at) S.kcTab = lead ? 'setup' : 'week';
  if (!tabs.some(([k]) => k === S.kcTab)) S.kcTab = 'week';
  const body = !st || !st.loaded_at ? (lead ? kcSetupForm(sid) : '<section class="card"><p>MAM is setting up your kids curriculum. Your plans will show here once it’s done.</p></section>')
    : { week: () => kcWeek(sid), year: () => kcYear(sid), setup: () => kcSetupForm(sid) }[S.kcTab]();
  return head('Kids curriculum', esc(brandOf(sid)) + (progs.length ? ' · ' + esc(progs.map(p => p.name).join(', ')) : ''), schoolSwitch(list, sid, 'kc'), ['hub/' + sid, 'My Hub'])
    + (st && st.loaded_at ? `<nav class="ih-tabs" role="tablist" aria-label="Kids curriculum">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${S.kcTab === k}" data-act="kc-tab" data-v="${k}">${t}</button>`).join('')}</nav>` : '') + `<div>${body}</div>`;
}
function kcWeek(sid) {
  const p = kcPos(sid), lead = leads(sid), progs = kcProgs(sid), d = kcDate(sid, p.term, p.week);
  const plans = progs.map(g => kcPlans(sid, g.name).find(x => x.term === p.term && x.week === p.week) || { missing: true, program: g.name });
  const now = kcNow(sid), isNow = now.term === p.term && now.week === p.week;
  return `<section class="card row between"><div><b>Term ${p.term}, week ${p.week}</b><br><span class="muted small">${d ? 'Week of ' + esc(fmtD(d)) : ''}${isNow && now.gap ? ' · holidays now, term starts ' + esc(fmtShort(now.gap)) : isNow && !now.after ? ' · this week' : ''}</span></div>
    <div class="row"><button class="btn" data-act="kc-step" data-v="-1" data-school="${sid}" aria-label="Last week">&larr;</button>${isNow ? '' : `<button class="btn" data-act="kc-now" data-school="${sid}">This week</button>`}<button class="btn" data-act="kc-step" data-v="1" data-school="${sid}" aria-label="Next week">&rarr;</button>
      <button class="btn pri" data-act="kc-print" data-school="${sid}">Print</button></div></section>
    ${plans.map(x => x.missing ? `<section class="card"><h2>${esc(x.program)}</h2><p class="muted small">No plan for this week.${lead ? ' Add one from the full year.' : ''}</p></section>` : kcCard(x, sid, lead)).join('') || '<section class="card"><p class="muted small">No programs are set up yet.</p></section>'}`;
}
function kcYear(sid) {
  const progs = kcProgs(sid), prog = progs.some(g => g.name === S.kcProg) ? S.kcProg : (progs[0] || {}).name, lead = leads(sid), ts = (kcSetup(sid) || {}).terms || [], cur = kcNow(sid);
  const ps = kcPlans(sid, prog);
  return `${progs.length > 1 ? `<div class="cks">${progs.map(g => `<button type="button" class="chip${g.name === prog ? ' pri' : ''}" data-act="kc-prog" data-v="${esc(g.name)}">${esc(g.name)}</button>`).join('')}</div>` : ''}
    ${ts.map((t, i) => { const xs = ps.filter(x => x.term === i + 1).sort((a, b) => a.week - b.week), focus = (xs[0] || {}).focus;
      return `<details class="card"${cur.term === i + 1 ? ' open' : ''}><summary><b>Term ${i + 1}</b> <span class="muted small">${esc(fmtShort(t.start))} · ${t.weeks} weeks${focus ? ' · ' + esc(focus) : ''}</span></summary>
        <div class="list">${Array.from({ length: t.weeks }, (_, w) => { const x = xs.find(v => v.week === w + 1), here = cur.term === i + 1 && cur.week === w + 1 && !cur.gap;
          return `<div class="item"><span class="grow"><span class="t">Week ${w + 1}: ${x ? esc(x.title) : '<span class="muted">No plan</span>'}</span><span class="s">${esc(fmtShort(addDays(t.start, w * 7)))}${x && x.chat ? ' · ' + esc(x.chat.split(':')[0]) : ''}${x && x.notes ? ' · has notes' : ''}</span></span>
            ${here ? pill('This week', 'ok') : ''}${x ? `<button type="button" class="chip" data-act="kc-open" data-id="${x.id}">Open</button>` : lead ? `<button type="button" class="chip" data-act="kc-edit" data-school="${sid}" data-prog="${esc(prog)}" data-term="${i + 1}" data-week="${w + 1}">Add</button>` : ''}</div>`; }).join('')}</div></details>`; }).join('')}`;
}
function kcSetupForm(sid, inModal) {
  const st = kcSetup(sid) || {}, terms = (st.terms || []).length === 4 ? st.terms : kcTermsDefault(), map = st.map || {};
  const progs = ((setupOf(sid) || {}).programs || []).filter(p => p.name);
  const guess = n => /little|tiny|mini|cub|3|4|5/i.test(n) ? 'little' : /junior|teen|youth|10|13/i.test(n) ? 'juniors' : /kid|child|6|9/i.test(n) ? 'kids' : '';
  return `<form class="${inModal ? '' : 'card '}stack" data-form="kc-setup" data-id="${sid}">${inModal ? '' : '<h2>Set up your kids curriculum</h2>'}
    <p class="muted small">Pick the age group for each kids program, and your term dates. Each program gets a full year of plans (4 terms of 10 weeks) to use and change as you like. Changing a program’s age group later swaps its plans for the new age group’s; your old ones are archived.</p>
    <h3>Programs</h3>${progs.length ? progs.map((p, i) => { const v = p.name in map ? map[p.name] : guess(p.name);
      return `<label>${esc(p.name)}<input type="hidden" name="pn_${i}" value="${esc(p.name)}"><select name="pa_${i}"><option value="">Not a kids program</option>${KC_AGES.map(([k, l]) => `<option value="${k}"${v === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`; }).join('')
      : '<p class="muted small">Add the school’s programs in its setup first.</p>'}
    <h3>Term dates</h3><div class="two">${terms.map((t, i) => `<label>Term ${i + 1} starts<input type="date" name="ts_${i}" value="${esc(t.start)}" required></label><label>Weeks in term ${i + 1}<input type="number" name="tw_${i}" min="1" max="12" value="${esc(t.weeks)}" required></label>`).join('')}</div>
    <div class="row"><button class="btn pri" type="submit">${st.loaded_at ? 'Save' : 'Set it up'}</button></div></form>`;
}
function kcEdit(id, sid, prog, term, week) {
  const p = id ? S.kc_plans.find(x => x.id === id) : { school_id: sid, program: prog, term: Number(term), week: Number(week), title: '', focus: (kcPlans(sid, prog).find(x => x.term === Number(term)) || {}).focus || '' };
  const box = (k, l, n = 2) => `<label>${l}<textarea name="${k}" rows="${n}">${esc(p[k] || '')}</textarea></label>`;
  modal(`${esc(p.program)}: term ${p.term}, week ${p.week}`, `<form class="stack" data-form="kc-save" data-id="${p.id || ''}" data-school="${p.school_id}" data-prog="${esc(p.program)}" data-term="${p.term}" data-week="${p.week}">
    <label>Title<input name="title" required maxlength="120" value="${esc(p.title)}"></label><label>Term focus<input name="focus" value="${esc(p.focus || '')}"></label>
    ${KC_PARTS.map(([k, l]) => box(k, l, k === 'drills' ? 3 : 2)).join('')}${box('notes', 'Our notes (only your team sees these)')}
    <div class="row"><button class="btn pri" type="submit">Save</button>${p.id ? `<button type="button" class="link" data-act="kc-archive" data-id="${p.id}">Archive this plan</button>` : ''}</div></form>`, true);
}
function kcPrint(sid) {
  const p = kcPos(sid), plans = kcProgs(sid).map(g => kcPlans(sid, g.name).find(x => x.term === p.term && x.week === p.week)).filter(Boolean);
  if (!plans.length) return toast('No plans this week to print.');
  grPrint(`Lesson plans: term ${p.term}, week ${p.week}`, '.pl{page-break-after:always;padding:28px 36px}.pl:last-child{page-break-after:auto}h1{font-size:22px;margin:0 0 4px}.sub{color:#555;margin:0 0 18px}dt{font-weight:700;margin-top:12px}dd{margin:4px 0 0}.n{border-top:1px solid #ccc;margin-top:18px;padding-top:8px}',
    plans.map(x => `<div class="pl"><h1>${esc(x.program)}: ${esc(x.title)}</h1><p class="sub">${esc(brandOf(sid))} · Term ${x.term}, week ${x.week} · ${esc(kcAge(x.age))}${x.focus ? ' · ' + esc(x.focus) : ''}</p>
      <dl>${KC_PARTS.filter(([k]) => x[k]).map(([k, l]) => `<dt>${l}</dt><dd>${esc(x[k])}</dd>`).join('')}</dl>${x.notes ? `<p class="n"><b>Notes:</b> ${esc(x.notes)}</p>` : ''}<p class="n">Instructor: ____________________ &nbsp; Students: ______</p></div>`).join(''));
}
// MAM's side, in Hub content: the schools to set up (the done-for-you part) and the library itself.
function kcMamTab() {
  const adm = isMamAdmin(), ss = S.schools.filter(s => s.status !== 'ended' && hasSys(s.id, 'kids_curriculum'));
  const age = KC_AGES.some(a => a[0] === S.kcAgeTab) ? S.kcAgeTab : 'little', lib = (S.kc_library || []).filter(x => x.age === age);
  return `<section class="card stack"><h2>Schools with it</h2><p class="muted small">Set each one up: match their kids programs to an age group and set their term dates. The plans are then copied into their hub for them to use and change.</p>
      ${ss.length ? `<div class="list">${ss.map(s => { const st = kcSetup(s.id), n = kcPlans(s.id).length;
        return `<div class="item"><span class="grow"><span class="t">${esc(s.name)}</span><span class="s">${st && st.loaded_at ? `${plural(n, 'plan')} · ${esc(Object.entries(st.map || {}).filter(([, a]) => a).map(([p, a]) => p + ' (' + kcAge(a) + ')').join(', '))}` : 'Not set up yet'}</span></span>
          ${st && st.loaded_at ? pill('Set up', 'ok') : pill('To set up', 'warn')}${adm ? `<button class="btn sm" data-act="kc-setup" data-school="${s.id}">${st && st.loaded_at ? 'Change' : 'Set up'}</button>` : ''}</div>`; }).join('')}</div>` : '<div class="empty">No school has it yet. Switch it on from Add-ons.</div>'}</section>
    <section class="card stack"><div class="row between"><h2>The library</h2><span class="muted small">${(S.kc_library || []).length} plans</span></div>
      <p class="muted small">MAM’s starter plans. Changing one here changes it for schools set up from now on; schools that already have it keep their own copy.</p>
      <div class="cks">${KC_AGES.map(([k, l]) => `<button type="button" class="chip${k === age ? ' pri' : ''}" data-act="kc-age" data-v="${k}">${l}</button>`).join('')}</div>
      ${[1, 2, 3, 4].map(t => { const xs = lib.filter(x => x.term === t).sort((a, b) => a.week - b.week);
        return `<details><summary><b>Term ${t}</b> <span class="muted small">${esc((xs[0] || {}).focus || '')}</span></summary><div class="list">${xs.map(x => `<div class="item"><span class="grow"><span class="t">Week ${x.week}: ${esc(x.title)}</span><span class="s">${esc(x.chat.split(':')[0])}</span></span>
          ${x.published ? '' : pill('Hidden', 'warn')}${adm ? `<button class="link" data-act="kc-lib" data-id="${x.id}">Edit</button>` : ''}</div>`).join('')}</div></details>`; }).join('')}</section>`;
}
function kcLibEdit(id) {
  const p = S.kc_library.find(x => x.id === id), box = (k, l, n = 2) => `<label>${l}<textarea name="${k}" rows="${n}">${esc(p[k] || '')}</textarea></label>`;
  modal(`${kcAge(p.age)}: term ${p.term}, week ${p.week}`, `<form class="stack" data-form="kc-lib" data-id="${p.id}"><label>Title<input name="title" required maxlength="120" value="${esc(p.title)}"></label><label>Term focus<input name="focus" value="${esc(p.focus)}"></label>
    ${KC_PARTS.map(([k, l]) => box(k, l, k === 'drills' ? 3 : 2)).join('')}${ck('published', 'on', 'Published: schools get this plan', p.published)}<div class="row"><button class="btn pri" type="submit">Save</button></div></form>`, true);
}
Object.assign(HUB_ACT, {
  'kc-tab': el => { S.kcTab = el.dataset.v; draw(); },
  'kc-step': el => { kcStep(el.dataset.school, Number(el.dataset.v)); draw(); },
  'kc-now': el => { delete (S.kcPos || {})[el.dataset.school]; draw(); },
  'kc-prog': el => { S.kcProg = el.dataset.v; draw(); },
  'kc-age': el => { S.kcAgeTab = el.dataset.v; draw(); },
  'kc-print': el => kcPrint(el.dataset.school),
  'kc-open': el => { const p = S.kc_plans.find(x => x.id === el.dataset.id); modal(`${esc(p.program)}: week ${p.week}`, kcCard(p, p.school_id, false) + (leads(p.school_id) ? `<div class="row"><button class="btn" data-act="kc-edit" data-id="${p.id}">Edit</button></div>` : ''), true); },
  'kc-edit': el => kcEdit(el.dataset.id, el.dataset.school, el.dataset.prog, el.dataset.term, el.dataset.week),
  'kc-lib': el => kcLibEdit(el.dataset.id),
  'kc-setup': el => modal('Set up the kids curriculum: ' + esc((S._s[el.dataset.school] || {}).name || ''), kcSetupForm(el.dataset.school, true), true),
  'kc-archive': el => busy(el, async () => { if (!confirm('Archive this plan?')) return; await DB.update('kc_plans', { id: el.dataset.id }, { archived: true }); close(); await refresh(); toast('Archived'); })
});
const kcText = d => [d.title, d.focus, ...KC_PARTS.map(([k]) => d[k]), d.notes].join(' ');
Object.assign(HUB_FORMS, {
  'kc-setup': async (f, d) => {
    const sid = f.dataset.id, map = {}, terms = [];
    Object.keys(d).filter(k => k.startsWith('pn_')).forEach(k => { map[d[k]] = d['pa_' + k.slice(3)] || ''; });
    for (let i = 0; i < 4; i++) terms.push({ start: d['ts_' + i], weeks: Math.min(12, Math.max(1, Math.round(Number(d['tw_' + i]) || 10))) });
    if (!Object.values(map).some(Boolean)) throw new Error('Pick an age group for at least one program.');
    for (let i = 1; i < 4; i++) if (terms[i].start < addDays(terms[i - 1].start, terms[i - 1].weeks * 7)) throw new Error(`Term ${i + 1} starts before term ${i} ends.`);
    const lib = S.kc_library && S.kc_library.length ? S.kc_library : await DB.all('kc_library');
    if (!lib.length) throw new Error('The library isn’t loaded yet. Try again in a moment.');
    let added = 0;
    for (const [prog, age] of Object.entries(map)) {
      if (!age) continue;
      const have = kcPlans(sid, prog), wrong = have.filter(p => p.age !== age);
      for (const p of wrong) await DB.update('kc_plans', { id: p.id }, { archived: true });
      const keep = have.filter(p => p.age === age), rows = lib.filter(x => x.age === age && x.published && !keep.some(p => p.term === x.term && p.week === x.week))
        .map(x => ({ school_id: sid, source_id: x.id, program: prog, age, term: x.term, week: x.week, title: x.title, focus: x.focus, warmup: x.warmup, drills: x.drills, game: x.game, chat: x.chat, cooldown: x.cooldown, gear: x.gear }));
      if (rows.length) { await DB.insertMany('kc_plans', rows); added += rows.length; }
    }
    await DB.upsert('kc_setup', { school_id: sid, terms, map, loaded_at: new Date().toISOString() }, 'school_id');
    close(); S.kcTab = 'week'; if (S.kcPos) delete S.kcPos[sid]; await refresh(); toast(added ? `Set up: ${plural(added, 'plan')} added` : 'Saved'); },
  'kc-save': async (f, d) => {
    if (hasEmoji(kcText(d))) throw new Error('Take out the emoji: they can’t be saved.');
    const row = { title: d.title, focus: d.focus, ...Object.fromEntries(KC_PARTS.map(([k]) => [k, d[k] || ''])), notes: d.notes || null };
    if (f.dataset.id) await DB.update('kc_plans', { id: f.dataset.id }, row);
    else { const sid = f.dataset.school, prog = f.dataset.prog, age = ((kcSetup(sid) || {}).map || {})[prog];
      await DB.insert('kc_plans', { school_id: sid, program: prog, age, term: Number(f.dataset.term), week: Number(f.dataset.week), ...row }); }
    close(); await refresh(); toast('Saved'); },
  'kc-lib': async (f, d) => {
    if (hasEmoji(kcText(d))) throw new Error('Take out the emoji: they can’t be saved.');
    await DB.update('kc_library', { id: f.dataset.id }, { title: d.title, focus: d.focus, ...Object.fromEntries(KC_PARTS.map(([k]) => [k, d[k] || ''])), published: !!d.published });
    close(); await refresh(); toast('Saved'); }
});

// ---------- quick family import: a CSV or rows pasted from a spreadsheet, one student a row. Students who share a mobile or
// email (or a parent name, when there's neither) become one family. Anyone already here is flagged before anything is added. ----------
const IMPF = [['parent', 'Parent full name', ['parent', 'parent name', 'guardian', 'contact', 'contact name', 'account name', 'parent/guardian', 'payer']],
  ['parent_first', 'Parent first name', ['parent first name', 'parent first', 'guardian first name', 'contact first name']], ['parent_last', 'Parent last name', ['parent last name', 'parent last', 'guardian last name', 'contact last name', 'surname']],
  ['mobile', 'Mobile', ['mobile', 'phone', 'mobile number', 'phone number', 'cell', 'contact number', 'parent mobile', 'parent phone']], ['email', 'Email', ['email', 'email address', 'parent email', 'e-mail']],
  ['student', 'Student full name', ['student', 'student name', 'name', 'full name', 'member', 'member name', 'child', 'child name']],
  ['student_first', 'Student first name', ['first name', 'student first name', 'given name', 'firstname']], ['student_last', 'Student last name', ['last name', 'student last name', 'family name', 'lastname']],
  ['dob', 'Date of birth', ['dob', 'date of birth', 'birthday', 'birth date']], ['age', 'Age', ['age']], ['program', 'Program', ['program', 'programme', 'class', 'group', 'rank group']],
  ['membership', 'Membership', ['membership', 'plan', 'package', 'membership type']], ['status', 'Status', ['status', 'member status', 'active']], ['joined', 'Joined', ['joined', 'start date', 'joined on', 'start', 'join date', 'date joined']]];
function impParse(text, map) {
  const rows = csvRows(text || ''); if (rows.length < 2) return { hd: rows[0] || [], rows: [], map: map || {} };
  const hd = rows[0].map(h => h.trim()), low = hd.map(h => h.toLowerCase());
  const m = map || Object.fromEntries(IMPF.map(([k, , syn]) => [k, low.findIndex(h => syn.includes(h))]));
  if (!map && m.student >= 0 && m.student_first >= 0 && m.student === m.student_first) m.student = -1;
  return { hd, rows: rows.slice(1), map: m };
}
function impPlan(sid, P, skip) {
  const g = (r, k) => (P.map[k] >= 0 ? String(r[P.map[k]] || '').trim() : ''), digits = v => String(v || '').replace(/\D/g, '');
  const st = v => { v = String(v || '').toLowerCase(); return /hold|pause|suspend|freeze/.test(v) ? 'hold' : /cancel|ended|inactive|former|left|expired|no$|false/.test(v) ? 'ended' : 'active'; };
  const fams = new Map(), bad = [];
  P.rows.forEach((r, n) => {
    const name = g(r, 'student') || [g(r, 'student_first'), g(r, 'student_last')].filter(Boolean).join(' ');
    let pf = g(r, 'parent_first'), pl = g(r, 'parent_last'); const pfull = g(r, 'parent');
    if (!pf && pfull) { if (pfull.includes(',')) { const [last, first] = pfull.split(',').map(x => x.trim()); pf = first || last; pl = pl || (first ? last : ''); } else { const parts = pfull.split(/\s+/); pf = parts[0]; pl = pl || parts.slice(1).join(' '); } }
    const mob = g(r, 'mobile'), em = g(r, 'email').toLowerCase();
    if (!name) return bad.push(`Row ${n + 2}: no student name`);
    if (!pf) pf = name.split(' ')[0] + '’s parent';
    const key = digits(mob).length >= 8 ? 'm' + digits(mob).slice(-9) : em ? 'e' + em : 'n' + (pf + ' ' + pl).toLowerCase();
    if (!fams.has(key)) fams.set(key, { first_name: pf, last_name: pl || null, mobile: mob || null, email: em || null, kids: [] });
    const dob = anyDate(g(r, 'dob')), age = dob ? ageOf(dob) : Number(g(r, 'age')) || null;
    fams.get(key).kids.push({ name, dob, age: age != null && age > 0 ? age : null, program: g(r, 'program') || null, plan: g(r, 'membership') || null, status: st(g(r, 'status')), joined_on: anyDate(g(r, 'joined')) });
  });
  const out = [...fams.values()].map(f => {
    const dm = digits(f.mobile), here = (S.fd_families || []).find(x => x.school_id === sid && !x.archived && ((dm.length >= 8 && digits(x.mobile).slice(-9) === dm.slice(-9)) || (f.email && x.email === f.email)));
    const have = here ? famKids(here.id).map(k => k.name.toLowerCase()) : [];
    const fresh = f.kids.filter(k => !have.includes(k.name.toLowerCase()));
    return { ...f, here, fresh, tag: !here ? 'new' : skip ? 'skip' : fresh.length ? 'add' : 'same' };
  });
  return { fams: out, bad };
}
function impForm(sid) {
  S.imp = { sid, text: '', map: null, skip: false };
  modal('Import families', `<div class="stack"><p>Export your members from your billing or membership system as a CSV file, or copy the rows straight out of a spreadsheet. One student a row, with a header row first.
    Students who share a mobile or email become one family.</p>
    <div class="row"><label class="btn">Choose a CSV file<input type="file" accept=".csv,.tsv,.txt,text/csv" data-act="imp-file" hidden></label><span class="muted small">Excel or Google Sheets: File, then Download or Save as, then CSV.</span></div>
    <details class="hf-more"${''}><summary>Or paste rows</summary><textarea rows="8" data-act="imp-text" placeholder="Parent,Mobile,Email,Student,Date of birth,Program,Status&#10;Sarah Smith,0400 000 000,sarah@example.com,Leo Smith,3/2/2018,Little Dragons,Active"></textarea></details>
    <div id="impBody"></div></div>`, true);
}
function impDraw() {
  const I = S.imp, el = $('#impBody'); if (!I || !el) return;
  const P = impParse(I.text, I.map); I.map = P.map;
  if (!P.rows.length) { el.innerHTML = I.text ? '<p class="hf-warn">Nothing found yet. The first line needs the column names, then one student a row.</p>' : ''; return; }
  const { fams, bad } = impPlan(I.sid, P, I.skip), n = t => fams.filter(f => f.tag === t);
  const kidsIn = fams.reduce((a, f) => a + (f.tag === 'new' ? f.kids.length : f.tag === 'add' ? f.fresh.length : 0), 0), noName = P.map.student < 0 && P.map.student_first < 0;
  const tag = { new: ['New', 'ok'], add: ['Already here: adding students', 'warn'], same: ['Already here: nothing new', ''], skip: ['Already here: skipped', ''] };
  el.innerHTML = `<h3>Match your columns</h3><p class="muted small">We’ve guessed from your column names. Change any that are wrong; leave out what you don’t have.</p>
    <div class="imp-map">${IMPF.map(([k, l]) => `<label>${esc(l)}<select data-act="imp-map" data-k="${k}"><option value="-1">Not in my file</option>${P.hd.map((h, i) => `<option value="${i}"${P.map[k] === i ? ' selected' : ''}>${esc(h || 'Column ' + (i + 1))}</option>`).join('')}</select></label>`).join('')}</div>
    ${noName ? '<p class="hf-warn">Choose the column with the student’s name (full name, or first and last).</p>' : `
    <h3>Check before importing</h3>
    <dl class="facts"><div><dt>New families</dt><dd>${n('new').length}</dd></div><div><dt>Already here</dt><dd>${fams.length - n('new').length}</dd></div><div><dt>Students to add</dt><dd>${kidsIn}</dd></div><div><dt>Rows skipped</dt><dd>${bad.length}</dd></div></dl>
    ${fams.length - n('new').length ? `<label class="ckline"><input type="checkbox" data-act="imp-skip"${I.skip ? ' checked' : ''}> Skip families already here (otherwise new students are added to their card, and anyone with the same name is left alone)</label>` : ''}
    ${bad.length ? `<details class="hf-more"><summary>${plural(bad.length, 'row')} skipped</summary><p class="muted small">${esc(bad.slice(0, 30).join('. '))}</p></details>` : ''}
    <div class="imp-list">${[...n('add'), ...n('same'), ...n('skip'), ...n('new')].slice(0, 60).map(f => `<div class="item"><span class="grow"><span class="t">${esc([f.first_name, f.last_name].filter(Boolean).join(' '))}</span>
      <span class="s">${esc([f.mobile, f.email].filter(Boolean).join(' · ') || 'No mobile or email')} · ${esc(f.kids.map(k => k.name + (k.status !== 'active' ? ` (${k.status === 'hold' ? 'on hold' : 'left'})` : '')).join(', '))}</span></span><span class="fr-tag ${tag[f.tag][1]}">${tag[f.tag][0]}</span></div>`).join('')}
      ${fams.length > 60 ? `<p class="muted small">And ${fams.length - 60} more.</p>` : ''}</div>
    <p class="muted small">Imported students aren’t counted as new joins. Nothing is sent to anyone.</p>
    <div class="row"><button class="btn pri" data-act="imp-go"${kidsIn ? '' : ' disabled'}>Import ${plural(kidsIn, 'student')}</button><button class="btn" data-act="close">Cancel</button></div>`}`;
}
Object.assign(HUB_ACT, {
  'imp-open': el => impForm(el.dataset.school),
  'imp-go': el => busy(el, async () => {
    const I = S.imp, P = impParse(I.text, I.map), { fams } = impPlan(I.sid, P, I.skip), sid = I.sid;
    const todo = fams.filter(f => f.tag === 'new' || f.tag === 'add'), total = todo.reduce((a, f) => a + (f.tag === 'new' ? f.kids.length : f.fresh.length), 0);
    if (!total || !confirm(`Import ${plural(total, 'student')} in ${plural(todo.length, 'family', 'families')}?`)) return;
    let done = 0;
    for (const f of todo) {
      const fam = f.here || await DB.insert('fd_families', { school_id: sid, first_name: f.first_name, last_name: f.last_name, mobile: f.mobile, email: f.email, factfind: {}, heard: 'Import' });
      const kids = (f.here ? f.fresh : f.kids).map(k => ({ school_id: sid, family_id: fam.id, ...k, parent_name: [f.first_name, f.last_name].filter(Boolean).join(' '), phone: f.mobile, email: f.email, imported: true, source: 'Import' }));
      await DB.insertMany('os_students', kids); done += kids.length;
      el.textContent = `Importing… ${done} of ${total}`;
    }
    close(); S.imp = null; S.ahubTab = 'families'; await refresh(); toast(`${plural(done, 'student')} imported`);
  }),
});
Object.assign(HUB_CHANGE, {
  'imp-map': el => { S.imp.map = { ...S.imp.map, [el.dataset.k]: Number(el.value) }; impDraw(); },
  'imp-skip': el => { S.imp.skip = el.checked; impDraw(); },
  'imp-file': el => { const fl = el.files && el.files[0]; if (!fl) return; if (fl.size > 5e6) return toast('That file is too big. Split it into smaller files.');
    if (/\.xlsx?$/i.test(fl.name)) return toast('That’s an Excel file. Save it as CSV first (File, then Save as).');
    const r = new FileReader(); r.onload = () => { S.imp.text = String(r.result || '').replace(/^\uFEFF/, ''); S.imp.map = null; impDraw(); }; r.readAsText(fl); },
});

// ---------- permissions: the owner changes who can do what (Team tab). ----------
Object.assign(HUB_ACT, {
  'access-edit': el => accessForm(el.dataset.school, el.dataset.person),
  'role-edit': el => roleForm(el.dataset.school, el.dataset.id),
  'role-archive': el => busy(el, async () => { const r = (S.roles || []).find(x => x.id === el.dataset.id), n = S.sp.filter(x => x.role_id === el.dataset.id).length;
    if (n) throw new Error(`${plural(n, 'person has', 'people have')} this role. Give them another first.`);
    if (!confirm(`Remove the role “${r.name}”?`)) return; await DB.update('school_roles', { id: r.id }, { archived: true }); close(); await refresh(); toast('Role removed'); }),
});
Object.assign(HUB_FORMS, {
  async access(f) {
    const pick = (f.querySelector('input[name=pick]:checked') || {}).value, a = { p_school: f.dataset.school, p_person: f.dataset.person, p_role: null, p_role_id: null, p_perms: null };
    if (!pick) throw new Error('Pick one.');
    if (pick === 'custom') { a.p_perms = permRead(f); if (!a.p_perms.length) throw new Error('Tick at least one thing.'); }
    else if (pick.startsWith('role:')) a.p_role_id = pick.slice(5); else a.p_role = pick;
    await DB.rpc('hub_set_access', a); close(); await refresh(); toast('Saved');
  },
  async role(f, d) {
    const sid = f.dataset.school, name = (d.name || '').trim().slice(0, 60), perms = permRead(f);
    if (!name) throw new Error('Name the role.');
    if (!perms.length) throw new Error('Tick at least one thing.');
    if (['owner', ...Object.values(SROLE)].some(x => x.toLowerCase() === name.toLowerCase())) throw new Error('That name is built in. Try another.');
    if (rolesOf(sid).some(r => r.id !== f.dataset.id && r.name.toLowerCase() === name.toLowerCase())) throw new Error('There’s already a role with that name.');
    if (f.dataset.id) await DB.update('school_roles', { id: f.dataset.id }, { name, perms });
    else await DB.insert('school_roles', { school_id: sid, name, perms });
    close(); await refresh(); toast('Role saved');
  },
});

// ---------- card payments: each school's own Stripe (Stripe Connect). MAM Hub never sees card details. ----------
const payAcct = sid => (S.pay_accounts || []).find(a => a.school_id === sid);
const payOn = sid => { const a = payAcct(sid); return !!(a && a.charges_enabled && a.card_on); };
const payNote = sid => payOn(sid) ? 'Card payments through your Stripe are on, so families pay by card there. This page is only used if you turn card payments off.' : 'Or link Stripe (Admin Hub > Settings > Payments) and families pay by card with no link needed.';
function stripeCard(sid) {
  const a = payAcct(sid), canPay = can(sid, 'payments') || isMamAdmin();
  const what = 'gradings, holiday camps, private lessons and party deposits';
  let body;
  if (!a) body = `<p>Link your own Stripe account and families can pay by card for ${what}, straight from their booking. The money goes to your Stripe account and Stripe pays it into your bank. MAM Hub never sees card details.</p>
    ${canPay ? `<div class="row"><button class="btn pri" data-act="pay-connect" data-school="${sid}">Connect Stripe</button></div><p class="muted small">About 5 minutes on Stripe’s own page. Already use Stripe? Sign in there and pick your account.</p>` : '<p class="muted small">Someone with Payments permission can link it.</p>'}`;
  else if (!a.charges_enabled) body = `<p>Stripe still needs a few details from you before you can take payments.</p>
    ${canPay ? `<div class="row"><button class="btn pri" data-act="pay-connect" data-school="${sid}">Finish on Stripe</button><button class="btn" data-act="pay-status" data-school="${sid}">Check again</button></div>` : ''}`;
  else body = `<dl class="facts"><div><dt>Stripe account</dt><dd>Ending ${esc(String(a.stripe_account).slice(-4))}</dd></div><div><dt>Mode</dt><dd>${a.mode === 'live' ? 'Live' : 'Test (no real money)'}</dd></div>
      <div><dt>Card payments</dt><dd>${a.card_on ? 'On' : 'Off'}</dd></div>${(S.feePct || {})[sid] > 0 ? `<div><dt>MAM platform fee</dt><dd>${esc(String((S.feePct || {})[sid]))}% of each online payment, taken by Stripe as part of the payment</dd></div>` : ''}<div><dt>Linked</dt><dd>${esc(fmtD(String(a.connected_at || '').slice(0, 10)) || '–')}</dd></div></dl>
    <p class="muted small">${a.card_on ? `Families see a “Pay by card” button on their ${what}. Paid bookings are marked paid here by themselves.` : 'Card payments are off: families use the payment pages you set in each add-on instead.'}</p>
    ${canPay ? `<div class="row"><button class="btn${a.card_on ? '' : ' pri'}" data-act="pay-card" data-school="${sid}" data-on="${a.card_on ? '' : '1'}">${a.card_on ? 'Turn card payments off' : 'Turn card payments on'}</button><a class="btn" href="https://dashboard.stripe.com/" target="_blank" rel="noopener">Open Stripe</a><button class="btn" data-act="pay-status" data-school="${sid}">Check again</button></div>` : ''}`;
  const extra = (S.pay_sessions || []).filter(x => x.school_id === sid && x.extra);
  if (extra.length) body = `<p class="note"><b>Paid twice.</b> ${extra.length === 1 ? 'A booking was' : extra.length + ' bookings were'} already paid when a card payment came in (${esc(extra.map(x => '$' + (x.amount_cents / 100).toFixed(2) + ' on ' + fmtD(String(x.paid_at || x.created_at).slice(0, 10))).join(', '))}). Refund the extra one in Stripe.</p>` + body;
  return `<div class="card stack"><div class="row between"><h2>Card payments (Stripe)</h2>${a ? pill(a.charges_enabled ? (a.card_on ? 'Taking payments' : 'Linked') : 'Not finished', a.charges_enabled && a.card_on ? 'ok' : '') : pill('Not linked')}</div>${body}</div>`;
}
async function payReload() { S.pay_accounts = (await DB.all('pay_accounts').catch(() => [])).filter(a => isMam() || mySchoolIds().includes(a.school_id)); draw(); }
Object.assign(HUB_ACT, {
  'pay-connect': el => busy(el, async () => { const r = await DB.fn('mb-stripe', { act: 'connect', school: el.dataset.school, back: location.origin + location.pathname + location.search });
    if (!r || !r.url) throw new Error((r && r.error) || 'Stripe didn’t answer. Try again.');
    sessionStorage.setItem('mb-pay-back', JSON.stringify({ school: el.dataset.school, hash: location.hash })); location.href = r.url; }),
  'pay-status': el => busy(el, async () => { const r = await DB.fn('mb-stripe', { act: 'status', school: el.dataset.school }); if (r && r.ok === false) throw new Error(r.error); await payReload(); toast('Checked with Stripe.'); }),
  'pay-card': el => busy(el, async () => { const on = !!el.dataset.on; const r = await DB.fn('mb-stripe', { act: 'card', school: el.dataset.school, on }); if (r && r.ok === false) throw new Error(r.error); await payReload(); toast(on ? 'Card payments are on.' : 'Card payments are off.'); }),
});
// Back from Stripe's page, and payments families started but didn't come back from: check them once each visit.
async function payAfterLoad() {
  const q = new URLSearchParams(location.search), back = q.get('stripe');
  if (back) { let saved = {}; try { saved = JSON.parse(sessionStorage.getItem('mb-pay-back') || '{}'); } catch (_) {} sessionStorage.removeItem('mb-pay-back');
    q.delete('stripe'); history.replaceState(null, '', location.pathname + (String(q) ? '?' + q : '') + (saved.hash || ''));
    if (saved.school) { try { await DB.fn('mb-stripe', { act: 'status', school: saved.school }); } catch (_) {}
      await payReload(); const a = payAcct(saved.school); toast(a && a.charges_enabled ? 'Stripe is linked. Turn card payments on when you’re ready.' : back === 'again' ? 'That link ran out. Tap “Finish on Stripe” to carry on.' : 'Stripe still needs a few details. Tap “Finish on Stripe” to carry on.'); } }
  let paid = 0;
  for (const a of (S.pay_accounts || []).filter(a => a.charges_enabled && can(a.school_id, 'payments'))) { try { const r = await DB.fn('mb-stripe', { act: 'sync', school: a.school_id }); paid += (r && r.paid) || 0; } catch (_) {} }
  if ((S.pay_accounts || []).length) S.pay_sessions = await DB.all('pay_sessions').catch(() => []);
  if (!DB.demo) { S.feePct = {}; for (const a of S.pay_accounts || []) { try { S.feePct[a.school_id] = Number(await DB.rpc('platform_fee_for', { p_school: a.school_id })) || 0; } catch (_) {} } }
  if (paid) await refresh(); else if ((S.pay_sessions || []).some(x => x.extra)) draw();
}

// ---------- add-ons: every module a school can add, in one place ----------
// Schools: what they have (open it) and what they could add (price, and ask MAM). MAM: switch each one on or off per school.
function vAddons(arg) {
  const by = t => S.hubSys.filter(h => h.active && h.tier === t), mods = [...by('addon'), ...by('dfy'), ...by('core')];
  const price = h => sysPrice(h) || 'Price to come';
  if (isMam()) {
    const adm = isMamAdmin(), schools = S.schools.filter(s => s.status !== 'ended');
    return head('Add-ons', 'Every module a school can add. Switch one on for a school here; paying for a plan also switches its modules on.') + mods.map(h => {
      const on = schools.filter(s => hasSys(s.id, h.key));
      return `<section class="card stack"><div class="row between"><div><h2>${esc(h.name)}</h2><p class="muted small">${esc(h.blurb)}</p></div><div class="tright"><b>${esc(price(h))}</b><span class="muted small">${esc(TIER[h.tier])}${BUILT[h.key] ? '' : ' · MAM builds it for each school'}</span></div></div>
        ${schools.length ? `<div class="list">${schools.map(sc => { const has = hasSys(sc.id, h.key), x = ((S.sysNow[sc.id] || {})[h.key]) || {};
          return `<div class="item"><span class="grow"><span class="t">${esc(sc.name)}</span>${x.why ? `<span class="s">${esc(x.why)}</span>` : ''}</span>${has ? pill('On', 'ok') : pill('Off')}
            ${adm ? `<button class="link" data-act="sys-set" data-school="${sc.id}" data-k="${h.key}" data-on="${has ? '0' : '1'}">${has ? 'Switch off' : 'Switch on'}</button>` : ''}</div>`; }).join('')}</div>
          <p class="muted small">${plural(on.length, 'school')} ${on.length === 1 ? 'has' : 'have'} it.</p>` : '<div class="empty">No schools yet.</div>'}</section>`; }).join('');
  }
  const list = schoolsOf(S.me.id).map(x => x.s).filter(s => s.status !== 'ended');
  if (!list.length) return head('Add-ons') + '<div class="card"><p>You’re not linked to a school yet.</p></div>';
  const sc = pickSchool(list, arg), sid = sc.id, owner = leads(sid);
  const card = h => { const on = hasSys(sid, h.key), link = on && BUILT[h.key] ? BUILT[h.key](sid) : '', fresh = on && QUICK[h.key] && !quickDone(sid, h.key) && owner;
    const asked = S.sysReq.some(r => r.school_id === sid && r.system_key === h.key && r.status === 'open');
    const btn = fresh ? `<a class="btn pri sm" href="#quick/${sid}/${h.key}">Set it up</a>` : link ? `<a class="btn sm" href="${link}">Open</a>`
      : on ? '<span class="muted small">MAM is setting it up</span>' : asked ? '<span class="muted small">You asked about this</span>'
      : `<button class="btn sm${owner ? ' pri' : ''}" data-act="sys-info" data-school="${sid}" data-k="${h.key}">${owner ? 'Add this' : 'Find out more'}</button>`;
    return `<div class="item"><span class="grow"><span class="t">${esc(h.name)}</span><span class="s">${esc(h.blurb)}${on ? '' : ' · ' + esc(price(h))}</span></span>${on ? pill('On', 'ok') : ''}${btn}</div>`; };
  const have = mods.filter(h => hasSys(sid, h.key)), more = mods.filter(h => !hasSys(sid, h.key));
  return head('Add-ons', esc(brandOf(sid)), `${schoolSwitch(list, sid, 'addons')}${owner ? `<a class="btn" href="#plans/${sid}">Plans and billing</a>` : ''}`)
    + `<section class="card stack"><h2>Switched on</h2>${have.length ? `<div class="list">${have.map(card).join('')}</div>` : '<div class="empty">None yet.</div>'}</section>`
    + (more.length ? `<section class="card stack"><h2>You can add</h2><p class="muted small">Add-ons are built and ready to switch on. Done-for-you upgrades are set up by MAM with your school’s details.</p><div class="list">${more.map(card).join('')}</div></section>` : '');
}

// ---------- draw ----------
// A school has asked this person to join its team: nothing is shared with the school until they say yes.
const invitesBar = () => (S.myInvites || []).map(i => `<div class="card stack" role="status"><h2>${esc(i.school)} has asked you to join their team</h2>
  <p>As ${esc(i.role_name || SROLE[i.role] || i.role)}${i.invited_by ? `, from ${esc(i.invited_by)}` : ''}. If you say yes, the school sees your name, email, mobile and course results.</p>
  <div class="row"><button class="btn pri" data-act="invite-answer" data-v="yes" data-id="${i.id}">Join ${esc(i.school)}</button><button class="btn" data-act="invite-answer" data-v="no" data-id="${i.id}">No thanks</button></div></div>`).join('');
function draw() {
  const [want, arg, arg2] = location.hash.slice(1).split('/');
  const views = isMam() ? { clients: vClients, dash: vDash, mat: () => vMat(arg), cpost: () => vCPost(arg), actions: vActions, bm: vBM, people: vPeople, programs: vPrograms, connections: vConnections, referrals: vReferrals, vault: vVault, nurture: vNurture, money: vMoney, addons: () => vAddons(arg), school: () => vSchool(arg), call: () => vCall(arg), week: () => vWeek(arg, arg2), recap: () => vRecap(arg), team: () => vTeamAct(arg, arg2) }
    : { today: () => vToday(arg), hub: () => vHub(arg), refer: () => vRefer(arg), vault: vVault, nums: () => vNums(arg), mat: () => vMat(arg), cpost: () => vCPost(arg), school: vMySchool, week: () => vWeek(arg, arg2), os: () => vOS(arg), ihub: () => vIHub(arg), ahub: () => vAHub(arg, arg2), fam: () => vFamily(arg, arg2), party: () => vParty(arg, arg2), camp: () => vCamp(arg, arg2), lessons: () => vLessons(arg, arg2), grading: () => vGrading(arg, arg2), kc: () => vKc(arg), recap: () => vRecap(arg), team: () => vTeamAct(arg, arg2), addons: () => vAddons(arg), plans: () => vPlans(arg), quick: () => vQuick(arg, arg2) };
  views.setup = () => vSetup(arg);
  Object.assign(views, { learn: () => (arg ? vLearnCourse(arg) : vLearn()), lesson: () => vLesson(arg), quiz: () => vQuiz(arg), cert: () => vCert(arg), practice: vPractice, pcall: () => vPracticeCall(arg) });
  if (isMam()) Object.assign(views, { courses: vCourses, course: () => vCourse(arg), templates: vTemplates, hubadmin: vHubAdmin });
  if (isMam() && isSuper()) views.super = vSuper;
  views.tpl = () => vInstall(arg);
  S.view = views[want] && (want !== 'school' || !isMam() || arg) && (want !== 'week' || (arg && arg2)) && (!['course', 'lesson', 'quiz', 'cert', 'pcall', 'tpl', 'setup', 'plans', 'quick', 'cpost', 'recap'].includes(want) || arg) && (want !== 'team' || !isMam() || arg) && (want !== 'quick' || arg2) && (want !== 'fam' || arg2) ? want : Object.keys(views)[0];
  if (S.view !== 'quiz' || (S.quizShown && S.quizShown.module_id !== arg)) S.quizShown = null;
  if (S.view === 'lesson' && S._viewed !== location.hash) { S._viewed = location.hash; logView(arg); }
  if (S.view !== 'lesson') S._viewed = null;
  if (S.view !== 'pcall') hush();
  if ((S.view === 'mat' || S.view === 'cpost') && S.me) { try { localStorage.setItem(cmSeenKey(), new Date().toISOString()); } catch (_) {} }
  const lg = $('#rpLog'); if (lg) lg.scrollTop = lg.scrollHeight;
  const scroll = window.scrollY;
  const page = shell(invitesBar() + views[S.view]()), place = (location.hash || '#' + S.view) + JSON.stringify(uiNow());
  if (place !== NAVS.place) keepForms(NAVS.place);
  $('#app').innerHTML = page;
  bringBack(place); NAVS.place = place;
  document.querySelectorAll('form[data-live]').forEach(deskLive);
  if (S.view === S._lastView && S.arg === arg + '/' + arg2) window.scrollTo(0, scroll);
  S._lastView = S.view; S.arg = arg + '/' + arg2;
  drawStep();
  track();
}
async function refresh() { await load(); draw(); }

// ---------- team activity: who at a school is using what ----------
// Every page a school's people open is noted (activity), next to what the hub already records: lessons, quizzes,
// certificates, practice calls, Business Mastery work and Community posts. MAM sees every school; at a school, the owner
// and anyone allowed to see everyone's records see their own team. People see their own.
const AREA = { refer: 'Refer a school', today: 'Today', vault: 'The Vault', hub: 'My Hub', nums: 'My numbers', mat: 'Community', cpost: 'Community', school: 'My school', week: 'Business Mastery', os: 'School OS',
  ihub: 'Instructor Hub', ahub: 'Admin Hub', fam: 'Admin Hub', quick: 'Admin Hub', party: 'Birthday parties', camp: 'Holiday camps', lessons: 'Private lessons',
  grading: 'Gradings', kc: 'Kids curriculum', addons: 'Add-ons', plans: 'Add-ons', setup: 'Setup', learn: 'Courses', lesson: 'Courses', quiz: 'Courses',
  cert: 'Courses', practice: 'Sales Lab practice', pcall: 'Sales Lab practice', recap: 'Call recaps', team: 'Team activity', tpl: 'Templates' };
const tracked = {};
function track() {
  if (!S.me || isMam() || actAs()) return;
  const h = location.hash || '#' + S.view, now = Date.now();
  const sids = schoolsOf(S.me.id).map(x => x.s.id); if (!sids.length) return;
  const arg = h.slice(1).split('/')[1], sid = sids.includes(arg) ? arg : sids[0];
  const add = (area, label, ref) => DB.insert('activity', { person_id: S.me.id, school_id: sid, area, label: label.slice(0, 160), ref: ref ? ref.slice(0, 200) : null }).catch(() => {});
  try { if (!sessionStorage.getItem('mam-signed-in')) { sessionStorage.setItem('mam-signed-in', '1'); add('Signed in', 'Opened MAM Hub', null); } } catch (_) {}
  if (tracked[h] && now - tracked[h] < 10 * 60000) return; // the same page again within 10 minutes isn't a new visit
  tracked[h] = now;
  const el = $('main h1') || $('main h2'), area = AREA[S.view] || 'Other';
  const t = el ? el.textContent.replace(/\s+/g, ' ').trim() : area;
  add(area, t === area ? area : `${area}: ${t}`, h);
}
const canSeeTeam = sid => isMam() || can(sid, 'records');
function actLoad(sid) {
  S.actBy = S.actBy || {};
  if (S.actBy[sid]) return S.actBy[sid];
  S.actBy[sid] = 'loading';
  DB.all('activity', { eq: { school_id: sid }, gte: { at: addDays(today(), -60) }, order: 'at.desc' })
    .then(r => { S.actBy[sid] = r; draw(); }).catch(() => { S.actBy[sid] = []; draw(); });
  return 'loading';
}
// Everything one person did, newest first: [{ at, what, area, kind }]
function personEvents(sid, pid, acts) {
  const ev = [], since = addDays(today(), -60);
  const L = Object.fromEntries((S.lessons || []).map(l => [l.id, l])), M = Object.fromEntries((S.modules || []).map(m => [m.id, m]));
  acts.filter(a => a.person_id === pid).forEach(a => ev.push({ at: a.at, what: a.area === 'Signed in' ? 'Opened MAM Hub' : a.label.replace(a.area + ': ', ''), area: a.area, kind: a.area === 'Signed in' ? 'in' : 'open' }));
  (S.lp || []).filter(x => x.person_id === pid).forEach(x => {
    const t = (L[x.lesson_id] || {}).title || 'a lesson', c = (S._c[x.course_id] || {}).title || 'Courses';
    if (x.done_at) ev.push({ at: x.done_at, what: `Finished “${t}”`, area: c, kind: 'done' });
    else ev.push({ at: x.last_viewed_at, what: `Watched “${t}”${x.views > 1 ? ` (${x.views} times)` : ''}`, area: c, kind: 'open' });
  });
  (S.qr || []).filter(x => x.person_id === pid).forEach(x => ev.push({ at: x.taken_at, what: `Quiz: ${(M[x.module_id] || {}).title || 'a module'}, ${x.score}/${x.total}${x.passed ? ', passed' : ', not yet'}`, area: (S._c[x.course_id] || {}).title || 'Courses', kind: x.passed ? 'done' : 'try' }));
  (S.certs || []).filter(x => x.person_id === pid).forEach(x => ev.push({ at: x.issued_at, what: `Certificate: ${(S._c[x.course_id] || {}).title || 'a course'}`, area: 'Courses', kind: 'done' }));
  (S.pcalls || []).filter(x => x.person_id === pid).forEach(x => ev.push({ at: x.scored_at || x.created_at, what: `Practised “${x.title}”${x.status === 'scored' ? `: ${x.score}/100` : ' (not finished)'}`, area: 'Sales Lab practice', kind: x.status === 'scored' ? 'done' : 'try' }));
  (S.bmProg || []).filter(x => x.school_id === sid && (x.updated_by === pid || x.implemented_by === pid)).forEach(x => ev.push({ at: x.implemented_by === pid && x.implemented_at ? x.implemented_at : x.updated_at,
    what: `Business Mastery week ${x.week}: ${x.status === 'implemented' && x.implemented_by === pid ? 'marked implemented' : 'worked on it'}`, area: 'Business Mastery', kind: x.status === 'implemented' ? 'done' : 'try' }));
  (S.cm || []).filter(x => x.author_id === pid && !x.hidden).forEach(x => ev.push({ at: x.created_at, what: `${x.kind === 'question' ? 'Asked the mentors' : x.kind === 'win' ? 'Shared a win' : 'Posted'}: “${x.title}”`, area: 'Community', kind: 'done' }));
  (S.cmr || []).filter(x => x.author_id === pid).forEach(x => ev.push({ at: x.created_at, what: `Replied in “${((S.cm || []).find(p => p.id === x.post_id) || {}).title || 'a thread'}”`, area: 'Community', kind: 'done' }));
  return ev.filter(e => e.at && e.at.slice(0, 10) >= since).sort((a, b) => b.at.localeCompare(a.at));
}
function personStats(sid, pid, acts) {
  const ev = personEvents(sid, pid, acts), d7 = addDays(today(), -6), d30 = addDays(today(), -29);
  const last = ev.length ? ev[0].at : null, in30 = ev.filter(e => e.at.slice(0, 10) >= d30);
  const areas = {}; in30.forEach(e => { if (e.area !== 'Signed in') areas[e.area] = (areas[e.area] || 0) + 1; });
  return { ev, last, days30: new Set(in30.map(e => e.at.slice(0, 10))).size, opened7: ev.filter(e => e.kind === 'open' && e.at.slice(0, 10) >= d7).length,
    done30: in30.filter(e => e.kind === 'done').length, areas: Object.entries(areas).sort((a, b) => b[1] - a[1]) };
}
function vTeamAct(sid, pid) {
  if (!isMam() && !sid) sid = (schoolsOf(S.me.id).find(x => can(x.s.id, 'records')) || {}).s?.id;
  const s = S._s[sid], back = isMam() ? ['school/' + sid, (s || {}).name || 'School'] : ['school', 'My school'];
  if (!s || !canSeeTeam(sid)) return head('Team activity', '', '', back) + '<div class="card"><p>Only the owner, and people the owner lets see everyone’s records, can see this.</p></div>';
  const acts = actLoad(sid);
  if (acts === 'loading') return head('Team activity', esc(s.name), '', back) + '<div class="card"><p class="muted">Loading…</p></div>';
  const team = teamOf(sid);
  if (pid) {
    const x = team.find(y => y.p.id === pid); if (!x) return head('Not on this team', '', '', ['team/' + sid, 'Team activity']);
    const st = personStats(sid, pid, acts), max = st.areas.length ? st.areas[0][1] : 1;
    const days = {}; st.ev.slice(0, 300).forEach(e => { const d = e.at.slice(0, 10); (days[d] = days[d] || []).push(e); });
    const row = e => `<li class="ta-ev ${e.kind}"><span class="ta-t">${esc(new Date(e.at).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }))}</span><span class="grow">${esc(e.what)}</span>${pill(e.area)}</li>`;
    return head(x.p.name, `${esc(roleLabel(x))} · ${esc(s.name)}${st.last ? ' · last active ' + esc(ago(st.last)) : ' · not active in the last 60 days'}`, '', ['team/' + sid, 'Team activity']) +
      `<div class="ta-tiles"><div><small>Days active</small><b>${st.days30}</b><span>in the last 30 days</span></div><div><small>Pages opened</small><b>${st.opened7}</b><span>in the last 7 days</span></div>
        <div><small>Finished or passed</small><b>${st.done30}</b><span>lessons, quizzes, practice, posts (30 days)</span></div></div>
      <div class="grid two gap-top"><div class="card stack"><h2>Where their time goes</h2><p class="muted small">Last 30 days</p>
        ${st.areas.map(([a, n]) => `<div class="ta-bar"><span>${esc(a)}</span><i style="--w:${Math.round(n / max * 100)}%"></i><b>${n}</b></div>`).join('') || '<div class="empty">Nothing in the last 30 days.</div>'}</div>
        <div class="card stack"><h2>Training</h2>${(() => { const rows = S.courses.filter(c => accessOf(pid, c.id) || progressOf(pid, c.id).started).map(c => ({ c, pr: progressOf(pid, c.id) }));
          return rows.length ? `<div class="list">${rows.map(({ c, pr }) => `<div class="item"><span class="grow"><span class="t">${esc(c.title)}</span><span class="s">${pr.last ? 'last opened ' + esc(ago(pr.last)) : 'not started'}${pr.cert ? ' · certificate' : ''}</span></span>${bar(pr.pct)} <b>${pr.pct}%</b></div>`).join('')}</div>` : '<div class="empty">No courses yet.</div>'; })()}</div></div>
      <div class="card stack gap-top"><h2>What they did</h2><p class="muted small">The last 60 days, newest first. Opening the same page again within 10 minutes counts once.</p>
        ${Object.entries(days).map(([d, xs]) => `<h3 class="ta-day">${esc(fmtD(d))}</h3><ul class="ta-list">${xs.map(row).join('')}</ul>`).join('') || '<div class="empty">Nothing yet.</div>'}</div>`;
  }
  const rows = team.map(x => ({ x, st: personStats(sid, x.p.id, acts) })).sort((a, b) => (b.st.last || '').localeCompare(a.st.last || ''));
  const quiet = rows.filter(r => !r.st.last || r.st.last.slice(0, 10) < addDays(today(), -14));
  return head('Team activity', `${esc(s.name)} · who is using the hub, and for what`, '', back) +
    (quiet.length ? `<div class="nudge"><b>${plural(quiet.length, 'person hasn’t', 'people haven’t')} been in the hub for two weeks:</b> ${esc(quiet.map(r => r.x.p.name).join(', '))}.</div>` : '') +
    `<div class="card gap-top"><div class="tablewrap"><table class="nums ta-table"><thead><tr><th>Person</th><th>Last active</th><th>Days active (30)</th><th>Pages (7 days)</th><th>Finished (30)</th><th>Mostly in</th></tr></thead><tbody>
    ${rows.map(({ x, st }) => `<tr><td><a href="#team/${sid}/${x.p.id}"><b>${esc(x.p.name)}</b></a><br><span class="muted small">${esc(roleLabel(x))}</span></td>
      <td>${st.last ? `<span class="${st.last.slice(0, 10) < addDays(today(), -14) ? 'err' : ''}">${esc(ago(st.last))}</span>` : '<span class="err">Not yet</span>'}</td>
      <td>${st.days30}</td><td>${st.opened7}</td><td>${st.done30}</td><td>${esc(st.areas.slice(0, 2).map(a => a[0]).join(', ') || '–')}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted small gap-top">Tap a name for everything they opened and finished. ${isMam() ? 'The school’s owner sees the same for their own team.' : 'Your team can see their own activity, and that you can see it.'}</p></div>`;
}

// ---------- 1:1 recaps ----------
// After a 1:1, Claude writes the recap from the Zoom transcript (automatic, through mb-zoom-hook) or the coach's notes
// ("Write the recap"). The coach reads, edits and approves it; then the school sees it and its owner gets a notification.
const recapOf = cl => (cl && cl.recap) || null;
const canSeeRecap = cl => cl && cl.recap && (isMam() || (cl.status === 'done' && cl.recap_status === 'approved'));
function vRecap(id) {
  const cl = (S.calls || []).find(c => c.id === id);
  if (!canSeeRecap(cl)) return head('Recap', '', '', isMam() ? ['clients', 'Clients'] : ['school', 'My school']) + '<div class="card"><p>This recap isn’t ready yet.</p></div>';
  const r = cl.recap, s = S._s[cl.school_id] || {}, coach = S._p[cl.coach_id] || {}, owner = ownerOf(s.id) || {}, first = String(owner.name || '').split(' ')[0];
  const work = S.actions.filter(a => a.call_id === id && a.side === 'school');
  const L = xs => (xs || []).filter(Boolean);
  const bar = isMam() ? `<div class="rc-bar noprint"><span>${cl.recap_status === 'approved' ? pill('Shared with the school', 'ok') : pill('Draft: only MAM can see this', 'warn')}
      <span class="muted small">Written from the ${r.from === 'recording' ? 'Zoom recording' : 'coach’s notes'}${cl.recap_at ? ' · ' + esc(ago(cl.recap_at)) : ''}</span></span>
      <span class="row"><button class="btn" data-act="recap-edit" data-id="${id}">Edit</button><button class="btn" data-act="call-recap" data-id="${id}">Write it again</button>
      <button class="btn" data-act="recap-print">Save as PDF</button>${cl.recap_status !== 'approved' ? `<button class="btn pri" data-act="recap-approve" data-id="${id}">Approve and share</button>` : ''}</span></div>`
    : `<div class="rc-bar noprint"><span class="muted small">From your 1:1 with ${esc(coach.name || 'your MAM coach')}</span><button class="btn" data-act="recap-print">Save as PDF</button></div>`;
  const tiles = L(r.headline).slice(0, 3);
  return bar + `<article class="recap">
    <header class="rc-head"><img src="img/mam-logo.png" alt=""><div><div class="rc-eye">1:1 coaching recap · ${esc(fmtD(cl.call_date))}</div><h1>${esc(s.name || '')}</h1>
      <p>Prepared for ${esc(owner.name || 'the owner')} · Coach: ${esc(coach.name || 'MAM')}</p></div></header>
    ${tiles.length ? `<div class="rc-tiles">${tiles.map(t => `<div><small>${esc(t.label)}</small><b>${esc(t.value)}</b><span>${esc(t.note)}</span></div>`).join('')}</div>` : ''}
    <div class="rc-body">
      ${r.letter ? `<p class="rc-dear">Hi ${esc(first || 'there')},</p><p>${esc(r.letter)}</p>` : ''}
      ${r.quote ? `<blockquote class="rc-quote"><small>In your words</small>“${esc(r.quote)}”<cite>${esc(owner.name || '')}, ${esc(fmtD(cl.call_date))}</cite></blockquote>` : ''}
      ${r.win && r.win.title ? `<section class="rc-win"><small>Win of the week</small><h2>${esc(r.win.title)}</h2><p>${esc(r.win.body)}</p></section>` : ''}
      ${L(r.points).length ? `<h2 class="rc-h">What we worked on</h2><ol class="rc-points">${r.points.map(p => `<li><b>${esc(p.title)}.</b> ${esc(p.body)}</li>`).join('')}</ol>` : ''}
      ${r.insight ? `<div class="rc-note"><small>Key insight</small><p>${esc(r.insight)}</p></div>` : ''}
      ${L(r.numbers).length ? `<h2 class="rc-h">The numbers</h2><table class="rc-num">${r.numbers.map(n => `<tr><td>${esc(n.label)}</td><th>${esc(n.value)}</th><td class="muted">${esc(n.note)}</td></tr>`).join('')}</table>${r.unclear ? `<p class="muted small">${esc(r.unclear)}</p>` : ''}` : ''}
      ${L(r.money_work).length ? `<h2 class="rc-h">Your work before next time</h2><p class="muted small">${cl.recap_status === 'approved' ? 'These are on your actions in MAM Hub: tick them off as you go.' : 'When this is approved, these become the school’s actions in MAM Hub.'}</p>
        <ul class="rc-work">${r.money_work.map(w => { const a = work.find(x => x.title === w.title); return `<li class="${a && a.status === 'done' ? 'done' : ''}">${a ? `<input type="checkbox" data-act="tick" data-id="${a.id}"${a.status === 'done' ? ' checked' : ''} aria-label="Done">` : '<span class="rc-box"></span>'}<span><b>${esc(w.title)}.</b> ${esc(w.body)}</span></li>`; }).join('')}</ul>` : ''}
      ${L(r.bring_next).length || L(r.next_agenda).length ? `<div class="rc-two">${L(r.bring_next).length ? `<div><h3>Bring to our next call</h3><ul>${r.bring_next.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        ${L(r.next_agenda).length ? `<div><h3>Next call’s agenda</h3><ul>${r.next_agenda.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div>` : ''}
      ${r.rx ? `<div class="rc-rx"><small>Your focus</small><p>${esc(r.rx)}</p></div>` : ''}
      ${L(r.follow_ups).length ? `<h3>What MAM will do</h3><ul class="rc-fu">${r.follow_ups.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.one_sentence ? `<div class="rc-note"><small>In one sentence</small><p>${esc(r.one_sentence)}</p></div>` : ''}
      ${r.next_session ? `<div class="rc-next"><small>Next call</small><b>${esc(r.next_session)}</b></div>` : ''}
    </div><footer class="rc-foot">Martial Arts Mentors · Confidential to ${esc(s.name || 'your school')}</footer></article>`;
}
const linesOf = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
const titledIn = v => linesOf(v).map(l => { const i = l.indexOf(':'); return i > 0 ? { title: l.slice(0, i).trim(), body: l.slice(i + 1).trim() } : { title: l, body: '' }; });
const tilesIn = v => linesOf(v).map(l => { const [label, value, note] = l.split('|').map(x => (x || '').trim()); return { label: label || '', value: value || '', note: note || '' }; });
function recapForm(id) {
  const cl = S.calls.find(c => c.id === id), r = cl.recap || {};
  const ta = (n, label, v, rows = 3, hint = '') => `<label>${label}<textarea name="${n}" rows="${rows}">${esc(v || '')}</textarea>${hint ? `<small class="muted">${hint}</small>` : ''}</label>`;
  const T = xs => (xs || []).map(x => x.body ? `${x.title}: ${x.body}` : x.title).join('\n'), N = xs => (xs || []).map(x => [x.label, x.value, x.note].join(' | ')).join('\n');
  modal('Edit the recap', `<form data-form="recap-edit" data-id="${id}" class="stack">
    ${ta('headline', 'Top tiles', N(r.headline), 3, 'One a line: label | value | note. Up to three.')}
    ${ta('letter', 'Opening paragraph', r.letter, 5)}${ta('quote', 'In their words (their exact words, or leave empty)', r.quote, 2)}
    <div class="two"><label>Win of the week<input name="win_title" value="${esc((r.win || {}).title || '')}"></label>${ta('win_body', 'The win, in a few lines', (r.win || {}).body, 3)}</div>
    ${ta('points', 'What we worked on', T(r.points), 7, 'One a line: Title: what to do.')}${ta('insight', 'Key insight', r.insight, 2)}
    ${ta('numbers', 'The numbers', N(r.numbers), 4, 'One a line: label | value | note.')}${ta('unclear', 'Anything not clear on the recording', r.unclear, 2)}
    ${ta('money_work', 'Their work before next time', T(r.money_work), 5, 'One a line: Title: detail. These become the school’s actions when you approve.')}
    <div class="two">${ta('bring_next', 'Bring to the next call', (r.bring_next || []).join('\n'), 4, 'One a line.')}${ta('next_agenda', 'Next call’s agenda', (r.next_agenda || []).join('\n'), 4, 'One a line.')}</div>
    ${ta('rx', 'Their focus (one sentence)', r.rx, 2)}${ta('follow_ups', 'What MAM will do', (r.follow_ups || []).join('\n'), 3, 'One a line.')}
    ${ta('one_sentence', 'In one sentence', r.one_sentence, 2)}<label>Next call<input name="next_session" value="${esc(r.next_session || '')}"></label>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
}
function recapCard(cl) {
  const rec = (S.recs || []).filter(x => x.call_id === cl.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0], r = cl.recap;
  return `<div class="card stack"><div class="row between"><h2>Recap for the school</h2>${r ? (cl.recap_status === 'approved' ? pill('Shared', 'ok') : pill('Draft', 'warn')) : ''}</div>
    ${rec ? `<p class="muted small">Zoom recording received${rec.minutes ? `, ${rec.minutes} minutes` : ''}${rec.transcript ? `, ${plural(rec.transcript.split(/\s+/).length, 'word')} of transcript` : ''}.${rec.status === 'failed' ? ` <span class="err">${esc(rec.error || 'It couldn’t be read.')}</span>` : ''}</p>` : '<p class="muted small">No Zoom recording for this call. The recap is written from your notes.</p>'}
    ${r ? `<p class="pre">${esc(r.one_sentence || '')}</p><div class="row"><a class="btn pri" href="#recap/${cl.id}">${cl.recap_status === 'approved' ? 'Open the recap' : 'Check and approve'}</a><button class="btn" data-act="call-recap" data-id="${cl.id}">Write it again</button></div>`
      : `<div><button class="btn pri" data-act="call-recap" data-id="${cl.id}">Write the recap</button></div><p class="muted small">Claude writes it in MAM’s recap layout: the win, what you worked on, the numbers, their work before next time, what to bring and the next call. You check it before the school sees it.</p>`}</div>`;
}
function zoomCard() {
  const unmatched = (S.recs || []).filter(x => x.status === 'unmatched' || x.status === 'failed').sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 10);
  const linked = S.schools.filter(s => s.zoom_meeting_id).length;
  const url = (window.MB_CONFIG || {}).supabaseUrl ? (window.MB_CONFIG.supabaseUrl + '/functions/v1/mb-zoom-hook') : 'https://<project>.supabase.co/functions/v1/mb-zoom-hook';
  return `<div class="card stack gap-top"><h2>Zoom (1:1 recaps)</h2>
    <p class="muted small">When a 1:1’s transcript is ready, Zoom sends it here. MAM Hub finds the school, opens that day’s call, and Claude drafts the recap. The coach gets a notification to check it. ${plural(linked, 'school has', 'schools have')} a 1:1 meeting ID set (Edit school).</p>
    ${unmatched.length ? `<h3>Recordings that need a school</h3><div class="list">${unmatched.map(x => `<div class="item"><span class="grow"><span class="t">${esc(x.topic || 'Zoom meeting')}</span><span class="s">${esc(fmtWhen(x.started_at || x.created_at))}${x.minutes ? ` · ${x.minutes} min` : ''}${x.error ? ' · ' + esc(x.error) : ''}</span></span>
      ${x.transcript ? `<select data-act="zoom-pick" data-id="${x.id}" aria-label="School"><option value="">Pick the school…</option>${S.schools.filter(s => s.status !== 'ended').map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>` : ''}</div>`).join('')}</div>` : ''}
    <details><summary>How to connect Zoom</summary><ol class="small">
      <li>Zoom account settings: turn on <b>Cloud recording</b> and <b>Create audio transcript</b> (a paid plan; Business or higher has transcripts).</li>
      <li>On marketplace.zoom.us, an admin builds a <b>General app</b> (or webhook-only app). Under <b>Event subscriptions</b> add this address: <code>${esc(url)}</code>, and the event <b>Recording › Recording transcript files have completed</b>. Turn on <b>Include a download token</b>.</li>
      <li>Copy the app’s <b>Secret Token</b> into Supabase › Edge Functions › Secrets as <code>ZOOM_WEBHOOK_SECRET</code>, then press <b>Validate</b> in Zoom.</li>
      <li>For each school, put its 1:1 meeting ID in Edit school. Calls with the school’s name in the meeting topic are matched too.</li></ol></details></div>`;
}

// ---------- notifications ----------
// Phones and computers get a notification for replies to their posts and threads, mentor answers and approvals,
// a ready recap, and (MAM) new questions. On iPhone this works once MAM Hub is added to the Home Screen.
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function pushState() { if (!pushOK()) return isIOS() && !standalone() ? 'install' : 'no'; return Notification.permission === 'granted' ? (S.pushOn ? 'on' : 'granted') : Notification.permission === 'denied' ? 'blocked' : 'ask'; }
async function pushCheck() { try { if (!pushOK()) return; const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); S.pushOn = !!sub; } catch (_) {} }
function pushBanner() {
  if (DB.demo) return `<div class="nudge noti"><span class="grow"><b>Notifications</b> · Members get one when someone replies to them, when a mentor answers, and when a recap is ready.${isMam() ? ' Mentors get one for every new question.' : ''} (Turned on from the live app.)</span></div>`;
  const st = pushState(); if (st === 'on' || st === 'no') return '';
  if (st === 'install') return `<div class="nudge noti"><span class="grow"><b>Get notifications on your iPhone:</b> add MAM Hub to your Home Screen first, then open it from there and turn them on.</span><button class="btn sm" data-act="install">How</button></div>`;
  if (st === 'blocked') return `<div class="nudge noti"><span class="grow"><b>Notifications are blocked</b> for MAM Hub in this browser’s settings. Allow them there to hear about replies and answers.</span></div>`;
  return `<div class="nudge noti"><span class="grow"><b>Know when someone replies.</b> Turn on notifications for replies, mentor answers and your call recaps.</span><button class="btn sm pri" data-act="push-on">Turn on</button></div>`;
}
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...b].map(c => c.charCodeAt(0))); };
async function pushOn() {
  if (await Notification.requestPermission() !== 'granted') { draw(); throw new Error('Notifications weren’t allowed.'); }
  const k = await DB.fn('mb-push', { act: 'key' }); if (!k.ok) throw new Error(k.error || 'No key');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(k.key) });
  const j = sub.toJSON();
  await DB.upsert('push_subscriptions', { person_id: S.me.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device: (isIOS() ? 'iPhone' : navigator.platform || 'Browser').slice(0, 40) }, 'endpoint');
  S.pushOn = true;
}
// Signing out ends this device's notifications, so the next person to use it doesn't see them. Never holds up the sign-out.
async function pushOff() {
  if (DB.demo || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const off = async () => {
    const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription(); if (!sub) return;
    await Promise.allSettled([sub.unsubscribe(), DB.del('push_subscriptions', { endpoint: sub.endpoint })]); S.pushOn = false;
  };
  await Promise.race([off().catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
}
const pushEvent = (kind, id) => { if (!DB.demo && id) DB.fn('mb-push', { act: 'event', kind, id }).catch(() => {}); };
// The unread count on Community: replies in your threads since you last looked (MAM: open questions).
const cmSeenKey = () => 'mam-cm-seen-' + (S.me || {}).id;
function cmUnread() {
  if (!S.me || !S.cm) return 0;
  if (isMam()) return S.cm.filter(p => p.kind === 'question' && p.status === 'open' && !p.hidden).length;
  let seen = ''; try { seen = localStorage.getItem(cmSeenKey()) || ''; } catch (_) {}
  const mine = new Set(S.cm.filter(p => p.author_id === S.me.id).map(p => p.id));
  (S.cmr || []).forEach(r => { if (r.author_id === S.me.id) mine.add(r.post_id); });
  return (S.cmr || []).filter(r => mine.has(r.post_id) && r.author_id !== S.me.id && r.created_at > seen).length;
}

// ---------- actions ----------
const ACT = {
  close: () => close(),
  install: async () => {
    if (installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => null); installEvt = null; draw(); return; }
    modal('Add MAM Hub to your home screen', `<ol class="stack steps-ios"><li>Open this page in <b>Safari</b>.</li>
      <li>Tap the <b>Share</b> button (the square with an arrow pointing up).</li><li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>
      <p class="muted small">MAM Hub then opens full screen from its own icon, like any other app.</p>`);
  },
  more: () => { const sh = $('.shell'); const open = sh.classList.toggle('more-open'); if (open) openStep(); const b = $('.mbar [data-act=more]'); if (b) b.setAttribute('aria-expanded', open); },
  'sign-out': async () => { await pushOff(); await DB.auth.out(); location.hash = ''; location.reload(); },
  'pk-in': el => busy(el, async () => {
    try { await DB.auth.passkeyIn(); } catch (e) { throw new Error(/cancel|abort|not ?allowed/i.test(e.message) ? 'Passkey sign-in was cancelled.' : 'No passkey for MAM Hub on this device yet. Sign in with an email code, then add one.'); }
    pkMark('used'); // signed in with one, so there is one: don't offer to add another (the installed app doesn't share Safari's storage)
    if (!S.me) boot(); else draw();
  }),
  'pk-add': el => busy(el, async () => {
    try { await DB.auth.passkeyAdd(); } catch (e) { throw new Error(/cancel|abort|not ?allowed/i.test(e.message) ? 'Cancelled: no passkey was added.' : 'The passkey couldn’t be added: ' + e.message); }
    pkMark('added'); draw(); toast('Passkey added. Next time, tap “Sign in with a passkey”.');
  }),
  'pk-skip': () => { pkMark('skipped'); draw(); },
  'demo-reset': async () => { DB.reset(); await boot(); toast('Demo reset'); },
  filter: el => { S.filter = el.dataset.v; draw(); },
  'act-filter': el => { S.actFilter = el.dataset.v; draw(); },
  'school-new': () => modal('Add a school', schoolForm()),
  'school-edit': el => modal('Edit school', schoolForm(S._s[el.dataset.id])),
  'sp-add': el => spAddForm(el.dataset.id),
  'sp-remove': async el => {
    const p = S._p[el.dataset.person], s = S._s[el.dataset.school];
    if (!confirm(`Take ${p.name} off ${s.name}? They keep their sign-in; they just stop seeing this school.`)) return;
    await busy(el, async () => { await DB.del('school_people', { school_id: s.id, person_id: p.id }); await refresh(); toast('Removed'); });
  },
  'person-new': () => personForm(),
  person: el => { if (isMamAdmin()) personForm(S._p[el.dataset.id]); },
  'ghl-check': async el => busy(el, async () => {
    try { S.ghl = await DB.fn('mb-ghl', { act: 'check' }); } catch (e) { S.ghl = { ok: false, error: e.message }; }
    draw();
  }),
  'ghl-pull': async el => busy(el, async () => {
    let r = { more: true }, page = 1, started = null, got = 0;
    while (r.more) {
      r = await DB.fn('mb-ghl', { act: 'pull', page, started });
      if (!r.ok) throw new Error(r.error || 'Pull failed');
      page = r.page; started = r.started; got += r.got || 0;
      if (r.more) toast(`${got.toLocaleString()} contacts so far…`);
    }
    await refresh(); toast(`${(r.contacts || 0).toLocaleString()} contacts copied`);
  }),
  'ghl-link': el => { S.ghlQ = ''; ghlLinkForm(el.dataset.id); },
  'ghl-pick': async el => busy(el, async () => { await DB.update('schools', { id: el.dataset.id }, { ghl_contact_id: el.dataset.c }); close(); await refresh(); toast('Linked'); }),
  'ghl-unlink': async el => busy(el, async () => { await DB.update('schools', { id: el.dataset.id }, { ghl_contact_id: null }); await refresh(); toast('Unlinked'); }),
  'call-start': async el => busy(el, async () => {
    const s = S._s[el.dataset.id];
    const c = await DB.insert('calls', { school_id: s.id, coach_id: S.me.id, call_date: today(), status: 'open', notes: '', bm_week_before: s.bm_week || null, bm_week_after: s.bm_week || null, created_by: S.me.id });
    await load(); go('call/' + c.id);
  }),
  'call-finish': async el => {
    const cl = S.calls.find(c => c.id === el.dataset.id);
    if (!String(cl.summary || '').trim() && !confirm('There’s no summary for the school yet. Finish anyway?')) return;
    await busy(el, async () => {
      clearTimeout(saveTimer);
      const minutes = Math.max(1, Math.round((Date.now() - Date.parse(cl.created_at)) / 60000));
      await DB.update('calls', { id: cl.id }, { status: 'done', finished_at: new Date().toISOString(), notes: cl.notes, summary: cl.summary || null, bm_week_after: cl.bm_week_after, minutes: minutes < 600 ? minutes : null });
      if (cl.bm_week_after && cl.bm_week_after !== (S._s[cl.school_id] || {}).bm_week) await DB.update('schools', { id: cl.school_id }, { bm_week: cl.bm_week_after });
      await load(); go('school/' + cl.school_id); toast('Call finished. The school can now see the summary.');
    });
  },
  'call-reopen': async el => busy(el, async () => { await DB.update('calls', { id: el.dataset.id }, { status: 'open', finished_at: null }); await refresh(); }),
  'call-ai': async el => {
    const cl = S.calls.find(c => c.id === el.dataset.id);
    clearTimeout(saveTimer); await DB.update('calls', { id: cl.id }, { notes: cl.notes, summary: cl.summary || null });
    await busy(el, async () => {
      el.textContent = 'Reading your notes…';
      try { const r = await DB.fn('mb-ai', { act: 'call_summary', call_id: cl.id }); if (!r.ok) throw new Error(r.error); aiReview(cl.id, r); }
      finally { el.textContent = 'Suggest summary and actions'; }
    });
  },
  'action-new': el => actionForm({ school_id: el.dataset.id }),
  'action-edit': el => actionForm(S.actions.find(a => a.id === el.dataset.id)),
  'action-drop': async el => {
    const a = S.actions.find(x => x.id === el.dataset.id);
    if (!confirm(`Drop “${a.title}”? It stays on record as dropped.`)) return;
    await busy(el, async () => { await DB.update('actions', { id: a.id }, { status: 'dropped' }); close(); await refresh(); });
  },
  'kpi-new': el => kpiForm(el.dataset.id),
  'cm-new': el => cmForm(el.dataset.k),
  'cm-space': el => { S.cmSpace = el.dataset.v; draw(); },
  'cm-draft': el => { const p = S.cm.find(x => x.id === el.dataset.id), t = el.closest('form').elements.body; t.value = cmDraft(p); t.focus(); },
  'cm-call': el => busy(el, async () => { await DB.update('cm_posts', { id: el.dataset.id }, { status: 'call' }); await cmReload(); toast('Moved to Thursday’s call'); }),
  'cm-approve': el => busy(el, async () => { const r = S.cmr.find(x => x.id === el.dataset.id); await DB.update('cm_replies', { id: r.id }, { approved: !r.approved, approved_by: r.approved ? null : S.me.id }); if (!r.approved) pushEvent('cm_approve', r.id); await cmReload(); }),
  'cm-hide': el => busy(el, async () => { const p = S.cm.find(x => x.id === el.dataset.id); await DB.update('cm_posts', { id: p.id }, { hidden: !p.hidden }); await cmReload(); }),
  'cm-feature': el => busy(el, async () => { const p = S.cm.find(x => x.id === el.dataset.id); await DB.update('cm_posts', { id: p.id }, { featured: !p.featured }); await cmReload(); toast(p.featured ? 'Taken off the case studies' : 'Marked as a case study'); }),
  'base-new': el => baseForm(el.dataset.id),
  'bm-tab': el => { S.bmTab = el.dataset.v; draw(); },
  'course-new': () => courseForm(),
  'course-edit': el => courseForm(S._c[el.dataset.id]),
  'module-new': el => moduleForm({ course_id: el.dataset.id }),
  'module-edit': el => moduleForm(S.modules.find(m => m.id === el.dataset.id)),
  'module-del': async el => busy(el, async () => { await DB.del('course_modules', { id: el.dataset.id }); close(); await refresh(); toast('Removed'); }),
  'lesson-new': el => { const m = S.modules.find(x => x.id === el.dataset.id); lessonForm({ course_id: m.course_id, module_id: m.id }); },
  'lesson-edit': el => lessonForm(S.lessons.find(l => l.id === el.dataset.id)),
  'lesson-del': async el => { if (!confirm('Remove this lesson?')) return; await busy(el, async () => { await DB.del('lessons', { id: el.dataset.id }); close(); await refresh(); toast('Removed'); }); },
  'quiz-edit': el => quizForm(el.dataset.id),
  'enrol-new': el => enrolForm(el.dataset.id),
  'enrol-end': async el => {
    const e = S.enrol.find(x => x.id === el.dataset.id), p = S._p[e.person_id];
    if (!confirm(`End ${p.name}’s access? Their progress and certificate are kept.`)) return;
    await busy(el, async () => { await DB.update('enrolments', { id: e.id }, { status: 'ended' }); await refresh(); toast('Access ended'); });
  },
  'req-new': el => {
    const c = S._c[el.dataset.id], mine = schoolsOf(S.me.id);
    modal('Ask for ' + c.title, `<form data-form="req" data-id="${c.id}" class="stack">${mine.length > 1 ? `<label>For which school<select name="school_id">${mine.map(x => `<option value="${x.s.id}">${esc(x.s.name)}</option>`).join('')}</select></label>` : `<input type="hidden" name="school_id" value="${mine[0] ? mine[0].s.id : ''}">`}
      <label>Anything your coach should know? (optional)<input name="note"></label><p class="muted small">Martial Arts Mentors decides. You’ll see the course here once it’s approved.</p>
      <div class="row"><button class="btn pri" type="submit">Ask</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
  },
  'req-approve': async el => busy(el, async () => { await DB.update('access_requests', { id: el.dataset.id }, { status: 'approved' }); await refresh(); toast('Access given'); }),
  'req-decline': async el => { if (!confirm('Decline this request? They can ask again.')) return; await busy(el, async () => { await DB.update('access_requests', { id: el.dataset.id }, { status: 'declined' }); await refresh(); toast('Declined'); }); },
  'lesson-done': async el => busy(el, async () => { await DB.rpc('finish_lesson', { p_lesson: el.dataset.id, p_done: true }); await load(); go(el.dataset.next); }),
  'lesson-undone': async el => busy(el, async () => { await DB.rpc('finish_lesson', { p_lesson: el.dataset.id, p_done: false }); await refresh(); }),
  'quiz-again': () => { S.quizShown = null; draw(); window.scrollTo(0, 0); },
  'cert-claim': async el => busy(el, async () => { const c = await DB.rpc('claim_certificate', { p_course: el.dataset.id }); await load(); go('cert/' + c.id); }),
  print: () => window.print(),
  'bill-new': el => billForm({ school_id: el.dataset.id, provider: 'manual' }),
  'bill-edit': el => billForm(S.subs.find(x => x.id === el.dataset.id)),
  'bill-status': async el => busy(el, async () => { S.billStatus = await DB.fn('mb-billing', { act: 'status' }); if (S.billStatus.ok === false) throw new Error(S.billStatus.error); draw(); }),
  'bill-link': el => {
    const prices = S.billProducts.filter(p => p.provider === 'stripe' && p.active);
    modal('Make a payment link', `<form data-form="bill-link" data-id="${el.dataset.id}" class="stack"><label>What for<select name="price_ref">${prices.map(p => `<option value="${esc(p.ref)}">${esc(p.label)}</option>`).join('')}</select></label>
      <p class="muted small">Opens a Stripe Checkout page for ${esc(S._s[el.dataset.id].name)}. Copy the link and send it to the owner. When they pay, their billing shows up here by itself.</p>
      <div class="row"><button class="btn pri" type="submit">Make the link</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
  },
  'bill-portal': async el => busy(el, async () => {
    const r = await DB.fn('mb-billing', { act: 'portal', school_id: el.dataset.id, return_url: location.origin + location.pathname });
    if (!r.ok) throw new Error(r.error); location.href = r.url;
  }),
  'bprod-new': () => bprodForm({ provider: 'stripe', active: true }),
  'bprod-edit': el => bprodForm(S.billProducts.find(p => p.id === el.dataset.id)),
  'tpl-new': el => { S.tplDraft = { kind: el.dataset.kind, title: '', summary: '', trigger: '', details: '', steps: [{ when: 'Straight away', days: 0, channel: 'sms', subject: '', body: '' }], tasks: [], published: false }; tplForm(); },
  'tpl-edit': el => { S.tplDraft = JSON.parse(JSON.stringify(S.templates.find(t => t.id === el.dataset.id))); tplForm(); },
  'tpl-step-add': () => { tplRead($('form[data-form=tpl]')).steps.push({ when: '', days: 0, channel: 'sms', subject: '', body: '' }); tplForm(); },
  'tpl-step-del': el => { tplRead($('form[data-form=tpl]')).steps.splice(Number(el.dataset.i), 1); tplForm(); },
  'tpl-install': async el => busy(el, async () => { const r = await DB.rpc('tpl_install', { p_template: el.dataset.id, p_school: el.dataset.school }); await load(); go('tpl/' + (r.id || r[0].id)); toast('Installed, switched off. Check the wording, then approve it.'); }),
  'tpl-approve': async el => {
    const i = S.installs.find(x => x.id === el.dataset.id);
    if (i.steps.some(s => /\{\w+\}/.test(fill(s.body, i.school_id)))) return toast('A merge field isn’t recognised. Check the wording.');
    if (!confirm('Approve this wording for your school? It still won’t send until you switch it on, and sending is connected.')) return;
    await busy(el, async () => { await DB.update('tpl_installs', { id: i.id }, { approved_at: new Date().toISOString() }); await refresh(); toast('Approved'); });
  },
  'tpl-switch': async el => busy(el, async () => { await DB.update('tpl_installs', { id: el.dataset.id }, { switched_on: !!el.dataset.on }); await refresh(); toast(el.dataset.on ? 'Switched on. It will send once sending is connected.' : 'Switched off'); }),
  'tpl-archive': async el => {
    const i = S.installs.find(x => x.id === el.dataset.id);
    if (!confirm(`Take “${i.title}” off your list? It’s switched off and kept on record.`)) return;
    await busy(el, async () => { await DB.update('tpl_installs', { id: i.id }, { archived: true }); await load(); go('os/' + i.school_id); toast('Removed'); });
  },
  'os-tab': el => { S.osTab = el.dataset.v; S.osQ = ''; draw(); },
  'os-group': el => { S.osGroup = el.dataset.v; draw(); },
  'os-open': el => osOpen(el.dataset.id),
  'os-new': el => modal(el.dataset.status === 'lead' ? 'Add a lead' : 'Add a member', osStudentForm({ school_id: el.dataset.id, status: el.dataset.status }), true),
  'os-move': el => osMoveForm(S.osStudents.find(x => x.id === el.dataset.id), el.dataset.to),
  'os-follow': el => osFollowForm(S.osStudents.find(x => x.id === el.dataset.id), el.dataset.kind),
  'os-import': el => osImportForm(el.dataset.id),
  'os-here': async el => busy(el, async () => {
    const k = S.osStudents.find(x => x.id === el.dataset.id);
    if (osHere(k.id)) await DB.del('os_checkins', { student_id: k.id, day: today() });
    else await DB.insert('os_checkins', { student_id: k.id, day: today(), school_id: k.school_id });
    await refreshOS();
  }),
  'os-numbers': async el => busy(el, async () => { await DB.rpc('os_numbers_now', { p_school: el.dataset.id }); await refreshOS(); toast('This week worked out again'); }),
  'p-start': async el => busy(el, async () => {
    const r = await DB.fn('mb-practice', { act: 'start', scenario_id: el.dataset.id, level: S.pLevel || 'normal' });
    if (!r.ok) throw new Error(r.error); S.pcalls.unshift(r.call); go('pcall/' + r.call.id); sayAloud(r.call.turns[0].t);
  }),
  'p-end': async el => {
    hush(); el.textContent = 'Scoring…';
    await busy(el, async () => {
      try { const r = await DB.fn('mb-practice', { act: 'end', id: el.dataset.id }); if (!r.ok) throw new Error(r.error);
        const i = S.pcalls.findIndex(c => c.id === r.call.id); S.pcalls[i] = r.call; draw(); window.scrollTo(0, 0); }
      finally { if (el.isConnected) el.textContent = 'Finish and score my call'; }
    });
  },
  'p-mic': el => {
    try {
      hush(); const r = new SR(), tx = el.form.elements.text; r.lang = 'en-AU'; r.interimResults = true; el.textContent = 'Listening…';
      r.onresult = e => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; tx.value = t; };
      r.onend = () => { el.textContent = 'Speak'; if (tx.value.trim()) el.form.requestSubmit(); };
      r.start();
    } catch (e) { el.disabled = true; toast('The microphone isn’t available here. Type instead.'); }
  },
  'scen-new': el => scenForm({ school_id: el.dataset.school || null }),
  'scen-edit': el => scenForm(S.scen.find(x => x.id === el.dataset.id)),
  'pword-edit': el => {
    const sc = S.scen.find(x => x.id === el.dataset.id), w = (S.pword.find(x => x.school_id === el.dataset.school && x.scenario_id === sc.id) || {}).wording || '';
    modal('Your wording: ' + sc.title, `<form data-form="pword" data-id="${sc.id}" data-school="${el.dataset.school}" class="stack">
      <p class="muted small">MAM’s checklist: ${esc(sc.checklist.join('; '))}</p>
      <label>The lines your school uses on this call<textarea name="wording" rows="8">${esc(w)}</textarea></label>
      <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`, true);
  },
  'bmw-new': () => bmWeekForm(),
  'bmw-edit': el => { if (isMamAdmin()) bmWeekForm(S._w[el.dataset.id]); else go(`week/${(S.schools.find(s => s.bm_week === Number(el.dataset.id)) || {}).id}/${el.dataset.id}`); },
  'bm-reopen': async el => {
    if (!confirm('Reopen this week? It goes back to “working on it”.')) return;
    await busy(el, async () => { await bmSave(el.dataset.school, el.dataset.week, { status: 'started' }); await refresh(); });
  }
};
// Counts a lesson view (and logs it) when a lesson is opened. MAM previews are logged too.
async function logView(lid) {
  try { const r = await DB.rpc('view_lesson', { p_lesson: lid }); const i = S.lp.findIndex(x => x.person_id === r.person_id && x.lesson_id === lid); if (i >= 0) S.lp[i] = r; else S.lp.push(r); }
  catch (e) { /* no access: the page already says so */ }
}
// Saves part of a school's work on a week (creates the row the first time).
async function bmSave(sid, week, patch) {
  week = Number(week);
  const r = (await DB.upsert('bm_progress', { school_id: sid, week, ...patch }, 'school_id,week'))[0];
  const i = S.bmProg.findIndex(p => p.school_id === sid && p.week === week);
  if (r) { if (i >= 0) S.bmProg[i] = r; else S.bmProg.push(r); }
  return r;
}
let bmTimer = null;
// Saves every worksheet answer on the page (keeps answers to questions that have since been reworded).
async function bmFlush(sid, week) {
  clearTimeout(bmTimer); bmTimer = null;
  const w = S._w[week], boxes = document.querySelectorAll(`textarea[data-act=bm-answer][data-school="${sid}"][data-week="${week}"]`);
  if (!w || !boxes.length) return;
  const answers = { ...((bmProg(sid, week) || {}).answers || {}) };
  boxes.forEach(b => { answers[w.worksheet[Number(b.dataset.q)]] = b.value; });
  await bmSave(sid, week, { answers });
}
const FORMS = {
  async school(f, d) {
    const row = { name: d.name, city: d.city || null, started: d.started || null, plan: d.plan, status: d.status, coach_id: d.coach_id || null,
      bm_week: d.bm_week ? Number(d.bm_week) : null, connection: d.connection, notes: d.notes || null, zoom_meeting_id: (d.zoom_meeting_id || '').replace(/\D/g, '') || null };
    if (f.dataset.id) await DB.update('schools', { id: f.dataset.id }, row); else { const s = await DB.insert('schools', row); close(); await load(); return go('school/' + s.id); }
    close(); await refresh(); toast('Saved');
  },
  async sp(f, d) {
    let pid = d.person_id;
    if (!pid) {
      if (!isMamAdmin()) throw new Error('Pick someone from the list.');
      if (!d.name || !d.email) throw new Error('Add their name and email.');
      pid = (await DB.insert('people', { name: d.name, email: d.email.toLowerCase() })).id;
    }
    await DB.insert('school_people', { school_id: f.dataset.id, person_id: pid, role: d.role });
    close(); await refresh(); toast('Added');
  },
  async person(f, d) {
    const row = { name: d.name, email: d.email.toLowerCase(), mobile: d.mobile || null };
    const self = S.me && f.dataset.id === S.me.id;
    const boss = !isSuper() && ['owner', 'admin'].includes((S._p[f.dataset.id] || {}).mam_role);
    if (!self && !boss) { row.mam_role = d.mam_role || null; if (f.dataset.id) row.active = !!d.active; }
    if (!self && f.dataset.id && isSuper()) { row.super = !!d.super; if (row.super && row.mam_role !== 'owner') throw new Error('Only a MAM owner can be a super admin. Set their MAM role to Owner first.'); }
    if (f.dataset.id) await DB.update('people', { id: f.dataset.id }, row); else await DB.insert('people', row);
    close(); await refresh(); toast('Saved');
  },
  async ghl(f, d) {
    await DB.upsert('settings', { key: 'ghl', value: { ...setting('ghl'), location_id: d.location_id } }, 'key');
    S.ghl = null; await refresh(); toast('Saved');
  },
  async action(f, d) {
    const row = { title: d.title, side: d.side, due: d.due || null, owner_id: d.owner_id || null };
    if (f.dataset.id) await DB.update('actions', { id: f.dataset.id }, row);
    else await DB.insert('actions', { ...row, school_id: f.dataset.school, status: 'open', created_by: S.me.id });
    close(); await refresh(); toast('Saved');
  },
  async 'quick-action'(f, d) {
    const cl = S.calls.find(c => c.id === f.dataset.id);
    await DB.insert('actions', { title: d.title, side: d.side, due: d.due || null, school_id: cl.school_id, call_id: cl.id, status: 'open', created_by: S.me.id });
    await refresh(); const t = $('form[data-form=quick-action] input[name=title]'); if (t) t.focus();
  },
  async kpi(f, d) {
    const wk = monday(d.week_start);
    const row = { school_id: f.dataset.id, week_start: wk, note: d.note || null, source: 'typed', entered_by: S.me.id, entered_at: new Date().toISOString() };
    NUMS.forEach(([k]) => { row[k] = d[k] === '' ? null : Math.max(0, Math.round(Number(d[k]))); });
    if (NUMS.every(([k]) => row[k] == null)) throw new Error('Add at least one number.');
    if ('revenue' in d) row.revenue = d.revenue === '' ? null : Math.max(0, Number(d.revenue));
    await DB.upsert('kpi_weekly', row, 'school_id,week_start');
    close(); await refresh(); toast('Numbers saved for the week of ' + fmtShort(wk));
  },
  async 'cm-post'(f, d) {
    const k = f.dataset.k, sid = d.school_id || ((schoolsOf(S.me.id)[0] || {}).s || {}).id || null;
    if (hasEmoji(d.title + ' ' + (d.body || ''))) throw new Error('Take out the emoji: they can’t be saved.');
    const row = await DB.insert('cm_posts', { kind: k, space: d.space || null, title: d.title, body: d.body || '', school_id: sid, author_id: S.me.id, status: 'open', last_at: new Date().toISOString() });
    pushEvent('cm_post', row.id);
    close(); await cmReload(); go('cpost/' + row.id); toast(k === 'question' ? 'Sent to the mentors. Answered Thursday.' : 'Posted');
  },
  async 'cm-reply'(f, d) {
    const p = S.cm.find(x => x.id === f.dataset.id), mentor = isMam() && p.kind === 'question';
    if (hasEmoji(d.body)) throw new Error('Take out the emoji: they can’t be saved.');
    const rr = await DB.insert('cm_replies', { post_id: p.id, author_id: S.me.id, body: d.body, is_mentor: mentor }); pushEvent('cm_reply', rr && rr.id);
    // the database moves the post up by itself (cm_bump); members can't change a post, so only MAM (and the demo) write here
    if (mentor) await DB.update('cm_posts', { id: p.id }, { status: 'answered', last_at: new Date().toISOString() });
    else if (DB.demo || isMam()) await DB.update('cm_posts', { id: p.id }, { last_at: new Date().toISOString() });
    await cmReload();
  },
  async 'cm-answer'(f, d) {
    if (!d.body || d.body.includes('[Your answer]')) throw new Error('Write the answer first (replace [Your answer]).');
    const rr = await DB.insert('cm_replies', { post_id: f.dataset.id, author_id: S.me.id, body: d.body, is_mentor: true }); pushEvent('cm_reply', rr && rr.id);
    await DB.update('cm_posts', { id: f.dataset.id }, { status: 'answered', last_at: new Date().toISOString() });
    await cmReload(); toast('Answered, and saved to the library');
  },
  async baseline(f, d) {
    const n = Math.round(Number(d.students_1jan));
    if (!(n >= 0)) throw new Error('Add how many active students you had on 1 January.');
    const row = { school_id: f.dataset.id, year: curYear(), students_1jan: n, fee_weekly: d.fee_weekly === '' ? null : Math.max(0, Number(d.fee_weekly)),
      share_revenue: !!d.share_revenue, updated_by: S.me.id, updated_at: new Date().toISOString() };
    await DB.upsert('school_numbers', row, 'school_id,year');
    close(); await refresh(); toast('Starting point saved');
  },
  async course(f, d) {
    const row = { title: d.title, summary: d.summary || '', program_key: d.program_key || null, pass_mark: Math.min(100, Math.max(1, Number(d.pass_mark) || 80)),
      certificate: !!d.certificate, included_platinum: !!d.included_platinum, published: !!d.published, hub: d.hub || null, level: d.level ? Number(d.level) : null };
    if (f.dataset.id) { await DB.update('courses', { id: f.dataset.id }, row); close(); await refresh(); }
    else { const c = await DB.insert('courses', { ...row, sort: S.courses.length * 10 }); close(); await load(); go('course/' + c.id); }
    toast('Saved');
  },
  async module(f, d) {
    const row = { title: d.title, sort: Number(d.sort) || 0 };
    if (f.dataset.id) await DB.update('course_modules', { id: f.dataset.id }, row); else await DB.insert('course_modules', { ...row, course_id: f.dataset.course });
    close(); await refresh(); toast('Saved');
  },
  async lesson(f, d) {
    const row = { title: d.title, module_id: d.module_id, sort: Number(d.sort) || 0, video_url: d.video_url || null, body: d.body || '' };
    if (f.dataset.id) await DB.update('lessons', { id: f.dataset.id }, row); else await DB.insert('lessons', { ...row, course_id: f.dataset.course });
    close(); await refresh(); toast('Saved');
  },
  async quiz(f, d) {
    const m = S.modules.find(x => x.id === f.dataset.id); let n = 0;
    for (let i = 0; ('q' + i) in d; i++) {
      const id = d['id' + i], q = d['q' + i], opts = (d['o' + i] || '').split('\n').map(x => x.trim()).filter(Boolean), a = Number(d['a' + i]) - 1;
      if (!q) { if (id) await DB.del('quiz_questions', { id }); continue; }
      if (opts.length < 2 || opts.length > 6) throw new Error(`Question ${i + 1} needs 2 to 6 options.`);
      if (!(a >= 0 && a < opts.length)) throw new Error(`Question ${i + 1}: the right answer must be between 1 and ${opts.length}.`);
      const row = { question: q, options: opts, sort: (++n) * 10 };
      const qid = id ? (await DB.update('quiz_questions', { id }, row), id) : (await DB.insert('quiz_questions', { ...row, course_id: m.course_id, module_id: m.id })).id;
      await DB.upsert('quiz_keys', { question_id: qid, answer: a }, 'question_id');
    }
    close(); await refresh(); toast(n ? `Quiz saved (${n} question${n === 1 ? '' : 's'})` : 'Quiz removed');
  },
  async enrol(f, d) {
    const ex = enrolOf(d.person_id, f.dataset.id), row = { status: 'active', ends: d.ends || null, source: 'given', given_by: S.me.id };
    if (ex) await DB.update('enrolments', { id: ex.id }, row); else await DB.insert('enrolments', { ...row, person_id: d.person_id, course_id: f.dataset.id });
    close(); await refresh(); toast('Access given');
  },
  async req(f, d) {
    await DB.insert('access_requests', { person_id: S.me.id, course_id: f.dataset.id, school_id: d.school_id || null, note: d.note || null, status: 'pending' });
    close(); await refresh(); toast('Asked. You’ll see it here once it’s approved.');
  },
  async 'take-quiz'(f, d) {
    const answers = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Number(v)]));
    S.quizShown = await DB.rpc('submit_quiz', { p_module: f.dataset.id, p_answers: answers });
    await load(); draw(); window.scrollTo(0, 0);
  },
  async 'p-say'(f, d) {
    const id = f.dataset.id, c = S.pcalls.find(x => x.id === id), text = (d.text || '').trim(); if (!text || S.pBusy) return;
    hush(); c.turns.push({ r: 'staff', t: text }); S.pBusy = true; draw();
    try {
      const r = await DB.fn('mb-practice', { act: 'say', id, text });
      c.turns.push({ r: 'parent', t: r.ok ? r.parent : '(' + (r.error || 'The line dropped out. Say it again.') + ')' });
      if (r.ok) sayAloud(r.parent);
    } finally { S.pBusy = false; draw(); const t = $('form[data-form=p-say] textarea'); if (t) t.focus(); }
  },
  async bill(f, d) {
    const x = f.dataset.id ? S.subs.find(y => y.id === f.dataset.id) : { provider: 'manual' };
    const row = { school_id: d.school_id || null, note: d.note || null };
    if (x.provider === 'manual') Object.assign(row, { program_key: d.program_key, status: d.status, amount_cents: d.amount ? Math.round(Number(d.amount) * 100) : null, billing_interval: d.billing_interval, current_period_end: d.current_period_end || null });
    if (x.id) await DB.update('subscriptions', { id: x.id }, row); else await DB.insert('subscriptions', { ...row, provider: 'manual' });
    close(); await refresh(); toast('Saved');
  },
  async 'bill-link'(f, d) {
    const r = await DB.fn('mb-billing', { act: 'checkout', school_id: f.dataset.id, price_ref: d.price_ref, return_url: location.origin + location.pathname });
    if (!r.ok) throw new Error(r.error);
    modal('Payment link', `<div class="stack"><p>Send this to the owner. It opens Stripe’s own payment page.</p><input readonly value="${esc(r.url)}" onfocus="this.select()"><div class="row"><button class="btn" data-act="close">Done</button></div></div>`);
  },
  async bprod(f, d) {
    const row = { provider: d.provider, ref: d.ref, label: d.label, program_key: d.program_key || null, course_id: d.course_id || null, active: !!d.active,
      blurb: d.blurb || '', trial_days: Math.min(60, Math.max(0, Number(d.trial_days) || 0)), school_id: d.school_id || null };
    if (f.dataset.id) await DB.update('billing_products', { id: f.dataset.id }, row); else await DB.insert('billing_products', row);
    close(); await refresh(); toast('Saved');
  },
  async tpl(f) {
    const d = tplRead(f), row = { kind: d.kind, title: d.title, summary: d.summary, trigger: d.trigger, details: d.details || '', steps: d.steps, tasks: d.tasks || [], bm_week: d.bm_week, published: d.published };
    if (d.steps.some(s => hasEmoji(s.body) || hasEmoji(s.subject))) throw new Error('Take out the emoji: messages can’t have them.');
    if (d.steps.some(s => !s.body.trim())) throw new Error('A message has no wording. Write it or remove it.');
    if (d.id) await DB.update('tpl_templates', { id: d.id }, row); else await DB.insert('tpl_templates', { ...row, sort: (S.templates.length + 1) * 10 });
    S.tplDraft = null; close(); await refresh(); toast('Saved');
  },
  async 'tpl-words'(f, d) {
    const i = S.installs.find(x => x.id === f.dataset.id);
    const steps = i.steps.map((s, j) => ({ ...s, body: d[`s${j}_body`] ?? s.body, subject: d[`s${j}_subject`] ?? s.subject }));
    if (steps.some(s => hasEmoji(s.body) || hasEmoji(s.subject))) throw new Error('Take out the emoji: messages can’t have them.');
    if (JSON.stringify(steps) === JSON.stringify(i.steps)) return toast('No changes');
    if (i.approved_at && !confirm('Changing the wording takes the approval away and switches it off. Save anyway?')) return;
    await DB.update('tpl_installs', { id: i.id }, { steps }); await refresh(); toast(i.approved_at ? 'Saved. Approve it again when it’s right.' : 'Saved');
  },
  async 'tpl-date'(f, d) { await DB.update('tpl_installs', { id: f.dataset.id }, { event_date: d.event_date || null }); await refresh(); toast('Date saved'); },
  async 'os-student'(f, d) {
    const row = { name: d.name, age: d.age ? Number(d.age) : null, parent_name: d.parent_name || null, phone: d.phone || null, email: (d.email || '').toLowerCase() || null,
      program: d.program || null, plan: d.plan || null, source: d.source || null, next_step: d.next_step || null, next_on: d.next_on || null, notes: d.notes || null };
    if (f.dataset.id) { await DB.update('os_students', { id: f.dataset.id }, row); await refreshOS(); osOpen(f.dataset.id); toast('Saved'); return; }
    const before = d.joined_on && d.joined_on < today(); // already a member before today: not counted as joining this week
    await DB.insert('os_students', { ...row, school_id: f.dataset.school, status: f.dataset.status, ...(d.joined_on ? { joined_on: d.joined_on } : {}), ...(before ? { imported: true } : {}) });
    close(); await refreshOS(); toast(f.dataset.status === 'lead' ? 'Lead added' : 'Member added');
  },
  async 'os-move'(f, d) {
    const k = S.osStudents.find(x => x.id === f.dataset.id), to = f.dataset.to, patch = { status: to };
    if (to === 'booked') patch.trial_at = new Date(d.trial_at).toISOString();
    if (to === 'active') { if (d.program) patch.program = d.program; if (d.plan) patch.plan = d.plan; patch.reason = null; }
    if (['hold', 'ended', 'lost'].includes(to)) patch.reason = d.reason;
    if (to === 'lead') patch.reason = null;
    await DB.update('os_students', { id: k.id }, patch); await refreshOS(); osOpen(k.id);
    toast({ booked: 'Trial booked', came: 'Came to the trial', active: k.status === 'hold' ? 'Back from hold' : 'Joined. Welcome!', hold: 'On hold', ended: 'Membership cancelled', lost: 'Marked as didn’t join', lead: 'Back to a lead' }[to]);
  },
  async 'os-follow'(f, d) {
    const k = S.osStudents.find(x => x.id === f.dataset.id);
    await DB.insert('os_followups', { school_id: k.school_id, student_id: k.id, kind: f.dataset.kind, outcome: d.outcome, note: d.note || null });
    if ((d.next_step || '') !== (k.next_step || '') || (d.next_on || '') !== (k.next_on || '')) await DB.update('os_students', { id: k.id }, { next_step: d.next_step || null, next_on: d.next_on || null });
    close(); await refreshOS(); toast('Call logged');
  },
  async 'os-settings'(f, d) {
    const lines = t => (t || '').split('\n').map(x => x.trim()).filter(Boolean);
    await DB.upsert('os_settings', { school_id: f.dataset.id, brand_name: d.brand_name || null, logo_url: d.logo_url || null, colour: d.colour || '#1f2937', programs: lines(d.programs), plans: lines(d.plans),
      start_style: d.start_style, absent_days: Math.min(60, Math.max(5, Number(d.absent_days) || 10)), modules: OSMOD.map(([k]) => k).filter(k => d['m_' + k]) }, 'school_id');
    await refreshOS(); toast('Settings saved');
  },
  async 'os-import'(f, d) {
    const { list, miss } = osParse(f.dataset.id, d.csv || '');
    if (miss.length) throw new Error('The first line needs a “name” column.');
    if (!list.length) throw new Error('Nothing to import yet. Paste a header row and at least one student.');
    if (!confirm(`Import ${list.length} student${list.length === 1 ? '' : 's'}?`)) return;
    for (let i = 0; i < list.length; i += 200) await DB.insertMany('os_students', list.slice(i, i + 200));
    close(); S.osTab = 'members'; S.osGroup = 'members'; await refreshOS(); toast(`${list.length} imported`);
  },
  async scen(f, d) {
    const row = { title: d.title, situation: d.situation, parent: d.parent, opener: d.opener, checklist: (d.checklist || '').split('\n').map(x => x.trim()).filter(Boolean), published: !!d.published };
    if (f.dataset.id) await DB.update('practice_scenarios', { id: f.dataset.id }, row);
    else await DB.insert('practice_scenarios', { ...row, school_id: f.dataset.school || null, sort: (S.scen.length + 1) * 10 });
    close(); await refresh(); toast('Saved');
  },
  async pword(f, d) {
    await DB.upsert('practice_wording', { school_id: f.dataset.school, scenario_id: f.dataset.id, wording: d.wording || '' }, 'school_id,scenario_id');
    close(); await refresh(); toast('Saved');
  },
  async bmw(f, d) {
    const week = Number(d.week), split = t => t.split('\n').map(x => x.trim()).filter(Boolean);
    if (!f.dataset.id && S._w[week]) throw new Error('Week ' + week + ' already exists.');
    await DB.upsert('bm_weeks', { week, title: d.title, video_url: d.video_url || null, lesson: d.lesson || '', worksheet: split(d.worksheet || ''), todo: split(d.todo || ''), module: d.module || null, published: !!d.published }, 'week');
    close(); await refresh(); toast('Week ' + week + ' saved');
  },
  async 'bm-done'(f, d) {
    const s = S._s[f.dataset.school], wk = Number(f.dataset.week), moving = s.bm_week === wk;
    if (bmTimer) await bmFlush(s.id, wk);
    await bmSave(s.id, wk, { status: 'implemented', note: d.note || null });
    await refresh(); toast(moving ? `Week ${wk} implemented. On to week ${wk + 1}.` : `Week ${wk} implemented.`);
  },
  async 'bm-coach'(f, d) {
    await bmSave(f.dataset.school, f.dataset.week, { coach_note: d.coach_note || null });
    await refresh(); toast('Note saved. The owner sees it on this week.');
  },
  async 'ai-apply'(f, d) {
    const cl = S.calls.find(c => c.id === f.dataset.id), r = S.aiResult || {};
    const adds = (r.new_actions || []).filter((_, i) => d['n' + i]), ups = (r.action_updates || []).filter((_, i) => d['u' + i]);
    for (const a of adds) await DB.insert('actions', { title: a.title, side: a.side === 'mam' ? 'mam' : 'school', due: addDays(cl.call_date, a.due_in_days || 7), school_id: cl.school_id, call_id: cl.id, status: 'open', created_by: S.me.id });
    for (const u of ups) await DB.update('actions', { id: u.id }, { status: u.status, ...(u.status === 'done' ? { done_at: new Date().toISOString(), done_by: S.me.id } : {}) });
    if (d.summary) await DB.update('calls', { id: cl.id }, { summary: d.summary });
    close(); await refresh(); toast(`Added ${adds.length} action${adds.length === 1 ? '' : 's'}${ups.length ? `, updated ${ups.length}` : ''}`);
  }
};
// ---------- Today (0039): one screen with what needs doing at the school today, and an 8am summary on the phone ----------
// Pulls from what the hub already knows: the Admin Hub's trials, follow-ups, holds and cancellations, the school's open
// actions, its weekly numbers, this week's Business Mastery topic and today's classes. Each line opens the place to do it.
function vToday(arg) {
  const list = schoolsOf(S.me.id).map(x => x.s).filter(s => s.status !== 'ended');
  if (!list.length) return head('Today') + '<div class="card"><p>You’re not linked to a school yet.</p></div>';
  const s = pickSchool(list, arg), sid = s.id, d = today(), hr = new Date().getHours(), first = (S.me.name || '').split(' ')[0];
  const desk = hasSys(sid, 'admin_hub') && can(sid, 'admin_hub'), ih = hasSys(sid, 'instructor_hub') && can(sid, 'instructor_hub');
  const C = desk ? deskCounts(sid) : null;
  const acts = actionsOf(sid).filter(a => a.side === 'school' && a.due && a.due <= d);
  const wk = lastWeek(), numsDue = can(sid, 'numbers') && !kpisOf(sid).some(k => k.week_start === wk);
  const bm = bmInfo(sid), cls = ih || desk ? (cfgOf(sid).classes || []).filter(x => x.day === DAYS[new Date().getDay()]).sort((a, b) => a.time.localeCompare(b.time)) : [];
  const row = (n, label, href, hot) => n ? `<a class="hn-r${hot ? ' hot' : ''}" href="${href}"><span>${esc(label)}</span><b>${n}</b><i aria-hidden="true">›</i></a>` : '';
  const ah = `#ahub/${sid}`;
  const rows = (C ? row(C.check.length, 'Trials to check: did they come?', ah, 1) + row(C.today.length, 'Trials still to come today', ah) + row(C.calls.length, 'Follow-up calls due', ah, 1)
      + row(C.pay.length, 'Enrolments signed: set up payment', ah, 1) + row(C.approve.length, 'Holds and cancellations to approve', ah, 1) + row(C.billing.length, 'Billing to pause, restart or stop', ah, 1)
      + row(C.leads.length, 'Enquiries with no trial booked', ah) : '')
    + row(acts.length, acts.some(isOverdue) ? 'Actions overdue or due today' : 'Actions due today', '#school', acts.some(isOverdue))
    + row(numsDue ? 1 : 0, 'Last week’s numbers to enter', `#nums/${sid}`);
  const push = !pushOK() ? '' : S.todayPush ? `<p class="small ok">The 8am summary is on for this device.</p>`
    : `<div class="row"><button class="btn" data-act="today-push">Send me this at 8am</button><span class="muted small">A notification each morning with what needs doing today. Only when there is something.</span></div>`;
  return head(`${hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'}${first ? ', ' + first : ''}`, `${esc(brandOf(sid))} · ${esc(fmtD(d))}`, schoolSwitch(list, sid, 'today'))
    + (leads(sid) ? guideNudge(sid) : '')
    + `<section class="card stack"><h2>Needs you today</h2>${rows ? `<div class="hn-list">${rows}</div>` : '<div class="empty">Nothing waiting. A good day to work on your Business Mastery topic.</div>'}${push}</section>`
    + (nextCard(sid) ? `<div class="gap-top">${nextCard(sid)}</div>` : '')
    + (!desk && leads(sid) && !nextCard(sid) ? `<section class="card stack gap-top"><h2>See your trials and follow-ups here</h2><p class="muted small">With the Admin Hub, every trial, follow-up call, hold and cancellation lands on this screen, with MAM’s scripts for each call.</p><div class="row"><a class="btn" href="#addons/${sid}">See the Admin Hub</a></div></section>` : '')
    + `<div class="grid two gap-top">`
    + (bm ? `<section class="card stack"><h2>This week in Business Mastery</h2><p><b>Week ${bm.week}${bm.w ? ': ' + esc(bm.w.title) : ''}</b></p><p class="muted small">Live on Thursday at 10:30am. ${bm.status === 'implemented' ? 'You’ve put this one in place.' : 'Watch it, then put one thing in place this week.'}</p><div class="row"><a class="btn" href="#week/${sid}/${bm.week}">Open this week</a></div></section>` : '')
    + (cls.length ? `<section class="card stack"><h2>Classes today</h2><div class="list">${cls.map(x => `<div class="item"><span class="grow"><span class="t">${esc(timeLabel(new Date(`${d}T${x.time}`)))} · ${esc(x.name)}</span>${x.cap ? `<span class="s">${x.cap} places</span>` : ''}</span></div>`).join('')}</div></section>` : '')
    + `</div>`;
}
async function todayPushCheck() {
  try { if (DB.demo || !pushOK() || !S.pushOn) return; const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (!sub) return;
    const mine = await DB.all('push_subscriptions'); S.todayPush = mine.some(x => x.endpoint === sub.endpoint && (x.topics || []).includes('today')); } catch (_) {}
}
Object.assign(ACT, {
  'today-push': el => busy(el, async () => {
    if (DB.demo) { S.todayPush = true; draw(); toast('In the live hub this turns on the 8am summary.'); return; }
    await pushOn(); const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    const mine = await DB.all('push_subscriptions'), row = mine.find(x => x.endpoint === sub.endpoint);
    if (row) await DB.update('push_subscriptions', { id: row.id }, { topics: [...new Set([...(row.topics || []), 'today'])] });
    S.todayPush = true; draw(); toast('Done. You’ll get the summary at 8am when there’s something to do.'); })
});
// ---------- MAM's money (0038): every subscription and unpaid invoice in MAM's Stripe, watched each morning ----------
// A failed payment alerts MAM straight away and at 3, 7 and 14 days (mb-money-hook, mb-billing-hook). Old unpaid
// invoices wait for a decision: chase, leave or void. Nothing here is shown to clients.
const aud = c => '$' + (Number(c || 0) / 100).toLocaleString('en-AU', { minimumFractionDigits: c % 100 ? 2 : 0 });
const every = x => x.billing_interval ? (x.interval_count > 1 ? `every ${x.interval_count} ${x.billing_interval}s` : IVL[x.billing_interval]) : '';
const daysOld = d => d ? Math.max(0, daysBetween(d.slice(0, 10), today())) : 0;
function vMoney() {
  const st = setting('money'), admin = isMamAdmin(), inv = (S.mInv || []).filter(i => i.status === 'open');
  const failing = inv.filter(i => i.attempts > 0 && daysOld(i.invoice_at) <= 30 && i.decision !== 'leave').sort((a, b) => (b.invoice_at || '').localeCompare(a.invoice_at || ''));
  const old = inv.filter(i => !failing.includes(i)).sort((a, b) => (a.invoice_at || '').localeCompare(b.invoice_at || ''));
  const subs = (S.subs || []).filter(x => x.provider === 'stripe');
  const live = subs.filter(x => ['active', 'trialing', 'past_due', 'unpaid'].includes(x.status));
  const weekly = live.reduce((t, x) => t + (x.billing_interval === 'week' ? x.amount_cents / (x.interval_count || 1) : x.billing_interval === 'month' ? x.amount_cents * 12 / 52 : x.billing_interval === 'year' ? x.amount_cents / 52 : 0), 0);
  const ending = live.filter(x => x.cancel_at_period_end && x.current_period_end && daysBetween(today(), x.current_period_end.slice(0, 10)) <= 60);
  const who = x => `<span class="t">${esc(x.customer_name || x.customer_email || x.customer_ref || 'Unknown')}</span>`;
  const owing = l => aud(l.reduce((t, i) => t + i.amount_cents, 0));
  const row = (i, buttons) => `<div class="item"><span class="grow">${who(i)}<span class="s">${esc([aud(i.amount_cents), i.what, fmtD((i.invoice_at || '').slice(0, 10)), i.attempts ? i.attempts + ' attempt' + (i.attempts === 1 ? '' : 's') : '',
      i.next_attempt_at ? 'Stripe retries ' + fmtD(i.next_attempt_at.slice(0, 10)) : i.attempts ? 'no more retries' : ''].filter(Boolean).join(' · '))}</span>
      ${i.decision ? `<span class="s">Decided: ${esc({ chase: 'chase it', leave: 'leave it for now', void: 'void it' }[i.decision])}${i.decision_note ? ' · ' + esc(i.decision_note) : ''}</span>` : ''}</span>
      ${i.link ? `<a class="btn sm" href="${esc(i.link)}" target="_blank" rel="noopener">Payment page</a>` : ''}${buttons}</div>`;
  const decide = i => admin ? `<button class="btn sm" data-act="money-decide" data-id="${esc(i.id)}" data-v="chase">Chase</button><button class="btn sm" data-act="money-decide" data-id="${esc(i.id)}" data-v="leave">Leave</button><button class="btn sm" data-act="money-void" data-id="${esc(i.id)}">Void</button>` : '';
  return head('Money', 'MAM’s own Stripe: every subscription and unpaid invoice, checked every morning. A failed payment alerts you straight away, then at 3, 7 and 14 days while it’s unpaid.',
      `<button class="btn" data-act="money-sync">Check Stripe now</button>`)
    + `<section class="three gap-top">
        <div class="card stat"><span class="muted small">Billing each week</span><b>${aud(Math.round(weekly))}</b><span class="muted small">${live.length} subscriptions</span></div>
        <div class="card stat"><span class="muted small">Failed, being retried</span><b>${owing(failing)}</b><span class="muted small">${failing.length} payment${failing.length === 1 ? '' : 's'}</span></div>
        <div class="card stat"><span class="muted small">Old unpaid invoices</span><b>${owing(old)}</b><span class="muted small">${old.length} waiting for a decision</span></div></section>
    <p class="small muted">${st.last_sync ? `Last checked ${esc(ago(st.last_sync))}: ${esc(st.last_result || '')}` : 'Not checked yet. Stripe connects with the Supabase secret STRIPE_SECRET_KEY.'}</p>
    <section class="card stack gap-top"><h2>Failed payments</h2>${failing.length ? `<div class="list">${failing.map(i => row(i, decide(i))).join('')}</div>` : '<div class="empty">None. Every payment in the last 30 days went through.</div>'}
      <p class="muted small">Stripe retries by itself. Send the client the payment page if their card needs changing.</p></section>
    <section class="card stack gap-top"><h2>Old unpaid invoices</h2>${old.length ? `<div class="list">${old.map(i => row(i, decide(i))).join('')}</div>` : '<div class="empty">None.</div>'}
      <p class="muted small">Usually from subscriptions Stripe cancelled after failed payments. Chase it, leave it for now, or void it (voiding can’t be undone).</p></section>
    ${ending.length ? `<section class="card stack gap-top"><h2>Ending in the next 60 days</h2><div class="list">${ending.map(x => `<div class="item"><span class="grow">${who(x)}<span class="s">${esc([x.product_name, aud(x.amount_cents) + ' ' + every(x), 'ends ' + fmtD(x.current_period_end.slice(0, 10))].filter(Boolean).join(' · '))}</span></span></div>`).join('')}</div></section>` : ''}
    <section class="card stack gap-top"><h2>Subscriptions</h2>${subs.length ? `<div class="list">${subs.slice().sort((a, b) => ['past_due', 'unpaid', 'incomplete', 'active', 'trialing', 'cancelled'].indexOf(a.status) - ['past_due', 'unpaid', 'incomplete', 'active', 'trialing', 'cancelled'].indexOf(b.status) || String(a.customer_name).localeCompare(String(b.customer_name)))
        .filter(x => x.status !== 'cancelled' || !x.current_period_end || daysOld(x.current_period_end) < 120)
        .map(x => { const [t, k] = BSTAT[x.status] || [x.status, '']; return `<div class="item"><span class="grow">${who(x)}<span class="s">${esc([x.product_name, x.amount_cents != null ? aud(x.amount_cents) + ' ' + every(x) : '', x.current_period_end ? (x.cancel_at_period_end ? 'ends ' : 'next ') + fmtD(x.current_period_end.slice(0, 10)) : '', x.school_id && S._s[x.school_id] ? S._s[x.school_id].name : 'not linked to a school'].filter(Boolean).join(' · '))}</span></span>${pill(t, k)}</div>`; }).join('')}</div>`
      : '<div class="empty">Nothing copied from Stripe yet. Press “Check Stripe now”.</div>'}</section>` + feeCard();
}
const moneyReload = async () => { [S.mInv, S.settings] = await Promise.all([DB.all('mam_invoices'), DB.all('settings')]); const subs = await DB.all('subscriptions'); S.subs = subs; draw(); };
Object.assign(ACT, {
  'money-sync': el => busy(el, async () => { const r = await DB.fn('mb-money-hook', { act: 'sync' }); if (!r.ok) throw new Error(r.error); await moneyReload(); toast(r.result); }),
  'money-decide': el => busy(el, async () => { const note = el.dataset.v === 'leave' ? prompt('Why leave it for now? (optional)') : '';
    if (note === null) return;
    await DB.update('mam_invoices', { id: el.dataset.id }, { decision: el.dataset.v, decision_note: note || null, decided_by: S.me.id, decided_at: new Date().toISOString() }); await moneyReload(); }),
  'money-void': el => busy(el, async () => { const i = (S.mInv || []).find(x => x.id === el.dataset.id) || {};
    if (!confirm(`Void ${aud(i.amount_cents)} for ${i.customer_name || i.customer_email || 'this client'} in Stripe? It can’t be undone and they won’t be asked to pay it.`)) return;
    const r = await DB.fn('mb-money-hook', { act: 'void', id: el.dataset.id }); if (!r.ok) throw new Error(r.error); await moneyReload(); toast('Voided in Stripe.'); })
});
// ---------- referrals (0042): schools refer school owners; each one that joins adds 30 days to the referrer's membership ----------
const RSTAT = { new: ['New', 'warn'], contacted: ['Contacted', ''], joined: ['Joined', 'ok'], not_now: ['Not now', ''] };
const RREW = { none: '', owed: '30 days owed', given: '30 days added' };
function vRefer(arg) {
  const list = schoolsOf(S.me.id).map(x => x.s).filter(s => s.status !== 'ended' && leads(s.id));
  if (!list.length) return head('Refer a school') + '<div class="card"><p>The school’s owner or an admin can refer other schools.</p></div>';
  const s = pickSchool(list, arg), sid = s.id, mine = (S.refs || []).filter(r => r.school_id === sid).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const earned = mine.filter(r => r.status === 'joined').reduce((t, r) => t + (r.reward_days || 0), 0);
  return head('Refer a school', `Know a school owner who would get a lot out of Business Mastery? For every school you refer that joins, we add <b>30 days</b> to your membership.`, schoolSwitch(list, sid, 'refer'))
    + `<form data-form="refer" data-school="${sid}" class="card stack"><h2>Who should we talk to?</h2>
      <div class="grid two"><label>Their name<input name="name" required maxlength="120"></label><label>Their school<input name="school_name" maxlength="160"></label>
      <label>Email<input type="email" name="email" maxlength="200"></label><label>Mobile<input type="tel" name="phone" maxlength="40"></label></div>
      <label>Anything we should know? (optional)<textarea name="note" rows="2" maxlength="600" placeholder="How you know them, what they’re working on"></textarea></label>
      <p class="muted small">Let them know you’ve passed on their details. Mark or Hakan will reach out personally.</p>
      <div class="row"><button class="btn pri" type="submit">Send to MAM</button></div></form>`
    + `<section class="card stack gap-top"><div class="row between"><h2>Your referrals</h2>${earned ? pill(`${earned} days earned`, 'ok') : ''}</div>
      ${mine.length ? `<div class="list">${mine.map(r => `<div class="item"><span class="grow"><span class="t">${esc(r.name)}${r.school_name ? ' · ' + esc(r.school_name) : ''}</span><span class="s">${esc(fmtD(r.created_at.slice(0, 10)))}${RREW[r.reward] ? ' · ' + RREW[r.reward] : ''}</span></span>${pill(...RSTAT[r.status])}</div>`).join('')}</div>`
        : '<div class="empty">None yet.</div>'}</section>`;
}
function vReferrals() {
  const all = (S.refs || []).slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
  const owed = all.filter(r => r.reward === 'owed'), open = all.filter(r => ['new', 'contacted'].includes(r.status)), done = all.filter(r => !open.includes(r) && !owed.includes(r));
  const who = r => `<span class="t">${esc(r.name)}${r.school_name ? ' · ' + esc(r.school_name) : ''}</span><span class="s">${esc(['From ' + ((S._s[r.school_id] || {}).name || 'a school'), r.email, r.phone, fmtD(r.created_at.slice(0, 10))].filter(Boolean).join(' · '))}</span>${r.note ? `<span class="s">${esc(r.note)}</span>` : ''}`;
  const btn = (r, v, t) => `<button class="btn sm" data-act="ref-set" data-id="${r.id}" data-v="${v}">${t}</button>`;
  return head('Referrals', 'Schools referring school owners. Each referral that joins adds 30 days to the referring school’s membership.')
    + (owed.length ? `<section class="card stack"><h2>Rewards to add</h2><p class="muted small">Add 30 days in Stripe (for example, push their next payment date out by 30 days), then mark it added.</p><div class="list">${owed.map(r => `<div class="item"><span class="grow"><span class="t">${esc((S._s[r.school_id] || {}).name || 'School')}: ${r.reward_days} days</span><span class="s">For referring ${esc(r.name)}${r.school_name ? ' (' + esc(r.school_name) + ')' : ''}</span></span><button class="btn sm pri" data-act="ref-given" data-id="${r.id}">Added</button></div>`).join('')}</div></section>` : '')
    + `<section class="card stack${owed.length ? ' gap-top' : ''}"><h2>To follow up</h2>${open.length ? `<div class="list">${open.map(r => `<div class="item"><span class="grow">${who(r)}</span>${pill(...RSTAT[r.status])}${r.status === 'new' ? btn(r, 'contacted', 'Contacted') : ''}${btn(r, 'joined', 'Joined')}${btn(r, 'not_now', 'Not now')}</div>`).join('')}</div>` : '<div class="empty">No referrals waiting.</div>'}</section>`
    + (done.length ? `<section class="card stack gap-top"><h2>Done</h2><div class="list">${done.map(r => `<div class="item"><span class="grow">${who(r)}</span>${pill(...RSTAT[r.status])}${r.reward === 'given' ? pill('30 days added', 'ok') : ''}</div>`).join('')}</div></section>` : '');
}
const refReload = async () => { S.refs = await DB.all('referrals').catch(() => []); draw(); };
Object.assign(ACT, {
  'ref-set': el => busy(el, async () => { if (el.dataset.v === 'joined' && !confirm('Mark as joined? The referring school then earns 30 days.')) return;
    await DB.update('referrals', { id: el.dataset.id }, { status: el.dataset.v, handled_by: S.me.id }); await refReload(); }),
  'ref-given': el => busy(el, async () => { const note = prompt('How was it added? (optional, e.g. next payment moved to 5 Feb)', ''); if (note === null) return;
    await DB.update('referrals', { id: el.dataset.id }, { reward: 'given', reward_note: note || null, handled_by: S.me.id }); await refReload(); toast('Marked as added.'); })
});
Object.assign(FORMS, {
  async refer(f, d) {
    if (!d.email && !d.phone) throw new Error('Add an email or a mobile so we can reach them.');
    const r = await DB.insert('referrals', { school_id: f.dataset.school, referred_by: S.me.id, name: d.name, school_name: d.school_name || null, email: (d.email || '').toLowerCase() || null, phone: d.phone || null, note: d.note || null });
    pushEvent('referral', r && r.id); f.reset(); await refReload(); toast('Thanks! We’ll be in touch with them.');
  }
});
// ---------- the MAM Vault (0041): every Business Mastery session MAM has taught, by area ----------
// Recordings, notes and slides stay in MAM's GoHighLevel courses; each entry links to its lesson there once MAM adds it.
const VAREA = ['Sales', 'Leads and marketing', 'Retention', 'Team', 'Classes and programs', 'Systems', 'Events', 'Owner and finance'];
function vVault() {
  const all = (S.vault || []).filter(v => isMam() || !v.hidden), q = (S.vaultQ || '').toLowerCase(), area = S.vaultArea || '';
  const list = all.filter(v => (!area || v.area === area) && (!q || (v.title + ' ' + (v.blurb || '') + ' ' + v.area).toLowerCase().includes(q)));
  const years = [...new Set(all.map(v => v.year))].sort(), admin = isMamAdmin();
  const item = v => `<div class="item"><span class="grow"><span class="t">${esc(v.title)}</span><span class="s">${esc([v.year + (v.session ? ' · session ' + v.session : ''), (v.kinds || []).join(', '), v.blurb].filter(Boolean).join(' · '))}</span></span>
    ${v.link ? `<a class="btn sm" href="${esc(v.link)}" target="_blank" rel="noopener">Watch</a>` : `<span class="muted small">In ${esc(v.course || 'the member portal')}</span>`}
    ${admin ? `<button class="btn sm" data-act="vault-link" data-id="${v.id}">${v.link ? 'Change link' : 'Add link'}</button>` : ''}</div>`;
  const groups = VAREA.map(a => [a, list.filter(v => v.area === a).sort((x, y) => y.year - x.year || (x.session || 0) - (y.session || 0))]).filter(([, l]) => l.length);
  return head('The MAM Vault', `Every Business Mastery session we’ve taught${years.length ? ` (${years.join(' and ')})` : ''}: ${all.length} sessions with their recordings, notes and slides, sorted by what you’re working on.`)
    + `<section class="card stack"><div class="row"><input type="search" class="grow" placeholder="Search the Vault, e.g. objections, retention, hiring" value="${esc(S.vaultQ || '')}" data-act="vault-q" aria-label="Search the Vault"></div>
      <div class="chips">${['', ...VAREA.filter(a => all.some(v => v.area === a))].map(a => `<button type="button" class="chip${a === area ? ' on' : ''}" data-act="vault-area" data-v="${esc(a)}">${esc(a || 'Everything')}</button>`).join('')}</div></section>`
    + (groups.length ? groups.map(([a, l]) => `<section class="card stack gap-top"><h2>${esc(a)} <span class="muted small">${l.length}</span></h2><div class="list">${l.map(item).join('')}</div></section>`).join('')
      : `<div class="card gap-top"><div class="empty">${all.length ? 'Nothing matches that. Try another word.' : 'The Vault is for schools in Business Mastery. Ask your MAM coach about joining.'}</div></div>`);
}
Object.assign(ACT, {
  'vault-area': el => { S.vaultArea = el.dataset.v || ''; draw(); },
  'vault-link': el => busy(el, async () => { const v = (S.vault || []).find(x => x.id === el.dataset.id) || {};
    const u = prompt(`Link to “${v.title}” in the member portal (https://…). Leave it empty to remove the link.`, v.link || ''); if (u === null) return;
    if (u && !/^https:\/\//.test(u.trim())) throw new Error('Use a link starting with https://');
    await DB.update('vault_items', { id: v.id }, { link: u.trim() || null, updated_at: new Date().toISOString() }); S.vault = await DB.all('vault_items'); draw(); })
});
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.act === 'vault-q') { S.vaultQ = e.target.value; const pos = e.target.selectionStart; draw(); const b = document.querySelector('[data-act="vault-q"]'); if (b) { b.focus(); b.setSelectionRange(pos, pos); } } });
// ---------- MAM's platform fee on school payments (0040) ----------
// Shown at the foot of the Money page. Off for everyone until a MAM admin switches it on.
function feeCard() {
  const st = { on: false, percent: 2.5, ...setting('platform_fee') }, admin = isMamAdmin(), rates = Object.fromEntries((S.pfees || []).map(r => [r.school_id, r]));
  const linked = (S.pay_accounts || []).map(a => S._s[a.school_id]).filter(Boolean);
  const paid = (S.pay_sessions || []).filter(x => x.status === 'paid' && !x.extra), months = {};
  paid.forEach(x => { const m = String(x.paid_at || x.created_at).slice(0, 7); const r = months[m] = months[m] || { n: 0, total: 0, fee: 0 }; r.n++; r.total += x.amount_cents; r.fee += x.fee_cents || 0; });
  const ml = Object.entries(months).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);
  return `<section class="card stack gap-top"><div class="row between"><h2>Platform fee on school payments</h2>${pill(st.on ? `On · ${st.percent}%` : 'Off', st.on ? 'ok' : '')}</div>
    <p class="muted small">Families pay camps, parties, private lessons and gradings into the school’s own Stripe. With the fee on, Stripe moves MAM’s share to MAM’s Stripe as part of each payment. MAM never holds a school’s money.
      Before switching it on: MAM’s own company and Stripe account, platform terms the schools have agreed to, and GST on the fee.</p>
    ${admin ? `<form data-form="fee-set" class="row"><label>Standard rate (%)<input type="number" name="percent" min="0" max="10" step="0.1" value="${esc(st.percent)}"></label><button class="btn" type="submit">Save</button>
      <button class="btn ${st.on ? '' : 'pri'}" type="button" data-act="fee-on" data-v="${st.on ? '' : '1'}">${st.on ? 'Switch off' : 'Switch on'}</button></form>` : ''}
    ${linked.length ? `<h3>Schools taking card payments</h3><div class="list">${linked.map(sc => { const r = rates[sc.id]; return `<div class="item"><span class="grow"><span class="t">${esc(brandOf(sc.id))}</span><span class="s">${r ? `Own rate: ${r.percent}%${r.note ? ' · ' + esc(r.note) : ''}` : `Standard rate (${st.percent}%)`}</span></span>
      ${admin ? `<button class="btn sm" data-act="fee-school" data-id="${sc.id}">Set its rate</button>` : ''}</div>`; }).join('')}</div>` : '<p class="muted small">No school has linked its Stripe yet.</p>'}
    <h3>Statement</h3>${ml.length ? `<table class="tbl"><thead><tr><th>Month</th><th>Payments</th><th>Paid to schools</th><th>MAM’s fee</th></tr></thead><tbody>${ml.map(([m, r]) => `<tr><td>${esc(MONTHS[Number(m.slice(5)) - 1] + ' ' + m.slice(0, 4))}</td><td>${r.n}</td><td>${aud(r.total)}</td><td>${aud(r.fee)}</td></tr>`).join('')}</tbody></table>`
      : '<p class="muted small">No online payments through the hub yet.</p>'}</section>`;
}
const feeReload = async () => { [S.pfees, S.settings, S.pay_accounts, S.pay_sessions] = await Promise.all([DB.all('platform_fees'), DB.all('settings'), DB.all('pay_accounts'), DB.all('pay_sessions')].map(p => p.catch(() => []))); draw(); };
Object.assign(ACT, {
  'fee-on': el => busy(el, async () => { const on = !!el.dataset.v;
    if (on && !confirm('Switch the platform fee on? From now on, every online payment a family makes to a school through the hub includes MAM’s fee. Only do this once MAM’s company, Stripe account, platform terms and GST are in place.')) return;
    await DB.upsert('settings', { key: 'platform_fee', value: { ...setting('platform_fee'), on } }, 'key'); await feeReload(); toast(on ? 'The platform fee is on.' : 'The platform fee is off.'); }),
  'fee-school': el => busy(el, async () => { const cur = (S.pfees || []).find(r => r.school_id === el.dataset.id);
    const v = prompt(`Rate for ${brandOf(el.dataset.id)} in %, e.g. 1.5. Leave it empty to use the standard rate.`, cur ? String(cur.percent) : ''); if (v === null) return;
    if (v.trim() === '') { if (cur) await DB.del('platform_fees', { school_id: el.dataset.id }); }
    else { const n = Number(v); if (!(n >= 0 && n <= 10)) throw new Error('Use a number from 0 to 10.'); await DB.upsert('platform_fees', { school_id: el.dataset.id, percent: n, updated_by: S.me.id, updated_at: new Date().toISOString() }, 'school_id'); }
    await feeReload(); })
});
Object.assign(FORMS, { async 'fee-set'(f, d) { const n = Number(d.percent); if (!(n >= 0 && n <= 10)) throw new Error('Use a number from 0 to 10.'); await DB.upsert('settings', { key: 'platform_fee', value: { ...setting('platform_fee'), percent: n } }, 'key'); await feeReload(); toast('Saved'); } });
// ---------- What's next: the hub as a coach, suggesting one next step at a time ----------
// From what the hub knows (the school's numbers over the last 8 weeks, its stage, and the systems it has switched on)
// it picks the single most useful next system to add, says why in the school's own numbers, and offers to unlock it.
// One suggestion at a time, so owners never face a menu. "Not now" hides that one for 30 days on this device.
// MAM benchmarks: 80% of trials booked turn up, 80% of those join, stops under 3% of active students a month.
function nextSteps(sid) {
  const k = kpiSums(sid, 8), n = nowStudents(sid), on = key => hasSys(sid, key), out = [];
  const add = (key, why, gain) => { if (!on(key) && (S.hubSys || []).some(h => h.key === key && h.active)) out.push({ key, why, gain }); };
  if (k.weeks < 3) return [{ key: 'numbers', why: 'Your weekly numbers are how the hub knows what will help you most.', gain: 'Enter starts, stops, holds and trials each week. It takes two minutes.' }];
  if (k.join_rate != null && k.sh >= 4 && k.join_rate < 0.6) add('admin_hub', `Only ${pct(k.join_rate)} of your trials joined in the last 8 weeks. Schools running MAM’s enrolment process aim for 80%.`, 'Every trial tracked, the follow-up calls with MAM’s scripts, and enrolment links families sign on their phone.');
  if (k.show_rate != null && k.b >= 4 && k.show_rate < 0.7) add('nurture', `${pct(k.show_rate)} of booked trials turned up. The aim is 80%.`, 'Reminders and nurture from the moment they enquire, so more families turn up and join.');
  if (k.stops_month != null && k.stops_month > 0.03) add('retention', `You lost about ${pct(k.stops_month)} of your students a month. Under 3% is the aim.`, 'Absent follow-ups, hold and cancel saves, and win-backs, ready to run.');
  if (k.weeks && k.b / k.weeks < 3) { add('birthday_party', `You averaged ${(k.b / k.weeks).toFixed(1)} trials a week. Parties bring a room full of new families every weekend.`, 'Bookings, deposits and staffing for parties, end to end.');
    add('holiday_camp', 'Camps bring in families who don’t train with you yet, and income in the school holidays.', 'Bookings, payments and rosters for holiday camps.'); }
  if (n != null && n >= 100) { add('instructor_hub', `At ${n} students your instructors carry the school. The Instructor Hub keeps every class at the same standard.`, 'Curriculum, training, sign-offs and KPIs for your instructors.');
    add('instructor_academy', 'Live weekly training for your instructors, run by Mark and Hakan.', 'Your team learns to teach the way you would.'); }
  if (k.join_rate != null && k.join_rate < 0.8) add('sales_lab', 'Your front desk practises the booking call and the enrolment conference live with MAM every Friday.', 'More of your trials say yes.');
  if (n != null && n >= 150) add('mentoring', `At ${n} students, a plan built just for your school is the fastest way to the next stage.`, 'A weekly 1:1 with Mark and Hakan, with a written recap after every session.');
  add('private_lessons', 'Private lessons are extra income from families who already love your school.', 'Availability, rates and online booking.');
  add('grading', 'Gradings that run themselves keep students motivated and paying.', 'Eligibility, invites and results.');
  return out;
}
const nextSeen = sid => { try { return JSON.parse(localStorage.getItem('mam-next-' + sid) || '{}'); } catch (_) { return {}; } };
function nextCard(sid, where = 'today') {
  if (!leads(sid) && !isMam()) return '';
  const hide = nextSeen(sid), list = nextSteps(sid).filter(x => !(hide[x.key] && hide[x.key] > Date.now()));
  const x = list[0]; if (!x) return '';
  if (x.key === 'numbers') return `<section class="card stack next"><p class="hkick">Your next step</p><h2>Start with your numbers</h2><p>${esc(x.why)}</p><p class="muted small">${esc(x.gain)}</p><div class="row"><a class="btn pri" href="#nums/${sid}">Enter my numbers</a></div></section>`;
  const h = (S.hubSys || []).find(y => y.key === x.key) || { name: x.key }, price = sysPrice(h);
  return `<section class="card stack next"><p class="hkick">Your next step</p><h2>${esc(h.name)}</h2><p>${esc(x.why)}</p><p class="muted small">${esc(x.gain)}${price ? ' · ' + esc(price) : ''}</p>
    <div class="row">${isMam() ? '<span class="muted small">This is what the school sees as its next step.</span>' : `<button class="btn pri" data-act="sys-info" data-school="${sid}" data-k="${esc(x.key)}">See what it unlocks</button><button class="btn" data-act="next-later" data-school="${sid}" data-k="${esc(x.key)}">Not now</button>`}</div></section>`;
}
Object.assign(ACT, {
  'next-later': el => { const h = nextSeen(el.dataset.school); h[el.dataset.k] = Date.now() + 30 * 864e5; try { localStorage.setItem('mam-next-' + el.dataset.school, JSON.stringify(h)); } catch (_) {} draw(); }
});
// ---------- nurture emails (0037): Business Mastery members hear about the programs they don't have yet ----------
// The hub decides who gets which email and when, from MAM's GHL tags, and sends it through MAM's GHL (mb-nurture-hook).
// Off until a MAM admin switches it on. Anyone who replies "interested" or taps the button shows here and on MAM's phones.
const NDEF = { on: false, first_after_days: 14, gap_days: 42, per_run: 30, audience_tags: [], exclude_tags: [] };
const nset = () => ({ ...NDEF, ...setting('nurture') });
const nName = k => ((S.nEmails || []).find(e => e.key === k) || {}).name || k;
function vNurture() {
  const st = nset(), admin = isMamAdmin(), sends = (S.nSends || []).slice().sort((a, b) => b.sent_at.localeCompare(a.sent_at));
  const keen = sends.filter(x => x.interested_at && !x.handled_at), out = (S.nPeople || []).filter(p => p.skip), pv = S.nPreview;
  const who = x => `<span class="t">${esc(x.name || x.email)}</span><span class="s">${esc([x.name ? x.email : '', nName(x.email_key || x.key)].filter(Boolean).join(' · '))}</span>`;
  return head('Nurture emails', 'Business Mastery members hear about the programs they don’t have yet: Instructor Academy, Sales Lab and 1:1. One email at a time, never for a program they already have.')
    + `<section class="card stack"><div class="row between"><h2>${st.on ? 'On' : 'Off'}</h2>${pill(st.on ? 'Sending' : 'Nothing is sent', st.on ? 'ok' : '')}</div>
      <p class="muted small">Sent every morning from MAM’s GoHighLevel as <b>Mark and Hakan &lt;info@martialartsmentors.com&gt;</b>, so replies land in GHL. Members are the contacts tagged
      <code>${esc((st.audience_tags || []).join(', ') || 'not set')}</code>. Anyone tagged <code>${esc((st.exclude_tags || []).join(', '))}</code> is left out.</p>
      ${st.last_run ? `<p class="small">Last run ${esc(ago(st.last_run))}: ${esc(st.last_result || '')}</p>` : '<p class="small muted">It hasn’t run yet.</p>'}
      ${admin ? `<form data-form="nurture-set" class="grid three"><label>First email after joining (days)<input type="number" min="0" max="120" name="first_after_days" value="${esc(st.first_after_days)}"></label>
        <label>Days between emails<input type="number" min="14" max="180" name="gap_days" value="${esc(st.gap_days)}"></label>
        <label>Most emails in one morning<input type="number" min="1" max="100" name="per_run" value="${esc(st.per_run)}"></label>
        <div class="row"><button class="btn" type="submit">Save</button></div></form>
        <div class="row"><button class="btn ${st.on ? '' : 'pri'}" data-act="nurture-on" data-v="${st.on ? '' : '1'}">${st.on ? 'Switch off' : 'Switch on'}</button>
        ${st.on ? '<button class="btn" data-act="nurture-run">Send what’s due now</button>' : ''}</div>` : '<p class="muted small">A MAM admin switches it on or off.</p>'}</section>
    <section class="card stack gap-top"><div class="row between"><h2>Interested</h2>${keen.length ? pill(keen.length + ' to follow up', 'warn') : ''}</div>
      ${keen.length ? `<div class="list">${keen.map(x => `<div class="item"><span class="grow">${who(x)}<span class="s">${esc(x.interested_via === 'reply' ? 'Replied' : 'Tapped the button')} ${esc(ago(x.interested_at))}</span></span>
        <button class="btn sm" data-act="nurture-done" data-id="${x.id}">Followed up</button></div>`).join('')}</div>` : '<div class="empty">Nobody yet. When a member replies “interested” or taps the button, they show here and you get a notification.</div>'}</section>
    <section class="card stack gap-top"><div class="row between"><h2>Who’s next</h2><button class="btn sm" data-act="nurture-preview">${pv ? 'Check again' : 'Check who’s due'}</button></div>
      ${!pv ? '<p class="muted small">Reads the members from GHL now and shows who would get which email at the next run. Nothing is sent.</p>'
        : `<p class="small">${pv.members} members (read from ${pv.from === 'ghl' ? 'GHL' : 'the hub’s copy of GHL'}). <b>${pv.due.length}</b> due${pv.due.length > pv.per_run ? `, ${pv.per_run} a morning` : ''}.</p>
        ${pv.due.length ? `<div class="list">${pv.due.map(x => `<div class="item"><span class="grow">${who(x)}</span>${admin ? `<button class="btn sm" data-act="nurture-skip" data-id="${esc(x.id)}">Leave out</button>` : ''}</div>`).join('')}</div>` : ''}
        ${pv.waiting.length ? `<details><summary class="small">${pv.waiting.length} not due yet</summary><div class="list">${pv.waiting.map(x => `<div class="item"><span class="grow"><span class="t">${esc(x.name || x.email)}</span><span class="s">${esc(x.why)}</span></span></div>`).join('')}</div></details>` : ''}`}
      ${out.length ? `<details><summary class="small">${out.length} left out</summary><div class="list">${out.map(p => `<div class="item"><span class="grow"><span class="t">${esc(p.name || p.email || p.contact_id)}</span><span class="s">${esc(p.skip_note || '')}</span></span>${admin ? `<button class="btn sm" data-act="nurture-unskip" data-id="${esc(p.contact_id)}">Put back</button>` : ''}</div>`).join('')}</div></details>` : ''}</section>
    <section class="card stack gap-top"><h2>The emails</h2><p class="muted small">In this order. {first name} is filled in. Each email ends with an “I’m interested” button and a link to stop these emails.</p>
      ${(S.nEmails || []).map(e => `<form data-form="nurture-email" data-id="${esc(e.key)}" class="stack nmail"><div class="row between"><h3>${esc(e.name)}</h3>${e.active ? pill('In use', 'ok') : pill('Not sent')}</div>
        <label>Subject<input name="subject" value="${esc(e.subject)}" ${admin ? '' : 'readonly'} required></label>
        <label>Email<textarea name="body" rows="12" ${admin ? '' : 'readonly'} required>${esc(e.body)}</textarea></label>
        <label>Skip anyone tagged (one per line)<textarea name="has_tags" rows="2" ${admin ? '' : 'readonly'}>${esc((e.has_tags || []).join('\n'))}</textarea></label>
        <label class="check"><input type="checkbox" name="active" ${e.active ? 'checked' : ''} ${admin ? '' : 'disabled'}> Send this email</label>
        <div class="row">${admin ? '<button class="btn" type="submit">Save</button>' : ''}<button class="btn" type="button" data-act="nurture-test" data-k="${esc(e.key)}">Send me a test</button></div></form>`).join('')}</section>
    <section class="card stack gap-top"><h2>Sent</h2>${sends.length ? `<div class="list">${sends.slice(0, 60).map(x => `<div class="item"><span class="grow">${who(x)}<span class="s">${esc(fmtD(x.sent_at.slice(0, 10)))}${x.error ? ' · ' + esc(x.error) : ''}</span></span>
      ${x.status === 'failed' ? pill('Failed', 'warn') : x.status === 'test' ? pill('Test') : x.interested_at ? pill('Interested', 'ok') : pill('Sent')}</div>`).join('')}</div>` : '<div class="empty">Nothing sent yet.</div>'}</section>`;
}
const nurtureReload = async () => { [S.nEmails, S.nSends, S.nPeople, S.settings] = await Promise.all([DB.all('nurture_emails'), DB.all('nurture_sends'), DB.all('nurture_people'), DB.all('settings')]); draw(); };
const nurtureSave = async patch => { await DB.upsert('settings', { key: 'nurture', value: { ...setting('nurture'), ...patch } }, 'key'); await nurtureReload(); };
Object.assign(ACT, {
  'nurture-on': el => busy(el, async () => { const on = !!el.dataset.v;
    if (on && !confirm('Switch on? Members who are due get their email from tomorrow morning.')) return;
    await nurtureSave({ on }); toast(on ? 'Switched on. The first emails go out tomorrow morning.' : 'Switched off. Nothing more is sent.'); }),
  'nurture-run': el => busy(el, async () => { if (!confirm('Send every email that’s due now?')) return; const r = await DB.fn('mb-nurture-hook', { act: 'run' }); if (!r.ok) throw new Error(r.error); await nurtureReload(); toast(r.result || 'Done'); }),
  'nurture-preview': el => busy(el, async () => { const r = await DB.fn('mb-nurture-hook', { act: 'preview' }); if (!r.ok) throw new Error(r.error); S.nPreview = r; S.nPeople = await DB.all('nurture_people'); draw(); }),
  'nurture-test': el => busy(el, async () => { const r = await DB.fn('mb-nurture-hook', { act: 'test', key: el.dataset.k }); if (!r.ok) throw new Error(r.error); await nurtureReload(); toast('Test sent to ' + r.to); }),
  'nurture-done': el => busy(el, async () => { await DB.update('nurture_sends', { id: el.dataset.id }, { handled_at: new Date().toISOString(), handled_by: S.me.id }); await nurtureReload(); }),
  'nurture-skip': el => busy(el, async () => { await DB.update('nurture_people', { contact_id: el.dataset.id }, { skip: true, skip_note: 'Left out by ' + S.me.name, skipped_by: S.me.id, updated_at: new Date().toISOString() });
    if (S.nPreview) { const x = S.nPreview.due.find(d => d.id === el.dataset.id); S.nPreview.due = S.nPreview.due.filter(d => d.id !== el.dataset.id); if (x) S.nPreview.waiting.unshift({ ...x, why: 'Left out' }); } await nurtureReload(); }),
  'nurture-unskip': el => busy(el, async () => { await DB.update('nurture_people', { contact_id: el.dataset.id }, { skip: false, skip_note: null, updated_at: new Date().toISOString() }); await nurtureReload(); })
});
Object.assign(FORMS, {
  async 'nurture-set'(f, d) { await nurtureSave({ first_after_days: Number(d.first_after_days), gap_days: Number(d.gap_days), per_run: Number(d.per_run) }); toast('Saved'); },
  async 'nurture-email'(f, d) {
    await DB.update('nurture_emails', { key: f.dataset.id }, { subject: d.subject, body: d.body, active: !!d.active, has_tags: (d.has_tags || '').split('\n').map(t => t.trim()).filter(Boolean), updated_at: new Date().toISOString(), updated_by: S.me.id });
    await nurtureReload(); toast('Saved');
  }
});

Object.assign(ACT, {
  'cb-new': el => cbForm(el.dataset.id),
  'cb-again': el => cbForm(el.dataset.id, el.dataset.p),
  'cb-view': el => cbView(el.dataset.id),
  'pk-open': el => { S.pkTab = 'plan'; pkView(el.dataset.id); },
  'pk-tab': el => { S.pkTab = el.dataset.v; pkView(el.dataset.id); },
  'pk-print': () => window.print(),
  'pk-write': el => busy(el, async () => {
    const it = pkItem(el.dataset.id); if (!it) return; el.textContent = 'Writing the full week... about a minute';
    const r = await DB.fn('mb-curriculum', { act: 'pack', school_id: it.school_id, item_id: it.id });
    if (!r.ok) throw new Error(r.error);
    it.fields = { ...(it.fields || {}), pack: r.pack }; await refresh(); S.pkTab = 'plan'; pkView(it.id); }),
  'pk-month': el => busy(el, async () => {
    const sid = el.dataset.id, todo = itemsOf(sid, 'lesson').filter(l => (l.fields || {}).builder === '1' && cbOpen((l.fields || {}).starts) && !(l.fields || {}).pack);
    let done = 0;
    for (const l of todo) { el.textContent = `Writing week ${done + 1} of ${todo.length}...`; const r = await DB.fn('mb-curriculum', { act: 'pack', school_id: sid, item_id: l.id }); if (!r.ok) { toast(r.error); break; } done++; }
    await refresh(); toast(done + ' full week' + (done === 1 ? '' : 's') + ' written'); }),
  'cb-mic': el => {
    if (S.cbRec) { S.cbRec.stop(); return; }
    try {
      hush(); const r = new SR(), tx = el.form.elements.talk, base = tx.value ? tx.value.trimEnd() + ' ' : ''; r.lang = 'en-AU'; r.interimResults = true; r.continuous = true;
      r.onresult = e => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; tx.value = base + t; };
      r.onend = () => { S.cbRec = null; el.textContent = 'Talk'; el.classList.remove('pri'); };
      S.cbRec = r; el.textContent = 'Listening… tap to stop'; el.classList.add('pri'); r.start();
    } catch (e) { S.cbRec = null; el.disabled = true; toast('The microphone isn’t available here. Type instead.'); }
  },
  'cb-buy': el => busy(el, async () => {
    const r = await DB.fn('mb-billing', { act: 'checkout', school_id: el.dataset.id, price_ref: el.dataset.price, return_url: location.origin + location.pathname });
    if (!r.ok) throw new Error(r.error);
    if (DB.demo) { await refresh(); await cbReload(); draw(); toast('Curriculum Builder added (sample, nothing charged)'); return; }
    location.href = r.url; }),
  'cb-add': el => busy(el, async () => {
    const b = (S.cbuilds || []).find(x => x.id === el.dataset.id), rp = $('#cb-replace');
    const r = await DB.fn('mb-curriculum', { act: 'add', school_id: b.school_id, build_id: b.id, replace: !!(rp && rp.checked) });
    if (!r.ok) throw new Error(r.error); close(); await cbReload(); await refresh(); toast(r.added + ' weeks added to ' + b.program); }),
});
Object.assign(FORMS, {
  async 'pk-change'(f, d) {
    const it = pkItem(f.dataset.id), btn = f.querySelector('button[type=submit]'); if (!it) return;
    btn.disabled = true; btn.textContent = 'Rewriting the week... about a minute';
    try {
      const r = await DB.fn('mb-curriculum', { act: 'pack', school_id: it.school_id, item_id: it.id, change: d.change });
      if (!r.ok) throw new Error(r.error);
      it.fields = { ...(it.fields || {}), pack: r.pack }; await refresh(); pkView(it.id); toast(DB.demo ? 'Demo: on the live hub Claude rewrites the week with your change' : 'Week rewritten');
    } finally { btn.disabled = false; btn.textContent = 'Rewrite this week'; }
  },
  async 'cb-build'(f, d) {
    const sid = f.dataset.id, btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Writing your 52 weeks. This takes about a minute...';
    try {
      if (S.cbRec) S.cbRec.stop();
      const fi = f.elements.docs, files = fi && fi.files.length ? await cbReadFiles(fi.files) : [];
      if (files.length) btn.textContent = 'Reading your documents and writing your 52 weeks. About a minute...';
      const { docs, ...inp } = d;
      const r = await DB.fn('mb-curriculum', { act: 'build', school_id: sid, program: d.program, inputs: inp, files });
      if (!r.ok) throw new Error(r.error);
      close(); await cbReload(); draw(); cbView(r.id);
    } finally { btn.disabled = false; btn.textContent = 'Write my 52 weeks'; }
  }
});

// ---------- super admin ----------
async function superEnter(sid) {
  if (!isSuper() || !S._s[sid]) return;
  S.actAs = sid; sessionStorage.setItem('mam-act-as', sid); location.hash = '#hub'; await refresh(); toast('Inside ' + S._s[sid].name + ' as its owner');
}
async function superLeave(back) {
  S.actAs = null; sessionStorage.removeItem('mam-act-as'); location.hash = back ? '#school/' + back : '#super'; await refresh();
}
ACT['act-end'] = () => superLeave(actAs());
ACT['act-as'] = el => superEnter(el.dataset.id);
const SUPER_TBL = { fd_families: 'Family', fd_trials: 'Trial', fd_enrolments: 'Enrolment', fd_holds: 'Hold', fd_cancels: 'Cancellation', fd_contacts: 'Contact note', os_students: 'Student',
  hub_config: 'Hub settings', school_setup: 'School setup', hub_items: 'Hub content', schools: 'School', people: 'Person', school_people: 'School team', ih_staff: 'Staff record', ih_curriculum: 'Curriculum', ih_incidents: 'Incident', ih_audits: 'Class audit' };
const OFFS = { ai: ['All AI', 'Practice calls and call summaries'], practice: ['Practice calls', 'Staff practising with Claude as the parent'], signup: ['New school sign-ups', 'The free trial form on the sign-in page'], emails: ['Sign-in emails', 'You can still get your own'] };
function limitsCard() {
  if (!(S.offs || []).length) return '';
  const day = r => new Date(r.started_at).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }), now = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const jobs = S.aiToday.filter(r => day(r) === now), spent = jobs.reduce((n, r) => n + Number(r.cost ?? r.hold), 0);
  return `<div class="card stack gap-top"><h2>Spending and off switches</h2><p>Claude today: <b>US$${spent.toFixed(2)}</b> of US$20, from ${plural(jobs.length, 'request')}.</p>
    <div class="list">${Object.entries(OFFS).map(([k, [t, s]]) => { const off = (S.offs.find(x => x.key === k) || {}).off; return `<div class="item"><span class="grow"><span class="t">${t}</span><span class="s">${s}</span></span>${pill(off ? 'Off' : 'On', off ? 'err' : 'ok')}
      <button class="btn sm" data-act="off-switch" data-id="${k}" data-v="${off ? 'on' : 'off'}" aria-label="Turn ${off ? 'on' : 'off'}: ${t}">Turn ${off ? 'on' : 'off'}</button></div>`; }).join('')}</div></div>`;
}
function vSuper() {
  const q = (S.superQ || '').toLowerCase(), list = S.schools.filter(s => !q || (s.name + ' ' + (s.city || '')).toLowerCase().includes(q));
  const supers = S.people.filter(p => p.super && p.active);
  const rows = list.map(s => `<div class="item"><span class="grow"><span class="b">${esc(s.name)}</span><br><span class="muted small">${esc([s.city, STATUS[s.status], PLAN[s.plan]].filter(Boolean).join(' · '))}</span></span>
    <a class="btn sm" href="#school/${s.id}">MAM view</a><button class="btn sm pri" data-act="act-as" data-id="${s.id}">Open as owner</button></div>`).join('');
  const log = (S.superLog || []).slice(0, 100).map(l => `<tr><td class="nowrap">${esc(fmtD(l.at.slice(0, 10)))} ${esc(l.at.slice(11, 16))}</td><td>${esc((S._p[l.person_id] || {}).name || '–')}</td>
    <td>${esc((S._s[l.school_id] || {}).name || '–')}</td><td>${esc(SUPER_TBL[l.tbl] || l.tbl)} ${l.op === 'insert' ? 'added' : 'changed'}</td><td class="muted small">${esc((l.fields || []).filter(f => !['id', 'school_id', 'created_at', 'created_by'].includes(f)).slice(0, 8).join(', '))}</td></tr>`).join('');
  return head('Super admin', 'Open any school as its owner to see and change everything in it: its hubs, families, students, forms and settings. You can also edit everything on the MAM side.') +
    `<div class="card stack"><div class="row between"><h2>Schools</h2><input type="search" placeholder="Find a school" value="${esc(S.superQ || '')}" data-live-q="superQ" style="max-width:260px"></div>
      <div class="list">${rows || '<div class="empty">No schools match.</div>'}</div></div>
    ${limitsCard()}
    <div class="card stack gap-top"><h2>What stays locked</h2><ul class="reasons"><li>Signed forms and what families sent can’t be changed, even by you.</li><li>Nothing is deleted: archive instead.</li><li>Every change a super admin makes is logged below, and MAM’s team can see the log.</li><li>Families’ details are private to their school. Look only when there’s a reason, and let the school know.</li></ul>
      <p class="muted small">Super admins: ${esc(supers.map(p => p.name).join(', ') || '–')}. Give or take it away under People.</p></div>
    <div class="card stack gap-top"><h2>Super admin changes (last 60 days)</h2>${log ? `<div class="scroll"><table class="nums"><thead><tr><th>When</th><th>Who</th><th>School</th><th>What</th><th>Fields</th></tr></thead><tbody>${log}</tbody></table></div>` : '<p class="muted">Nothing changed yet.</p>'}</div>`;
}
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.liveQ; if (!k) return; S[k] = e.target.value; const at = e.target.selectionStart; draw(); const el = document.querySelector(`[data-live-q="${k}"]`); if (el) { el.focus(); el.setSelectionRange(at, at); } });

Object.assign(ACT, HUB_ACT); Object.assign(FORMS, HUB_FORMS);
// 1:1 recaps, team activity and notifications
Object.assign(ACT, {
  'call-recap': el => busy(el, async () => {
    const cl = S.calls.find(c => c.id === el.dataset.id);
    if (cl.recap && !confirm('Write the recap again? Your edits to this one will be replaced.')) return;
    clearTimeout(saveTimer); if (cl.notes) await DB.update('calls', { id: cl.id }, { notes: cl.notes, summary: cl.summary || null });
    toast('Claude is writing the recap…');
    const r = await DB.fn('mb-ai', { act: 'call_recap', call_id: cl.id });
    if (!r.ok) throw new Error(r.error || 'The recap wasn’t written');
    await load(); go('recap/' + cl.id); toast('Recap drafted. Check it before sharing.');
  }),
  'recap-edit': el => recapForm(el.dataset.id),
  'recap-print': () => window.print(),
  'recap-approve': el => {
    const cl = S.calls.find(c => c.id === el.dataset.id), s = S._s[cl.school_id], n = (cl.recap.money_work || []).length, o = ownerOf(s.id);
    modal('Share this recap with ' + s.name + '?', `<form data-form="recap-approve" data-id="${cl.id}" class="stack">
      <p>${esc(o ? o.name : 'The owner')} and the school’s admins will see it on their page, and get a notification on their phone if they’ve turned them on.</p>
      ${n ? `<label class="check"><input type="checkbox" name="acts" checked><span>Add the ${plural(n, 'piece', 'pieces')} of work as the school’s actions, due in two weeks</span></label>` : ''}
      ${cl.status === 'open' ? '<p class="muted small">This also finishes the call.</p>' : ''}
      <div class="row"><button class="btn pri" type="submit">Approve and share</button><button class="btn" type="button" data-act="close">Not yet</button></div></form>`);
  },
  'push-on': el => busy(el, async () => { await pushOn(); draw(); toast('Notifications on for this device'); }),
});
Object.assign(FORMS, {
  async 'recap-edit'(f, d) {
    const cl = S.calls.find(c => c.id === f.dataset.id);
    if (hasEmoji(Object.values(d).join(' '))) throw new Error('Take out the emoji: they can’t be saved.');
    const recap = { ...(cl.recap || {}), headline: tilesIn(d.headline).slice(0, 3), letter: d.letter || '', quote: d.quote || '', win: { title: d.win_title || '', body: d.win_body || '' },
      points: titledIn(d.points), insight: d.insight || '', numbers: tilesIn(d.numbers), unclear: d.unclear || '', money_work: titledIn(d.money_work),
      bring_next: linesOf(d.bring_next), next_agenda: linesOf(d.next_agenda), rx: d.rx || '', follow_ups: linesOf(d.follow_ups), one_sentence: d.one_sentence || '', next_session: d.next_session || '' };
    await DB.update('calls', { id: cl.id }, { recap });
    close(); await refresh(); toast('Recap saved');
  },
  async 'recap-approve'(f, d) {
    const cl = S.calls.find(c => c.id === f.dataset.id), now = new Date().toISOString();
    if (d.acts) {
      const have = new Set(S.actions.filter(a => a.call_id === cl.id).map(a => a.title));
      for (const w of (cl.recap.money_work || []).filter(w => !have.has(w.title)))
        await DB.insert('actions', { title: w.title, side: 'school', due: addDays(today(), 14), school_id: cl.school_id, call_id: cl.id, status: 'open', created_by: S.me.id });
    }
    const patch = { recap_status: 'approved', recap_by: S.me.id, summary: cl.summary || cl.recap.one_sentence || null };
    if (cl.status === 'open') Object.assign(patch, { status: 'done', finished_at: now, notes: cl.notes, bm_week_after: cl.bm_week_after });
    await DB.update('calls', { id: cl.id }, patch);
    if (cl.status === 'open' && cl.bm_week_after) await DB.update('schools', { id: cl.school_id }, { bm_week: cl.bm_week_after });
    pushEvent('recap', cl.id);
    close(); await refresh(); toast('Shared with ' + S._s[cl.school_id].name);
  },
});
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
  const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el); }
});
document.addEventListener('change', async e => {
  const el = e.target;
  if (HUB_CHANGE[el.dataset.act]) return HUB_CHANGE[el.dataset.act](el);
  if (el.dataset.act === 'view-as') { DB.viewAs(el.value); location.hash = ''; boot(); }
  if (el.dataset.act === 'act-as') superEnter(el.value);
  if (el.name === 'person_id') { const np = el.form.querySelector('.new-person'); if (np) np.hidden = !!el.value; }
  if (el.dataset.act === 'tick') {
    const a = S.actions.find(x => x.id === el.dataset.id);
    await busy(el, async () => {
      await DB.update('actions', { id: a.id }, el.checked ? { status: 'done', done_at: new Date().toISOString(), done_by: S.me.id } : { status: 'open', done_at: null, done_by: null });
      await refresh(); toast(el.checked ? 'Done' : 'Back to open');
    });
  }
  if (el.dataset.act === 'zoom-pick' && el.value) {
    const s = S._s[el.value]; if (!confirm(`Put this recording on ${s.name}'s calls and have Claude draft the recap?`)) { el.value = ''; return; }
    await busy(el, async () => { const r = await DB.fn('mb-ai', { act: 'recording_match', rec_id: el.dataset.id, school_id: el.value }); await load();
      if (!r.ok) { draw(); toast(r.error || 'The recap wasn’t written'); return; } go('recap/' + r.call_id); toast('Recap drafted. Check it before sharing.'); });
  }
  if (el.dataset.act === 'p-level') S.pLevel = el.value;
  if (el.dataset.act === 'os-school') { S.osQ = ''; go('os/' + el.value); }
  if (el.dataset.act === 'tpl-task') {
    const i = S.installs.find(x => x.id === el.dataset.id), tasks = i.tasks.map((t, j) => (j === Number(el.dataset.i) ? { ...t, done: el.checked } : t));
    await busy(el, async () => { await DB.update('tpl_installs', { id: i.id }, { tasks }); i.tasks = tasks; });
  }
  if (el.dataset.act === 'os-prog') { S.osProg = el.value; draw(); }
  if (el.dataset.act === 'p-voice') { S.pVoice = el.checked; if (!el.checked) hush(); }
  if (el.dataset.act === 'bm-todo') {
    const w = S._w[el.dataset.week], p = bmProg(el.dataset.school, el.dataset.week) || {}, t = w.todo[Number(el.dataset.i)];
    const set = new Set(p.todo_done || []); if (el.checked) set.add(t); else set.delete(t);
    await busy(el, async () => { await bmSave(el.dataset.school, el.dataset.week, { todo_done: w.todo.filter(x => set.has(x)) }); el.closest('.todo').classList.toggle('done', el.checked); });
  }
  if (el.dataset.act === 'bm-week') saveField(el.dataset.id, 'bm_week_after', el.value ? Number(el.value) : null);
  if (el.dataset.act === 'kpi-week') {
    const f = el.form, cur = kpisOf(f.dataset.id).find(k => k.week_start === monday(el.value)) || {};
    NUMS.forEach(([k]) => { f.elements[k].value = cur[k] ?? ''; }); f.elements.note.value = cur.note || '';
  }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.act === 'search') { S.q = el.value; const pos = el.selectionStart; draw(); const s = $('[data-act=search]'); s.focus(); s.setSelectionRange(pos, pos); }
  if (el.dataset.act === 'fam-q') { S.famQ = el.value; const pos = el.selectionStart; draw(); const x = $('[data-act=fam-q]'); x.focus(); x.setSelectionRange(pos, pos); }
  if (el.dataset.act === 'os-q') { S.osQ = el.value; const pos = el.selectionStart; draw(); const s = $('[data-act=os-q]'); s.focus(); s.setSelectionRange(pos, pos); }
  if (el.dataset.act === 'tpl-body') {
    const j = el.dataset.j, txt = fill(el.value, el.dataset.school), pv = $('#pv' + j), c = $('#cnt' + j);
    if (pv) pv.textContent = txt;
    if (c) c.textContent = `${el.value.length} characters, ${smsParts(txt)} text${smsParts(txt) === 1 ? '' : 's'}${hasEmoji(el.value) ? '. Take out the emoji: they can’t be saved.' : ''}`;
  }
  if (el.dataset.act === 'imp-text' && S.imp) { S.imp.text = el.value; S.imp.map = null; impDraw(); }
  if (el.dataset.act === 'os-csv') {
    const r = osParse(el.dataset.id, el.value), pv = $('#osPreview');
    if (pv) pv.textContent = r.miss.length ? 'The first line needs a “name” column.' : r.list.length ? `${r.list.length} student${r.list.length === 1 ? '' : 's'} found, using: ${r.used.join(', ')}. First: ${r.list[0].name}.` : 'Nothing found yet: paste a header row and at least one student.';
  }
  if (el.dataset.act === 'notes') saveField(el.dataset.id, 'notes', el.value);
  if (el.dataset.act === 'summary') saveField(el.dataset.id, 'summary', el.value);
  if (el.dataset.act === 'bm-answer') {
    const sv = $('#saved'); if (sv) sv.textContent = 'Saving…';
    clearTimeout(bmTimer);
    S.bmPending = [el.dataset.school, el.dataset.week];
    bmTimer = setTimeout(() => bmFlush(el.dataset.school, el.dataset.week).then(() => { const e = $('#saved'); if (e) e.textContent = 'Saved'; }, err => toast('Not saved: ' + err.message)), 700);
  }
  if (el.dataset.act === 'cm-search') { S.cmQ = el.value; const pos = el.selectionStart; draw(); const i = $('[data-act=cm-search]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } return; }
  if (el.dataset.act === 'cm-suggest') { const box = $('#cm-sugg'), m = cmMatches(el.value); if (box) box.innerHTML = m.length ? `<div class="cm-sugg"><b>Already covered?</b>${m.map(x => `<a href="${x.href}" target="_blank" rel="noopener">${esc(x.t)}</a>`).join('')}</div>` : ''; return; }
  if (el.dataset.act === 'ghl-search') { S.ghlQ = el.value || ' '; const pos = el.selectionStart; ghlLinkForm(el.dataset.id); const s = $('[data-act=ghl-search]'); s.focus(); s.setSelectionRange(pos, pos); }
});
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault();
  if (f.dataset.form === 'signin') return signIn(f);
  if (f.dataset.form === 'signcode') return signCode(f);
  const btn = f.querySelector('[type=submit]');
  // While it saves, the form no longer counts as half filled. If it's still here afterwards (something to fix), it does again.
  const m = f.closest('#modal'), was = [f._dirty, m && m._dirty], h = location.hash; f._dirty = false; if (m) m._dirty = false;
  await busy(btn, () => FORMS[f.dataset.form](f, formData(f)));
  if (f.isConnected && location.hash === h) { f._dirty = was[0]; if (m) m._dirty = was[1]; }
});
document.addEventListener('click', e => { if (e.target.matches && e.target.matches('[data-pick]')) e.target.select(); }); // tap a link box to select it all
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { close(true); const sh = $('.shell.more-open'); if (sh) ACT.more(); }
  if (e.key === 'Enter' && !e.shiftKey && e.target.matches('form[data-form=p-say] textarea')) { e.preventDefault(); e.target.form.requestSubmit(); }
});
window.addEventListener('hashchange', () => {
  if (!S.me) return;
  if (bmTimer && S.bmPending) bmFlush(...S.bmPending).catch(err => toast('Not saved: ' + err.message)); // reads the answers before the page is redrawn
  close(true); draw();
});
window.addEventListener('beforeunload', e => { if ((S.me && [$('#modal'), ...pageForms()].some(x => x && x._dirty)) || ((saveTimer || bmTimer) && $('#saved') && $('#saved').textContent === 'Saving…')) { e.preventDefault(); e.returnValue = ''; } });

// ---------- sign-in ----------
function authScreen(msg = '') {
  $('#app').innerHTML = `<div class="auth"><div class="card stack auth-card">
    <div class="logo"><img src="img/mam-logo.png" alt=""><div><b>MAM Hub</b><div class="tiny">Martial Arts Mentors</div></div></div>
    ${msg ? `<p class="note">${msg}</p>` : ''}
    ${canPasskey() ? '<button class="btn pri" type="button" data-act="pk-in">Sign in with a passkey</button><p class="muted small">Face ID or your device’s screen lock, once you’ve added one. Or get a code by email:</p>' : ''}
    <form data-form="signin" class="stack"><label>Your email<input type="email" name="email" required autocomplete="email"></label>
      <button class="btn${canPasskey() ? '' : ' pri'}" type="submit">Email me a sign-in code</button></form>
    <p class="muted small">Your school’s owner, or Martial Arts Mentors, adds you. Then sign in with that email.</p>
    <details class="signup"><summary>New school? Start a free trial</summary>
      <form data-form="signup" class="stack gap-top"><label>Your name<input name="name" required autocomplete="name"></label>
        <label>Your email<input type="email" name="email" required autocomplete="email"></label>
        <label>Mobile<input type="tel" name="mobile" autocomplete="tel"></label>
        <div class="two"><label>School name<input name="school" required></label><label>City<input name="city"></label></div>
        <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
        ${(window.MB_CONFIG || {}).turnstileKey && !DB.demo ? `<div class="cf-turnstile" data-sitekey="${esc(window.MB_CONFIG.turnstileKey)}"></div>` : ''}<button class="btn pri" type="submit">Start my free trial</button>
        <p class="muted small">No card needed to look around. You choose a plan in setup.</p></form></details></div></div>`;
  // the bot check, once MAM adds its Cloudflare Turnstile key to config.js
  const bot = $('.cf-turnstile'); if (bot) { if (window.turnstile) window.turnstile.render(bot); else if (!$('#cfts')) document.head.append(Object.assign(document.createElement('script'), { id: 'cfts', async: true, src: 'https://challenges.cloudflare.com/turnstile/v0/api.js' })); }
}
async function signIn(f) {
  const btn = f.querySelector('button');
  const email = formData(f).email.toLowerCase();
  btn.disabled = true;
  try { await DB.auth.link(email); codeScreen(email); }
  catch (e) { codeScreen(email, e.message || String(e)); } // the code from an earlier email can still be typed in
  finally { btn.disabled = false; }
}
// After the email goes: the link signs in in the browser; the code signs in right here, which is what the app on a
// phone's home screen needs (an emailed link opens in the browser, not in the installed app).
function codeScreen(email, msg = '') {
  $('#app').innerHTML = `<div class="auth"><div class="card stack auth-card">
    <div class="logo"><img src="img/icon.svg" alt=""><div><b>MAM Hub</b><div class="tiny">Martial Arts Mentors</div></div></div>
    <p class="note">If <b>${esc(email)}</b> is in MAM Hub, a sign-in email is on its way. Tap the link in it, or type the code from it here. If nothing comes in a few minutes, check the spelling, or ask your school’s owner which email they added.</p>
    ${msg ? `<p class="err">${esc(msg)}</p>` : ''}
    <form data-form="signcode" data-email="${esc(email)}" class="stack"><label>Code from the email<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required></label>
      <button class="btn pri" type="submit">Sign in</button></form>
    <button class="link" type="button" onclick="location.reload()">Use a different email</button></div></div>`;
  const i = $('input[name=code]'); if (i) i.focus();
}
async function signCode(f) {
  const btn = f.querySelector('button'), email = f.dataset.email, code = formData(f).code.replace(/\D/g, '');
  btn.disabled = true;
  try { await DB.auth.verify(email, code); }
  catch (e) { return codeScreen(email, 'That code didn’t work. Check it, or ask for a new one.'); }
  if (!S.me) boot(); // usually the sign-in event has already started it
}
// The loading screen in index.html: gone as soon as the hub is ready.
function hideSplash() {
  const el = document.getElementById('splash');
  if (!el || el.classList.contains('done')) return;
  el.classList.add('done'); setTimeout(() => el.remove(), 550);
}
async function boot() {
  try {
    const session = await DB.auth.session();
    if (!session) return authScreen();
    S.me = await DB.rpc('link_me');
    if (!S.me) {
      await DB.auth.out();
      return authScreen(`${esc(session.user.email)} isn’t set up in MAM Hub. Ask Martial Arts Mentors to add you, then sign in again.`);
    }
    await load(); KEPT.clear(); NAVS.place = null;
    // An app installed before Today became the first screen still opens at #hub.
    if (!isMam() && installed() && location.hash === '#hub' && !history.state && history.length < 2) history.replaceState(null, '', '#today');
    const st = history.state; NAVS.over = !!(st && st.over); if (st && st.ui) { uiSet(st.ui); NAVS.popped = true; } // a reload stays on the same tab
    draw(); payAfterLoad().catch(() => {});
  } catch (e) { $('#app').innerHTML = `<div class="auth"><div class="card"><p class="err">${navigator.onLine ? 'Something went wrong: ' + esc(e.message) : 'You’re offline. MAM Hub needs a connection to load your school. It will be here as soon as you’re back online.'}</p><button class="btn" id="again">Try again</button></div></div>`; $('#again').addEventListener('click', () => location.reload()); }
  finally { hideSplash(); }
}
DB.auth.on(ev => { if (ev === 'SIGNED_IN' && !S.me) boot(); });
addEventListener('online', () => { if (!S.me) boot(); });
// The demo's guided tour (tour.js) reaches the app only through this.
if (DB.demo) window.MAMTour = { ready: () => !!S.me, boot, close };
boot();
})();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {})); // the app opens without a connection
