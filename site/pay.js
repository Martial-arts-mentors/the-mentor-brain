// Pay by card on a family's booking page, through the school's own Stripe account (Stripe Connect).
// The family pays on Stripe's own checkout page: no card details touch MAM Hub. The amount is worked out by the
// mb-stripe edge function from the booking itself, never taken from this page. Families never see MAM branding.
// In the demo (?demo=1) nothing is sent: paying marks the booking paid in this browser's demo data.
window.MBPay = (function () {
  const q = new URLSearchParams(location.search), DEMO = q.has('demo'), cfg = window.MB_CONFIG || {}, DEMOKEY = DEMO ? Object.keys(localStorage).filter(k => /^mentor-brain-demo-v\d+$/.test(k)).sort((a, b) => b.split('-v')[1] - a.split('-v')[1])[0] || 'mentor-brain-demo-none' : '';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const M = { on: false, msg: '', s: '' };
  const TABLE = { grading: ['gr_entries', 'paid_at'], camp: ['hc_bookings', 'paid_at'], lessons: ['pl_lessons', 'paid_at'], party: ['bp_bookings', 'deposit_paid_at'] };

  function demo(b) {
    let D; try { D = JSON.parse(localStorage.getItem(DEMOKEY) || 'null'); } catch (_) { D = null; }
    if (!D) return { ok: true, on: false };
    const slugOf = st => st.slug || String(st.brand_name || '').toLowerCase().replace(/\(sample\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const st = (D.school_setup || []).find(x => slugOf(x) === b.s || x.school_id === b.s), sid = st && st.school_id;
    const a = (D.pay_accounts || []).find(x => x.school_id === sid), on = !!(a && a.charges_enabled && a.card_on);
    if (b.act === 'can') return { ok: true, on };
    if (!on) return { ok: false, error: 'Card payment isn’t available. Please contact the school.' };
    const [t, col] = TABLE[b.kind] || [], row = t && (D[t] || []).find(x => x.token === b.t && x.school_id === sid);
    if (!row) return { ok: false, error: 'We couldn’t find this booking. Please contact the school.' };
    if (b.act === 'check') return { ok: true, paid: !!row[col] };
    row[col] = row[col] || new Date().toISOString(); localStorage.setItem(DEMOKEY, JSON.stringify(D));
    return { ok: true, url: b.back + (b.back.includes('?') ? '&' : '?') + 'cs=cs_demo' };
  }
  async function call(body) {
    if (DEMO) return demo(body);
    try {
      const res = await fetch(cfg.supabaseUrl + '/functions/v1/mb-stripe', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey }, body: JSON.stringify(body) });
      return await res.json();
    } catch (_) { return { ok: false, error: 'Couldn’t reach the payment page. Check your connection and try again.' }; }
  }
  // This page's address without the ?cs= Stripe adds on the way back.
  function here() { const u = new URL(location.href); u.searchParams.delete('cs'); return u.toString(); }

  // Before the page loads its booking: is card payment on, and are we just back from paying?
  M.init = async function (s, kind, t) {
    M.s = s;
    const can = await call({ act: 'can', s }); M.on = !!(can && can.ok && can.on);
    const cs = q.get('cs');
    if (cs && kind && t) {
      history.replaceState(null, '', here());
      const r = M.on ? await call({ act: 'check', s, kind, t, cs }) : { ok: false };
      M.msg = r.ok && r.paid ? '<p class="ok"><b>Paid. Thank you.</b> Your receipt is on its way from the school.</p>' : '<p class="muted">We couldn’t confirm the payment yet. If you paid, it will show here soon.</p>';
    }
  };
  // The button for a booking: card through Stripe when it's on, else the school's own payment page, else nothing.
  M.btn = function (kind, t, label, link, back) {
    if (M.on && t) return `<div class="row"><button type="button" class="btn pri" data-mbpay="${esc(kind)}" data-t="${esc(t)}"${back ? ` data-back="${esc(new URL(back, location.href).href)}"` : ''}>${esc(label)}</button></div><p class="err small" data-mbpay-err role="alert"></p>`;
    if (link) return `<div class="row"><a class="btn pri" href="${esc(link)}" target="_blank" rel="noopener">${esc(label)}</a></div>`;
    return '';
  };
  M.can = link => M.on || !!link;
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-mbpay]'); if (!b) return;
    e.preventDefault(); const txt = b.textContent, err = b.closest('.row') && b.closest('.row').nextElementSibling;
    b.disabled = true; b.textContent = 'Opening the secure payment page…';
    // From the booking page itself, come back to it; from "you're booked in", come back to the family's own booking page.
    const back = b.dataset.back || here();
    const r = await call({ act: 'pay', s: M.s, kind: b.dataset.mbpay, t: b.dataset.t, back });
    if (r.ok && r.url) { location.href = r.url; return; }
    b.disabled = false; b.textContent = txt; if (err) err.textContent = r.error || 'Couldn’t start the payment. Please try again.';
  });
  return M;
})();
// A half-filled booking stays in this tab until it's sent, so Back, or a slip of the thumb, doesn't lose it. The ticks to
// agree and for photos are never kept: those are given fresh each time.
window.MBKeep = {
  key: () => 'mb-booking:' + location.pathname + ':' + (new URLSearchParams(location.search).get('s') || ''),
  put(o) { try { const c = JSON.parse(JSON.stringify(o)); if (c.form) { delete c.form.agree; delete c.form.photo_ok; } sessionStorage.setItem(this.key(), JSON.stringify(c)); } catch (_) {} },
  get() { try { return JSON.parse(sessionStorage.getItem(this.key()) || 'null'); } catch (_) { return null; } },
  clear() { try { sessionStorage.removeItem(this.key()); } catch (_) {} }
};
