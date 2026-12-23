-- 1:1 recaps and team activity.
--
-- Recaps: after a 1:1, the Zoom recording's transcript (or the coach's notes) becomes a written recap for the school:
-- the win, what was coached, the numbers, the work to tick off before next time, what to bring, and the next session.
-- Claude drafts it; a MAM coach reads it, edits it and approves it. Only approved recaps on finished calls reach the school.
-- Transcripts stay with MAM: they live in call_recordings, which only MAM can read.
--
-- Activity: each page a school's people open in the hub, so MAM (and the school's owner, or anyone the owner lets see
-- everyone's records) can see who is using what. Lessons, quizzes, practice calls and Business Mastery are recorded already.

alter table public.calls
  add column if not exists recap jsonb,
  add column if not exists recap_status text not null default 'none' check (recap_status in ('none','draft','approved')),
  add column if not exists recap_at timestamptz,
  add column if not exists recap_by uuid references public.people(id) on delete set null,
  add column if not exists source text not null default 'manual' check (source in ('manual','zoom'));

-- The school's recurring 1:1 Zoom meeting, so a recording finds its school.
alter table public.schools add column if not exists zoom_meeting_id text;

create table if not exists public.call_recordings (
  id uuid primary key default gen_random_uuid(),
  call_id uuid references public.calls(id) on delete set null,
  school_id uuid references public.schools(id) on delete set null,
  zoom_meeting_id text,
  zoom_uuid text unique,
  topic text,
  host_email text,
  started_at timestamptz,
  minutes int,
  transcript text,
  status text not null default 'received' check (status in ('received','unmatched','matched','drafted','failed')),
  error text,
  created_at timestamptz not null default now()
);
create index if not exists call_recordings_call on public.call_recordings (call_id);
alter table public.call_recordings enable row level security;
drop policy if exists call_recordings_mam on public.call_recordings;
create policy call_recordings_mam on public.call_recordings for all to authenticated using (is_mam()) with check (is_mam());
revoke all on public.call_recordings from anon;

create table if not exists public.activity (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.people(id) on delete cascade,
  school_id uuid references public.schools(id) on delete cascade,
  area text not null check (length(area) <= 60),
  label text not null check (length(label) <= 160),
  ref text check (length(ref) <= 200),
  at timestamptz not null default now()
);
create index if not exists activity_school_at on public.activity (school_id, at desc);
create index if not exists activity_person_at on public.activity (person_id, at desc);
alter table public.activity enable row level security;
drop policy if exists activity_insert on public.activity;
drop policy if exists activity_read on public.activity;
-- People only add their own visits, and only at their own schools.
create policy activity_insert on public.activity for insert to authenticated
  with check (person_id = my_person_id() and (school_id is null or in_school(school_id)));
-- MAM sees everyone; a person sees their own; at a school, those who may see everyone's records see that school's.
create policy activity_read on public.activity for select to authenticated
  using (is_mam() or person_id = my_person_id() or (school_id is not null and has_perm(school_id, 'records')));
revoke all on public.activity from anon;
grant select, insert on public.activity to authenticated;
grant select, insert, update, delete on public.call_recordings to authenticated;

-- Push notifications: each device someone turned notifications on for, and what they want to hear about.
-- topics: replies (to their posts and threads), answers (mentor answers and approvals), questions (MAM: new questions),
-- recaps (a 1:1 recap is ready).
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  topics text[] not null default array['replies','answers','questions','recaps'],
  device text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_person on public.push_subscriptions (person_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all to authenticated
  using (person_id = my_person_id()) with check (person_id = my_person_id());
revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- The signing keys for push. Made by the edge functions the first time; no policies, so only the service role reads them.
create table if not exists public.push_keys (
  id int primary key check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);
alter table public.push_keys enable row level security;
revoke all on public.push_keys from anon, authenticated;
