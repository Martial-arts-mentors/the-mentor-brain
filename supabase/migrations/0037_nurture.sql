-- Nurture emails to Business Mastery members about the programs they don't have yet (Instructor Academy, Sales Lab, 1:1).
-- Run by the hub, sent through MAM's GoHighLevel (so they come from MAM's own address and show in the contact's conversation).
-- Who gets them comes from MAM's GHL tags, read fresh at each run. Off until MAM switches it on (settings 'nurture').
-- A member who replies "interested" or taps the button in the email shows on MAM's Nurture page and MAM's phones.

create table if not exists public.nurture_emails (
  key text primary key,
  name text not null,
  has_tags text[] not null default '{}',   -- a contact with any of these tags already has the program: this email is skipped
  subject text not null,
  body text not null,                      -- plain text; {first name} is filled in; a blank line starts a new paragraph
  sort int not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);

create table if not exists public.nurture_sends (
  id uuid primary key default gen_random_uuid(),
  contact_id text not null,                -- MAM's GHL contact
  name text,
  email text,
  email_key text not null references public.nurture_emails(key) on update cascade,
  status text not null check (status in ('sent', 'failed', 'test')),
  error text,
  token uuid not null default gen_random_uuid() unique,  -- in the email's links; nothing else about the person is in them
  sent_at timestamptz not null default now(),
  interested_at timestamptz,
  interested_via text check (interested_via in ('button', 'reply')),
  reply_checked_at timestamptz,
  handled_at timestamptz,
  handled_by uuid references public.people(id) on delete set null
);
create index if not exists nurture_sends_contact on public.nurture_sends(contact_id, sent_at desc);

-- Everyone the nurture has seen, when it first saw them, and anyone MAM (or the person) has taken out.
create table if not exists public.nurture_people (
  contact_id text primary key,
  name text,
  email text,
  first_seen timestamptz not null default now(),
  skip boolean not null default false,
  skip_note text,
  skipped_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.nurture_emails enable row level security;
alter table public.nurture_sends enable row level security;
alter table public.nurture_people enable row level security;
drop policy if exists nurture_emails_read on public.nurture_emails;
create policy nurture_emails_read on public.nurture_emails for select to authenticated using (is_mam());
drop policy if exists nurture_emails_write on public.nurture_emails;
create policy nurture_emails_write on public.nurture_emails for update to authenticated using (is_mam_admin()) with check (is_mam_admin());
drop policy if exists nurture_sends_read on public.nurture_sends;
create policy nurture_sends_read on public.nurture_sends for select to authenticated using (is_mam());
drop policy if exists nurture_sends_handle on public.nurture_sends;
create policy nurture_sends_handle on public.nurture_sends for update to authenticated using (is_mam()) with check (is_mam());
drop policy if exists nurture_people_read on public.nurture_people;
create policy nurture_people_read on public.nurture_people for select to authenticated using (is_mam());
drop policy if exists nurture_people_write on public.nurture_people;
create policy nurture_people_write on public.nurture_people for update to authenticated using (is_mam_admin()) with check (is_mam_admin());

-- Off to start with. MAM switches it on from the Nurture page.
insert into public.settings (key, value) values ('nurture', jsonb_build_object(
  'on', false,
  'audience_tags', jsonb_build_array('mam - 48w business mastery - access'),
  'exclude_tags', jsonb_build_array('do not email mentors stuff', 'mam - business mastery - revoke access', 'mam - business mastery - team access revoked'),
  'first_after_days', 14,
  'gap_days', 42,
  'per_run', 30))
on conflict (key) do nothing;

-- The three emails as Mark approved them (23 Dec 2026). MAM can edit them on the Nurture page.
insert into public.nurture_emails (key, name, has_tags, subject, body, sort) values
('instructor_academy', 'Instructor Academy',
 array['mam - instructor academy - access', 'mam - instructor academy - team member'],
 'Who teaches your classes when you''re not on the floor?',
 'Hi {first name},

When the owner is the best instructor in the building, the school grows only as far as the owner''s week stretches.

That''s why we run Instructor Academy. Every week your instructors join us live for a session on running a class: class flow, managing the mat, giving feedback that keeps students coming back, and stepping up as leaders. They get the recordings and resources too, so new staff can catch up in their own time.

The schools that grow fastest in Business Mastery usually have a team that teaches the way the owner would.

If you''d like to know how it would work for your team, just reply "interested" and we''ll be in touch.

Mark and Hakan', 10),
('sales_lab', 'Sales Lab',
 array['mam - sales lab - access', 'mam - sales lab - team member'],
 'The call that decides whether they join',
 'Hi {first name},

Most of the growth we see in schools comes from the same place: what happens between the enquiry and the first payment. That covers the booking call, the trial and the enrolment conference.

Sales Lab is where your front desk and instructors practise exactly that, live with us every Friday. We role-play real calls, work through the objections your team hears every week, and tighten up fact-finding and closing until it feels natural.

If your team is booking trials but not enough of them are joining, Sales Lab is built for that.

Reply "interested" and we''ll send you the details.

Mark and Hakan', 20),
('one_to_one', '1:1 mentoring',
 array['1:1 & 48 weeks'],
 'A plan built just for your school',
 'Hi {first name},

On Thursdays we teach the systems every school needs. Some owners want more: a weekly session with us looking only at their numbers, their team and their next move.

That''s our 1:1 mentoring. Each week we review last week''s actions, work on what matters most right now, and send you a written recap with your next steps. Over the year you can see everything you''ve put in place and what it''s done for your numbers.

Of everything we run, 1:1 is the program where our clients see the most growth. Having us in your corner every week means the plan actually gets done: someone is checking in, keeping you accountable and making sure nothing slips.

We keep a small number of 1:1 places so we can give each school proper time.

If you''d like to talk about whether it''s the right next step for you, reply "interested".

Mark and Hakan', 30)
on conflict (key) do nothing;

-- ---------- the daily run ----------
-- pg_cron calls the mb-nurture-hook function every morning (9am Sydney in summer, 8am in winter). The call carries a key
-- that is made here and never leaves the database: nobody types or copies it.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create schema if not exists mb_admin;
create table if not exists mb_admin.cron_keys (name text primary key, secret text not null);
insert into mb_admin.cron_keys (name, secret) values ('daily', encode(gen_random_bytes(24), 'hex')) on conflict (name) do nothing;
revoke all on mb_admin.cron_keys from public, anon, authenticated;

create or replace function public.cron_key_ok(p_name text, p_secret text) returns boolean
language sql security definer set search_path = '' stable as $$
  select exists (select 1 from mb_admin.cron_keys k where k.name = p_name and k.secret = p_secret and length(p_secret) >= 32);
$$;
revoke all on function public.cron_key_ok(text, text) from public, anon, authenticated;
grant execute on function public.cron_key_ok(text, text) to service_role;

do $$ begin
  perform cron.unschedule('mam-daily') where exists (select 1 from cron.job where jobname = 'mam-daily');
  perform cron.schedule('mam-daily', '0 22 * * *', $job$
    select net.http_post(
      url := 'https://cicdhquuwkxwmkshtkzg.supabase.co/functions/v1/mb-nurture-hook',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select secret from mb_admin.cron_keys where name = 'daily')),
      body := '{"act":"daily"}'::jsonb,
      timeout_milliseconds := 60000);
  $job$);
end $$;
