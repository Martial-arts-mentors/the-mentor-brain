# The Mentor Brain: build plan

Written 16 Dec 2026. The plan for the system Martial Arts Mentors (MAM) runs its coaching business on. It reuses what was
built for AMA (AMA OS) and Ascendance Academy (ADA Hub).

**Status: draft for Mark.** Nothing is built yet. The decisions under "Decisions for Mark" come first.

**What this is based on.** martialartsmentors.com and MAM's Skool pages could not be loaded from the build sandbox, so this
plan comes from two other sources:
- how AMA OS and the AMA hub already use MAM: program access requests, the Pack Builder, prep-session payment links, and the
  holiday camp built on Business Mastery week 34
- public search results about the Skool communities

Check the program list, prices and site pages against the real site before Phase 1 starts.

---

## 1. What MAM sells (as far as we can see)
| Offer | What we know | Where it shows up today |
|---|---|---|
| Business Mastery | A week-by-week curriculum for school owners (week 34 = School Holiday Program Systems) | AMA holiday camp (`ama-os/apps-script/Code.gs`, HOLIDAY CAMP) |
| Platinum | Coaching for studio owners, listed at $7,800/year on Skool | Skool group "Martial Arts Mentors Platinum" |
| Instructor Academy | An instructor development course | AMA staff can ask for free access (`TRAINREQ`) |
| Sales Lab | A sales training course | Same as above |
| Little Dragons Curriculum and Instructor Resources | A curriculum for the 3 to 5 age group | Same as above |
| Staff Onboarding | An onboarding course, child safety included | Same as above; AMA is rebuilding it natively |
| Employment Pack Builder | A web tool at `martialartsmentors.com/epb-builder` | Hooked into the AMA hub (`epbToken_`, `epbUpload_`) |
| Paid events and workshops | Taken through MAM payment links (GHL), with order webhooks | Colour Belt Prep sessions (`PREP`, `prepbook`) |
| Free community | Skool group "Martial Arts Mentors" (about 74 members), focused on instructor development | Skool |

Courses and payments sit in MAM's GHL account today. GHL's API cannot read courses (checked 9 Dec 2026, see
`ama-os/docs/instructor-courses-plan.md`).

## 2. Who uses The Mentor Brain
| Who | What they come for |
|---|---|
| **Mark and MAM coaches** | Every client school in one place: numbers, coaching notes, actions, progress through the program |
| **Client school owners** | Their week in Business Mastery, their numbers, their actions, the tools to switch on |
| **Client school staff** | Courses (Instructor Academy, Sales Lab, Little Dragons, Onboarding) and sales call practice |
| **Client school families** | Never see The Mentor Brain or MAM. They only see their own school's brand |

## 3. What we reuse
| Built for | Piece | Reused as |
|---|---|---|
| ADA Hub | The whole app: plain HTML/JS, Supabase with RLS, demo mode, parent signing, automations with wording approval, EFC and GHL bridges | **The base for the School OS.** It was already reworked once from AMA to a different business, so it is the general version |
| AMA OS | Management dashboard (`site/mgmt.js`), staff scorecards (`site/kpi.js`) | Coach dashboard and school scorecards |
| AMA OS | Executive meeting page with AI notes (`site/exec.js`, `site/meeting.js`) | Coaching call page |
| AMA OS | Call practice with an AI parent (`site/roleplay.js`) | Sales Lab practice |
| AMA OS | Trials, close the sale, recommendation tool, absent follow-up, holds and cancels | School OS modules |
| AMA OS | Holiday camp, Parents' Night Out, prep sessions, birthday booking | Installable event modules |
| AMA OS | AI receptionist (`docs/ai-receptionist.md`, `amaos-voice`) | A template set up for each school |
| AMA OS | Staff onboarding scenes, Playbook-based training modules (`_shared/paths.ts`) | Course player and course builder |

