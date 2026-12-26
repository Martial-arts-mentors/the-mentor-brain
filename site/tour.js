// A guided tour of MAM Hub, for the demo only (?demo=1&tour=1, or "Take the tour" in the demo bar).
// It walks the real screens with the demo's sample schools: the school owner's side first, then MAM's.
// Each step opens a screen, outlines the part it is about and explains it. Play moves on by itself; Back and Next
// (or the arrow keys) step through. Nothing is saved or sent: it only reads the demo data in this browser.
(() => {
  if (!DB.demo || !window.MAMTour) return;
  const HARBOUR = '1d226ae3-2f8d-4ba4-853a-c810b937b829', HARBOUR_CALL = '6d1ab278-e79e-4123-b6bb-97b0061cfdb1';
  const click = sel => () => { const el = document.querySelector(sel); if (el) el.click(); };
  const STEPS = [
    // ---------- the school owner ----------
    { as: 'owner', hash: 'hub', sel: '.hhero', part: 'The school owner', title: 'My Hub: everything a school has',
      text: 'A client school’s owner and staff sign in with an email link and open on Today, the day’s to-do list. My Hub is the next tab. This is Northside Karate, a sample school. Everything a school uses with MAM starts from this page.' },
    { as: 'owner', hash: 'hub', sel: '.stagebar', part: 'The school owner', title: 'Their stage, at a glance (2027 preview)',
      text: 'Under the headline: the school’s stage (0 to 100 students here), how many are active now, the next milestone, and when they reach it at their current pace.' },
    { as: 'owner', hash: 'hub', sel: '.hring', part: 'The school owner', title: 'The brain and every system around it',
      text: 'The MAM Hub is in the middle, included with Business Mastery. Around it is every MAM system. A tick means the school has it and can open it. A plus means they could add it.' },
    { as: 'owner', hash: 'hub', sel: '.modal', before: click('.hring button.hnode.off'), part: 'The school owner', title: 'Adding a system',
      text: 'Tapping one they don’t have shows what it is and what it costs. They can start a plan (with a free trial where MAM sets one) or ask MAM about it, and MAM sees the request.' },
    { as: 'owner', hash: 'hub', sel: '.hpeople', part: 'The school owner', title: 'The people side',
      text: 'Below the brain: Sales Lab, Instructor Academy and 1:1 Mentoring, the live training MAM runs. Systems run the school; trained people run the systems.' },
    { as: 'owner', hash: 'nums', sel: '.stagecard', part: 'The school owner', title: 'My numbers (2027 preview)',
      text: 'Their own numbers page. The stage and the next milestone, with the date they get there at this pace. Once they add their fee, it also shows what that milestone is worth a month.' },
    { as: 'owner', hash: 'nums', sel: '.bench', part: 'The school owner', title: 'Against MAM’s schools, never naming one',
      text: 'Their last 8 weeks against the middle and the top quarter of MAM schools, and the 80% marks MAM teaches. Another school’s numbers are never shown.' },
    { as: 'owner', hash: 'nums', sel: '.modal', before: click('[data-act=base-new]'), part: 'The school owner', title: 'The 1 January starting point',
      text: 'In the first week of the year each school adds its active students on 1 January and its weekly fee. Revenue is optional and only MAM sees it. Then every week, starts, stops and holds: about 2 minutes.' },
    { as: 'owner', hash: 'school', sel: '.schoolblock .gap-top', part: 'The school owner', title: 'This week in Business Mastery',
      text: 'On My school: this week’s lesson and video, the worksheet (saved as they type) and the to-do list. “Mark implemented” moves them on a week, and their coach’s note comes back here.' },
    { as: 'owner', hash: 'school', sel: '.schoolblock .grid', part: 'The school owner', title: 'Actions and call summaries',
      text: 'The actions agreed on their coaching calls, which they tick off through the week, what MAM is doing for them, and the summary of each finished call.' },
    { as: 'owner', hash: 'ihub', sel: 'main .head, main .ih-hero', part: 'The school owner', title: 'Instructor Hub',
      text: 'Runs the teaching team: lesson plans, each program’s belts and moves, the instructor training path and records (WWCC, first aid, audits), safety and incident reports, and a weekly scorecard.' },
    { as: 'owner', hash: 'ahub', sel: 'main .head, main .ih-hero', part: 'The school owner', title: 'Admin Hub: the front desk',
      text: 'Today’s trials and calls, enquiries with fact-finding, bookings into the timetable, enrolments the family signs on their phone, holds and cancellations with the save conversation, scripts and the scorecard.' },
    { as: 'owner', hash: 'party', sel: 'main .head, main .ih-hero', part: 'The school owner', title: 'Add-ons: birthday parties',
      text: 'Each add-on gets its own place in the menu. Parties have a booking page under the school’s own name, the list of bookings and run sheets. Families pay the deposit on the school’s own payment page.' },
    { as: 'owner', hash: 'grading', sel: 'main .head, main .ih-hero', part: 'The school owner', title: 'Add-ons: gradings',
      text: 'Plan a grading with time slots by belt and a printable floor plan, see who’s ready, invite families, then record results and move belts up. Families get their own page with the result.' },
    { as: 'owner', hash: 'learn', sel: 'main .head, main .ih-hero', part: 'The school owner', title: 'Courses',
      text: 'Each staff member’s courses: lessons with their name over the video, quizzes and a certificate. For a course they don’t have, they ask for access and MAM approves it.' },
    { as: 'owner', hash: 'practice', sel: 'main .head, main .ih-hero', part: 'The school owner', title: 'Sales Lab practice',
      text: 'Front desk staff practise real calls: Claude plays the parent, they type or speak, and the call is scored against the checklist and the school’s own wording. Owners see their team’s scores.' },
    // ---------- MAM ----------
    { as: 'mam', hash: 'clients', sel: 'main .kpis', part: 'MAM’s side', title: 'Clients: every school, worst health first',
      text: 'Now MAM’s side. Every client school, the ones that need attention at the top: plan, coach, Business Mastery week, last call, open actions, and their health with the reasons.' },
    { as: 'mam', hash: 'dash', sel: 'main .bench', part: 'MAM’s side', title: 'Numbers (2027 preview)',
      text: 'Every school’s weekly numbers in one place: who has put last week in, how many schools are at each stage, and the benchmarks across MAM schools.' },
    { as: 'mam', hash: 'dash', sel: 'main .dasht', part: 'MAM’s side', title: 'What’s off track comes first',
      text: 'Each school’s stage, growth since 1 January, starts and stops, trial rates and revenue where shared. The schools with the most off track are at the top.' },
    { as: 'mam', hash: `school/${HARBOUR}`, sel: 'main .head, main .ih-hero', part: 'MAM’s side', title: 'One school’s page',
      text: 'Everything about Harbour Taekwondo: why its health is flagged, open actions, the last 8 weeks of numbers, calls, the team, its systems switched on or off, and a button to start a call.' },
    { as: 'mam', hash: `call/${HARBOUR_CALL}`, sel: 'main .head, main .ih-hero', part: 'MAM’s side', title: 'A coaching call',
      text: 'The agenda builds itself from the school’s open actions and last 4 weeks of numbers. The mentor takes notes, adds actions, and Claude suggests the summary. Nothing is saved until the mentor ticks it.' },
    { as: 'mam', hash: 'actions', sel: 'main .head, main .ih-hero', part: 'MAM’s side', title: 'Actions',
      text: 'Everything open across all schools, overdue first, with filters for mine, MAM’s, and done in the last 14 days.' },
    { as: 'mam', hash: 'bm', sel: 'main .head, main .ih-hero', part: 'MAM’s side', title: 'Business Mastery',
      text: 'Where every school is up to, who is stuck (no progress for 14 days), and weeks waiting for a coach’s note. The weeks themselves are written here too.' },
    { as: 'mam', hash: 'hubadmin', sel: 'main .head, main .ih-hero', part: 'MAM’s side', title: 'Hub content and the catalogue',
      text: 'MAM’s lesson plans, scripts and checklists that schools copy, and the catalogue of systems. When a product is finished it is switched on here and appears in every school’s brain.' },
    { as: 'mam', hash: 'addons', sel: 'main .head, main .ih-hero', part: 'MAM’s side', title: 'Add-ons for each school',
      text: 'MAM switches any system on or off for any school. MAM’s switch wins over what a school has paid for.' },
    { as: 'mam', hash: 'templates', sel: 'main .head, main .ih-hero', part: 'MAM’s side', title: 'Templates',
      text: 'Message flows and event kits schools install and make their own. Their families only ever see the school’s name. That’s the tour.' }
  ];
  const KEY = 'mam-tour';
  let at = -1, playing = false, timer = null, busy = false;
  const panel = document.createElement('div');
  panel.className = 'tour'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Tour of MAM Hub'); panel.hidden = true;
  document.body.appendChild(panel);
  const secs = s => Math.max(7, Math.round(s.text.split(/\s+/).length * 0.36));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function find(sel) { for (let i = 0; i < 30; i++) { const el = sel && document.querySelector(sel); if (el) return el; await wait(100); } return null; }
  function paint() {
    const s = STEPS[at], n = STEPS.length;
    panel.innerHTML = `<div class="tour-bar"><i style="width:${(((at + 1) / n) * 100).toFixed(1)}%"></i></div>
      <p class="tour-part">${s.part} · ${at + 1} of ${n}</p><h2>${s.title}</h2><p>${s.text}</p>
      <div class="tour-row"><button data-tour="back"${at ? '' : ' disabled'}>Back</button>
        <button data-tour="play" class="pri">${playing ? 'Pause' : 'Play'}</button>
        <button data-tour="next">${at === n - 1 ? 'Finish' : 'Next'}</button><button data-tour="end" class="x" aria-label="End the tour">End tour</button></div>`;
  }
  async function go(n) {
    if (busy) return; busy = true; clearTimeout(timer);
    try {
      document.querySelectorAll('.tour-hi').forEach(x => x.classList.remove('tour-hi'));
      window.MAMTour.close();
      at = Math.max(0, Math.min(STEPS.length - 1, n)); sessionStorage.setItem(KEY, String(at));
      const s = STEPS[at]; panel.hidden = false; document.body.classList.add('touring'); paint();
      if (DB.viewingAs() !== s.as) { DB.viewAs(s.as); history.replaceState(null, '', '#' + s.hash); await window.MAMTour.boot(); }
      else if (location.hash !== '#' + s.hash) { location.hash = s.hash; await wait(150); }
      await wait(250);
      if (s.before) { s.before(); await wait(250); }
      const el = await find(s.sel);
      if (el) { el.classList.add('tour-hi'); el.scrollIntoView({ behavior: 'smooth', block: el.offsetHeight > innerHeight * 0.6 ? 'start' : 'center' }); }
      if (playing) timer = setTimeout(() => (at < STEPS.length - 1 ? go(at + 1) : stop()), secs(s) * 1000);
    } finally { busy = false; }
  }
  function stop() {
    clearTimeout(timer); playing = false; at = -1; panel.hidden = true; sessionStorage.removeItem(KEY);
    document.body.classList.remove('touring'); document.querySelectorAll('.tour-hi').forEach(x => x.classList.remove('tour-hi'));
    window.MAMTour.close();
  }
  const act = { back: () => go(at - 1), next: () => (at === STEPS.length - 1 ? stop() : go(at + 1)), end: stop,
    play: () => { playing = !playing; paint(); if (playing) go(at); else clearTimeout(timer); }, start: () => { playing = false; go(0); } };
  document.addEventListener('click', e => { const b = e.target.closest('[data-tour]'); if (b) { e.preventDefault(); e.stopPropagation(); (act[b.dataset.tour] || (() => {}))(); } }, true);
  document.addEventListener('keydown', e => {
    if (at < 0 || /input|textarea|select/i.test((e.target.tagName || ''))) return;
    if (e.key === 'ArrowRight') act.next(); else if (e.key === 'ArrowLeft') act.back(); else if (e.key === 'Escape') stop();
  });
  // Start from ?tour=1, or carry on after a reload part-way through.
  const resume = sessionStorage.getItem(KEY), wanted = new URLSearchParams(location.search).get('tour');
  if (wanted || resume != null) {
    const begin = async () => { for (let i = 0; i < 80 && !window.MAMTour.ready(); i++) await wait(100); go(resume != null ? Number(resume) : 0); };
    begin();
  }
})();
