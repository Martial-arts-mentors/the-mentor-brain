// The page behind the links in MAM's nurture emails: "I'm interested" and "Stop these emails".
// It sends the link's token to mb-nurture-hook, which tells MAM (or takes the person off the list), and says thanks.
(function () {
  var q = new URLSearchParams(location.search), t = q.get('t') || '', stop = q.get('stop') === '1', cfg = window.MB_CONFIG || {};
  var box = document.getElementById('box');
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var show = function (h, p) { box.innerHTML = '<img src="/img/mam-logo.png" alt="Martial Arts Mentors"><h1>' + esc(h) + '</h1>' + p.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join(''); };
  if (!t) { show('This link isn’t complete', ['Just reply to our email instead and we’ll be in touch.']); return; }
  fetch(cfg.supabaseUrl + '/functions/v1/mb-nurture-hook', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey },
    body: JSON.stringify({ act: 'click', t: t, stop: stop }) })
    .then(function (r) { return r.json(); })
    .then(function (r) {
      if (!r.ok) { show('Something went wrong', [r.error || 'Just reply to our email instead and we’ll be in touch.']); return; }
      if (r.stopped) show('Done', ['We won’t send you these emails again. You’ll still get everything for Business Mastery as usual.']);
      else show('Thanks' + (r.first ? ', ' + r.first : '') + '!', ['We’ve let Mark and Hakan know you’re interested' + (r.program ? ' in ' + r.program : '') + '.', 'One of us will be in touch soon.']);
    })
    .catch(function () { show('Something went wrong', ['Just reply to our email instead and we’ll be in touch.']); });
})();
