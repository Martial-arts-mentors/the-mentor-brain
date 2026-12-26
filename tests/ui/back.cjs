// The Back button, the first screen, the phone menu and the loading screen, checked in a phone-sized browser on the demo
// (sample data, nothing sent). Run: node tests/ui/back.cjs [folder to serve, default site/]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '../../site'));
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json' };
let bad = 0, good = 0;
const ok = (name, pass, more = '') => { pass ? good++ : bad++; console.log((pass ? 'ok   ' : 'FAIL ') + name + (pass ? '' : '  ' + more)); };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; if (p === '/member') p = '/member.html';
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
srv.listen(0, async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch();
  const phone = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await c.newPage(); p.setDefaultTimeout(5000);
    p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept()); return p; };
  const wait = (p, ms = 350) => p.waitForTimeout(ms);
  const back = async p => { await p.evaluate(() => history.back()); await wait(p, 500); };
  const at = p => p.evaluate(() => location.hash);
  const owner = async () => { const p = await phone(); await p.goto(U + '/?demo=1'); await p.waitForSelector('[data-act=view-as]'); await p.selectOption('[data-act=view-as]', 'owner'); await p.waitForFunction(() => document.querySelector('[data-act=view-as]').value === 'owner'); await wait(p, 900); return p; };
  const tab = p => p.evaluate(() => (document.querySelector('.ih-tabs [aria-selected=true]') || {}).textContent);
  const ahub = async p => { await p.evaluate(() => { location.hash = [...document.querySelectorAll('a[href^="#ahub"]')].pop().getAttribute('href').split('/').slice(0, 2).join('/'); }); await wait(p); };
  const tapTab = async (p, t) => { await p.locator('.ih-tabs button', { hasText: new RegExp('^' + t + '$') }).click(); await wait(p); };
  const dlg = p => p.evaluate(() => !!document.querySelector('#modal'));
  const T = {
    async start() { const p = await phone();
      await p.addInitScript(() => { const t = window.__t = {}; new MutationObserver(() => { if (!t.ready && document.querySelector('main h1')) t.ready = performance.now(); if (!t.gone && document.querySelector('#splash.done')) t.gone = performance.now(); }).observe(document, { subtree: true, childList: true, attributes: true }); });
      await p.goto(U + '/?demo=1'); await p.waitForFunction(() => window.__t.ready && window.__t.gone); const w = await p.evaluate(() => Math.round(window.__t.gone - window.__t.ready)); ok('loading screen goes as soon as the hub is ready', w < 200, w + 'ms later');
      ok('MAM still opens on Clients', /clients/i.test(await p.innerText('main h1'))); },
    async today() { const p = await owner(); ok('a school owner opens on Today', /good (morning|afternoon|evening)/i.test(await p.innerText('main h1')) && await at(p) === '#today', await at(p));
      const bar = await p.$$eval('.mbar a span', a => a.map(x => x.textContent)); ok('Admin Hub is in the bottom bar, Vault is not', bar.includes('Admin Hub') && !bar.includes('Vault'), bar.join());
      ok('Vault is under More', (await p.$$eval('.mlist a span', a => a.map(x => x.textContent))).includes('Vault'));
      ok('bottom bar words fit', await p.$$eval('.mbar span', a => a.every(x => x.scrollWidth <= x.clientWidth + 1))); },
    async more() { const p = await owner(), h = await at(p); await p.click('.mbar [data-act=more]'); await wait(p); await back(p);
      ok('Back closes More and stays put', await at(p) === h && !(await p.$('.shell.more-open')), p.url());
      await p.click('.mbar [data-act=more]'); await wait(p); await p.click('.mlist a[href="#learn"]'); await wait(p); ok('More opens a page', await at(p) === '#learn'); await back(p);
      ok('one Back returns to where More was opened', await at(p) === h && !(await p.$('.shell.more-open')), p.url());
      await p.click('.mbar a[href="#hub"]'); await wait(p); await p.click('.mbar [data-act=more]'); await wait(p); await p.click('.mbar [data-act=more]').catch(() => p.click('.mshade', { position: { x: 10, y: 10 } })); await wait(p); await back(p);
      ok('Back after closing More by hand isn’t a dead press', await at(p) === h, await at(p)); },
    async tabs() { const p = await owner(); await ahub(p); await tapTab(p, 'Families'); await tapTab(p, 'Scripts'); await back(p); ok('Back goes one tab at a time', await tab(p) === 'Families', await tab(p));
      await back(p); ok('then to the first tab', await tab(p) === 'Today', await tab(p)); await back(p); ok('then to the page before', await at(p) === '#today', await at(p));
      await p.evaluate(() => history.forward()); await wait(p); await p.evaluate(() => history.forward()); await wait(p); ok('Forward works too', await tab(p) === 'Families', await tab(p));
      await p.reload(); await wait(p, 900); ok('a reload stays on the tab', await tab(p) === 'Families', await tab(p)); },
    async popup() { const p = await owner(); await ahub(p); await tapTab(p, 'Families'); const add = p.locator('main button', { hasText: 'Add a family' }).first();
      await add.click(); await wait(p); const i = p.locator('#modal input:not([type=checkbox])').first(); await i.fill('Typed text'); await back(p);
      ok('Back closes the pop-up on the same tab', !(await dlg(p)) && await tab(p) === 'Families', p.url());
      ok('and says the typing was kept', await p.locator('.toast', { hasText: 'kept' }).count() === 1); await p.click('.toast-do'); await wait(p);
      ok('Open it again brings it back', await i.inputValue() === 'Typed text'); await p.keyboard.press('Escape'); await wait(p); await add.click(); await wait(p);
      ok('so does tapping Add again', await i.inputValue() === 'Typed text'); await p.click('.toast-do'); await wait(p); ok('Start again clears it', await i.inputValue() === '');
      await i.fill('Discard me'); await p.click('#modal .x'); await wait(p); await add.click(); await wait(p); ok('the × really discards', await i.inputValue() === ''); await p.click('#modal .x'); await wait(p);
      await back(p); ok('Back after closing pop-ups by hand goes to the tab before', await tab(p) === 'Today', await tab(p)); },
    async save() { const p = await owner(); await ahub(p); await tapTab(p, 'Families'); await p.locator('main button', { hasText: 'Add a family' }).first().click(); await wait(p);
      await p.evaluate(() => { const f = document.querySelector('#modal form'); [...f.elements].filter(x => x.name && x.required && !x.value).forEach(x => { x.value = x.type === 'email' ? 'sample@example.com' : x.type === 'tel' ? '0400 000 000' : 'Sampleton'; x.dispatchEvent(new Event('input', { bubbles: true })); }); f.requestSubmit(); }); await wait(p, 900);
      const h = await at(p); ok('saving a family opens its card', h.startsWith('#fam/'), h); await back(p); ok('Back from the card goes to Families, no pop-up', await tab(p) === 'Families' && !(await dlg(p)), await at(p)); },
    async desk() { const p = await owner(); await ahub(p); await tapTab(p, 'Trials'); const go = p.locator('main button', { hasText: /book a trial/i }).first(); await go.click(); await wait(p);
      ok('the trial form opens', !!(await p.$('.hf-head'))); const i = p.locator('main form[data-form] input[type=text]:visible, main form[data-form] input:not([type]):visible').first(); await i.fill('Half typed'); await back(p);
      ok('Back leaves the form for Trials', !(await p.$('.hf-head')) && await tab(p) === 'Trials', await tab(p)); await go.click(); await wait(p); ok('the half-filled trial is still there', await i.inputValue() === 'Half typed', await i.inputValue());
      await p.locator('main [data-act=desk-close]').first().click(); await wait(p); await go.click(); await wait(p); ok('Cancel clears it', await i.inputValue() === ''); await p.locator('main [data-act=desk-close]').first().click(); await wait(p);
      await back(p); ok('no dead presses after Cancel', await tab(p) === 'Today', await tab(p)); },
    async item() { const p = await owner(); for (const [v, act] of [['camp', 'camp-open'], ['grading', 'gr-open']]) { await p.evaluate(v => { location.hash = v; }, v); await wait(p); const n = await p.locator(`[data-act=${act}]`).count(); if (!n) { ok(v + ' has something to open', false); continue; }
      await p.locator(`[data-act=${act}]`).first().click(); await wait(p); ok(v + ' opens', !(await p.locator(`[data-act=${act}]`).count())); await back(p); ok('Back from one ' + v + ' goes to the list', await p.locator(`[data-act=${act}]`).count() === n && (await at(p)).startsWith('#' + v), await at(p)); } },
    async guide() { const p = await owner(); await p.evaluate(() => { location.hash = [...document.querySelectorAll('a[href^="#ahub/"]')].map(a => '#setup/' + a.getAttribute('href').split('/')[1])[0]; }); await wait(p);
      const open = () => p.evaluate(() => (document.querySelector('.gstep.open .ghead') || { dataset: {} }).dataset.k || ''); const was = await open(); await p.locator('.gstep:not(.open) .ghead').first().click(); await wait(p); const now = await open(); await back(p);
      ok('Back in the setup guide goes one step', now !== was && await open() === was && (await at(p)).startsWith('#setup'), was + ' ' + now + ' ' + await open()); },
    async member() { const p = await phone(); await p.goto(U + '/?demo=1'); await p.waitForSelector('main h1'); await wait(p, 500); await p.goto(U + '/member?demo=1&view=' + await p.evaluate(() => { const D = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /^mentor-brain-demo-v/.test(k)))); const s = D.os_students.find(x => x.family_id && x.status === 'active'); return s.family_id; })); await wait(p, 900);
      const on = () => p.evaluate(() => (document.querySelector('nav .on') || { dataset: {} }).dataset.v); if (!await p.isVisible('nav')) return ok('member app opens', false, (await p.innerText('#app')).slice(0, 120));
      await p.click('nav [data-v=kids]'); await wait(p); await p.click('[data-p=abs]'); await wait(p); await p.fill('[data-f=note]', 'Sore knee'); await back(p); ok('member app: Back from a form goes to the child', await on() === 'kids' && !!(await p.$('.tiles')), p.url());
      await p.click('[data-p=abs]'); await wait(p); ok('member app: the note is still there', await p.inputValue('[data-f=note]') === 'Sore knee'); await p.click('.back'); await wait(p); await back(p); ok('member app: then Home', await on() === 'home' && p.url().includes('/member'), p.url());
      await p.click('nav [data-v=game]'); await wait(p); await back(p); ok('member app: Back leaves the game for Home', await on() === 'home' && !!(await p.$('.hero'))); ok('member app: no errors', !p.errs.length, p.errs.join()); },
    async booking() { const p = await phone(); await p.goto(U + '/?demo=1'); await p.waitForSelector('main h1'); await wait(p, 500); const sid = await p.evaluate(() => { const D = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /^mentor-brain-demo-v/.test(k)))); return D.hc_camps[0].school_id; });
      for (const [f, n] of [['party', 'parent_name'], ['lessons', 'parent_name'], ['camp', 'parent_name']]) { await p.goto(`${U}/${f}.html?demo=1&s=${sid}`); await wait(p, 600); if (f === 'camp' && await p.$('[data-camp]')) { await p.click('[data-camp]'); await wait(p); }
        if (!await p.$(`[name=${n}]`)) { ok(f + ' form opens', false, (await p.innerText('#main')).slice(0, 100)); continue; } await p.fill(`[name=${n}]`, 'Pat Sample'); await p.check('[name=agree]');
        if (f === 'camp' && await p.evaluate(() => !!document.querySelector('#back'))) { await back(p); ok('camp: Back goes to the list of camps', !!(await p.$('[data-camp]')), p.url()); await p.click('[data-camp]'); await wait(p); ok('camp: details still there', await p.inputValue(`[name=${n}]`) === 'Pat Sample'); }
        await p.goto(U + '/config.js'); await p.goto(`${U}/${f}.html?demo=1&s=${sid}`); await wait(p, 600); if (f === 'camp' && await p.$('[data-camp]')) { await p.click('[data-camp]'); await wait(p); }
        ok(f + ': leaving and coming back keeps what was typed', await p.inputValue(`[name=${n}]`) === 'Pat Sample'); ok(f + ': but not the tick to agree', !await p.isChecked('[name=agree]')); } ok('booking pages: no errors', !p.errs.length, p.errs.join()); },
    async camps() { const p = await phone(); await p.goto(U + '/?demo=1'); await p.waitForSelector('main h1'); await wait(p, 500); const sid = await p.evaluate(() => { const k = Object.keys(localStorage).find(k => /^mentor-brain-demo-v/.test(k)), D = JSON.parse(localStorage.getItem(k)); const c = D.hc_camps.find(x => x.open && !x.archived); D.hc_camps.push({ ...c, id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'Second camp' }); localStorage.setItem(k, JSON.stringify(D)); return c.school_id; });
      await p.goto(`${U}/camp.html?demo=1&s=${sid}`); await wait(p, 600); await p.locator('[data-camp]').last().click(); await wait(p); await p.fill('[name=parent_name]', 'Pat Sample'); await back(p); ok('two camps: Back goes to the list', await p.locator('[data-camp]').count() === 2, p.url());
      await p.locator('[data-camp]').last().click(); await wait(p); ok('two camps: what was typed is kept', await p.inputValue('[name=parent_name]') === 'Pat Sample'); await p.click('#back'); await wait(p); ok('two camps: its own link does the same', await p.locator('[data-camp]').count() === 2); },
    async join() { const p = await owner(); const key = await p.evaluate(() => { const k = Object.keys(localStorage).find(k => /^mentor-brain-demo-v/.test(k)), D = JSON.parse(localStorage.getItem(k)); const s = D.hc_camps[0].school_id; let c = D.hub_config.find(x => x.school_id === s); if (!c) D.hub_config.push(c = { school_id: s, cfg: {} }); c.cfg.join_on = true; c.cfg.join_key = c.cfg.join_key || '11111111-1111-4111-8111-111111111111'; localStorage.setItem(k, JSON.stringify(D)); return c.cfg.join_key; });
      await p.goto(`${U}/family.html?k=join&t=${key}&demo=1`); await wait(p, 600); const step = () => p.evaluate(() => (/Step (\d)/.exec(document.querySelector('#main').innerText) || [])[1]); if (await step() !== '1') return ok('joining form opens', false, (await p.innerText('#main')).slice(0, 100));
      await p.click('#f [type=submit]'); await wait(p); for (const [k, v] of [['first_name', 'Pat'], ['last_name', 'Sample'], ['mobile', '0400000000'], ['email', 'p@example.com'], ['address', '1 Sample St']]) if (await p.$(`[data-f=${k}]`)) await p.fill(`[data-f=${k}]`, v);
      await p.click('#f [type=submit]'); await wait(p); ok('joining form reaches step 3', await step() === '3', await step()); await p.fill('[data-k="0.name"]', 'Sam Sample'); await back(p); ok('Back goes one step, still filled in', await step() === '2' && await p.inputValue('[data-f=first_name]') === 'Pat', await step());
      await p.click('#f [type=submit]'); await wait(p); ok('what was typed on the next step is kept', await p.inputValue('[data-k="0.name"]') === 'Sam Sample'); await p.click('#back'); await wait(p); await back(p); ok('its own Back button and the phone’s agree', await step() === '1', await step()); }
  };
  await Promise.all(Object.entries(T).map(([n, f]) => f().catch(e => ok(n + ' ran', false, e.message.split('\n')[0].slice(0, 160)))));
  await b.close(); srv.close(); console.log(`\n${good} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
});
