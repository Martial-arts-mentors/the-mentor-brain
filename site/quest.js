/* Dojo Quest: the kids' game in a school's Member Hub. A stick-figure fighter works through a world for each of the school's
   real belts. Real life opens the game: every class attended opens new levels, and a new belt opens the next world and its
   boss. Coins buy gi colours and headbands, and the school can offer real prizes for coins (the front desk says yes first).
   The school sets the name, how many levels a class opens, world and rival names, the special moves and which belt opens
   each, the shop and the prizes (Admin Hub, Member app). No chat and no public scores.
   Mounted by member.js: DojoQuest.mount(el, { cfg, kid, save, open, preview, onSave, onPrize, onExit }). */
(function () {
  'use strict';
  const DEF = {
    name: 'Dojo Quest', start: 3, per_class: 3, per_world: 10, coins: 10,
    rivals: ['Kai', 'Rex', 'Zara', 'Milo', 'Tess', 'Bruno', 'Ivy', 'Jett', 'Nova', 'Ash', 'Remy', 'Luna', 'Otto', 'Skye'],
    worlds: [], bosses: [],
    moves: [{ name: 'Spinning kick', belt: 1 }, { name: 'Flying kick', belt: 3 }, { name: 'Thunder combo', belt: 5 }],
    shop: [
      { name: 'Blue gi', cost: 60, colour: '#2f7de1', kind: 'gi' }, { name: 'Red gi', cost: 60, colour: '#d8302a', kind: 'gi' },
      { name: 'Green gi', cost: 90, colour: '#1f9d55', kind: 'gi' }, { name: 'Black gi', cost: 150, colour: '#26272b', kind: 'gi' },
      { name: 'Gold gi', cost: 400, colour: '#d9a400', kind: 'gi' }, { name: 'Red headband', cost: 30, colour: '#d8302a', kind: 'band' },
      { name: 'Lime headband', cost: 30, colour: '#9be22d', kind: 'band' }, { name: 'Purple headband', cost: 80, colour: '#8e5cf7', kind: 'band' }],
    prizes: []
  };
  const BELTC = { white: '#f4f4f4', yellow: '#ffd21f', orange: '#ff8a1f', green: '#2fb35a', blue: '#2f7de1', purple: '#8e5cf7', brown: '#7a4a22', red: '#d8302a', black: '#151515', grey: '#9aa0a6', gray: '#9aa0a6', camo: '#5b6b3a', gold: '#d9a400', pink: '#f472b6' };
  const beltCol = (b) => { const n = String(b || '').toLowerCase(); let c = null; Object.keys(BELTC).forEach((k) => { if (new RegExp('\\b' + k + '\\b').test(n)) c = BELTC[k]; });
    if (c) return c; let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % 360; return 'hsl(' + h + ',60%,50%)'; };
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Rivals fight in different styles, so levels don't feel the same.
  const STYLES = {
    rusher: { t: 'Rusher', tip: 'Comes at you fast. Block, then hit back.', speed: 1.15, aggro: 0.8, block: 0.15, hp: 1 },
    blocker: { t: 'Blocker', tip: 'Guards a lot. Kicks get through a guard better than punches.', speed: 0.9, aggro: 0.45, block: 0.6, hp: 1 },
    jumper: { t: 'Jumper', tip: 'Loves jumping in. Step back and hit them as they land.', speed: 1, aggro: 0.6, block: 0.2, hp: 0.95, jump: 0.5 },
    tank: { t: 'Tank', tip: 'Big and slow, and punches don\u2019t stop it. Use kicks and keep moving.', speed: 0.7, aggro: 0.55, block: 0.1, hp: 1.45, armor: true, size: 1.15 },
    speedy: { t: 'Speedy', tip: 'Very quick but low on health. Land a few clean hits.', speed: 1.45, aggro: 0.7, block: 0.25, hp: 0.7 },
    counter: { t: 'Counter fighter', tip: 'Waits for you to swing, then hits back. Fake them out.', speed: 1, aggro: 0.3, block: 0.45, hp: 1, counter: true }
  };
  const STK = Object.keys(STYLES);
  const ATK = {
    punch: { dur: 16, hits: [[5, 9]], range: 64, dmg: 6, kb: 3 },
    kick: { dur: 24, hits: [[9, 14]], range: 88, dmg: 9, kb: 6, guard: 0.3 },
    spin: { dur: 34, hits: [[10, 24]], range: 98, dmg: 15, kb: 11, both: true },
    fly: { dur: 36, hits: [[8, 28]], range: 74, dmg: 18, kb: 13 },
    combo: { dur: 42, hits: [[7, 10], [17, 20], [28, 32]], range: 76, dmg: 7, kb: 4 }
  };
  const SPECIALS = ['spin', 'fly', 'combo'];
  const W = 800, H = 450, FLOOR = 392;

  function conf(c) {
    const q = Object.assign({}, DEF, c || {});
    ['rivals', 'moves', 'shop'].forEach((k) => { if (!Array.isArray(q[k]) || !q[k].length) q[k] = DEF[k]; });
    ['worlds', 'bosses', 'prizes'].forEach((k) => { if (!Array.isArray(q[k])) q[k] = []; });
    q.per_world = clamp(+q.per_world || 10, 4, 30); q.coins = clamp(+q.coins || 10, 1, 100);
    q.moves = q.moves.slice(0, 3).map((m, i) => ({ name: String(m.name || DEF.moves[i].name), belt: clamp(+m.belt || 0, 0, 30), kind: SPECIALS[i] }));
    return q;
  }

  // ---------- sound (tiny bleeps, no files) ----------
  let AC = null;
  function snd(kind, on) {
    if (!on) return; try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
      const S = { hit: [140, 60, 0.12, 'square'], block: [320, 260, 0.06, 'triangle'], swish: [600, 200, 0.07, 'sawtooth'], coin: [880, 1320, 0.12, 'sine'], win: [523, 1046, 0.35, 'triangle'], lose: [300, 120, 0.4, 'triangle'], break: [90, 40, 0.18, 'square'] }[kind];
      o.type = S[3]; o.frequency.setValueAtTime(S[0], t); o.frequency.exponentialRampToValueAtTime(S[1], t + S[2]);
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + S[2]); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + S[2] + 0.02);
    } catch (e) { /* no sound on this device */ }
  }

  // ---------- drawing a stick fighter ----------
  function lerp(a, b, k) { return a + (b - a) * k; }
  function drawFighter(g, f, T) {
    const s = f.size, x = f.x, y = f.y, d = f.face;
    let lean = 0, hipY = y - 58 * s, sh = y - 106 * s;
    const P = { fl: [x - 15 * s, y], fr: [x + 15 * s, y], hl: [x + d * 14 * s, sh + 28 * s], hr: [x + d * 26 * s, sh + 20 * s] };
    const st = f.st, k = f.t;
    if (st === 'walk') { const w = Math.sin(T * 0.35) * 14 * s; P.fl = [x - w, y]; P.fr = [x + w, y]; }
    if (st === 'jump' || (f.y < FLOOR - 2 && st !== 'special')) { P.fl = [x - 18 * s, y - 14 * s]; P.fr = [x + 20 * s, y - 20 * s]; }
    if (st === 'punch') { on = k >= 3 && k <= 11, r = on ? 1 : 0.3; P.hr = [x + d * lerp(26, 66, r) * s, sh + 14 * s]; lean = d * 6 * s * r; }
    if (st === 'kick') { const on = k >= 7 && k <= 16; if (on) { P.fr = [x + d * 82 * s, y - 70 * s]; lean = -d * 10 * s; } else { P.fr = [x + d * 24 * s, y - 30 * s]; } }
    if (st === 'block') { P.hl = [x + d * 20 * s, sh - 6 * s]; P.hr = [x + d * 24 * s, sh + 10 * s]; lean = -d * 4 * s; }
    if (st === 'hurt') { lean = -d * 14 * s; P.hl = [x - d * 22 * s, sh + 30 * s]; P.hr = [x - d * 10 * s, sh + 34 * s]; }
    if (st === 'special') {
      const kind = f.sp;
      if (kind === 'spin') { const a = k * 0.55, r = 80 * s; P.fr = [x + Math.cos(a) * r, y - 70 * s + Math.sin(a) * 18 * s]; P.fl = [x, y]; }
      if (kind === 'fly') { P.fr = [x + d * 78 * s, y - 64 * s]; P.fl = [x - d * 16 * s, y - 40 * s]; lean = -d * 12 * s; }
      if (kind === 'combo') { const ph = Math.floor(k / 10) % 3; if (ph === 1) P.fr = [x + d * 82 * s, y - 72 * s]; else P.hr = [x + d * 66 * s, sh + 12 * s]; }
    }
    g.save();
    if (st === 'ko') { g.translate(x, y); g.rotate(-d * Math.PI / 2 * Math.min(1, k / 14)); g.translate(-x, -y); }
    const giC = f.gi, skin = f.skin, ink = '#1b1d22';
    // shadow
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(x, FLOOR + 4, 34 * s, 7 * s, 0, 0, 7); g.fill();
    const hip = [x + lean * 0.3, hipY], shp = [x + lean, sh], head = [x + lean * 1.3 + d * 2 * s, sh - 24 * s];
    const limb = (a, b, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; g.quadraticCurveTo(mx + (b === P.fl || b === P.fr ? d * 6 * s : -d * 4 * s), my, b[0], b[1]); g.stroke(); };
    const lw = 9 * s;
    limb(hip, P.fl, lw + 3, ink); limb(hip, P.fr, lw + 3, ink); limb(hip, P.fl, lw, giC); limb(hip, P.fr, lw, giC);
    // body
    g.strokeStyle = ink; g.lineWidth = 22 * s; g.beginPath(); g.moveTo(hip[0], hip[1]); g.lineTo(shp[0], shp[1]); g.stroke();
    g.strokeStyle = giC; g.lineWidth = 19 * s; g.beginPath(); g.moveTo(hip[0], hip[1]); g.lineTo(shp[0], shp[1]); g.stroke();
    // belt
    g.strokeStyle = f.belt; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(hip[0] - 11 * s, hip[1] - 4 * s); g.lineTo(hip[0] + 11 * s, hip[1] - 4 * s); g.stroke();
    g.beginPath(); g.moveTo(hip[0] + d * 4 * s, hip[1] - 4 * s); g.lineTo(hip[0] - d * 6 * s, hip[1] + 10 * s); g.stroke();
    limb(shp, P.hl, lw + 2, ink); limb(shp, P.hr, lw + 2, ink); limb(shp, P.hl, lw - 1, giC); limb(shp, P.hr, lw - 1, giC);
    g.fillStyle = skin; [P.hl, P.hr].forEach((p) => { g.beginPath(); g.arc(p[0], p[1], 5.5 * s, 0, 7); g.fill(); });
    [P.fl, P.fr].forEach((p) => { g.beginPath(); g.ellipse(p[0] + d * 3 * s, p[1], 8 * s, 4.5 * s, 0, 0, 7); g.fill(); });
    // head
    g.fillStyle = skin; g.strokeStyle = ink; g.lineWidth = 3 * s; g.beginPath(); g.arc(head[0], head[1], 15 * s, 0, 7); g.fill(); g.stroke();
    g.fillStyle = f.hair; g.beginPath(); g.arc(head[0] - d * 2 * s, head[1] - 4 * s, 15 * s, Math.PI * 1.05, Math.PI * 1.95); g.fill();
    if (f.band) { g.strokeStyle = f.band; g.lineWidth = 5 * s; g.beginPath(); g.moveTo(head[0] - 15 * s, head[1] - 5 * s); g.lineTo(head[0] + 15 * s, head[1] - 5 * s); g.stroke();
      g.beginPath(); g.moveTo(head[0] - d * 14 * s, head[1] - 5 * s); g.lineTo(head[0] - d * (26 + Math.sin(T * 0.3) * 3) * s, head[1] + 2 * s); g.stroke(); }
    g.fillStyle = ink; const eye = st === 'ko' || st === 'hurt';
    if (eye) { g.lineWidth = 2; g.beginPath(); g.moveTo(head[0] + d * 4 * s, head[1] - 3 * s); g.lineTo(head[0] + d * 9 * s, head[1] + 2 * s); g.stroke(); }
    else { g.beginPath(); g.arc(head[0] + d * 7 * s, head[1] - 1 * s, 2.2 * s, 0, 7); g.fill(); }
    g.restore();
  }

  function mount(el, o) {
    const q = conf(o.cfg), kid = o.kid || {}, belts = (kid.belts && kid.belts.length ? kid.belts : ['White']);
    const S = Object.assign({ done: 0, stars: {}, coins: 0, own: [], wear: { gi: '', band: '' }, best: 0, sfx: true }, JSON.parse(JSON.stringify(o.save || {})));
    S.stars = S.stars || {}; S.own = S.own || []; S.wear = S.wear || { gi: '', band: '' };
    const open = o.open || { worlds: 1, levels: q.start }, rankI = clamp(+kid.rank_i || 0, 0, 30), name1 = String(kid.name || 'You').split(' ')[0];
    const nWorlds = Math.max(belts.length, 1), PW = q.per_world;
    let tab = 'map', raf = 0, game = null, dead = false, saveT = 0;
    const worldName = (w) => q.worlds[w] || (/\bbelt\b/i.test(belts[w] || '') ? belts[w] : (belts[w] || 'Next') + ' belt') + ' world';
    const gearOf = (kind) => { const it = q.shop.find((x) => x.name === S.wear[kind] && S.own.includes(x.name)); return it ? it.colour : null; };
    const me = () => ({ gi: gearOf('gi') || '#f7f7f4', band: gearOf('band'), belt: beltCol(belts[rankI]), skin: '#f1c9a5', hair: '#3b2a20', name: name1 });
    const save = () => { if (o.preview) return; clearTimeout(saveT); saveT = setTimeout(() => { Promise.resolve(o.onSave && o.onSave(JSON.parse(JSON.stringify(S)))).then((r) => { if (r && r.save) { S.done = r.save.done; S.coins = Math.min(S.coins, r.save.coins); } }).catch(() => {}); }, 400); };
    const canPlay = (idx) => { const w = Math.floor(idx / PW); return idx <= S.done && idx < open.levels && w < open.worlds && w < nWorlds; };

    el.innerHTML = '<div class="dq"><div class="dq-top"><button class="dq-x" data-q="exit" aria-label="Back">&larr;</button><b class="dq-n">' + esc(q.name) + '</b>' +
      '<span class="dq-c"><i class="coin"></i><b id="dqCoins">' + S.coins + '</b></span><button class="dq-s" data-q="sfx" aria-label="Sound">' + (S.sfx ? 'Sound on' : 'Sound off') + '</button></div>' +
      '<nav class="dq-tabs">' + [['map', 'Levels'], ['train', 'Training hall'], ['shop', 'Shop'], ['prize', 'Prizes']].filter((t) => t[0] !== 'prize' || q.prizes.length).map((t) => '<button data-tab="' + t[0] + '">' + t[1] + '</button>').join('') + '</nav>' +
      '<div class="dq-body" id="dqBody"></div></div>';
    const body = el.querySelector('#dqBody');
    const coinsUp = () => { const c = el.querySelector('#dqCoins'); if (c) c.textContent = S.coins; };

    function draw() {
      stopGame(); el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      body.innerHTML = ({ map: mapView, train: trainView, shop: shopView, prize: prizeView })[tab]();
      if (tab === 'shop') preview();
      const nx = body.querySelector('.lv.next'); if (nx && tab === 'map') nx.scrollIntoView({ block: 'center', behavior: 'instant' });
    }

    // ---------- the map: a world for each real belt ----------
    function mapView() {
      const left = Math.max(0, Math.min(open.levels, open.worlds * PW) - S.done);
      let h = '<div class="dq-info">' + (o.preview ? '<b>Staff preview.</b> Nothing is saved. ' : '') +
        'Every class opens <b>' + q.per_class + ' new level' + (q.per_class === 1 ? '' : 's') + '</b>. ' +
        (left > 0 ? left + ' level' + (left === 1 ? ' is' : 's are') + ' ready to play.' : S.done >= open.worlds * PW && open.worlds < nWorlds ? 'Earn your next belt to open the next world.' : 'Come to class to open more.') + '</div>';
      for (let w = 0; w < nWorlds; w++) {
        const bc = beltCol(belts[w]), wl = w >= open.worlds;
        h += '<section class="world' + (wl ? ' locked' : '') + '" style="--wc:' + bc + '"><div class="wh"><span class="wb"></span><div><b>' + esc(worldName(w)) + '</b><small>' +
          (wl ? 'Earn your ' + esc(belts[w]) + (/belt/i.test(belts[w]) ? '' : ' belt') + ' to open this world' : 'Boss: ' + esc(bossName(w))) + '</small></div></div><div class="lvs">';
        for (let i = 0; i < PW; i++) {
          const idx = w * PW + i, st = S.stars[idx] || 0, boss = i === PW - 1, play = canPlay(idx), next = play && idx === S.done;
          const why = wl ? 'Earn the belt to open' : idx >= open.levels ? 'Come to class to open this level' : 'Beat the level before first';
          h += '<button class="lv' + (boss ? ' boss' : '') + (st ? ' won' : '') + (next ? ' next' : '') + (play ? '' : ' shut') + '" data-lv="' + idx + '"' + (play ? '' : ' data-why="' + esc(why) + '"') + '>' +
            '<span class="lvn">' + (boss ? 'Boss' : i + 1) + '</span><span class="stars">' + [1, 2, 3].map((n) => '<i class="' + (n <= st ? 'on' : '') + '"></i>').join('') + '</span>' + (play ? '' : '<span class="lk"></span>') + '</button>';
        }
        h += '</div></section>';
      }
      return h;
    }
    const rivalName = (idx) => q.rivals[(idx * 5 + 3) % q.rivals.length];
    function bossName(w) { return q.bosses[w] || 'Master ' + q.rivals[(w * 7 + 1) % q.rivals.length]; }
    function levelOf(idx) {
      const w = Math.floor(idx / PW), i = idx % PW, boss = i === PW - 1;
      const d = clamp(idx / (PW * 6), 0, 1);
      const kind = boss ? 'boss' : (i % 5 === 3 ? 'boards' : (i % 5 === 1 && i > 2 ? 'tag' : (i % 7 === 5 ? 'speed' : 'fight')));
      return { idx, w, i, boss, d, kind, style: boss ? STK[(w + 2) % STK.length] : STK[(idx * 7 + w) % STK.length], rival: boss ? bossName(w) : rivalName(idx), belt: beltCol(belts[w]) };
    }

    // ---------- training hall: endless fights for coins ----------
    function trainView() {
      return '<div class="dq-card"><h3>Training hall</h3><p>Fight one rival after another. Each win is worth ' + Math.ceil(q.coins / 2) + ' coins and the rivals get tougher. How long can you last?</p>' +
        '<p class="dq-best">Your best: <b>' + (S.best || 0) + ' win' + (S.best === 1 ? '' : 's') + ' in a row</b></p><button class="dq-btn" data-q="train">Start training</button></div>' +
        '<div class="dq-card"><h3>How to fight</h3><ul class="dq-how"><li><b>Move</b> with the arrows (or A and D). <b>Jump</b> with the up arrow (or W).</li><li><b>Punch</b> J, <b>kick</b> K, <b>block</b> L (hold it).</li>' +
        '<li>Land hits to fill your <b>power bar</b>, then press <b>Space</b> for your special move.</li><li>On a phone, use the buttons under the fight.</li></ul>' +
        '<h3>Your special moves</h3><ul class="dq-how">' + q.moves.map((m) => '<li>' + (m.belt <= rankI ? '<b>' + esc(m.name) + '</b>: ready' : esc(m.name) + ': opens at ' + esc(belts[m.belt] || 'a higher belt') + (/belt/i.test(belts[m.belt] || '') || !belts[m.belt] ? '' : ' belt')) + '</li>').join('') + '</ul></div>';
    }

    // ---------- the shop ----------
    function shopView() {
      return '<div class="dq-card dq-me"><canvas id="dqMe" width="220" height="220"></canvas><div><h3>' + esc(name1) + '</h3><p>' + esc(belts[rankI]) + (/belt/i.test(belts[rankI]) ? '' : ' belt') + '</p><p class="dq-sub">Spend coins on a new look. Your real belt always shows on your fighter.</p></div></div>' +
        '<div class="shop">' + q.shop.map((it, i) => { const own = S.own.includes(it.name), on = S.wear[it.kind === 'band' ? 'band' : 'gi'] === it.name;
          return '<div class="item' + (on ? ' on' : '') + '"><span class="sw ' + (it.kind === 'band' ? 'band' : 'gi') + '" style="--c:' + esc(it.colour) + '"></span><b>' + esc(it.name) + '</b>' +
            (own ? '<button class="dq-btn sm' + (on ? ' alt' : '') + '" data-wear="' + i + '">' + (on ? 'Take off' : 'Wear') + '</button>' : '<button class="dq-btn sm" data-buy="' + i + '"' + (S.coins < it.cost ? ' disabled' : '') + '><i class="coin"></i>' + it.cost + '</button>') + '</div>'; }).join('') + '</div>';
    }
    function preview() {
      const c = body.querySelector('#dqMe'); if (!c) return; const g = c.getContext('2d'), m = me();
      g.clearRect(0, 0, 220, 220); g.save(); g.translate(0, 208 - FLOOR * 0.55); g.scale(0.55, 0.55);
      drawFighter(g, { x: 200, y: FLOOR, face: 1, size: 1.3, st: 'idle', t: 0, gi: m.gi, band: m.band, belt: m.belt, skin: m.skin, hair: m.hair }, 0); g.restore();
    }

    // ---------- prizes from the school ----------
    function prizeView() {
      return '<div class="dq-info">Real prizes from your school. Pick one and show the front desk next class. A grown-up says yes first.</div>' +
        q.prizes.map((p, i) => '<div class="dq-card prize"><div><b>' + esc(p.name) + '</b><p class="dq-sub"><i class="coin"></i>' + (+p.cost || 0) + ' coins</p></div>' +
          '<button class="dq-btn" data-prize="' + i + '"' + (S.coins < (+p.cost || 0) || o.preview ? ' disabled' : '') + '>Get it</button></div>').join('');
    }

    // ---------- fighting ----------
    function fighter(x, face, look, extra) {
      return Object.assign({ x, y: FLOOR, vx: 0, vy: 0, face, hp: 100, max: 100, st: 'idle', t: 0, hit: {}, meter: 0, size: 1, speed: 1, gi: '#f7f7f4', band: null, belt: '#f4f4f4', skin: '#f1c9a5', hair: '#3b2a20' }, look, extra || {});
    }
    function rival(L, n) {
      const sty = STYLES[L.style], hp = Math.round(100 * sty.hp * (L.boss ? 1.8 : 1) * (0.85 + L.d * 0.5));
      const skins = ['#f1c9a5', '#d9a47a', '#a8724b', '#7a4e32', '#f5d6bc'], hairs = ['#3b2a20', '#151515', '#7a4a22', '#c9a227', '#5a3825'];
      const gis = L.boss ? ['#26272b'] : ['#f7f7f4', '#f7f7f4', '#2f3a8f', '#7a1f2b', '#f7f7f4'];
      return fighter(W - 200, -1, { gi: gis[(L.idx + n) % gis.length], belt: L.belt, skin: skins[(L.idx * 3 + n) % 5], hair: hairs[(L.idx + n * 2) % 5], band: L.boss ? '#d8302a' : null, name: n ? q.rivals[(L.idx + 4) % q.rivals.length] : L.rival },
        { hp, max: hp, size: (sty.size || 1) * (L.boss ? 1.25 : 1), speed: sty.speed * (0.8 + L.d * 0.35), sty, ai: { cool: 30, react: Math.round(lerp(26, 8, L.d)), plan: 'idle' } });
    }

    function startFight(L, endless) {
      tab = 'fight'; el.querySelectorAll('[data-tab]').forEach((b) => b.classList.remove('on'));
      const tip = L.kind === 'boards' ? 'Board break! Strike when the marker is in the gold.' : L.kind === 'tag' ? 'Tag team: beat two rivals in a row.' : L.kind === 'speed' ? 'Speed round: 25 seconds. Go!' : STYLES[L.style].t + ': ' + STYLES[L.style].tip;
      body.innerHTML = '<div class="fight"><div class="fhead"><b>' + (endless ? 'Training hall: win ' + (endless.n + 1) : esc(worldName(L.w)) + ' \u00b7 ' + (L.boss ? 'Boss' : 'Level ' + (L.i + 1))) + '</b><span>' + esc(tip) + '</span></div>' +
        '<div class="cv"><canvas id="dqCv" width="' + W + '" height="' + H + '"></canvas><div class="ov" id="dqOv" hidden></div></div>' +
        '<div class="pad"><div class="pl"><button data-k="left" aria-label="Left">&#9664;</button><button data-k="up" aria-label="Jump">&#9650;</button><button data-k="right" aria-label="Right">&#9654;</button></div>' +
        '<div class="pr"><button data-k="block">Block</button><button data-k="kick">Kick</button><button data-k="punch">Punch</button><button data-k="sp" class="sp" id="dqSp">Power</button></div></div></div>';
      const cv = body.querySelector('#dqCv'), g = cv.getContext('2d');
      const K = {}, specials = q.moves.filter((m) => m.belt <= rankI);
      const best = specials[specials.length - 1];
      const spBtn = body.querySelector('#dqSp'); spBtn.textContent = best ? best.name : 'Power'; if (!best) spBtn.disabled = true;
      const P = fighter(200, 1, me(), {});
      const G = { L, endless, P, R: L.kind === 'boards' ? null : rival(L, 0), round: 0, T: 0, time: (L.kind === 'speed' ? 25 : 60) * 60, fx: [], txt: [], shake: 0, over: false, hitsTaken: 0,
        boards: L.kind === 'boards' ? { n: 0, ok: 0, pos: 0, dir: 1, speed: 1.3 + L.d * 1.4, zone: 0.22 - L.d * 0.08, anim: 0, res: [] } : null };
      game = G;
      const keyMap = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', j: 'punch', J: 'punch', z: 'punch', k: 'kick', K: 'kick', x: 'kick', l: 'block', L: 'block', ArrowDown: 'block', s: 'block', S: 'block', ' ': 'sp', u: 'sp', U: 'sp' };
      const kd = (e) => { const k = keyMap[e.key]; if (!k) return; e.preventDefault(); if (!K[k]) K[k + '!'] = true; K[k] = true; };
      const ku = (e) => { const k = keyMap[e.key]; if (k) K[k] = false; };
      window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
      body.querySelectorAll('[data-k]').forEach((b) => {
        const k = b.dataset.k, on = (e) => { e.preventDefault(); if (!K[k]) K[k + '!'] = true; K[k] = true; b.classList.add('dn'); }, off = (e) => { e.preventDefault(); K[k] = false; b.classList.remove('dn'); };
        b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
      });
      cv.addEventListener('pointerdown', () => { if (G.boards) K['punch!'] = true; });
      G.cleanup = () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };

      const press = (k) => { const v = K[k + '!']; K[k + '!'] = false; return v; };
      const busy = (f) => ['punch', 'kick', 'special', 'hurt', 'ko'].includes(f.st);
      const setSt = (f, st) => { f.st = st; f.t = 0; f.hit = {}; };
      function act(f, a) {
        if (busy(f)) return;
        if (a === 'special') { if (f.meter < 100) return; f.meter = 0; setSt(f, 'special'); f.sp = f.spKind; if (f.sp === 'fly') { f.vx = f.face * 8.5; f.vy = -7; } snd('swish', S.sfx); return; }
        setSt(f, a); snd('swish', S.sfx);
      }
      function spark(x, y, c, n) { for (let i = 0; i < n; i++) G.fx.push({ x, y, vx: rnd(-5, 5), vy: rnd(-6, 1), life: rnd(14, 26), c }); }
      function hits(a, b) {
        if (!b || b.st === 'ko') return;
        const kind = a.st === 'special' ? a.sp : a.st, A = ATK[kind]; if (!A) return;
        A.hits.forEach((w, hi) => {
          if (a.t < w[0] || a.t > w[1] || a.hit[hi]) return;
          const dx = b.x - a.x, reach = A.range * a.size + 14 * b.size;
          if (Math.abs(dx) > reach || (!A.both && Math.sign(dx) !== a.face && Math.abs(dx) > 10) || Math.abs(a.y - b.y) > 90) return;
          a.hit[hi] = true;
          const mult = a === G.P ? 1 : lerp(0.55, 1.15, G.L.d) * (G.L.boss ? 1.15 : 1);
          const guarded = b.st === 'block' && Math.sign(a.x - b.x) === b.face;
          let dmg = Math.round(A.dmg * mult * (guarded ? (A.guard || 0.12) : 1));
          b.hp = Math.max(0, b.hp - dmg); b.vx = Math.sign(dx || a.face) * A.kb * (guarded ? 0.6 : 1);
          if (b === G.P && dmg) G.hitsTaken++;
          a.meter = Math.min(100, a.meter + (guarded ? 5 : 16)); b.meter = Math.min(100, b.meter + 6);
          G.txt.push({ x: b.x, y: b.y - 150 * b.size, t: 40, s: guarded ? 'Blocked' : String(dmg), c: guarded ? '#7fb8ff' : (a === G.P ? '#ffd21f' : '#ff6b5b') });
          spark(b.x - Math.sign(dx) * 10, b.y - 90 * b.size, guarded ? '#9cc9ff' : '#ffd21f', guarded ? 5 : 12);
          snd(guarded ? 'block' : 'hit', S.sfx);
          if (!guarded) { G.shake = kind === 'punch' ? 3 : 7; if (b.hp <= 0) setSt(b, 'ko'); else if (!(b.sty && b.sty.armor && kind === 'punch')) setSt(b, 'hurt'); }
          else if (b.sty && b.sty.counter && Math.random() < 0.6) { b.ai.plan = 'counter'; b.ai.cool = 4; }
        });
      }
      function physics(f, other) {
        if (other && f.st !== 'ko' && !busy(f)) f.face = other.x > f.x ? 1 : -1;
        f.t++; f.x += f.vx; f.y += f.vy;
        if (f.y < FLOOR) f.vy += 0.6; else { f.y = FLOOR; f.vy = 0; if (f.st === 'jump') setSt(f, 'idle'); }
        f.vx *= f.y < FLOOR ? 0.98 : 0.8; f.x = clamp(f.x, 40, W - 40);
        if (other && f.st !== 'ko' && other.st !== 'ko' && Math.abs(f.x - other.x) < 38 * f.size && Math.abs(f.y - other.y) < 60) f.x -= Math.sign(other.x - f.x || 1) * 1.6;
        const end = f.st === 'special' ? ATK[f.sp].dur : ATK[f.st] ? ATK[f.st].dur : f.st === 'hurt' ? 14 : 0;
        if (end && f.t >= end) setSt(f, f.y < FLOOR ? 'jump' : 'idle');
      }
      function player() {
        const p = G.P; if (p.st === 'ko') return;
        if (press('sp') && best) { p.spKind = best.kind; act(p, 'special'); }
        if (press('punch')) act(p, 'punch'); else if (press('kick')) act(p, 'kick');
        if (busy(p)) return;
        if (K.block && p.y >= FLOOR) { if (p.st !== 'block') setSt(p, 'block'); return; } else if (p.st === 'block') setSt(p, 'idle');
        const sp = 4.2;
        if (K.left) { p.x -= sp; if (p.st === 'idle') setSt(p, 'walk'); } else if (K.right) { p.x += sp; if (p.st === 'idle') setSt(p, 'walk'); } else if (p.st === 'walk') setSt(p, 'idle');
        if (press('up') && p.y >= FLOOR) { p.vy = -12.5; p.vx = (K.left ? -3 : K.right ? 3 : 0); setSt(p, 'jump'); }
      }
      function ai(r) {
        const p = G.P, a = r.ai, sty = r.sty; if (r.st === 'ko' || p.st === 'ko') { if (r.st === 'block' || r.st === 'walk') setSt(r, 'idle'); return; }
        const dist = Math.abs(p.x - r.x), threat = busy(p) && ['punch', 'kick', 'special'].includes(p.st) && dist < 120;
        if (threat && r.st !== 'block' && !busy(r) && Math.random() < sty.block * (0.4 + G.L.d * 0.6) * 0.25) { setSt(r, 'block'); a.cool = 18 + Math.random() * 12; return; }
        if (r.st === 'block') { if (--a.cool <= 0) setSt(r, 'idle'); return; }
        if (busy(r)) return;
        if (--a.cool > 0) { if (a.plan === 'walk' || a.plan === 'back') { r.x += (a.plan === 'walk' ? 1 : -1) * Math.sign(p.x - r.x) * 3.2 * r.speed; if (r.st === 'idle') setSt(r, 'walk'); } return; }
        if (r.st === 'walk') setSt(r, 'idle');
        a.cool = a.react + Math.random() * a.react;
        if (a.plan === 'counter') { a.plan = 'idle'; act(r, dist < 75 ? 'punch' : 'kick'); return; }
        if (r.meter >= 100 && dist < 110 && Math.random() < 0.5) { r.spKind = SPECIALS[(G.L.w + G.L.i) % 3]; if (G.L.boss || G.L.d > 0.35) { act(r, 'special'); return; } }
        if (dist > 95) {
          if (sty.jump && Math.random() < sty.jump && r.y >= FLOOR) { r.vy = -12; r.vx = Math.sign(p.x - r.x) * 4.5 * r.speed; setSt(r, 'jump'); a.cool = 10; }
          else { a.plan = Math.random() < sty.aggro + 0.3 ? 'walk' : 'idle'; a.cool = 16 + Math.random() * 20; }
          return;
        }
        const roll = Math.random();
        if (roll < sty.aggro) act(r, dist < 70 ? (Math.random() < 0.6 ? 'punch' : 'kick') : 'kick');
        else if (roll < sty.aggro + 0.2) { a.plan = 'back'; a.cool = 14; }
        else { setSt(r, 'block'); a.cool = 20; }
      }
      function endFight(win) {
        if (G.over) return; G.over = true; G.cleanup();
        const p = G.P, frac = p.hp / p.max, stars = !win ? 0 : G.boards ? clamp(G.boards.ok - 2, 1, 3) : frac > 0.75 ? 3 : frac > 0.4 ? 2 : 1;
        let coins = 0, msg = '';
        if (endless) {
          if (win) { coins = Math.ceil(q.coins / 2); endless.n++; if (endless.n > (S.best || 0)) S.best = endless.n; }
        } else if (win) {
          const first = L.idx === S.done, before = S.stars[L.idx] || 0;
          coins = first ? q.coins + 5 * stars : Math.ceil(q.coins / 2) + (stars > before ? 5 * (stars - before) : 0);
          if (stars > before) S.stars[L.idx] = stars;
          if (first) S.done = L.idx + 1;
          if (L.boss && first) msg = 'You beat ' + esc(L.rival) + '! ' + (open.worlds > L.w + 1 ? 'The next world is open.' : 'Earn your next belt to open the next world.');
          else if (first && L.idx + 1 >= open.levels) msg = 'That\u2019s every level that\u2019s open. Come to class to open ' + q.per_class + ' more!';
        }
        S.coins += coins; coinsUp(); if (coins) snd('coin', S.sfx); snd(win ? 'win' : 'lose', S.sfx); save();
        const nextIdx = L.idx + 1, canNext = !endless && win && canPlay(nextIdx);
        const ov = body.querySelector('#dqOv'); if (!ov) return; ov.hidden = false;
        ov.innerHTML = '<div class="res"><h2>' + (win ? (endless ? 'Win ' + endless.n + '!' : 'You win!') : endless ? 'Good training!' : 'So close!') + '</h2>' +
          (win && !endless ? '<div class="bigstars">' + [1, 2, 3].map((n) => '<i class="' + (n <= stars ? 'on' : '') + '"></i>').join('') + '</div>' : '') +
          (endless && !win ? '<p>You won ' + endless.n + ' in a row.' + (endless.n && endless.n >= S.best ? ' A new best!' : '') + '</p>' : '') +
          (coins ? '<p class="got"><i class="coin"></i>+' + coins + ' coins</p>' : '') + (msg ? '<p>' + msg + '</p>' : '') +
          (!win && !endless ? '<p>' + esc((STYLES[L.style] || {}).tip || 'Keep trying. Block, then hit back!') + '</p>' : '') +
          '<div class="rb">' + (endless ? (win ? '<button class="dq-btn" data-q="tnext">Next rival</button>' : '<button class="dq-btn" data-q="train">Try again</button>') :
            (canNext ? '<button class="dq-btn" data-lv="' + nextIdx + '">Next level</button>' : '') + '<button class="dq-btn ' + (canNext ? 'alt' : '') + '" data-lv="' + L.idx + '">' + (win ? 'Play again' : 'Try again') + '</button>') +
          '<button class="dq-btn alt" data-tab="' + (endless ? 'train' : 'map') + '">' + (endless ? 'Done' : 'All levels') + '</button></div></div>';
      }
      function boardsStep() {
        const B = G.boards;
        if (B.anim > 0) { B.anim--; if (!B.anim) { B.n++; if (B.n >= 5) endFight(B.ok >= 3); } return; }
        B.pos += B.dir * B.speed / 60; if (B.pos > 1) { B.pos = 1; B.dir = -1; } if (B.pos < 0) { B.pos = 0; B.dir = 1; }
        if (press('punch') || press('kick') || press('sp')) {
          const ok = Math.abs(B.pos - 0.5) < B.zone / 2; B.res.push(ok); if (ok) { B.ok++; snd('break', S.sfx); spark(W / 2 + 60, 270, '#c08a4a', 18); G.shake = 6; } else snd('block', S.sfx);
          setSt(G.P, ok ? 'punch' : 'hurt'); B.anim = 40; B.speed += 0.25; B.zone = Math.max(0.08, B.zone - 0.02);
        }
      }
      function step() {
        if (dead || game !== G) return;
        G.T++;
        if (!G.over) {
          if (G.boards) { boardsStep(); G.P.t++; if (G.P.st !== 'idle' && G.P.t > 16) setSt(G.P, 'idle'); }
          else {
            player(); ai(G.R); physics(G.P, G.R); physics(G.R, G.P); hits(G.P, G.R); hits(G.R, G.P);
            if (--G.time <= 0) endFight(G.P.hp / G.P.max > G.R.hp / G.R.max);
            if (G.P.st === 'ko' && G.P.t > 40) endFight(false);
            if (G.R.st === 'ko' && G.R.t > 40) {
              if (L.kind === 'tag' && G.round === 0) { G.round = 1; G.R = rival(L, 1); G.R.x = W - 60; G.txt.push({ x: W / 2, y: 140, t: 70, s: 'Here comes ' + G.R.name + '!', c: '#fff' }); }
              else endFight(true);
            }
          }
        } else if (!G.boards) { physics(G.P, G.R); physics(G.R, G.P); }
        render(); raf = requestAnimationFrame(step);
      }
      function render() {
        const wc = beltCol(belts[L.w]);
        g.save(); if (G.shake > 0) { g.translate(rnd(-G.shake, G.shake), rnd(-G.shake, G.shake)); G.shake *= 0.85; if (G.shake < 0.5) G.shake = 0; }
        // the dojo
        const sky = g.createLinearGradient(0, 0, 0, FLOOR); sky.addColorStop(0, L.boss ? '#2a1418' : '#f6efe2'); sky.addColorStop(1, L.boss ? '#4a2026' : '#e9dcc4'); g.fillStyle = sky; g.fillRect(-20, -20, W + 40, FLOOR + 20);
        g.fillStyle = L.boss ? 'rgba(255,255,255,.05)' : 'rgba(120,90,50,.10)'; for (let i = 0; i < 8; i++) g.fillRect(i * 110 + 20, 40, 70, 150);
        g.fillStyle = wc; g.fillRect(-20, 214, W + 40, 10); g.globalAlpha = 0.9; g.fillStyle = L.boss ? '#d8302a' : '#7a4a22'; g.fillRect(W / 2 - 120, 18, 240, 34); g.globalAlpha = 1;
        g.fillStyle = '#fff'; g.font = '700 16px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(worldName(L.w).toUpperCase().slice(0, 26), W / 2, 41);
        const fl = g.createLinearGradient(0, FLOOR - 20, 0, H); fl.addColorStop(0, '#c99a62'); fl.addColorStop(1, '#a87a46'); g.fillStyle = fl; g.fillRect(-20, FLOOR - 16, W + 40, H - FLOOR + 40);
        g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 2; for (let i = -4; i < 12; i++) { g.beginPath(); g.moveTo(i * 90, FLOOR - 16); g.lineTo(i * 90 - 60, H + 20); g.stroke(); }
        if (G.boards) renderBoards(); else drawFighter(g, G.R, G.T);
        drawFighter(g, G.P, G.T);
        G.fx = G.fx.filter((p) => { p.x += p.vx; p.y += p.vy; p.vy += 0.3; p.life--; g.globalAlpha = Math.max(0, p.life / 26); g.fillStyle = p.c; g.fillRect(p.x, p.y, 5, 5); g.globalAlpha = 1; return p.life > 0; });
        G.txt = G.txt.filter((t) => { t.t--; t.y -= 0.8; g.globalAlpha = Math.min(1, t.t / 20); g.fillStyle = t.c; g.font = '800 22px system-ui, sans-serif'; g.textAlign = 'center'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 4; g.strokeText(t.s, t.x, t.y); g.fillText(t.s, t.x, t.y); g.globalAlpha = 1; return t.t > 0; });
        g.restore();
        // health, power and time
        bar(16, 16, G.P, 1); if (!G.boards) bar(W - 16, 16, G.R, -1);
        if (!G.boards) { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(W / 2 - 34, 64, 68, 30); g.fillStyle = G.time < 600 ? '#ffd21f' : '#fff'; g.font = '800 20px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(Math.ceil(G.time / 60), W / 2, 86); }
      }
      function bar(x, y, f, dir) {
        const w = 300, x0 = dir > 0 ? x : x - w;
        g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x0 - 3, y - 3, w + 6, 44); g.fillStyle = '#3a3d44'; g.fillRect(x0, y + 18, w, 12);
        const hpw = w * f.hp / f.max; g.fillStyle = f.hp / f.max > 0.35 ? '#36c26a' : '#ff5b4a'; g.fillRect(dir > 0 ? x0 : x0 + w - hpw, y + 18, hpw, 12);
        g.fillStyle = '#20232a'; g.fillRect(x0, y + 32, w, 5); const mw = w * f.meter / 100; g.fillStyle = f.meter >= 100 ? '#ffd21f' : '#8e9bff'; g.fillRect(dir > 0 ? x0 : x0 + w - mw, y + 32, mw, 5);
        g.fillStyle = '#fff'; g.font = '800 15px system-ui, sans-serif'; g.textAlign = dir > 0 ? 'left' : 'right'; g.fillText(f.name + (f === G.P ? '' : f.sty ? '  \u00b7  ' + f.sty.t : ''), dir > 0 ? x0 + 2 : x0 + w - 2, y + 13);
        if (f === G.P) spBtn.classList.toggle('ready', f.meter >= 100 && !!best);
      }
      function renderBoards() {
        const B = G.boards, bx = W / 2 + 60;
        g.fillStyle = '#6b4a2a'; g.fillRect(bx - 50, FLOOR - 70, 16, 70); g.fillRect(bx + 34, FLOOR - 70, 16, 70);
        const broken = B.anim > 0 && B.res[B.res.length - 1];
        for (let i = 0; i < 5 - B.n; i++) { const y = FLOOR - 80 - i * 14; if (i === 0 && broken) { const a = (40 - B.anim) * 0.05; g.save(); g.translate(bx - 22, y); g.rotate(-a); g.fillStyle = '#e0b27a'; g.fillRect(-26, 0, 48, 11); g.restore(); g.save(); g.translate(bx + 22, y); g.rotate(a); g.fillStyle = '#e0b27a'; g.fillRect(-22, 0, 48, 11); g.restore(); continue; }
          g.fillStyle = '#e0b27a'; g.fillRect(bx - 50, y, 100, 11); g.strokeStyle = '#a7773f'; g.lineWidth = 1; g.strokeRect(bx - 50, y, 100, 11); }
        const mx = 150, mw = W - 300, my = 120;
        g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(mx - 6, my - 6, mw + 12, 34); g.fillStyle = '#4a4d55'; g.fillRect(mx, my, mw, 22);
        g.fillStyle = '#ffd21f'; g.fillRect(mx + mw * (0.5 - B.zone / 2), my, mw * B.zone, 22);
        g.fillStyle = '#fff'; g.fillRect(mx + mw * B.pos - 3, my - 8, 6, 38);
        g.font = '800 18px system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#1b1d22'; g.fillText('Board ' + Math.min(5, B.n + 1) + ' of 5 \u00b7 broken ' + B.ok + ' \u00b7 tap or press J in the gold', W / 2, my + 56);
      }
      G.step = step; raf = requestAnimationFrame(step);
    }
    function stopGame() { if (game) { cancelAnimationFrame(raf); if (game.cleanup) game.cleanup(); game = null; } }
    let ENDLESS = null;
    function startTraining(fresh) {
      if (fresh || !ENDLESS) ENDLESS = { n: 0 };
      const n = ENDLESS.n, d = clamp(0.05 + n * 0.07, 0, 1), idx = (n * 3 + 1) % (PW * nWorlds);
      startFight({ idx, w: Math.min(rankI, nWorlds - 1), i: n, boss: n > 0 && n % 5 === 4, d, kind: 'fight', style: STK[(n * 5 + 2) % STK.length], rival: q.rivals[(n * 3 + 2) % q.rivals.length], belt: beltCol(belts[Math.min(nWorlds - 1, Math.floor(n / 3))]) }, ENDLESS);
    }

    // ---------- taps ----------
    async function onClick(e) {
      const b = e.target.closest('button'); if (!b || !el.contains(b) || b.disabled) return;
      const d = b.dataset;
      if (d.tab) { tab = d.tab; draw(); return; }
      if (d.q === 'exit') { stop(); if (o.onExit) o.onExit(); return; }
      if (d.q === 'sfx') { S.sfx = !S.sfx; b.textContent = S.sfx ? 'Sound on' : 'Sound off'; save(); return; }
      if (d.q === 'train') { startTraining(true); return; }
      if (d.q === 'tnext') { startTraining(false); return; }
      if (d.lv != null) { const idx = +d.lv; if (d.why) { note(d.why); return; } if (canPlay(idx)) startFight(levelOf(idx)); return; }
      if (d.buy != null) { const it = q.shop[+d.buy]; if (S.coins < it.cost) return; S.coins -= it.cost; S.own.push(it.name); S.wear[it.kind === 'band' ? 'band' : 'gi'] = it.name; snd('coin', S.sfx); coinsUp(); save(); draw(); return; }
      if (d.wear != null) { const it = q.shop[+d.wear], k = it.kind === 'band' ? 'band' : 'gi'; S.wear[k] = S.wear[k] === it.name ? '' : it.name; save(); draw(); return; }
      if (d.prize != null) {
        const p = q.prizes[+d.prize]; if (!p || o.preview) return;
        if (!confirm('Spend ' + p.cost + ' coins on ' + p.name + '? Show the front desk next class to pick it up.')) return;
        b.disabled = true; const r = o.onPrize ? await o.onPrize(+d.prize).catch(() => null) : null;
        if (r && r.ok) { S.coins = r.save.coins; coinsUp(); snd('win', S.sfx); note('Done! Show the front desk next class.'); draw(); } else { b.disabled = false; note((r && r.error) || 'That didn\u2019t work. Try again.'); }
      }
    }
    function note(t) { const n = document.createElement('div'); n.className = 'dq-note'; n.textContent = t; el.querySelector('.dq').appendChild(n); setTimeout(() => n.remove(), 2600); }
    el.addEventListener('click', onClick);
    const vis = () => { if (!game) return; cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(game.step); };
    document.addEventListener('visibilitychange', vis);
    function stop() { dead = true; stopGame(); el.removeEventListener('click', onClick); document.removeEventListener('visibilitychange', vis); clearTimeout(saveT);
      if (!o.preview && o.onSave) Promise.resolve(o.onSave(JSON.parse(JSON.stringify(S)))).catch(() => {}); }
    draw();
    return { stop, state: () => S };
  }
  window.DojoQuest = { mount, defaults: DEF, beltCol };
})();
