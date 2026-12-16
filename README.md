# The Mentor Brain

The system Martial Arts Mentors runs its coaching business on: client schools, coaching calls, Business Mastery
progress, courses, Sales Lab practice and a School OS for client schools. It is built from the same parts as AMA OS
(`australian-martial-arts/ama-os`) and ADA Hub (`ADA-hub-better/hub`). The plan: [`docs/BUILD-PLAN.md`](docs/BUILD-PLAN.md).

**Try it without signing in:** open the site with `?demo=1` (sample schools and people, stored only in that browser,
nothing is sent). Use "View as" in the demo bar to see it as a MAM owner or as a school owner.

## What is built (Phase 0)
| Screen | Who | What it's for |
|---|---|---|
| Clients | MAM staff | Every client school: plan, status, coach, Business Mastery week, connected system, team |
| People | MAM staff (owners/admins change) | MAM staff and school people; MAM role; who can sign in |
| Programs | MAM staff | MAM's programs (Platinum, Business Mastery, the courses, the Pack Builder) |
| Connections | MAM staff (owners/admins change) | MAM's GoHighLevel: location ID and a read-only connection check |
| My school | School people | Their school, plan, coach, Business Mastery week and team |

## How it is built
- `site/`: the whole app, plain HTML/CSS/JS, no build step. Served by Cloudflare Pages (`wrangler.jsonc`).
  - `site/config.js`: Supabase URL and the **publishable** key only (every table is locked by RLS).
  - `site/db.js`: one small data layer over Supabase, or this browser's storage in demo mode. `site/demo/seed.json`: sample data (all made up).
- `supabase/migrations/`: the database. Applied once each by `scripts/migrate.sh` from the "Supabase" workflow.
  - MAM staff (`people.mam_role`) see every school; a school's people see only their own school and its team.
  - Only MAM owners/admins add people, change roles or change settings. Nothing is readable signed out.
- `supabase/functions/mb-ghl/`: bridge to MAM's GHL (read-only check for now). The token is the Supabase secret `GHL_TOKEN`.
- `.github/workflows/`: `supabase.yml` deploys migrations and `mb-*` functions on a push to `main`; `secret-scan.yml` blocks keys.

## Rules (carried over from AMA OS and ADA Hub)
- No secrets in this repository. Keys live in Supabase secrets or GitHub secrets.
- A school's families never see MAM branding. Nothing is sent to anyone without approved wording. No emoji in texts.
- Nothing that matters is deleted: people are turned off, schools are paused or ended.

## Set-up checklist
1. **Supabase:** done. Project "Martial Arts mentors" (`cicdhquuwkxwmkshtkzg`, Sydney); its URL and publishable key are in
   `site/config.js`. Migrations 0001 and 0002 were applied on 16 Dec 2026 and recorded in `mb_admin.schema_migrations`.
2. **GitHub → Settings → Secrets and variables → Actions:** variable `SUPABASE_PROJECT_REF` = `cicdhquuwkxwmkshtkzg`; secrets `SUPABASE_DB_PASSWORD`
   and `SUPABASE_ACCESS_TOKEN`. Then merge to `main` (or run the "Supabase" workflow) to apply the migrations and deploy `mb-ghl`.
3. **First owner:** in the Supabase SQL editor run
   `insert into public.people (email, name, mam_role) values ('<owner email>', '<owner name>', 'owner');` (kept out of this repo).
4. **Cloudflare Pages:** framework None, build command empty, output directory `site`.
5. **Supabase → Authentication → URL configuration:** Site URL = the Pages address, and add it to Redirect URLs.
6. **MAM's GHL:** make a private integration (View Contacts, Edit Contacts, View Opportunities), add the token as the Supabase
   secret `GHL_TOKEN`, then Connections → enter the location ID → Check connection.
