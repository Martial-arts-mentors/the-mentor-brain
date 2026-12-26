# MAM Hub (the repo is still called the-mentor-brain)

The system Martial Arts Mentors runs its coaching business on, and the hub its client schools sign in to: client schools,
coaching calls, Business Mastery progress, courses, Sales Lab practice, and version 1 of the school's MAM Hub (Mark's brief:
setup wizard, Instructor Hub, Admin Hub, self-checkout). The School OS for client schools is built but parked: it only shows
for a school MAM has already set to "School OS". It is built from the same parts as AMA OS
(`australian-martial-arts/ama-os`) and ADA Hub (`ADA-hub-better/hub`). The plan: [`docs/BUILD-PLAN.md`](docs/BUILD-PLAN.md).

The site: https://hub.martialartsmentors.com/ (Cloudflare Pages, deploys from `main`; also at https://the-mentor-brain.pages.dev/).

**Try it without signing in:** open the site with `?demo=1` (sample schools and people, stored only in that browser,
nothing is sent). Use "View as" in the demo bar to see it as a MAM owner or as a school owner.

## What is built (Phases 0, 1, 3, 4, 5, 8, the first parts of 6 and 7, and MAM Hub version 1)
| Screen | Who | What it's for |
|---|---|---|
| My Hub | School people (they land on Today) | The brain: every MAM module around it. The ones the school has are lit and open; the rest can be started (Plans) or asked about; ones MAM hasn't built say so. A setup nudge until setup is finished, and who's trained across both hubs (owners/admins) |
| Setup | A school's owner/admin | About 20 minutes: school name, logo and colour; programs and ages; belt ranks; staff (added straight onto the team); invites by text or email from the owner's own phone; choose a plan |
| Instructor Hub | Owner, admins, instructors (school has the hub) | Lesson plans copied from MAM's and changed freely by the owner, with the month's theme on top; **Curriculum**: each program's belts with the moves (and video links) for each, minimum classes and the next belt, drafts until the owner publishes; **Training**: the training path plus each instructor's record (level, WWCC number and expiry, first aid expiry, onboarding steps, sign-offs, class audits scored by the owner); **Safety**: the emergency and child-safety numbers and the school's protocol, and incident reports (an instructor sees their own; the owner reviews or voids with a reason); the weekly scorecard; the team |
| Admin Hub | Owner, admins, front desk (school has the hub) | The front desk end to end. **Today**: trials today, unchecked trials, calls due, enrolments to finish, holds and cancellations to deal with, then the checklist. **Trials**: enquiry (fact finding: who, age, why, what they want, how they heard; warns about a family already on file) and booking into a class from the school's timetable (spaces shown); came, no-show, rebook or remove with a reason; follow-up calls with outcomes. **Enrolment**: a digital enrolment link the staff member sends from their own phone or email; the family fills in details, students, health and emergency contact, reads the terms and signs; staff then set up the payment in the school's billing provider and mark it done. **Families**: search, the family card (people, students, trials, calls, enrolment, holds, cancellations). **Holds**: reason and dates, checked against the school's hold rules, approved, signed by the family, then paused and resumed in billing. **Cancellations**: the save conversation (reason, what to offer, what to say), staying or going, notice and last payment worked out, signed by the family, then stopped in billing. Scripts, training and the weekly scorecard as before. Owners/admins also get **Settings** |
| Admin Hub → Settings | A school's owner/admin | Everything the front desk uses, in the school's own words: the timetable (`Mon \| 16:00 \| Kids 6-12 \| 20`), memberships and prices, offers, the billing provider's link, contact details for families, reasons and wording for trials, holds and cancellations, hold and notice rules, the enrolment terms (each change is a new version; a signed form keeps the version it was signed on), curriculum sections, onboarding steps, audit items, monthly themes and the safety numbers |
| Family page (`family.html`) | A school's families, from a link | Enrolment, hold or cancellation form under the school's own name, logo and colour (no MAM branding). The link works for 30 days; drafts save as they go; signing locks the form |
| Quick start | A school's owner/admin, when a module switches on | About 2 minutes per module, using the school's details from setup: add MAM's content for it, see and invite who uses it, and set weekly targets from MAM's suggestions. "Use MAM's defaults and finish" does it in one tap. The module shows "New: set up in 2 minutes" in the brain and on My Hub until it's done; MAM's school page shows modules not set up yet. A new module plugs in with one entry in `QUICK` in `site/app.js` |
| Plans and billing | A school's owner/admin | Their subscriptions; plans to start (with a free trial where set, or a founding price for that school only) through Stripe Checkout; Manage billing or cancel through Stripe's portal |
| Hub content | MAM staff (owners/admins write) | MAM's lesson plan, script and checklist templates (draft or published; "Load MAM's starter drafts" adds 41 to check); the module catalogue; schools' requests about a module |
| Clients | MAM staff | Every client school, worst health first: plan, coach, Business Mastery week, last call, open and overdue actions, health and why; this month's new schools, free trials, cancellations and module requests |
| School page | MAM staff | One school: health reasons, open actions, last 8 weeks of numbers, calls, team, its GHL contact, its hub modules (switch on or off) and setup progress; start a call |
| Coaching call | MAM staff | Agenda from the school's open actions and last 4 weeks of numbers; notes (saved as you type); quick-add actions; Claude suggests a summary and actions that the coach ticks before anything is saved; finish sets the Business Mastery week |
| Actions | MAM staff | Everything open across all schools, overdue first; mine, MAM's, done in the last 14 days |
| Business Mastery | MAM staff (owners/admins write the weeks) | Where every school is up to, who is stuck (no progress for 14+ days), weeks implemented and waiting for a coach's note; the weeks themselves: lesson, video link, worksheet, to-do list, published or draft |
| A school's week | MAM staff and the school | The lesson and video, the worksheet (saved as you type), the to-do list, "Mark implemented" with a note (moves the school on a week), and the coach's note back |
| Courses | MAM staff (owners/admins write courses) | Courses made of modules, lessons (video link and notes) and quizzes; who can take each one (given by MAM, approved request, or included with Platinum); requests to approve; each learner's progress, quiz results, views and certificate |
| Courses (learner) | Everyone signed in | Their courses with progress, lessons with their name over the video, quizzes marked by the database, a printable certificate; "Ask for access" for the rest |
| Practice | Everyone signed in (MAM and school owners/admins write calls) | Sales Lab call practice: Claude plays the parent (easy, normal or hard), the staff member types or speaks, then Claude scores the call against its checklist and the school's own wording. Owners see their team's practice; MAM sees practice by school. Practice only: nothing goes to any family |
| School OS | A school's own team (owners/admins change settings), for schools MAM has set to “School OS” | Under the school's own name, logo and colour: trials (new lead, trial booked, came, joined or didn't), the class roll, absent follow-up with calls logged, members (add, import from a spreadsheet, hold, cancel). Its weekly numbers fill themselves in for MAM. **MAM can't see the families**: only the settings and the numbers. Nothing is sent to families yet |
| Templates | MAM staff (owners/admins write) | MAM's message flows (trial booked, after the trial, absent, cancel save, win-back) and event kits (holiday program for Business Mastery week 34, Parents' Night Out, grading prep, birthday parties); which schools installed each one. Changing a template makes a new version |
| School OS → Templates | A school's owner/admin | Install a copy (it starts switched off), change the wording with a live preview and text count, approve it, then switch it on; event kits get a date and a run sheet to tick. Changing approved wording takes the approval away. No emoji. **Nothing is sent yet**: sending through the school's GHL is the next step |
| People | MAM staff (owners/admins change) | MAM staff and school people; MAM role; who can sign in |
| Programs | MAM staff | MAM's programs (Platinum, Business Mastery, the courses, the Pack Builder) |
| Billing | MAM staff (owners/admins change) | Which plan each school pays for, through Stripe, GHL or by hand, with its status (active, past due, cancelled) and next payment; past due counts against a school's health. Stripe sends changes in itself; only notes and hand-kept rows can be changed here. A school's owner sees its own billing and can open Stripe's own pages to pay or change their card. A GHL order for a set-up product gives the buyer that course |
| Connections | MAM staff (owners/admins change) | MAM's GoHighLevel: location ID and a read-only connection check; billing: whether Stripe and the webhooks are set up, the products, and the last 90 days of billing events |
| My school | School people | This week in Business Mastery, their team's training (owners/admins), their school and team, the actions they've agreed to (they tick them off), finished call summaries, and a 2-minute weekly numbers form (owners/admins) |

