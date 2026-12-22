// "Design the look" (previews only): try the 2027 colours live. Two colours make a look: the brand colour and the
// highlight. On white, buttons take the brand colour and lit things the highlight; on dark, the page takes a deep
// version of the brand colour and buttons the highlight (as martialartsmentors.com does: navy with gold buttons).
// The heading font is Poppins (the website's) or Anton (2026). Remembered on this device; ?look=<preset> picks one.
// Runs in <head>, so the page never flashes another colour.
(() => {
  const PRESETS = {
    'website-pop': { name: 'Website colours, white with navy', brand: '#0b1220', hi: '#eac163', dark: false, mix: true, font: 'poppins' },
    'website-light': { name: 'Website colours on white', brand: '#0b1220', hi: '#eac163', dark: false, font: 'poppins' },
    'website-dark': { name: 'Website colours, dark (as the site)', brand: '#0b1220', hi: '#eac163', dark: true, font: 'poppins' },
    emerald: { name: 'Emerald and gold (from the logo)', brand: '#0b6b3a', hi: '#d9a520', dark: false, font: 'anton' },
    charcoal: { name: 'Charcoal and gold', brand: '#16181a', hi: '#c9a227', dark: false, font: 'anton' },
    cobalt: { name: 'Cobalt and amber', brand: '#2747f5', hi: '#f2a93b', dark: false, font: 'anton' },
    lime: { name: '2026: black and neon', brand: '#0a0a0a', hi: '#d4f53c', dark: true, font: 'anton' }
  };
  const KEY = 'mam-look-2027', root = document.documentElement;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t)); // t = how much of b
  const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const on = h => (lum(h) > 0.4 ? '#0b0b0b' : '#ffffff');
  const rgba = (h, a) => `rgba(${rgb(h).join(',')},${a})`;
  function vars({ brand, hi, dark, mix: navy }) {
    if (!dark) {
      const ink = lum(brand) < 0.2 ? brand : mix(brand, '#000000', 0.45);
      const deep = lum(brand) < 0.03 ? brand : mix(brand, '#000000', 0.8);
      // "with navy": the side menu, the headline and the brain map sit on the deep brand colour; buttons are the highlight
      const panels = navy ? { '--lime': hi, '--brand-ink': on(hi), '--navy': deep, '--navy-2': mix(deep, '#ffffff', 0.06), '--navy-line': mix(deep, '#ffffff', 0.14),
        '--navy-soft': mix(deep, hi, 0.16), '--navy-off': mix(deep, hi, 0.32), '--navy-glow': rgba(hi, 0.32), '--on-navy': '#f1f3f5', '--on-navy-2': '#aeb5c0' } : {};
      return { ...panels, ...{ 'color-scheme': 'light', '--bg': '#ffffff', '--panel': '#f7f7f5', '--panel-2': '#eeeeea', '--line': '#e5e5e0', '--line-2': '#d2d2cb', '--card': '#ffffff',
        '--ink': '#111312', '--ink-2': '#3a3d3b', '--ink-3': '#6b6e6b', '--ok': '#1f8a4c', '--ok-soft': '#e2f5e9', '--err': '#c62828', '--warn-soft': '#fff0d9', '--warn-ink': '#8a4b00',
        '--sh': '0 1px 2px rgba(0,0,0,.05),0 6px 18px rgba(0,0,0,.06)', '--lime': brand, '--brand-ink': on(brand), '--accent-ink': ink,
        '--brand-soft': mix(hi, '#ffffff', 0.86), '--gold-soft': mix(hi, '#ffffff', 0.86), '--gold-ink': ink, '--gold': hi,
        '--frame': mix(hi, '#ffffff', 0.55), '--line-off': mix(hi, '#ffffff', 0.62), '--line-on': lum(hi) > 0.45 ? mix(hi, '#000000', 0.12) : hi,
        '--glow': rgba(hi, 0.22), '--core': hi, '--core-ink': mix(hi, '#000000', 0.45) }, ...(navy ? { '--lime': hi, '--brand-ink': on(hi) } : {}) };
    }
    const bg = lum(brand) < 0.03 ? brand : mix(brand, '#000000', 0.8);
    return { 'color-scheme': 'dark', '--bg': bg, '--panel': mix(bg, '#ffffff', 0.05), '--panel-2': mix(bg, '#ffffff', 0.09), '--line': mix(bg, '#ffffff', 0.12), '--line-2': mix(bg, '#ffffff', 0.2),
      '--card': mix(bg, '#ffffff', 0.05), '--ink': '#f1f3f5', '--ink-2': '#c3c8d0', '--ink-3': '#8f96a3', '--ok': '#6fd396', '--ok-soft': '#13291b', '--err': '#ff7f84', '--warn-soft': '#33240f', '--warn-ink': '#ffbf7a',
      '--sh': '0 1px 2px rgba(0,0,0,.4),0 4px 14px rgba(0,0,0,.25)', '--lime': hi, '--brand-ink': on(hi), '--accent-ink': hi,
      '--brand-soft': mix(bg, hi, 0.14), '--gold-soft': mix(bg, hi, 0.14), '--gold-ink': hi, '--gold': hi,
      '--frame': mix(bg, hi, 0.35), '--line-off': mix(bg, hi, 0.3), '--line-on': hi, '--glow': rgba(hi, 0.3), '--core': hi, '--core-ink': hi };
  }
  let cur;
  const panel = document.createElement('div'); panel.className = 'lookpanel'; panel.hidden = true;
  function apply(v) {
    cur = Object.assign({}, v);
    Object.entries(vars(cur)).forEach(([k, val]) => (k === 'color-scheme' ? (root.style.colorScheme = val) : root.style.setProperty(k, val)));
    root.dataset.font = cur.font; root.dataset.mix = cur.mix && !cur.dark ? '1' : '';
    try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) {}
    paint();
  }
  const pick = new URLSearchParams(location.search).get('look');
  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  apply(PRESETS[pick] || saved || PRESETS['website-pop']);
  // ---------- the panel ----------
  const same = (p) => p.brand === cur.brand && p.hi === cur.hi && p.dark === cur.dark && p.font === cur.font && !!p.mix === !!cur.mix;
  function paint() {
    if (!panel.isConnected) return;
    const seg = (k, opts) => `<span class="seg">${opts.map(([v, t]) => `<button type="button" data-lk="${k}" data-v="${v}" class="${String(cur[k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</span>`;
    panel.innerHTML = `<button class="lp-x" data-lk="close" aria-label="Close">×</button><h3>Design the look</h3>
      <h4>Start from</h4><div class="lp-presets">${Object.entries(PRESETS).map(([k, p]) => `<button type="button" class="lp-p${same(p) ? ' on' : ''}" data-lk="preset" data-v="${k}"><span class="sw"><i style="background:${p.dark ? mix(p.brand, '#000000', lum(p.brand) < 0.03 ? 0 : 0.8) : '#ffffff'}"></i><i style="background:${p.brand}"></i><i style="background:${p.hi}"></i></span>${p.name}</button>`).join('')}</div>
      <h4>Or choose your own</h4>
      <div class="lp-row"><label>Brand colour <input type="color" data-lk="brand" value="${cur.brand}"></label><label>Highlight <input type="color" data-lk="hi" value="${cur.hi}"></label></div>
      <div class="lp-row" style="margin-top:8px">${seg('dark', [[false, 'Light'], [true, 'Dark']])}${cur.dark ? '' : seg('mix', [[false, 'All white'], [true, 'Navy panels']])}${seg('font', [['poppins', 'Poppins'], ['anton', 'Anton']])}</div>
      <code>Brand ${cur.brand} · Highlight ${cur.hi} · ${cur.dark ? 'Dark' : cur.mix ? 'Light with navy panels' : 'Light'} · ${cur.font === 'poppins' ? 'Poppins' : 'Anton'} headings</code>`;
  }
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-lk]'); if (!b || b.tagName === 'INPUT') return;
    const k = b.dataset.lk;
    if (k === 'close') { panel.hidden = true; return; }
    if (k === 'preset') apply(PRESETS[b.dataset.v]);
    else if (k === 'dark') apply({ ...cur, dark: b.dataset.v === 'true' });
    else if (k === 'font') apply({ ...cur, font: b.dataset.v });
    else if (k === 'mix') apply({ ...cur, mix: b.dataset.v === 'true' });
  });
  panel.addEventListener('input', e => { const k = e.target.dataset.lk; if (k === 'brand' || k === 'hi') { cur[k] = e.target.value; Object.entries(vars(cur)).forEach(([n, v]) => (n === 'color-scheme' ? (root.style.colorScheme = v) : root.style.setProperty(n, v))); } });
  panel.addEventListener('change', e => { const k = e.target.dataset.lk; if (k === 'brand' || k === 'hi') apply({ ...cur, [k]: e.target.value }); });
  // A "Design the look" button in the demo bar.
  const add = () => {
    if (!panel.isConnected && document.body) document.body.appendChild(panel);
    const bar = document.querySelector('.demo'); if (!bar || bar.querySelector('.look-go')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'look-go'; b.textContent = 'Design the look';
    b.addEventListener('click', () => { panel.hidden = !panel.hidden; paint(); });
    bar.insertBefore(b, bar.firstChild.nextSibling);
  };
  new MutationObserver(add).observe(root, { childList: true, subtree: true });
})();
