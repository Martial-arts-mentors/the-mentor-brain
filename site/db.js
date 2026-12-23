// Data layer: the same small API over Supabase (live) or this browser's storage (demo, ?demo=1 or no Supabase URL yet).
// Taken from ADA Hub's db.js and trimmed to what MAM Hub uses.
(function () {
  const cfg = window.MB_CONFIG || {};
  const demo = new URLSearchParams(location.search).has('demo') || !cfg.supabaseUrl;

  function applyOpts(rows, o = {}) {
    let r = rows.slice();
    for (const [k, v] of Object.entries(o.eq || {})) r = r.filter(x => x[k] === v);
    for (const [k, v] of Object.entries(o.gte || {})) r = r.filter(x => x[k] >= v);
    if (o.order) { const [c, dir] = o.order.split('.'); r.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (dir === 'desc' ? -1 : 1)); }
    return r;
  }

  // ---------------- live (Supabase) ----------------
  function live() {
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, experimental: { passkey: true } } });
    const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    const match = (x, m) => { for (const [k, v] of Object.entries(m)) x = x.eq(k, v); return x; };
    return {
      demo: false,
      async all(t, o = {}) {
        let out = [], from = 0;
        for (;;) {
          let x = sb.from(t).select('*');
          for (const [k, v] of Object.entries(o.eq || {})) x = x.eq(k, v);
          for (const [k, v] of Object.entries(o.gte || {})) x = x.gte(k, v);
          if (o.order) { const [c, dir] = o.order.split('.'); x = x.order(c, { ascending: dir !== 'desc' }); }
          const d = ok(await x.range(from, from + 999)); out = out.concat(d);
          if (d.length < 1000) return out; from += 1000;
        }
      },
      async insert(t, row) { return ok(await sb.from(t).insert(row).select())[0]; },
      async insertMany(t, rows) { return ok(await sb.from(t).insert(rows).select('id')); },
      async update(t, m, patch) { return ok(await match(sb.from(t).update(patch), m).select()); },
      async upsert(t, row, onConflict) { return ok(await sb.from(t).upsert(row, { onConflict }).select()); },
      async del(t, m) { return ok(await match(sb.from(t).delete(), m)); },
      async rpc(n, a) { return ok(await sb.rpc(n, a)); },
      // A school's logo: stored in the public logos bucket, in the school's own folder. Returns its https address.
      async logo(school, blob) { // checked and stored by the mb-logo function
        const data = await new Promise((yes, no) => { const fr = new FileReader(); fr.onload = () => yes(String(fr.result).split(',')[1]); fr.onerror = () => no(new Error('That picture couldn’t be read.')); fr.readAsDataURL(blob); });
        return (await this.fn('mb-logo', { school, data })).url; },
      async fn(name, body) {
        const { data, error } = await sb.functions.invoke(name, { body });
        if (error) { let msg = error.message; try { const j = await error.context.json(); msg = j.error || j.message || msg; } catch (_) {} throw new Error(msg); }
        return data;
      },
      auth: {
        async session() { return (await sb.auth.getSession()).data.session; },
        async link(email) { const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } }); 
          // an address that isn't in the hub looks the same as one that is
          if (error && /rate limit|too many/i.test(error.message)) throw new Error('MAM Hub has sent as many sign-in emails as it can this hour. Use the code in your newest sign-in email, or try again in an hour.');
          if (error && !/database error saving|signups? not allowed|isn.t in MAM Hub/i.test(error.message)) throw new Error(error.message); },
        // Passkeys (Face ID, Touch ID, a phone's screen lock): added once while signed in, then sign-in needs no email.
        async passkeyIn() { const { error } = await sb.auth.signInWithPasskey(); if (error) throw new Error(error.message); },
        async passkeyAdd() { const { error } = await sb.auth.registerPasskey(); if (error) throw new Error(error.message); },
        async verify(email, token) { const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' }); if (error) throw new Error(error.message); },
        async out() { await sb.auth.signOut(); },
        on(fn) { sb.auth.onAuthStateChange((ev) => fn(ev)); }
      }
    };
  }

  // ---------------- demo (this browser only) ----------------
  function local() {
    const KEY = 'mentor-brain-demo-v32', AS = 'mentor-brain-demo-as';
    let D = null;
    const save = () => localStorage.setItem(KEY, JSON.stringify(D));
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2) + Date.now());
    const PK = { os_settings: ['school_id'], os_checkins: ['student_id', 'day'], school_people: ['school_id', 'person_id'], programs: ['key'], settings: ['key'], kpi_weekly: ['school_id', 'week_start'], school_numbers: ['school_id', 'year'], bm_weeks: ['week'], bm_progress: ['school_id', 'week'], quiz_keys: ['question_id'], lesson_progress: ['person_id', 'lesson_id'], hub_systems: ['key'], school_systems: ['school_id', 'system_key'], school_setup: ['school_id'], hub_ticks: ['item_id', 'day', 'person_id'], hub_targets: ['school_id', 'hub', 'metric'], program_systems: ['program_key', 'system_key'], hub_config: ['school_id'], ih_staff: ['school_id', 'person_id'], pl_teachers: ['school_id', 'person_id'] };
    const meId = () => (localStorage.getItem(AS) === 'owner' ? D.demo_owner : D.demo_mam);
    // What the database triggers do on bm_progress (see 0004_business_mastery.sql), for the demo.
    // What the School OS triggers do (see 0007_school_os.sql), for the demo.
    const dayNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    function osRollup(sid) {
      const sc = D.schools.find(x => x.id === sid); if (!sc || sc.connection !== 'native' || sc.status === 'ended') return;
      const set = (D.os_settings || []).find(x => x.school_id === sid) || {}, d = dayNow();
      const wd = new Date(); wd.setHours(0, 0, 0, 0); wd.setDate(wd.getDate() - ((wd.getDay() + 6) % 7));
      const wk = `${wd.getFullYear()}-${String(wd.getMonth() + 1).padStart(2, '0')}-${String(wd.getDate()).padStart(2, '0')}`, t0 = wd.toISOString(), t1 = new Date(wd.getTime() + 7 * 864e5).toISOString();
      const ev = (D.os_events || []).filter(e => e.school_id === sid && e.at >= t0 && e.at < t1), n = k => ev.filter(e => e.kind === k).length;
      const kids = (D.os_students || []).filter(x => x.school_id === sid && x.status === 'active');
      const cut = new Date(Date.parse(d) - 14 * 864e5).toISOString().slice(0, 10), from = set.roll_started;
      const roll = (set.modules || ['roll']).includes('roll') && from && from <= cut;
      const row = { school_id: sid, week_start: wk, active_students: kids.length, trials_booked: n('booked'), trials_shown: n('came'), joined: n('active'), cancels: n('ended'), holds: n('hold'),
        absent_2w: roll ? kids.filter(k => [k.last_seen, k.joined_on, from].filter(Boolean).reduce((m, x) => (x > m ? x : m), from) < cut).length : null,
        source: 'native', entered_by: null, entered_at: new Date().toISOString() };
      const i = D.kpi_weekly.findIndex(k => k.school_id === sid && k.week_start === wk);
      if (i >= 0) D.kpi_weekly[i] = Object.assign(D.kpi_weekly[i], row); else D.kpi_weekly.push(row);
    }
    function osStamp(t, r, before) {
      const now = new Date().toISOString(), me = meId(), d = dayNow();
      if (t === 'os_settings') { r.updated_at = now; r.updated_by = me; r.roll_started = before ? before.roll_started : null; r.modules = r.modules || ['trials', 'absent', 'roll']; r.programs = r.programs || []; r.plans = r.plans || []; r.absent_days = r.absent_days || 10; r.colour = r.colour || '#1f2937'; }
      if (t === 'os_followups') { r.at = now; r.by = me; }
      if (t === 'os_checkins') {
        r.at = now; r.by = me;
        let set = D.os_settings.find(x => x.school_id === r.school_id);
        if (!set) { set = { school_id: r.school_id, modules: ['trials', 'absent', 'roll'], programs: [], plans: [], absent_days: 10, colour: '#1f2937', start_style: 'rolling', roll_started: null }; D.os_settings.push(set); }
        if (!set.roll_started || r.day < set.roll_started) set.roll_started = r.day;
        const k = D.os_students.find(x => x.id === r.student_id);
        if (k) { const b = { ...k }; k.last_seen = !k.last_seen || r.day > k.last_seen ? r.day : k.last_seen; if (k.status === 'booked') k.status = 'came'; osStamp('os_students', k, b); }
      }
      if (t === 'os_students') {
        if (before) { r.created_at = before.created_at; r.imported = before.imported; } else { r.status = r.status || 'lead'; r.imported = !!r.imported; }
        r.updated_at = now; r.updated_by = me;
        const changed = !before || r.status !== before.status;
        if (changed) {
          if (r.status === 'active' && !r.joined_on) r.joined_on = d;
          if (r.status === 'active') r.ended_on = null;
          if (r.status === 'ended' && !r.ended_on) r.ended_on = d;
          if (['lead', 'booked', 'came'].includes(r.status)) { r.joined_on = null; r.ended_on = null; }
          if (!(before === null && r.imported)) D.os_events.push({ id: D.os_events.length + 1, school_id: r.school_id, student_id: r.id, kind: before && before.status === 'hold' && r.status === 'active' ? 'back' : r.status, at: now, by: me });
        }
        osRollup(r.school_id);
      }
    }
    // What 0014 does on the front desk and instructor tables: who changed it and when, tokens that never change, defaults.
    const DESK = ['hub_config', 'fd_families', 'fd_trials', 'fd_terms', 'fd_enrolments', 'fd_holds', 'fd_cancels', 'ih_curriculum', 'ih_staff', 'ih_audits', 'ih_incidents', 'bp_bookings', 'hc_camps', 'hc_bookings', 'pl_lessons', 'gr_events', 'gr_entries', 'kc_setup', 'kc_plans'];
    function deskStamp(t, r, before) {
      const now = new Date().toISOString(), me = meId();
      if (before) {
        r.school_id = before.school_id; if (before.created_at) { r.created_at = before.created_at; r.created_by = before.created_by; } if (before.token) r.token = before.token;
        if (before.signed_at && (r.signature !== before.signature || r.signed_name !== before.signed_name || r.signed_at !== before.signed_at)) { Object.assign(r, before); throw new Error('A signed form can’t be changed.'); }
      } else {
        if (!['hub_config', 'ih_staff', 'ih_curriculum'].includes(t)) r.created_by = me; else delete r.created_at;
        if (['fd_enrolments', 'fd_holds', 'fd_cancels', 'bp_bookings', 'hc_bookings', 'pl_lessons', 'gr_entries'].includes(t)) r.token = r.token || uid();
        const dflt = { hub_config: { cfg: {} }, fd_families: { factfind: {}, archived: false }, fd_trials: { status: 'booked', rec: {} }, fd_enrolments: { status: 'sent', draft: {}, plan: {}, expires_at: new Date(Date.now() + 30 * 864e5).toISOString() },
          fd_holds: { status: 'pending', within_terms: true }, fd_cancels: { notice_days: 30, early_stop: false }, ih_curriculum: { sections: [], published: false, archived: false }, ih_staff: { onboarding: {}, signoffs: {} },
          ih_incidents: { status: 'open', parent_told: {}, ambulance: false, hospital: false, child_safety: false, notifiable: false }, ih_audits: { scores: {} }, bp_bookings: { status: 'requested', source: 'online', package: {}, staff_ids: [], checklist: {}, archived: false }, hc_camps: { open: false, archived: false }, pl_lessons: { status: 'booked', source: 'online', lesson: {}, archived: false }, gr_events: { status: 'planned', programs: [], slots: [], archived: false }, gr_entries: { reply: 'waiting', scores: {}, belt_done: false, archived: false }, kc_setup: { terms: [], map: {} }, kc_plans: { archived: false }, hc_bookings: { status: 'booked', source: 'online', attendance: {}, whole: false, photo_ok: false, archived: false } }[t] || {};
        Object.entries(dflt).forEach(([k, v]) => { if (r[k] == null) r[k] = v; });
      }
      // What 0027's guard does: when a result is recorded, who and when.
      if (t === 'gr_entries' && r.result && (!before || before.result !== r.result)) { r.graded_at = now; r.graded_by = me; }
      if (!['fd_terms', 'ih_audits'].includes(t)) { r.updated_at = now; r.updated_by = me; }
    }
    function stamp(t, r, before) {
      if (t === 'fd_contacts') { r.at = new Date().toISOString(); r.by = meId(); return; }
      // What 0016 does on the Member Hub tables: who made a code, who signed a phone out, who dealt with a request.
      if (t === 'mh_codes' && !before) { r.created_by = meId(); r.expires_at = new Date(Date.now() + 14 * 864e5).toISOString(); r.used_at = null; return; }
      if (t === 'mh_devices' && before && r.ended_at && !before.ended_at) { r.ended_by = meId(); return; }
      if (t === 'mh_requests' && before && r.status !== before.status) { r.done_by = meId(); r.done_at = new Date().toISOString(); return; }
      if (DESK.includes(t)) return deskStamp(t, r, before);
      // What 0010 and 0011 do: who changed it and when; a school's copy can't move school or kind; no emoji in scripts.
      if (['hub_items', 'school_setup', 'school_systems', 'hub_targets'].includes(t)) {
        r.updated_at = new Date().toISOString(); r.updated_by = meId();
        if (t === 'hub_items') {
          if (before) { r.school_id = before.school_id; r.kind = before.kind; r.source_id = before.source_id; }
          if (r.school_id) r.published = true;
          r.fields = r.fields || {}; r.archived = !!r.archived;
        }
        return;
      }
      if (t === 'hub_kpis') { r.entered_by = meId(); r.entered_at = new Date().toISOString(); return; }
      if (t === 'system_requests' && before && r.status === 'done' && before.status !== 'done') { r.done_at = new Date().toISOString(); r.done_by = meId(); return; }
      // What 0008_templates.sql does: a new version when a template's content changes; changed wording loses its approval.
      if (t === 'tpl_templates') {
        r.updated_at = new Date().toISOString(); r.updated_by = meId();
        if (!before) r.version = 1; else r.version = JSON.stringify([r.steps, r.tasks, r.details, r.trigger]) !== JSON.stringify([before.steps, before.tasks, before.details, before.trigger]) ? before.version + 1 : before.version;
        return;
      }
      if (t === 'tpl_installs' && before) {
        r.updated_at = new Date().toISOString(); r.updated_by = meId();
        if (JSON.stringify(r.steps) !== JSON.stringify(before.steps)) { r.approved_at = null; r.approved_by = null; r.switched_on = false; }
        else if (r.approved_at && !before.approved_at) { r.approved_at = new Date().toISOString(); r.approved_by = meId(); }
        else if (r.approved_at) { r.approved_at = before.approved_at; r.approved_by = before.approved_by; }
        if (!r.approved_at || r.archived) r.switched_on = false;
        return;
      }
      if (t.startsWith('os_')) { ['os_settings', 'os_students', 'os_events', 'os_checkins', 'os_followups'].forEach(x => { D[x] = D[x] || []; }); osStamp(t, r, before); return; }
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
    // What the mb-member edge function does (the Member Hub app and Dojo Quest), for the demo. Codes and phone tokens are
    // kept only as hashes, as they are live. Staff preview (body.view) is read-only.
    const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
    async function demoMember(b) {
      ['mh_codes', 'mh_devices', 'mh_requests', 'mh_game'].forEach(t => { D[t] = D[t] || []; });
      const now = new Date(), ymd = d => d.toISOString().slice(0, 10), cfgOf = sid => ((D.hub_config || []).find(x => x.school_id === sid) || {}).cfg || {};
      const q0 = c => { const q = Object.assign({ on: true, start: 3, per_class: 3, per_world: 10 }, c.quest || {}); q.start = +q.start || 0; q.per_class = Math.max(1, +q.per_class || 3); q.per_world = Math.max(4, +q.per_world || 10); return q; };
      // The school's own address (/<slug>/member): the demo makes slugs from the name when the sample data has none.
      const slugOf = st => st.slug || String(st.brand_name || '').toLowerCase().replace(/\(sample\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const at = b.slug ? (D.school_setup || []).find(x => slugOf(x) === b.slug) : null;
      if (b.slug && !at) return { ok: false, noSchool: true, error: 'We couldn\u2019t find this school. Check the address, or ask the front desk for the link.' };
      if (b.act === 'brand') { const sc = D.schools.find(x => x.id === at.school_id) || {}, cf = cfgOf(at.school_id);
        return { ok: true, open: cf.mh_open !== false, brand: { name: at.brand_name || sc.name, logo: at.logo_url || null, colour: at.colour || '#1f2937', phone: cf.contact_phone || null, email: cf.contact_email || null } }; }
      if (b.act === 'redeem') {
        const code = String(b.code || '').replace(/\D/g, ''); if (code.length !== 8) return { ok: false, error: 'Type the 8 numbers from your code.' };
        const ch = await sha('mh:' + code), c = D.mh_codes.find(x => x.code_hash === ch);
        if (!c || c.used_at || c.expires_at < now.toISOString() || (at && c.school_id !== at.school_id)) return { ok: false, error: 'That code isn\u2019t right or has expired. Ask the front desk for a new one.' };
        if (cfgOf(c.school_id).mh_open === false) return { ok: false, error: 'Your school hasn\u2019t opened the app yet. Try again soon.' };
        c.used_at = now.toISOString(); const token = (uid() + uid()).replace(/-/g, '').slice(0, 64).padEnd(64, '0');
        D.mh_devices.push({ id: uid(), school_id: c.school_id, family_id: c.family_id, token_hash: await sha(token), device: b.device || null, created_at: now.toISOString(), last_seen: now.toISOString(), ended_at: null });
        return { ok: true, token };
      }
      let fam, view = false;
      if (b.view) { fam = D.fd_families.find(f => f.id === b.view); view = true; if (!fam) return { ok: false, error: 'Family not found.' }; }
      else { const h = b.t ? await sha(String(b.t)) : '', dv = h ? D.mh_devices.find(x => x.token_hash === h) : null;
        if (!dv || dv.ended_at) return { ok: false, signedOut: true, error: 'This phone was signed out. Ask the front desk for a new code.' };
        if (at && dv.school_id !== at.school_id) return { ok: false, signedOut: true, error: 'This phone is signed in to a different school. Sign in again with a code from this school.' };
        if (b.act === 'signout') { dv.ended_at = now.toISOString(); return { ok: true }; }
        fam = D.fd_families.find(f => f.id === dv.family_id); }
      const sid = fam.school_id, cfg = cfgOf(sid), q = q0(cfg), setup = (D.school_setup || []).find(x => x.school_id === sid) || {}, sch = D.schools.find(x => x.id === sid) || {};
      if (!view && cfg.mh_open === false) return { ok: false, error: 'Your school has closed the app for now. Try again soon.' };
      const kids = D.os_students.filter(k => k.family_id === fam.id && ['active', 'hold', 'came', 'booked'].includes(k.status));
      const rankOf = k => { const pr = (setup.programs || []).find(x => x.name === k.program), belts = ((pr || {}).belts || []).filter(Boolean); return { belts, i: Math.max(0, belts.findIndex(x => x.toLowerCase() === String(k.rank || '').toLowerCase())) }; };
      const days = id => D.os_checkins.filter(c => c.student_id === id).map(c => c.day).sort().reverse();
      const opened = (n, ri) => { const w = Math.max(1, ri + 1); return { worlds: w, levels: Math.min(w * q.per_world, q.start + q.per_class * n) }; };
      // As mb-member: classes since the last grading passed, and an upcoming grading (0027).
      const grOf = (kid, ds) => { const ev = id => (D.gr_events || []).find(e => e.id === id && !e.archived), xs = (D.gr_entries || []).filter(x => x.student_id === kid && !x.archived);
        const last = xs.filter(x => x.result === 'pass').map(x => (ev(x.event_id) || {}).on_date).filter(Boolean).sort().pop() || '';
        const x = xs.find(r => !r.result && r.reply !== 'no' && (ev(r.event_id) || {}).status === 'planned' && ev(r.event_id).on_date >= ymd(now)), e = x && ev(x.event_id);
        return { since: last ? ds.filter(d => d > last).length : ds.length, grading: e ? { name: e.name, on_date: e.on_date, start_time: (((ev, x) => (ev.slots || []).find(v => x.slot && v.id === x.slot) || (ev.slots || []).find(v => (v.belts || []).includes((x.program || '') + '|' + (x.from_belt || ''))))(e, x) || e).start || e.start_time, to_belt: x.to_belt, reply: x.reply, t: x.token, s: slugOf(setup) || sid } : null }; };
      if (b.act === 'me') {
        const m1 = ymd(new Date(now.getFullYear(), now.getMonth(), 1));
        return { ok: true, view, today: ymd(now), brand: { name: setup.brand_name || sch.name, logo: setup.logo_url || null, colour: setup.colour || '#1f2937', phone: cfg.contact_phone || null, email: cfg.contact_email || null },
          family: { first_name: fam.first_name, last_name: fam.last_name },
          kids: kids.map(k => { const ds = days(k.id), r = rankOf(k), c = (D.ih_curriculum || []).find(x => x.school_id === sid && x.published && !x.archived && x.program === k.program && String(x.belt).toLowerCase() === String(k.rank || '').toLowerCase());
            const h = (D.fd_holds || []).find(x => (x.student_ids || []).includes(k.id) && ['approved', 'signed', 'paused', 'on_hold'].includes(x.status) && x.back_on >= ymd(now));
            return { id: k.id, name: k.name, program: k.program, rank: k.rank, status: k.status, joined_on: k.joined_on, last_seen: k.last_seen || ds[0] || null, total: ds.length, month: ds.filter(d => d >= m1).length, recent: ds.slice(0, 12),
              belts: r.belts, rank_i: r.i, curr: c ? { belt: c.belt, next_belt: c.next_belt, min_classes: c.min_classes, sections: (c.sections || []).filter(s => (s.moves || []).length).map(s => ({ name: s.name, moves: s.moves.map(m => ({ name: m.name, video: /^https:\/\//.test(m.video || '') ? m.video : null })) })) } : null,
              hold: h ? { start_on: h.start_on, back_on: h.back_on } : null, game: { save: (D.mh_game.find(g => g.student_id === k.id) || {}).save || {}, open: opened(ds.length, r.i) }, ...grOf(k.id, ds) }; }),
          classes: cfg.classes || [], notices: cfg.mh_notices || [], abs_reasons: cfg.mh_abs_reasons && cfg.mh_abs_reasons.length ? cfg.mh_abs_reasons : ['Sick', 'Holiday', 'School event', 'Family', 'Other'],
          quest: Object.assign({}, cfg.quest || {}, q), requests: D.mh_requests.filter(r => r.family_id === fam.id).sort((a, c) => c.created_at.localeCompare(a.created_at)).slice(0, 20) };
      }
      if (view) return { ok: false, error: 'Preview only: nothing is saved.' };
      const k = kids.find(x => x.id === b.student);
      if (b.act === 'request') {
        if (!['absence', 'makeup', 'details', 'message'].includes(b.kind)) return { ok: false, error: 'Unknown request.' };
        if (b.student && !k) return { ok: false, error: 'Student not found.' };
        const data = {}; Object.entries(b.data || {}).forEach(([x, v]) => { if (v) data[x] = String(v).slice(0, 1000); });
        if (!Object.keys(data).length) return { ok: false, error: 'Fill in the form first.' };
        D.mh_requests.push({ id: uid(), school_id: sid, family_id: fam.id, student_id: k ? k.id : null, kind: b.kind, data, status: 'new', created_at: now.toISOString() }); return { ok: true };
      }
      if (!k) return { ok: false, error: 'Student not found.' };
      const open = opened(days(k.id).length, rankOf(k).i); let g = D.mh_game.find(x => x.student_id === k.id);
      if (!g) { g = { student_id: k.id, school_id: sid, save: {} }; D.mh_game.push(g); }
      if (b.act === 'save') { const sv = Object.assign({}, b.save); sv.done = Math.min(Math.max(0, +sv.done || 0), open.levels); sv.coins = Math.min(Math.max(0, +sv.coins || 0), (+g.save.coins || 0) + 1000); g.save = sv; g.updated_at = now.toISOString(); return { ok: true, save: sv, open }; }
      if (b.act === 'prize') {
        const p = ((cfg.quest || {}).prizes || [])[+b.prize]; if (!p) return { ok: false, error: 'That prize isn\u2019t on offer now.' };
        if ((+g.save.coins || 0) < +p.cost) return { ok: false, error: 'Not enough coins yet. Keep playing!' };
        g.save = Object.assign({}, g.save, { coins: (+g.save.coins || 0) - +p.cost });
        D.mh_requests.push({ id: uid(), school_id: sid, family_id: fam.id, student_id: k.id, kind: 'prize', data: { prize: p.name, cost: String(p.cost) }, status: 'new', created_at: now.toISOString() }); return { ok: true, save: g.save };
      }
      return { ok: false, error: 'Unknown request.' };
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
      async insert(t, row) { await ready(); D[t] = D[t] || []; const r = defaults(t, row); if (t.startsWith('os_') && PK[t] && D[t].some(x => PK[t].every(c => x[c] === r[c]))) throw new Error('duplicate key value'); D[t].push(r); stamp(t, r, null); save(); return r; },
      async insertMany(t, rows) { const out = []; for (const row of rows) out.push(await this.insert(t, row)); return out; },
      async update(t, m, patch) { await ready(); const out = []; (D[t] || []).forEach(x => { if (same(x, m)) { const b = { ...x }; Object.assign(x, patch); stamp(t, x, b); out.push(x); } }); save(); return out; },
      async upsert(t, row, onConflict) {
        await ready(); const cols = (onConflict || (PK[t] || ['id']).join(',')).split(',');
        const ex = (D[t] || []).find(x => cols.every(c => x[c] === row[c]));
        if (ex) { const b = { ...ex }; Object.assign(ex, row); stamp(t, ex, b); save(); return [ex]; }
        return [await this.insert(t, row)];
      },
      async del(t, m) {
        await ready(); const gone = (D[t] || []).filter(x => same(x, m)); D[t] = (D[t] || []).filter(x => !same(x, m));
        if (t === 'os_checkins') gone.forEach(c => { const k = D.os_students.find(x => x.id === c.student_id); if (k) { k.last_seen = D.os_checkins.filter(x => x.student_id === k.id).reduce((a, x) => (!a || x.day > a ? x.day : a), null); osRollup(k.school_id); } });
        save(); return [];
      },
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
        if (n === 'tpl_install') {
          const t = D.tpl_templates.find(x => x.id === a.p_template && x.published); if (!t) throw new Error('That template isn’t available.');
          const i = { id: uid(), school_id: a.p_school, template_id: t.id, template_version: t.version, kind: t.kind, title: t.title, steps: JSON.parse(JSON.stringify(t.steps)),
            tasks: t.tasks.map(x => ({ ...x, done: false })), event_date: null, approved_at: null, approved_by: null, switched_on: false, archived: false, created_at: now, created_by: me, updated_at: now, updated_by: me };
          D.tpl_installs.push(i); save(); return JSON.parse(JSON.stringify(i));
        }
        // invitations and staff-only steps (see 0033), for the demo
        const base = ps => ps.includes('manage') ? 'admin' : ps.includes('admin_hub') ? 'desk' : 'instructor', INV = D.demo_invites = D.demo_invites || [];
        if (n === 'my_invites') return INV.filter(i => i.person_id === me && i.status === 'pending').map(i => { const s = D.schools.find(x => x.id === i.school_id) || {}, r = (D.school_roles || []).find(x => x.id === i.role_id); return { id: i.id, school: s.name, role: i.role, role_name: r ? r.name : null, invited_by: null, created_at: i.created_at }; });
        if (n === 'team_invites') return INV.filter(i => i.status === 'pending').map(i => ({ ...i }));
        if (n === 'hub_cancel_invite') { const i = INV.find(x => x.id === a.p_invite); if (i) i.status = 'cancelled'; save(); return null; }
        if (n === 'hub_answer_invite') { const i = INV.find(x => x.id === a.p_invite && x.person_id === me && x.status === 'pending'); if (!i) throw new Error('That invitation has ended.');
          i.status = a.p_yes ? 'accepted' : 'declined'; if (a.p_yes) D.school_people.push({ school_id: i.school_id, person_id: me, role: i.role, role_id: i.role_id, created_at: now }); save(); return null; }
        if (n === 'grade_up') { const e = D.gr_entries.find(x => x.id === a.p_entry), k = e && D.os_students.find(x => x.id === e.student_id); if (!e || e.result !== 'pass') throw new Error('They haven’t passed yet.'); if (k) k.rank = e.to_belt; e.belt_done = true; save(); return null; }
        if (n === 'party_lead') { D.os_students.push(defaults('os_students', { school_id: a.p_school, name: a.p_name, parent_name: a.p_parent || null, phone: a.p_phone || null, email: a.p_email || null, source: 'Birthday party', status: 'lead' })); save(); return null; }
        if (n === 'hub_add_staff') {
          const email = String(a.p_email || '').trim().toLowerCase(), role = a.p_role_id && (D.school_roles || []).find(r => r.id === a.p_role_id);
          if (role) a.p_role = base(role.perms || []);
          if (!['admin', 'instructor', 'desk'].includes(a.p_role)) throw new Error('Choose admin, instructor or front desk.');
          let p = D.people.find(x => x.email === email);
          if (p && D.school_people.some(x => x.school_id === a.p_school && x.person_id === p.id)) throw new Error('They’re already on the team.');
          if (p) { if (INV.some(i => i.school_id === a.p_school && i.email === email && i.status !== 'accepted')) throw new Error('You’ve already asked them this week. You can ask again 7 days after the last time.');
            INV.push({ id: uid(), school_id: a.p_school, person_id: p.id, name: a.p_name, email, role: a.p_role, role_id: a.p_role_id || null, status: 'pending', created_at: now }); save(); return null; }
          p = defaults('people', { name: a.p_name, email, mobile: a.p_mobile || null, mam_role: null, user_id: null }); D.people.push(p);
          D.school_people.push({ school_id: a.p_school, person_id: p.id, role: a.p_role, role_id: a.p_role_id || null, created_at: now }); save(); return p.id;
        }
        if (n === 'hub_set_access') {
          const x = D.school_people.find(y => y.school_id === a.p_school && y.person_id === a.p_person);
          if (!x) throw new Error('They’re not on this team.');
          if (x.role === 'owner') throw new Error('The owner always has everything.');
          if (a.p_role_id) { const r = (D.school_roles || []).find(r => r.id === a.p_role_id && r.school_id === a.p_school && !r.archived); if (!r) throw new Error('That role isn’t at this school.'); Object.assign(x, { role_id: r.id, perms: null, role: base(r.perms || []) }); }
          else if (a.p_perms) Object.assign(x, { role_id: null, perms: a.p_perms, role: base(a.p_perms) });
          else { if (!['admin', 'instructor', 'desk'].includes(a.p_role)) throw new Error('Pick a role.'); Object.assign(x, { role_id: null, perms: null, role: a.p_role }); }
          save(); return null;
        }
        if (n === 'hub_remove_staff') {
          if (a.p_person === me) throw new Error('You can’t take yourself off.');
          const x = D.school_people.find(y => y.school_id === a.p_school && y.person_id === a.p_person);
          if (x && x.role === 'owner') throw new Error('The owner can’t be taken off.');
          D.school_people = D.school_people.filter(y => y !== x); save(); return null;
        }
        if (n === 'hub_adopt') {
          const fresh = D.hub_items.filter(t => !t.school_id && t.kind === a.p_kind && t.published && !t.archived && !D.hub_items.some(i => i.school_id === a.p_school && i.source_id === t.id));
          fresh.forEach(t => D.hub_items.push({ ...JSON.parse(JSON.stringify(t)), id: uid(), school_id: a.p_school, source_id: t.id, published: true, created_at: now, updated_at: now, updated_by: me }));
          save(); return fresh.length;
        }
        if (n === 'os_numbers_now') { osRollup(a.p_school); save(); return null; }
        if (n === 'link_me') { const as = localStorage.getItem(AS) || 'mam', me = D.people.find(p => p.id === (as === 'owner' ? D.demo_owner : D.demo_mam)) || null;
          if (me && as === 'mam' && me.super === undefined) { me.super = true; save(); } // the demo's MAM owner is a super admin
          return me; }
        throw new Error('unknown rpc ' + n);
      },
      async logo(school, blob) { return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }); }, // the demo keeps the picture in the browser
      async fn(name, body) {
        if (name === 'mb-billing' && body.act === 'checkout' && body.price_ref === 'price_curriculum_builder_sample') {
          // Demo only: no Stripe. Choosing the Curriculum Builder starts a sample subscription straight away.
          await ready(); D.subscriptions = D.subscriptions || []; const now = new Date().toISOString();
          D.subscriptions.push({ id: crypto.randomUUID(), school_id: body.school_id, provider: 'stripe', program_key: 'curriculum_builder', status: 'active', amount_cents: 9900, billing_interval: 'month', current_period_end: new Date(Date.now() + 30 * 864e5).toISOString(), cancel_at_period_end: false, created_at: now, updated_at: now });
          save(); return { ok: true, url: body.return_url + '?demo=1#ihub/' + body.school_id }; }
        if (name === 'mb-billing') return body.act === 'status' ? { ok: true, stripe: false, stripe_hook: false, ghl_hook: false, hook_url: null } : { ok: false, error: 'Stripe is only reached from the live MAM Hub, not the demo.' };
        if (name === 'mb-stripe') {
          // Demo only: no Stripe. Connecting links a made-up test account straight away and comes back as if from Stripe.
          await ready(); D.pay_accounts = D.pay_accounts || []; let a = D.pay_accounts.find(x => x.school_id === body.school); const now = new Date().toISOString();
          if (body.act === 'connect') { if (!a) { a = { school_id: body.school, stripe_account: 'acct_demo' + body.school.slice(0, 6), charges_enabled: true, details_submitted: true, mode: 'test', card_on: false, connected_at: now, checked_at: now, updated_at: now, updated_by: meId() }; D.pay_accounts.push(a); save(); }
            return { ok: true, url: body.back + (body.back.includes('?') ? '&' : '?') + 'stripe=back' }; }
          if (body.act === 'card') { if (!a) return { ok: false, error: 'Link your Stripe account first.' }; a.card_on = body.on === true; a.updated_at = now; save(); }
          if (body.act === 'sync') return { ok: true, paid: 0 };
          return { ok: true, live: false, account: a ? { linked: true, ready: a.charges_enabled, card_on: a.card_on, mode: a.mode } : null };
        }
        if (name === 'mb-signup') return { ok: false, error: 'Sign-up only works on the live MAM Hub, not the demo.' };
        if (name === 'mb-ghl') return { ok: false, connected: false, error: 'GHL is only reached from the live MAM Hub, not the demo.' };
        if (name === 'mb-member') { await ready(); const r = await demoMember(body || {}); save(); return JSON.parse(JSON.stringify(r)); }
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
        if (name === 'mb-push') return { ok: true, sent: 0 }; // the demo sends no notifications
        if (name === 'mb-money-hook') {
          // Demo only: no Stripe. Voiding marks the sample invoice void.
          await ready();
          if (body.act === 'void') { const i = (D.mam_invoices || []).find(x => x.id === body.id); if (i) { i.status = 'void'; i.amount_cents = 0; i.decision = 'void'; save(); } return { ok: true }; }
          return { ok: true, result: 'Demo: sample Stripe data, nothing copied' };
        }
        if (name === 'mb-nurture-hook') {
          // Demo only: made-up members and nothing sent. A test is logged as a test.
          await ready();
          if (body.act === 'preview') return { ok: true, on: false, from: 'ghl', members: 6, per_run: 30,
            due: [{ id: 'demo-jamie', name: 'Jamie Fox (sample)', email: 'jamie@example.com', key: 'sales_lab' }, { id: 'demo-morgan', name: 'Morgan Diaz (sample)', email: 'morgan@example.com', key: 'instructor_academy' }],
            waiting: [{ id: 'demo-alex', name: 'Alex Morgan (sample)', email: 'alex@example.com', why: 'Next email from 2027-02-01' }, { id: 'demo-new', name: 'Quinn Ross (sample)', email: 'quinn@example.com', why: 'Joined recently: first email from 2027-01-04' }] };
          if (body.act === 'test') { const me = (D.people || []).find(p => p.id === meId()) || {};
            D.nurture_sends = D.nurture_sends || []; D.nurture_sends.push({ id: crypto.randomUUID(), contact_id: 'demo-me', name: me.name, email: me.email, email_key: body.key, status: 'test', token: crypto.randomUUID(), sent_at: new Date().toISOString() }); save();
            return { ok: true, to: me.email || 'you' }; }
          return { ok: false, error: 'The demo sends no emails.' };
        }
        if (name === 'mb-curriculum') {
          // Demo only: no Claude. A sample 52 weeks is put together from the answers so the flow can be tried end to end.
          await ready(); D.curriculum_builds = D.curriculum_builds || []; D.hub_items = D.hub_items || []; const now = new Date().toISOString();
          if (body.act === 'build') {
            const prog = String(body.program || '').trim(); if (!prog) return { ok: false, error: 'Choose the program first.' };
            const i = body.inputs || {}, start = Math.min(12, Math.max(1, Number(i.start) || 1)) - 1;
            const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
            const T = ['Respect', 'Focus', 'Confidence', 'Discipline', 'Perseverance', 'Self-control', 'Courage', 'Kindness', 'Teamwork', 'Goal setting', 'Gratitude', 'Leadership'];
            const Q = [['Ready stance and bowing in', 'Front stance', 'Back stance', 'Horse stance', 'Straight punch', 'Front kick', 'High block', 'Low block', 'Middle block', 'Safe falling', 'Roundhouse kick', 'Stance changes'],
              ['Block and counter', 'Punch combinations', 'Kick combinations', 'Moving in stance', 'Knee strikes', 'Elbow strikes', 'Side kick', 'Back kick', 'Pad work power', 'Form section one', 'Form section two', 'Partner timing'],
              ['Awareness and boundaries', 'Wrist release', 'Escape from a grab', 'Stranger safety', 'Distance and footwork', 'Sparring rules and control', 'Light sparring: hands', 'Light sparring: kicks', 'Blocking under pressure', 'Shout and run', 'Ground escape', 'Self-defence scenarios'],
              ['Form refinement', 'Speed and accuracy', 'Power and balance', 'Spinning kicks', 'Combination flow', 'Leading the warm-up', 'Helping a junior', 'Board-break prep', 'Form performance', 'Sparring strategy', 'Personal best day', 'Year in review']];
            const W = ['Skipping and high knees', 'Animal walks', 'Partner tag', 'Line-up drill', 'Mirror game', 'Dynamic stretch circuit'], G = ['Stance relay', 'Block the noodle', 'Sensei says', 'Dodgeball dodge', 'Ninja freeze', 'Team challenge', 'Pad tag'];
            const grad = String(i.grading || '').match(/\d+/) ? Math.max(4, Math.min(26, Number(String(i.grading).match(/\d+/)[0]))) : 13;
            const nw = new Date(), yr = start >= nw.getUTCMonth() ? nw.getUTCFullYear() : nw.getUTCFullYear() + 1, first = new Date(Date.UTC(yr, start, 1)); first.setUTCDate(1 + ((8 - first.getUTCDay()) % 7));
            const weeks = Array.from({ length: 52 }, (_, k) => { const w = k + 1, q = Math.floor(k / 13), day = new Date(first.getTime() + k * 7 * 864e5), m = day.getUTCMonth(), review = w % grad === 0, topic = Q[q][k % 13 % 12];
              return { week: w, title: review ? 'Review: grading prep' : topic, focus: review ? 'Everything since the last grading, at grading standard' : topic + ' for ' + (i.ages ? 'ages ' + i.ages : prog),
                warmup: W[k % W.length], drills: review ? 'Grading run-through; partner checks; one-on-one feedback' : topic + ' on the spot; ' + topic.toLowerCase() + ' moving; partner pads', game: G[k % G.length],
                matchat: 'This month is about ' + T[m].toLowerCase() + '. Where can you show ' + T[m].toLowerCase() + ' at home or at school this week?', month: M[m], theme: T[m], starts: day.toISOString().slice(0, 10) }; });
            const row = { id: crypto.randomUUID(), school_id: body.school_id, program: prog, inputs: { ...i, docs: (body.files || []).map(f => f.name) }, plan: { weeks }, status: 'draft', created_by: meId(), created_at: now, added_at: null };
            D.curriculum_builds.unshift(row); save(); return { ok: true, id: row.id, weeks };
          }
          if (body.act === 'pack') {
            // Demo only: every week opens MAM's hand-written sample week for Northside Karate.
            const it = D.hub_items.find(x => x.id === body.item_id && x.school_id === body.school_id); if (!it) return { ok: false, error: 'That week isn’t there any more.' };
            const pack = JSON.parse(JSON.stringify(D.sample_pack || {})); it.fields = { ...(it.fields || {}), pack, pack_at: now }; save(); return { ok: true, pack };
          }
          if (body.act === 'add') {
            const bd = D.curriculum_builds.find(x => x.id === body.build_id && x.school_id === body.school_id); if (!bd) return { ok: false, error: 'That draft isn’t there any more.' };
            if (bd.status === 'added') return { ok: false, error: 'This one is already in your lesson plans.' };
            if (body.replace === true) D.hub_items = D.hub_items.filter(x => !(x.school_id === bd.school_id && x.kind === 'lesson' && x.section === bd.program && (x.fields || {}).builder === '1'));
            bd.plan.weeks.forEach(w => D.hub_items.push({ id: crypto.randomUUID(), school_id: bd.school_id, source_id: null, kind: 'lesson', section: bd.program, title: ('Week ' + w.week + ': ' + w.title).slice(0, 200), sort: w.week, published: true, archived: false,
              body: w.matchat ? 'Mat chat (' + w.theme + '): ' + w.matchat : '', fields: { week: String(w.week), starts: w.starts, focus: w.focus, warmup: w.warmup, drills: w.drills, game: w.game, builder: '1', build: bd.id }, created_at: now, updated_at: now, updated_by: meId() }));
            bd.status = 'added'; bd.added_at = now; save(); return { ok: true, added: bd.plan.weeks.length };
          }
          return { ok: false, error: 'Unknown request.' };
        }
        if (name === 'mb-ai' && body.act === 'recording_match') return { ok: false, error: 'Zoom recordings only come to the live MAM Hub.' };
        if (name === 'mb-ai' && body.act === 'call_recap') {
          // Demo only: no Claude call. Builds a recap from the note lines ("-" lines become the school's work), to show the layout.
          await ready();
          const c = D.calls.find(x => x.id === body.call_id); if (!c || !c.notes.trim()) return { ok: false, error: 'Add some notes first (the live hub uses the Zoom recording).' };
          const lines = c.notes.split('\n').map(s => s.trim()).filter(Boolean), work = lines.filter(s => /^[-*]/.test(s)).map(s => s.replace(/^[-*]\s*/, '')), talk = lines.filter(s => !/^[-*]/.test(s));
          c.recap = { from: 'notes', headline: [], letter: talk.slice(0, 3).join(' ') || 'We went through your numbers and your open actions.', quote: '', win: { title: '', body: '' },
            points: talk.slice(0, 5).map(t => ({ title: t.split(/[.:]/)[0].slice(0, 60), body: t })), insight: '', numbers: [], unclear: '',
            money_work: work.map(w => ({ title: w, body: '' })), bring_next: [], next_agenda: [], rx: '', follow_ups: [], one_sentence: talk[0] || 'Your 1:1 recap.', next_session: '' };
          c.recap_status = 'draft'; c.recap_at = new Date().toISOString(); save();
          return { ok: true, demo: true, recap: c.recap };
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