**Health** (on Clients and the school page) is worked out from: days since the last call, overdue actions, missing
numbers, active students falling over 4 weeks, fewer than half of trials joining, and no Business Mastery progress for 14+ days.

## How it is built
- `site/`: the whole app, plain HTML/CSS/JS, no build step. Served by Cloudflare Pages (`wrangler.jsonc`).
  - `site/config.js`: Supabase URL and the **publishable** key only (every table is locked by RLS).
  - `site/db.js`: one small data layer over Supabase, or this browser's storage in demo mode. `site/demo/seed.json`: sample data (all made up).
- `supabase/migrations/`: the database. Applied once each by `scripts/migrate.sh` from the "Supabase" workflow.
  - MAM staff (`people.mam_role`) see every school; a school's people see only their own school and its team.
  - Only MAM owners/admins add people, change roles or change settings. Nothing is readable signed out.
  - School OS family details (`os_*` tables) have no MAM policy at all: only people on that school's team read them. Note that a MAM owner/admin can add people to a school's team, and the school sees who is on its team.
- `supabase/functions/mb-ghl/`: bridge to MAM's GHL, read only: a connection check and a copy of the contacts (to link a school to its GHL contact). The token is the Supabase secret `GHL_TOKEN`.
- `supabase/functions/mb-ai/`: Claude call summaries (`claude-opus-5-5`, falls back to another Claude model if a request is declined). Suggests only; the coach ticks what to keep. The key is the Supabase secret `ANTHROPIC_API_KEY`.
- `supabase/functions/mb-billing/`: opens Stripe Checkout or the customer portal for a school (MAM, or that school's owner/admin). Key: Supabase secret `STRIPE_SECRET_KEY`. No card details pass through it.
- `supabase/functions/mb-billing-hook/`: webhooks from Stripe (signature checked with `STRIPE_WEBHOOK_SECRET`) and GHL orders (`?source=ghl`, with `GHL_WEBHOOK_SECRET` in the `x-mam-key` header; `&key=` in the address still works). Deployed without sign-in, as webhooks have none; each event is handled once.
  **Stripe is the access switch.** A sale made in a GHL funnel or order form charges through MAM's Stripe, so Stripe's events unlock, renew and lock a school's modules whichever way it was sold. A subscription Stripe can't tie to a school (one sold in GHL) is matched by the buyer's email to the school they own or run; a new buyer gets a new school with them as owner (plan "trial"; MAM checks the name), so they can sign in with that email and do setup.
- `supabase/functions/mb-email-hook/`: sign-in emails go out through MAM's GHL, not Supabase's mailer. Supabase Auth's "Send Email" hook calls it with the secure link (signed with `SEND_EMAIL_HOOK_SECRET`); it finds the person's GHL contact by email (or makes one tagged `mam-hub`, never changing an existing contact) and sends a MAM Hub email from GHL. Needs the GHL token to have Conversation Messages (edit).
- `supabase/functions/mb-family/`: the family page's only way in. No sign-in: each enrolment, hold or cancellation has its own long random link (30 days). It shows the school's name, logo, colour, terms and prices, saves the enrolment draft, and takes the signature once; nothing else of the school's is reachable. Front desk tables (`fd_*`) and Instructor Hub records (`ih_*`) have no MAM policy, like School OS. A signed form can't be changed.
- `supabase/functions/mb-signup/`: "New school? Start a free trial" on the sign-in page. Makes the school, the owner and their setup, then the app emails a sign-in link. No sign-in needed; a hidden honeypot field, and no more than 30 new schools an hour.
- Modules: `hub_systems` (the catalogue), `school_systems` (MAM switches one on or off for a school, which wins), `program_systems` (which paid programs give which modules). `has_system()` works it out: included, part of Platinum, paid for, or switched by MAM.
- `site/manifest.webmanifest` and `site/sw.js`: MAM Hub installs to a phone's home screen. The service worker only keeps the app's own files; no school data is stored on the phone.
- `supabase/functions/mb-practice/`: Sales Lab practice calls with Claude as the parent, and the score at the end. Scores are written only here, so nobody can change their own; 20 practice calls a day each. Same `ANTHROPIC_API_KEY`.
  - A school's people see only finished calls and their school's actions, and can only tick actions open or done.
- `.github/workflows/`: `supabase.yml` deploys migrations and `mb-*` functions on a push to `main`; `secret-scan.yml` blocks keys.

## Rules (carried over from AMA OS and ADA Hub)
- No secrets in this repository. Keys live in Supabase secrets or GitHub secrets.
- A school's families never see MAM branding. Nothing is sent to anyone without approved wording. No emoji in texts.
- Nothing that matters is deleted: people are turned off, schools are paused or ended.

## Set-up checklist
1. **Supabase:** done. Project "Martial Arts mentors" (`cicdhquuwkxwmkshtkzg`, Sydney); its URL and publishable key are in
   `site/config.js`. Migrations 0001 to 0009 were applied on 16 Dec 2026 and 0010 to 0014 on 17 Dec 2026, and `mb-ghl`, `mb-ai`, `mb-practice`, `mb-billing`, `mb-billing-hook`, `mb-signup`, `mb-email-hook` and `mb-family` deployed, and recorded in `mb_admin.schema_migrations`.
2. **GitHub → Settings → Secrets and variables → Actions:** variable `SUPABASE_PROJECT_REF` = `cicdhquuwkxwmkshtkzg`; secrets `SUPABASE_DB_PASSWORD`
   and `SUPABASE_ACCESS_TOKEN`. Then merge to `main` (or run the "Supabase" workflow) to apply the migrations and deploy the `mb-*` functions.
3. **First owner:** in the Supabase SQL editor run
   `insert into public.people (email, name, mam_role) values ('<owner email>', '<owner name>', 'owner');` (kept out of this repo).
4. **Cloudflare Pages:** done (https://the-mentor-brain.pages.dev/). Framework None, build command empty, output directory `site`.
5. **Supabase → Authentication → URL configuration:** Site URL = https://hub.martialartsmentors.com, and add both it and the pages.dev address to Redirect URLs.
6. **MAM's GHL:** make a private integration (View Contacts, Edit Contacts, View Opportunities), add the token as the Supabase
   secret `GHL_TOKEN`, then Connections → enter the location ID → Check connection.
7. **Claude call summaries:** add an Anthropic API key as the Supabase secret `ANTHROPIC_API_KEY` (Edge Functions → Secrets).
   Until then everything else on the call page works; "Suggest summary and actions" and Practice just say the key is missing.
8. **Stripe billing:** add the Stripe secret key as the Supabase secret `STRIPE_SECRET_KEY`. In Stripe → Developers → Webhooks add
   `https://cicdhquuwkxwmkshtkzg.supabase.co/functions/v1/mb-billing-hook?source=stripe` with the events `checkout.session.completed`,
   `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` and `invoice.payment_failed`,
   and save its signing secret as `STRIPE_WEBHOOK_SECRET`. Then Connections → Billing → add each Stripe price (its `price_...` ID) and the plan it is for,
   with a free trial and a short description if wanted. For products sold in GHL, add the Stripe price GHL made (Stripe → Product catalogue).
   Programs for the hubs: `instructor_hub`, `admin_hub`, and `core_bundle` (both). Check it once with a real test purchase in GHL:
   the event shows in Connections → Billing events with the school it went to.
9. **GHL orders (optional):** make up a long random key, save it as the Supabase secret `GHL_WEBHOOK_SECRET`, and in a GHL workflow on
   "Order submitted" add a webhook to `https://cicdhquuwkxwmkshtkzg.supabase.co/functions/v1/mb-billing-hook?source=ghl`, with a header `x-mam-key` set to that key.
   Then add each GHL product (its ID or exact name) in Connections → Billing with the course or plan it gives.
10. **Own address:** `hub.martialartsmentors.com` is set up. For another one, add it in Cloudflare Pages → Custom domains, add the CNAME
   it asks for (pointing to `the-mentor-brain.pages.dev`) where the domain's DNS is kept (GHL), then add the new address to
   Supabase → Authentication → URL configuration (Site URL and Redirect URLs). Link "Member login" on the GHL site to it.
11. **Sign-in emails through GHL:** in GHL, give the private integration the extra scope **Edit Conversation Messages** (and View/Edit Contacts), and update `GHL_TOKEN` if GHL issues a new one.
   In Supabase → Authentication → Hooks → **Send Email hook** → HTTPS, URL `https://cicdhquuwkxwmkshtkzg.supabase.co/functions/v1/mb-email-hook`,
   generate the secret, and save it as the Edge Function secret `SEND_EMAIL_HOOK_SECRET` (whole value, starting `v1,whsec_`). Turn the hook on, then sign in once to check.
   To go back to Supabase's own emails, turn the hook off.
12. **Each school, before using enrolment, holds and cancellations:** the owner opens Admin Hub → Settings and fills in the timetable,
   memberships and prices, the billing provider's link (where the family or staff set up payments), contact details, and the
   enrolment terms (written or checked by the school, not MAM). Staff send each link from their own phone or email; MAM Hub sends nothing.