AMA OS itself stays AMA's. Most of its code is tied to the AMA hub (mirror, outbox, Apps Script routes), so we take its
screens and ideas, not its back end.

## 4. How it is built
Same stack as AMA OS and ADA Hub, so one person can run all three:
- **Pages:** Cloudflare Pages, plain HTML/CSS/JS, no build step (like ADA Hub).
- **Back end:** Supabase (Postgres with RLS, edge functions, pg_cron for timed jobs).
- **Sign-in:** Supabase email link, with passkeys later.
- **Payments:** Stripe for MAM's own subscriptions. Each school uses its own GHL or Stripe for its families.
- **AI:** Claude through an edge function, for call practice, coaching notes and course help. The key stays in Supabase secrets.

### Two parts
1. **Mentor Brain (MAM's side).** One Supabase project that holds MAM's clients, programs, courses, coaching notes and the
   numbers each school reports.
2. **School OS (each client school's side).** The ADA Hub code, set up for each school.

The recommended way to set up the School OS is **one Supabase project with a `school_id` on every row**, with RLS limiting
each person to their own school. One deploy updates every school, and adding a school is a row, not a project. ADA Hub's
tables gain a `school_id` column and its helpers (`is_staff()`, `is_admin()`) check the school as well (decision D1).

AMA OS and ADA Hub keep running as they are and stay separate: they do not send numbers to the Mentor Brain (decided
16 Dec 2026). Schools type their weekly numbers in; School OS schools' numbers are filled in automatically (Phase 6).

### Standing rules (carried over from AMA OS and ADA Hub)
- A school's families only ever see that school's name. No MAM branding reaches families.
- One owner per message: until a flow is switched to Send, the system only records what it would send.
- The wording of every message is approved before it goes to families; changing the wording clears the approval. No emoji in texts.
- Nothing that matters is deleted: records are archived or withdrawn.
- No secrets in this repository. Keys live in Supabase secrets.
- No card details are stored, and money is never moved by the app (no refunds, no charges outside Stripe Checkout).
- Every number on a coach screen links to the list it came from.

## 4a. MAM's GoHighLevel
MAM has its own GHL account (separate from each school's GHL; AMA's courses already live in AMA's own GHL, never MAM's).
The Mentor Brain connects to it the same way ADA Hub connects to Ascendance's GHL: a private integration token kept in the
Supabase secret `GHL_TOKEN`, the location ID in settings, and every call made by one edge function (`mb-ghl`) for signed-in MAM staff.

| Phase | What The Mentor Brain does with MAM's GHL |
|---|---|
| 0 (built) | Check the connection (read only, nothing written, nothing sent) |
| 1 | Pull MAM's contacts; link each client school to its owner's contact (`schools.ghl_contact_id`); show a school's GHL tags and pipeline stage on its card |
| 3 | New sign-ups and leads that reach a "won" stage can be turned into a client school in one tap |
| 4 and 8 | Order and payment webhooks (the way MAM's "order submitted" workflows post prep-session bookings to the AMA hub) start enrolments and course access; GHL payments stay the source until D4 says otherwise |
| 7 | Texts and emails to school owners (call reminders, week nudges) sent through MAM's GHL, only once Mark has approved the wording; until then they are recorded, not sent |

GHL scopes to ask for when the private integration is made: View Contacts, Edit Contacts, View Opportunities, and later
Edit Conversation Messages (sending) and the payments/orders scopes (Phase 4). GHL's API cannot read courses (checked 9 Dec 2026).

## 5. Data (first cut)
Mentor Brain:
- `schools`: name, owner, city, plan (Platinum or a program), started, status, connection type (`native`, `ama_os`, `ada_hub`)
- `people`: one row per person, with their role at each school (owner, admin, coach, instructor, desk); MAM staff are marked `mam_role`
- `programs`: Business Mastery, Instructor Academy, Sales Lab, Little Dragons and others
- `enrolments`: a person or school in a program, with dates and where the access came from (Stripe, given by Mark, included with Platinum)
- `bm_weeks`: Business Mastery weeks (number, title, video, worksheet, the module it switches on)
- `bm_progress`: per school and week: watched, implemented, notes, the date it was checked
- `courses`, `lessons`, `lesson_progress`, `quiz_results`, `certificates`
- `kpi_weekly`: per school and week: active students, trials booked, trials shown, joined, cancels, holds, absent 2+ weeks, income band
- `calls`: coaching calls (school, date, coach, notes, AI summary)
- `actions`: what each call decided (owner, due date, done)
- `access_requests`: a staff member asks for a course; a coach approves it (from AMA's `TRAINREQ`)
- `templates`: message flows and event modules that can be installed into a school
- `subscriptions`: the Stripe customer, price and status (no card data)

School OS: the ADA Hub tables plus `school_id`. A school's numbers are rolled up into `kpi_weekly` every night by pg_cron.

## 6. Build phases
Each phase ends with something Mark can use. Screens are previewed on Mark's login first.

### Phase 0: set-up (about 2 days) — built 16 Dec 2026; database live on the "Martial Arts mentors" Supabase project
- This repo: `site/`, `supabase/migrations/`, `supabase/functions/`, deploy workflows like AMA OS's.
- The Supabase project "Martial Arts mentors" and a Cloudflare Pages site.
- Sign-in, `people` and roles, an empty home screen, and a demo mode with sample schools (like ADA's `?demo=1`).
- MAM's GHL: Connections screen and a read-only connection check (section 4a).
- **Done when:** Mark signs in and sees an empty Mentor Brain, and `?demo=1` shows sample schools.

### Phase 1: the coach's view (about 1 week) — built 16 Dec 2026 (numbers typed in; `kpi_weekly` built now rather than in Phase 2)
- **Clients:** a list of schools, each with plan, start date, the Business Mastery week they are on, the last call, open actions and a health score.
- **Coaching call page** (from `exec.js` and `meeting.js`): agenda drawn from the school's numbers and open actions, notes taken during the call, an AI summary, and actions with an owner and due date.
- **Actions:** everything due, across all schools; overdue items go to the top.
- Numbers are typed in by hand for now (a weekly form for the school owner, about 2 minutes).
- **Done when:** Mark runs a real coaching call from the page and the actions show up on the school's page.

### Phase 2: comparing schools (about 1 week)
- A dashboard that compares schools (from `mgmt.js`): trials to joined, cancels, students absent 2+ weeks, growth, from the typed-in `kpi_weekly`.
- An owner's scorecard: their week against targets (from `kpi.js`), with targets set per school.
- A Monday reminder (shown in the app) for owners who haven't entered last week's numbers.
- No feed from AMA OS or ADA Hub (decided 16 Dec 2026).
- **Done when:** Mark can see which schools are growing and which are slipping, and owners see their week against target.

### Phase 3: Business Mastery and the owner portal (about 1 to 2 weeks) — built 16 Dec 2026 (before Phase 2; the weeks' content is still to be added by MAM)
- An owner sees their week: the lesson, the worksheet, "what to do this week", and **Mark implemented**, with a note.
- Coaches see where every school is up to, and who is stuck.
- Each week can name a School OS module it switches on (for example, week 34 offers the holiday camp module).
- **Done when:** one client school works through a real week in the portal and Mark sees it on the coach view.

### Phase 4: courses (about 2 weeks) — built 16 Dec 2026 (course content still to be copied out of GHL; GHL order webhooks moved to Phase 8)
- A course player: video, notes, a quiz per module, progress, and a certificate. Videos carry the viewer's name as a watermark and every view is logged (from the AMA instructor courses plan).
- Instructor Academy, Sales Lab, Little Dragons Curriculum and Resources, and Staff Onboarding are moved out of GHL. The GHL API can't export courses, so the lessons are copied from the course pages or exported by Mark.
- Access comes from enrolments: Stripe, Platinum, or a coach approving a request (the AMA `TRAINREQ` flow, but the access is given automatically once approved).
- An owner sees each staff member's progress.
- **Done when:** a client school's instructor finishes an Instructor Academy module and the owner sees it.

### Phase 5: Sales Lab practice (about 1 week) — built 16 Dec 2026 (the 6 starting calls are drafts: MAM checks the wording, then publishes; needs `ANTHROPIC_API_KEY`)
- Call practice from `roleplay.js`: Claude plays the parent, the staff member talks or types, and the call is scored against a checklist.
- Checklists are written for any school: trial booking, after-trial sale, cancel save, absent call. A school can add its own Playbook wording.
- Coaches see practice counts and scores per school.
- **Done when:** a client school's front-desk staff member does 5 practice calls and the owner sees the scores.

### Phase 6: School OS for client schools (about 3 to 4 weeks) — first part built 16 Dec 2026
- **Built:** per-school settings (name families see, logo, colour, programs, plans, rolling or term starts), modules switched on per school (trials, absent follow-up, class roll), the trials board, the class roll, absent follow-up with calls logged, members (add, import from a spreadsheet, hold, cancel, nothing deleted), and the weekly numbers written to `kpi_weekly` as `native`. One shared project with `school_id` (the D1 recommendation). MAM switches a school on by setting its connected system to "School OS".
- **Still to do:** holds and cancels with parent signing, the check-in kiosk, progress and gradings, family-facing pages (booking a trial), messages and automations (Phase 7, switched off until wording is approved), the GHL and EFC Aquila connectors, and porting the rest of ADA Hub's screens.
- Turn ADA Hub into the School OS: `school_id` on every row, the school's own name, logo and colours, and a settings screen for programs, terms or rolling start, and plans.
- Modules can be switched on or off per school: trials and close the sale, holds and cancels with signing, absent follow-up, check-in kiosk, progress and gradings, messages and automations.
- Connectors: GHL (contacts, texts) and EFC Aquila (members). Families pay through the school's own provider.
- A new school is set up in about an hour: intake form, connect GHL, import members, approve message wording.
- **Done when:** one client school (not AMA or Ascendance) runs its trials and absent follow-up in the School OS for 2 weeks.

### Phase 7: the template library (ongoing) — first part built 16 Dec 2026
- **Built:** MAM writes message flows and event kits (versions kept); a school on the School OS installs its own copy, switched off; its owner/admin edits the wording, approves it and switches it on; changed wording loses its approval; no emoji (checked by the database); event kits have a date and a run sheet. The 9 starting templates are drafts for MAM to check and publish.
- **Still to do:** sending (through each school's GHL, so nothing sends yet), event booking pages and rosters (need the family-facing pages), the AI receptionist template, and the Employment Pack Builder.
- Event modules to install: holiday camp (week 34), Parents' Night Out, prep or grading sessions, birthday parties. Each comes with its booking page, roster and messages.
- Message flows to install: trial texts, after-trial follow-up, absent, cancel save, win-back. Every one installs **switched off**, and the school approves the wording before it sends.
- An AI receptionist template (from AMA's) filled in from the school's settings. It stays in test mode until the owner approves the script.
- The Employment Pack Builder is moved into the School OS so each school keeps its packs in one place (it uses the same token idea as the AMA hub's `epbToken_`).

### Phase 8: MAM's own billing (about 1 week) — built 16 Dec 2026 (waits for Stripe keys and webhooks, so not yet tried with real payments; D4 still open)
- As built: `subscriptions` per school (Stripe, GHL or kept by hand), Stripe Checkout and the portal through `mb-billing`, and `mb-billing-hook` for Stripe events and GHL orders. A GHL order for a set-up product gives the buyer that course; Stripe payments update the school's billing status (Platinum course access still follows the school's plan).
- Stripe Checkout and the customer portal for Platinum and each program; a webhook updates `subscriptions` and `enrolments`, so access starts and stops by itself.
- The coach view shows billing status next to each client (paid, past due, cancelled).
- Moving existing MAM payments out of GHL is decision D4.

### MAM Hub version 1 (Mark's brief) — built 17 Dec 2026
- The school's view is now the hub: the brain with every module around it, lit when the school has it. MAM switches modules on as they are built; schools start them themselves (Stripe, with free trials and founding prices) or ask about them.
- Setup wizard, Instructor Hub, Admin Hub, typed-in weekly scorecards with owner targets and rewards, the owner's view of who is trained, MAM's hub content and a monthly summary on Clients. No student data (added later, see below). Installable on a phone.
- D4 answered: GHL keeps selling, but **Stripe is the access switch**: its events unlock and lock modules for sales made in GHL too, matched to a school by the buyer's email (a new buyer gets a new school).
- One Supabase project and one app for MAM and every school (roles decide what each person sees). AMA OS and ADA Hub stay separate.
- The School OS is parked: hidden unless MAM has set a school to it.
- Next: content (MAM checks and publishes the starter drafts, adds the course videos), SMS sign-in, push notifications, the AI help assistant, then the next modules (Grading, Member Hub app).

### Hubs built out end to end (after AMA OS) — built 17 Dec 2026
- **Admin Hub** now runs the front desk from first enquiry to the end of a membership: fact finding and trial booking from the school's timetable, trial outcomes and follow-up calls, digital enrolment with terms and a signature, the family card, holds checked against the school's rules, and cancellations with the save conversation and notice worked out. Billing stays in each school's own provider: staff mark when they have set it up, paused or stopped it.
- **Instructor Hub** adds the curriculum by program and belt, instructor records (level, WWCC, first aid, onboarding, sign-offs, class audits), monthly themes, and safety (numbers, protocol, incident reports).
- Everything the school says or charges is set by the owner in Settings; the starting wording and lists are generic examples, with no AMA names or figures.
- Families fill in forms on a page under the school's own brand (`family.html`, through `mb-family`). Links are sent by staff from their own phone or email; MAM Hub still sends nothing itself.
- This is the first time hubs hold student data, so it follows School OS: only the school's own team can read it; MAM can't.
- Next: send the links through the school's GHL once wording is approved, grading from the curriculum, and the Member Hub app.

**Not built:** a replacement for the Skool community. Skool stays, and Mentor Brain links to it.

## 7. Decisions for Mark
- **D1. One shared School OS or one per school?** Recommended: one shared project with `school_id` (one deploy, cheap, quick to add a school). The other way: a copy per school, as ADA Hub is today (fully separate, but every update is deployed once per school).
- **D2. Which clients use the School OS?** Platinum only, or any client who pays for it as an add-on?
- **D3. Which numbers count?** Is the Phase 2 list right, and what makes a school "healthy"?
- **D4. Payments.** Keep MAM's sales in GHL payments, or move subscriptions to Stripe (Phase 8)?
- **D5. Courses.** Move all of them out of GHL, or start with Instructor Academy?
- **D6. Names.** "The Mentor Brain" for MAM's side, and what name school owners see for the School OS.
- **D7. Pilot schools.** Which 1 or 2 client schools try Phases 3 to 6 first?

## 8. Not checked yet
- The program list, prices and pages on martialartsmentors.com (blocked from the build sandbox).
- How many client schools MAM has, and which management software each one uses (EFC, Spark, other).
- Whether Business Mastery has a fixed number of weeks and where its videos live today.

## 9. Suggested first two weeks
1. Mark answers D1, D3 and D7.
2. Phase 0, then Phase 1 with typed-in numbers. Mark uses the call page on his real calls in week 2.
3. Start Phase 2: the comparison dashboard and owner scorecards from typed-in numbers.
