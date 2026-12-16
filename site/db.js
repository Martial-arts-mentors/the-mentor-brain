// Data layer: the same small API over Supabase (live) or this browser's storage (demo, ?demo=1 or no Supabase URL yet).
// Taken from ADA Hub's db.js and trimmed to what The Mentor Brain uses.
(function () {
  const cfg = window.MB_CONFIG || {};
  const demo = new URLSearchParams(location.search).has('demo') || !cfg.supabaseUrl;

  function applyOpts(rows, o = {}) {
    let r = rows.slice();
    for (const [k, v] of Object.entries(o.eq || {})) r = r.filter(x => x[k] === v);
    if (o.order) { const [c, dir] = o.order.split('.'); r.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (dir === 'desc' ? -1 : 1)); }
    return r;
  }

  // ---------------- live (Supabase) ----------------
  function live() {
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
    const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    const match = (x, m) => { for (const [k, v] of Object.entries(m)) x = x.eq(k, v); return x; };
    return {
      demo: false,
      async all(t, o = {}) {
        let out = [], from = 0;
        for (;;) {
          let x = sb.from(t).select('*');
          for (const [k, v] of Object.entries(o.eq || {})) x = x.eq(k, v);
          if (o.order) { const [c, dir] = o.order.split('.'); x = x.order(c, { ascending: dir !== 'desc' }); }
          const d = ok(await x.range(from, from + 999)); out = out.concat(d);
          if (d.length < 1000) return out; from += 1000;
        }
      },
      async insert(t, row) { return ok(await sb.from(t).insert(row).select())[0]; },
      async update(t, m, patch) { return ok(await match(sb.from(t).update(patch), m).select()); },
      async upsert(t, row, onConflict) { return ok(await sb.from(t).upsert(row, { onConflict }).select()); },
      async del(t, m) { return ok(await match(sb.from(t).delete(), m)); },
      async rpc(n, a) { return ok(await sb.rpc(n, a)); },
      async fn(name, body) {
        const { data, error } = await sb.functions.invoke(name, { body });
        if (error) { let msg = error.message; try { const j = await error.context.json(); msg = j.error || j.message || msg; } catch (_) {} throw new Error(msg); }
        return data;
      },
      auth: {
        async session() { return (await sb.auth.getSession()).data.session; },
        async link(email) { const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } }); if (error) throw new Error(error.message); },
        async out() { await sb.auth.signOut(); },
        on(fn) { sb.auth.onAuthStateChange((ev) => fn(ev)); }
      }
    };
  }

  // ---------------- demo (this browser only) ----------------
  function local() {
    const KEY = 'mentor-brain-demo-v4', AS = 'mentor-brain-demo-as';
    let D = null;
    const save = () => localStorage.setItem(KEY, JSON.stringify(D));
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2) + Date.now());
    const PK = { school_people: ['school_id', 'person_id'], programs: ['key'], settings: ['key'], kpi_weekly: ['school_id', 'week_start'], bm_weeks: ['week'], bm_progress: ['school_id', 'week'], quiz_keys: ['question_id'], lesson_progress: ['person_id', 'lesson_id'] };
    const meId = () => (localStorage.getItem(AS) === 'owner' ? D.demo_owner : D.demo_mam);
    // What the database triggers do on bm_progress (see 0004_business_mastery.sql), for the demo.
    function stamp(t, r, before) {
      if (t === 'access_requests' && r.status !== (before || {}).status && before) {
        r.decided_by = meId(); r.decided_at = new Date().toISOString();
        if (r.status === 'approved') {
          const e = D.enrolments.find(x => x.person_id === r.person_id && x.course_id === r.course_id);
          if (e) Object.assign(e, { status: 'active', ends: null, source: 'request', given_by: meId() });
          else D.enrolments.push({ id: uid(), person_id: r.person_id, course_id: r.course_id, source: 'request', status: 'active', ends: null, given_by: meId(), created_at: new Date().toISOString() });
        }
      }
      if (t !== 'bm_progress') return;
      const now = new Date().toISOString(), me = (D.people.find(p => p.id === (localStorage.getItem(AS) === 'owner' ? D.demo_owner : D.demo_mam)) || {}).id;
      r.answers = r.answers || {}; r.todo_done = r.todo_done || []; r.status = r.status || 'started';
      r.updated_at = now; r.updated_by = me; r.created_at = r.created_at || now;
      if (r.coach_note !== (before || {}).coach_note) r.coach_note_at = r.coach_note ? now : null;
      if (r.status === 'implemented' && (before || {}).status !== 'implemented') {
        r.implemented_at = now; r.implemented_by = me;
        const sc = D.schools.find(x => x.id === r.school_id); if (sc && (!sc.bm_week || sc.bm_week === r.week)) sc.bm_week = r.week + 1;
      } else if (r.status === 'started') { r.implemented_at = null; r.implemented_by = null; }
    }
    const same = (x, m) => Object.entries(m).every(([k, v]) => x[k] === v);
    async function ready() {
      if (D) return;
      const s = localStorage.getItem(KEY);
      if (s) { D = JSON.parse(s); return; }
      const base = document.querySelector('script[src$="db.js"]').src.replace(/db\.js.*$/, '');
      D = await (await fetch(base + 'demo/seed.json')).json();
      // Move the sample dates up to this week, in whole weeks so Mondays stay Mondays.
      const p2 = n => String(n).padStart(2, '0'), d0 = new Date(), now = `${d0.getFullYear()}-${p2(d0.getMonth() + 1)}-${p2(d0.getDate())}`;
      const days = Math.round((Date.parse(now) - Date.parse(D.base)) / 864e5 / 7) * 7;
      if (days) {
        const shift = v => v.replace(/^(\d{4}-\d{2}-\d{2})/, d => new Date(Date.parse(d) + days * 864e5).toISOString().slice(0, 10));
        const walk = o => { for (const k in o) { const v = o[k]; if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) o[k] = shift(v); else if (v && typeof v === 'object') walk(v); } };
        walk(D);
      }
      save();
    }
    function defaults(t, r) {
      r = Object.assign({}, r);
      if (!PK[t] && !r.id) r.id = uid();
      if (t !== 'programs' && t !== 'settings' && !r.created_at) r.created_at = new Date().toISOString();
      if (t === 'people') { r.active = r.active !== false; r.email = String(r.email || '').toLowerCase(); if (D.people.some(p => p.email === r.email)) throw new Error('Someone already has that email.'); }
      if (t === 'schools') r = Object.assign({ plan: 'program', status: 'active', connection: 'none' }, r);
      if (t === 'school_people' && D.school_people.some(x => x.school_id === r.school_id && x.person_id === r.person_id)) throw new Error('Already at that school.');
      return r;
    }
    return {
      demo: true,
      // Copies, like rows from a real database: changing what the app holds doesn't change what's stored.
      async all(t, o) { await ready(); return JSON.parse(JSON.stringify(applyOpts(D[t] || [], o))); },
      async insert(t, row) { await ready(); D[t] = D[t] || []; const r = defaults(t, row); stamp(t, r, null); D[t].push(r); save(); return r; },
      async update(t, m, patch) { await ready(); const out = []; (D[t] || []).forEach(x => { if (same(x, m)) { const b = { ...x }; Object.assign(x, patch); stamp(t, x, b); out.push(x); } }); save(); return out; },
      async upsert(t, row, onConflict) {
        await ready(); const cols = (onConflict || (PK[t] || ['id']).join(',')).split(',');
        const ex = (D[t] || []).find(x => cols.every(c => x[c] === row[c]));
        if (ex) { const b = { ...ex }; Object.assign(ex, row); stamp(t, ex, b); save(); return [ex]; }
        return [await this.insert(t, row)];
      },
      async del(t, m) { await ready(); D[t] = (D[t] || []).filter(x => !same(x, m)); save(); return []; },
      async rpc(n, a = {}) {
        await ready();
        const now = new Date().toISOString(), me = meId();
        // What the database functions in 0005_courses.sql do, for the demo (no access checks here: the app hides what you can't open).
        const progress = (lid, f) => {
          const l = D.lessons.find(x => x.id === lid); let r = D.lesson_progress.find(x => x.person_id === me && x.lesson_id === lid);
          if (!r) { r = { person_id: me, lesson_id: lid, course_id: l.course_id, first_viewed_at: now, last_viewed_at: now, views: 0, done_at: null }; D.lesson_progress.push(r); }
          f(r); save(); return r;
        };
        if (n === 'view_lesson') return progress(a.p_lesson, r => { r.views++; r.last_viewed_at = now; });
        if (n === 'finish_lesson') return progress(a.p_lesson, r => { r.done_at = a.p_done ? (r.done_at || now) : null; });
        if (n === 'submit_quiz') {
          const m = D.course_modules.find(x => x.id === a.p_module), c = D.courses.find(x => x.id === m.course_id);
          const qs = D.quiz_questions.filter(q => q.module_id === m.id), key = q => (D.quiz_keys.find(k => k.question_id === q.id) || {}).answer;
          const score = qs.filter(q => a.p_answers[q.id] === key(q)).length;
          const r = { id: uid(), person_id: me, module_id: m.id, course_id: c.id, score, total: qs.length, passed: score * 100 >= qs.length * c.pass_mark, answers: a.p_answers, taken_at: now };
          D.quiz_results.push(r); save(); return r;
        }
        if (n === 'claim_certificate') {
          const lids = D.lessons.filter(l => l.course_id === a.p_course).map(l => l.id);
          if (lids.some(id => !D.lesson_progress.some(x => x.person_id === me && x.lesson_id === id && x.done_at))) throw new Error('Finish every lesson first.');
          const mods = D.course_modules.filter(m => m.course_id === a.p_course && D.quiz_questions.some(q => q.module_id === m.id));
          if (mods.some(m => !D.quiz_results.some(x => x.person_id === me && x.module_id === m.id && x.passed))) throw new Error('Pass every quiz first.');
          let c = D.certificates.find(x => x.person_id === me && x.course_id === a.p_course);
          if (!c) { c = { id: uid(), code: Math.random().toString(16).slice(2, 12).toUpperCase(), person_id: me, course_id: a.p_course, issued_at: now }; D.certificates.push(c); save(); }
          return c;
        }
        if (n === 'link_me') { const as = localStorage.getItem(AS) || 'mam'; return D.people.find(p => p.id === (as === 'owner' ? D.demo_owner : D.demo_mam)) || null; }
        throw new Error('unknown rpc ' + n);
      },
      async fn(name, body) {
        if (name === 'mb-ghl') return { ok: false, connected: false, error: 'GHL is only reached from the live Mentor Brain, not the demo.' };
        if (name === 'mb-practice') {
          // Demo only: no Claude call. The parent gives stock answers and the score is worked out from the checklist words used.
          await ready(); const me = meId(), now = new Date().toISOString();
          if (body.act === 'start') {
            const sc = D.practice_scenarios.find(x => x.id === body.scenario_id);
            const sp = D.school_people.find(x => x.person_id === me);
            const c = { id: uid(), person_id: me, school_id: sc.school_id || (sp && sp.school_id) || null, scenario_id: sc.id, title: sc.title, level: body.level || 'normal', turns: [{ r: 'parent', t: sc.opener }], status: 'open', score: null, result: null, created_at: now, scored_at: null };
            D.practice_calls.push(c); save(); return { ok: true, call: JSON.parse(JSON.stringify(c)) };
          }
          const c = D.practice_calls.find(x => x.id === body.id);
          if (body.act === 'say') {
            const lines = ['Okay. What would that look like for us?', 'Right, and what does it cost?', 'That sounds good. What happens next?', 'Sure, let\'s do that.'];
            const n = c.turns.filter(t => t.r === 'staff').length, reply = '(Demo) ' + lines[Math.min(n, lines.length - 1)];
            c.turns.push({ r: 'staff', t: body.text }, { r: 'parent', t: reply }); save(); return { ok: true, parent: reply };
          }
          if (body.act === 'end') {
            if (c.turns.filter(t => t.r === 'staff').length < 2) return { ok: false, error: 'Have a bit more of the call first.' };
            const sc = D.practice_scenarios.find(x => x.id === c.scenario_id) || { checklist: [] }, said = c.turns.filter(t => t.r === 'staff').map(t => t.t.toLowerCase()).join(' ');
            const checks = sc.checklist.map(item => ({ item, done: item.toLowerCase().split(/\W+/).filter(w => w.length > 4).some(w => said.includes(w)), note: '' }));
            const score = Math.round(40 + 60 * (checks.filter(k => k.done).length / Math.max(1, checks.length)));
            Object.assign(c, { status: 'scored', score, scored_at: now, result: { score, summary: 'Demo score: worked out from the checklist words you used, not by Claude.', checks, well: ['You kept the call going.'], change: ['Ask more about the child.'], line: 'What did they enjoy most about the class?' } });
            save(); return { ok: true, call: JSON.parse(JSON.stringify(c)) };
          }
        }
        if (name === 'mb-ai') {
          // Demo only: no Claude call. Turns note lines that start with "-" into suggested actions, so the review step can be tried.
          await ready();
          const c = D.calls.find(x => x.id === body.call_id); if (!c || !c.notes.trim()) return { ok: false, error: 'Add some notes first.' };
          const lines = c.notes.split('\n').map(s => s.trim()), acts = lines.filter(s => /^[-*]/.test(s)).map(s => s.replace(/^[-*]\s*/, ''));
          const text = lines.filter(s => s && !/^[-*]/.test(s)).slice(0, 4).join(' ');
          return { ok: true, demo: true, summary: (text || 'We went through your numbers and open actions.') + (acts.length ? '\n\nNext steps:\n' + acts.map(a => '- ' + a).join('\n') : ''),
            new_actions: acts.map(a => ({ title: a, side: /\bMAM\b|\bwe'll\b|coach/i.test(a) ? 'mam' : 'school', due_in_days: 7 })), action_updates: [] };
        }
        throw new Error('Not available in the demo.');
      },
      viewAs(v) { localStorage.setItem(AS, v); },
      viewingAs() { return localStorage.getItem(AS) || 'mam'; },
      reset() { localStorage.removeItem(KEY); D = null; },
      auth: { async session() { return { user: { email: 'demo@mentor-brain.local' } }; }, async link() {}, async out() {}, on() {} }
    };
  }

  window.DB = demo ? local() : live();
})();
