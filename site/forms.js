// The school's own form builder, shared by the Admin Hub (where staff build and preview) and family.js (what families see).
// Two parts, both kept in the school's hub_config:
//   cfg.form: which standard questions the joining form and recommendation links ask (off, ask, must answer), and the
//             school's own extra questions (for the family, or for each student).
//   cfg.rec:  how the recommendation page looks: headline, intro, why it suits them, what's included, the belt journey,
//             who recommended it, how long the offer runs, and the closing words.
// Families only ever see the school's name and colours. Nothing here sends anything.
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => (n == null || n === '' || !Number(n) ? '' : '$' + Number(n).toFixed(2).replace(/\.00$/, ''));
  const fmtD = d => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : '');

  // Standard questions. First name, mobile, each student's name, the terms and the signature are always asked.
  // who: fam (once for the family) or kid (for each student). join: only on the open joining form.
  const FIELDS = [
    { k: 'last_name', l: 'Last name', who: 'fam', d: 'ask' },
    { k: 'email', l: 'Email', who: 'fam', d: 'ask' },
    { k: 'address', l: 'Address', who: 'fam', d: 'ask' },
    { k: 'emergency', l: 'Emergency contact (name and phone)', who: 'fam', d: 'must' },
    { k: 'heard', l: 'How did you hear about us?', who: 'fam', d: 'ask' },
    { k: 'photo', l: 'Photo and video permission', who: 'fam', d: 'ask', noMust: true },
    { k: 'dob', l: 'Date of birth', who: 'kid', d: 'ask' },
    { k: 'program', l: 'Program', who: 'kid', d: 'ask' },
    { k: 'days', l: 'Days that suit', who: 'kid', d: 'ask' },
    { k: 'membership', l: 'Membership (joining form only)', who: 'kid', d: 'ask', join: true },
    { k: 'medical', l: 'Medical conditions, allergies or injuries', who: 'kid', d: 'ask' },
  ];
  const TYPES = { text: 'Short answer', long: 'Long answer', yesno: 'Yes or no', choice: 'Pick one', date: 'Date' };
  const MAXQ = 15;

  // The school's settings, tidied, with defaults for anything not set.
  function form(cfg) {
    const f = (cfg && cfg.form) || {}, fields = {};
    FIELDS.forEach(x => { const v = (f.fields || {})[x.k]; fields[x.k] = ['off', 'ask', 'must'].includes(v) && !(v === 'must' && x.noMust) ? v : x.d; });
    const qs = (Array.isArray(f.qs) ? f.qs : []).slice(0, MAXQ).filter(q => q && q.id && String(q.label || '').trim()).map(q => ({
      id: String(q.id).replace(/[^a-z0-9]/gi, '').slice(0, 12), label: String(q.label).trim().slice(0, 200), help: String(q.help || '').trim().slice(0, 300),
      type: TYPES[q.type] ? q.type : 'text', who: q.who === 'kid' ? 'kid' : 'fam', req: !!q.req,
      options: q.type === 'choice' ? (Array.isArray(q.options) ? q.options : []).map(o => String(o).trim().slice(0, 100)).filter(Boolean).slice(0, 20) : [] })).filter(q => q.id);
    return { fields, qs };
  }
  const REC = {
    headline: 'Our recommendation for {students}', intro: 'Thanks for coming to your trial class. Here’s what we recommend, and why we think it’s right for your family.',
    reasons: ['Confidence', 'Focus and listening', 'Fitness and coordination', 'Respect and discipline', 'Standing up to bullying', 'Making friends', 'Self defence'],
    included: ['Classes every week with qualified instructors', 'Belt gradings as they progress', 'The member app, with their moves and Dojo Quest'],
    journey: true, by: true, offer_days: 7, closing: 'Any questions, reply to our message or give us a call. We can’t wait to see {students} on the mat.',
  };
  function rec(cfg) {
    const r = (cfg && cfg.rec) || {}, txt = (k, n) => (typeof r[k] === 'string' && r[k].trim() ? r[k].trim().slice(0, n) : REC[k]);
    const list = k => (Array.isArray(r[k]) ? r[k].map(x => String(x).trim().slice(0, 120)).filter(Boolean).slice(0, 20) : REC[k]);
    const od = Number(r.offer_days);
    return { headline: txt('headline', 140), intro: txt('intro', 800), closing: txt('closing', 600), reasons: list('reasons'), included: list('included'),
      journey: r.journey !== false, by: r.by !== false, offer_days: r.offer_days === '' || r.offer_days === null ? null : Number.isFinite(od) && od >= 0 ? Math.min(90, Math.round(od)) : REC.offer_days };
  }
  const fill = (s, v) => String(s).replace(/\{parent\}/g, v.parent || 'there').replace(/\{students\}/g, v.students || 'your family').replace(/\{school\}/g, v.school || 'us');
  const andList = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  // The recommendation as the family sees it. o: {rec (from rec()), plan, brand, family, journey: {program: [belts]}}
  function recHtml(o) {
    css();
    const R = o.rec, p = o.plan || {}, kids = p.students || [], v = { parent: (o.family || {}).first_name, students: andList(kids.map(k => String(k.name || '').split(' ')[0]).filter(Boolean)), school: (o.brand || {}).name };
    const tot = kids.reduce((n, k) => n + (Number(k.weekly) || 0), 0);
    const kid = k => { const belts = R.journey && o.journey && k.program ? (o.journey[k.program] || []).slice(0, 6) : [];
      return `<div class="rv-kid"><div class="rv-kh"><b>${esc(k.name)}</b>${k.program ? `<span>${esc(k.program)}</span>` : ''}</div>
        <div class="rv-plan"><div><small>Membership</small><b>${esc(k.membership || 'To be confirmed')}</b></div>${k.per_week ? `<div><small>Classes</small><b>${esc(k.per_week)}</b></div>` : ''}${k.weekly ? `<div><small>Each week</small><b>${money(k.weekly)}</b></div>` : ''}</div>
        ${k.days && k.days.length ? `<p class="rv-days"><small>Best classes for ${esc(String(k.name).split(' ')[0])}</small>${(Array.isArray(k.days) ? k.days : [k.days]).map(d => `<span>${esc(d)}</span>`).join('')}</p>` : ''}
        ${k.reasons && k.reasons.length ? `<div class="rv-why"><small>Why it suits ${esc(String(k.name).split(' ')[0])}</small><ul>${k.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        ${k.saw ? `<blockquote class="rv-saw">${esc(k.saw)}</blockquote>` : ''}
        ${belts.length > 1 ? `<div class="rv-belts"><small>The journey ahead</small><ol>${belts.map(b => `<li><i style="background:${beltCol(b)}"></i>${esc(b)}</li>`).join('')}</ol></div>` : ''}</div>`; };
    const offer = p.promo ? `<div class="rv-offer"><b>${esc(p.promo)}</b>${p.offer_until ? `<span>Offer ends ${esc(fmtD(p.offer_until))}</span>` : ''}</div>` : '';
    return `<div class="rv"><h1>${esc(fill(R.headline, v))}</h1><p class="rv-intro">${esc(fill(R.intro, v))}</p>${kids.map(kid).join('')}
      <table class="rv-sum"><tbody>${tot ? `<tr><td>Total each week</td><td><b>${money(tot)}</b></td></tr>` : ''}${p.startup ? `<tr><td>Start-up cost</td><td>${money(p.startup)}</td></tr>` : ''}${p.start_on ? `<tr><td>First class</td><td>${esc(fmtD(p.start_on))}</td></tr>` : ''}${p.location ? `<tr><td>Where</td><td>${esc(p.location)}${p.location_address ? `<br><span style="font-weight:400;opacity:.75">${esc(p.location_address)}</span>` : ''}</td></tr>` : ''}</tbody></table>
      ${offer}${R.included.length ? `<div class="rv-inc"><small>Included</small><ul>${R.included.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${p.note ? `<p>${esc(p.note)}</p>` : ''}${R.by && p.by_name ? `<p class="rv-by">Recommended by <b>${esc(p.by_name)}</b></p>` : ''}<p class="rv-close">${esc(fill(R.closing, v))}</p></div>`;
  }
  const BELT = { white: '#f3f4f6', yellow: '#facc15', orange: '#fb923c', green: '#22c55e', blue: '#3b82f6', purple: '#8b5cf6', red: '#ef4444', brown: '#92400e', black: '#111827', grey: '#9ca3af', gray: '#9ca3af', camo: '#4d7c0f' };
  const beltCol = b => { const w = String(b).toLowerCase().split(/[^a-z]+/).find(x => BELT[x]); return w ? BELT[w] : '#cbd5e1'; };
  let done = false;
  function css() {
    if (done || typeof document === 'undefined') return; done = true;
    const s = document.createElement('style');
    s.textContent = `.rv{color:#111827;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}.rv h1{font-size:1.45rem;margin:0 0 6px;color:#111827}.rv small{display:block;font-size:.72rem;text-transform:uppercase;letter-spacing:.04em;color:#6b7280;font-weight:600;margin-bottom:4px}
.rv-intro{margin:0 0 14px;color:#374151}.rv-kid{border:1px solid #e5e7eb;border-radius:12px;padding:14px;margin:0 0 12px;background:#fff}.rv-kh{display:flex;justify-content:space-between;gap:8px;align-items:baseline;margin-bottom:10px}.rv-kh b{font-size:1.1rem}.rv-kh span{color:#6b7280;font-size:.9rem}
.rv-plan{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-bottom:10px}.rv-plan>div{background:#f9fafb;border-radius:8px;padding:8px 10px}.rv-plan b{font-size:1rem}
.rv-days{margin:0 0 10px}.rv-days span{display:inline-block;border:1px solid #e5e7eb;border-radius:999px;padding:3px 10px;margin:0 6px 6px 0;font-size:.88rem}
.rv-why ul,.rv-inc ul{margin:0 0 10px;padding-left:20px}.rv-why li,.rv-inc li{margin:2px 0}.rv-saw{margin:0 0 10px;padding:8px 12px;border-left:4px solid var(--brand,#1f2937);background:#f9fafb;border-radius:0 8px 8px 0;font-style:italic}
.rv-belts ol{list-style:none;display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0}.rv-belts li{display:flex;align-items:center;gap:6px;font-size:.85rem;border:1px solid #e5e7eb;border-radius:999px;padding:3px 10px 3px 4px}.rv-belts i{width:22px;height:8px;border-radius:3px;border:1px solid rgba(0,0,0,.2)}
.rv-sum{width:100%;border-collapse:collapse;margin:4px 0 12px}.rv-sum td{padding:6px 4px;border-bottom:1px solid #e5e7eb}.rv-sum td:last-child{text-align:right}
.rv-offer{background:var(--brand,#1f2937);color:var(--on,#fff);border-radius:10px;padding:10px 14px;margin:0 0 12px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}.rv-by{margin:10px 0 4px;color:#374151}.rv-close{color:#374151;margin:4px 0 0}`;
    document.head.appendChild(s);
  }
  window.MHForms = { FIELDS, TYPES, MAXQ, form, rec, REC, recHtml, fill, beltCol };
})();
