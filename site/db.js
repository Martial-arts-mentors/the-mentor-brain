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
    const KEY = 'mentor-brain-demo-v1', AS = 'mentor-brain-demo-as';
    let D = null;
    const save = () => localStorage.setItem(KEY, JSON.stringify(D));
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2) + Date.now());
    const PK = { school_people: ['school_id', 'person_id'], programs: ['key'], settings: ['key'] };
    const same = (x, m) => Object.entries(m).every(([k, v]) => x[k] === v);
    async function ready() {
      if (D) return;
      const s = localStorage.getItem(KEY);
      if (s) { D = JSON.parse(s); return; }
      const base = document.querySelector('script[src$="db.js"]').src.replace(/db\.js.*$/, '');
      D = await (await fetch(base + 'demo/seed.json')).json();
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
      async all(t, o) { await ready(); return applyOpts(D[t] || [], o); },
      async insert(t, row) { await ready(); D[t] = D[t] || []; const r = defaults(t, row); D[t].push(r); save(); return r; },
      async update(t, m, patch) { await ready(); const out = []; (D[t] || []).forEach(x => { if (same(x, m)) { Object.assign(x, patch); out.push(x); } }); save(); return out; },
      async upsert(t, row, onConflict) {
        await ready(); const cols = (onConflict || (PK[t] || ['id']).join(',')).split(',');
        const ex = (D[t] || []).find(x => cols.every(c => x[c] === row[c]));
        if (ex) { Object.assign(ex, row); save(); return [ex]; }
        return [await this.insert(t, row)];
      },
      async del(t, m) { await ready(); D[t] = (D[t] || []).filter(x => !same(x, m)); save(); return []; },
      async rpc(n) {
        await ready();
        if (n === 'link_me') { const as = localStorage.getItem(AS) || 'mam'; return D.people.find(p => p.id === (as === 'owner' ? D.demo_owner : D.demo_mam)) || null; }
        throw new Error('unknown rpc ' + n);
      },
      async fn(name) {
        if (name === 'mb-ghl') return { ok: false, connected: false, error: 'GHL is only checked in the live Mentor Brain, not the demo.' };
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
