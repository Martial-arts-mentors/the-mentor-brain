# Working on MAM Hub (read this first)

Mark and Hakan both change this app, often at the same time, usually through Claude. These rules keep the live hub
(https://hub.martialartsmentors.com, deployed from `main`) safe and stop us overwriting each other.

## The routine for every change
1. **Start from the latest `main`** on a new branch named for who and what: `hakan-referrals`, `mark-recaps`.
   Never commit straight to `main` (it is protected: changes reach it only through a pull request).
2. **Check it on the preview.** Every pushed branch gets its own copy at
   `https://<branch-name>.the-mentor-brain.pages.dev/?demo=1` (sample data, nothing sent). Look at it as a MAM owner
   and as a school owner ("View as" in the demo bar), on a computer and a phone.
3. **Open a pull request into `main`** with a plain-English description of what changed and why.
4. **Merge only when it's agreed to go live.** Merging deploys the site and runs any new database migrations on the
   live database. Say so in the pull request if it has a migration.
5. **Keep branches short.** Merge or update from `main` at least every few days so the two of us don't drift apart.

## Things that need extra care
- **Database changes** are numbered files in `supabase/migrations/` (`0035_...sql`). Before adding one, update your
  branch from `main` and take the next free number. Never edit a migration that is already on `main`: add a new one.
  Every new table gets row level security in the same file. Try a new migration inside `begin; ... rollback;` first.
- **Secrets** (Stripe, GHL, Claude, Zoom, webhook keys) live only in Supabase (Edge Functions › Secrets) and Cloudflare.
  Never put a key, password or token in the code, a commit message or a chat. The repository is public.
- **Anything sent to clients** (email, SMS, push wording) is shown to Mark word for word and approved before it can go out.
  No emoji in SMS.
- **Paid client content** (courses, Business Mastery weeks) is never deleted or changed without Mark's OK.
- **Don't publish AMA's own numbers** in MAM content; use industry numbers.
- **Demo data** (`site/demo/seed.json`) is all made up. When you change it, bump the demo key in `site/db.js`
  (`mentor-brain-demo-vNN`) so browsers load the new sample data.
- **After changing site files**, bump the service worker cache name in `site/sw.js` (`mamhub-vNN`) so phones get the new version.
- **Before a pull request**: `node -e "new Function(require('fs').readFileSync('site/app.js','utf8'))"` must pass, and the
  security tests in `tests/security/` should still pass if you touched the database.

## Where things are
See `README.md` for every screen and `docs/BUILD-PLAN.md` for the plan. The app is plain HTML/CSS/JS in `site/`
(no build step); edge functions are in `supabase/functions/`.
