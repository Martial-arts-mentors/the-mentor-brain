// The 2027 white look's colours, for comparing them (preview only): ?look=emerald|gold|cobalt|lime, remembered on this
// device. Emerald is the default. Runs in <head> so the page never flashes another colour.
(() => {
  const LOOKS = ['emerald', 'gold', 'cobalt', 'lime'];
  let pick = new URLSearchParams(location.search).get('look');
  try { if (LOOKS.includes(pick)) localStorage.setItem('mam-look', pick); else pick = localStorage.getItem('mam-look'); } catch (e) {}
  document.documentElement.dataset.look = LOOKS.includes(pick) ? pick : 'emerald';
  // A picker beside "View as" in the demo bar.
  const NAMES = { emerald: 'Emerald', gold: 'Charcoal and gold', cobalt: 'Cobalt', lime: 'Lime (2026)' };
  const add = () => {
    const bar = document.querySelector('.demo'); if (!bar || bar.querySelector('.look-pick')) return;
    const l = document.createElement('label'); l.className = 'look-pick'; l.textContent = 'Colour ';
    const s = document.createElement('select');
    LOOKS.forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = NAMES[k]; s.appendChild(o); });
    s.value = document.documentElement.dataset.look;
    s.addEventListener('change', () => { document.documentElement.dataset.look = s.value; try { localStorage.setItem('mam-look', s.value); } catch (e) {} });
    l.appendChild(s); bar.insertBefore(l, bar.firstChild.nextSibling);
  };
  new MutationObserver(add).observe(document.documentElement, { childList: true, subtree: true });
})();
