-- Phase 6 (first part): the School OS for client schools. A school MAM has switched to the School OS (schools.connection =
-- 'native') runs its trials, absent follow-up, class roll and members here, under its own name and colours.
-- Family details (students, parents, phone numbers, attendance, follow-up notes) are readable only by the school's own team:
-- there is no MAM policy on those tables. MAM sees the school's settings and the weekly numbers the School OS works out
-- (kpi_weekly, source 'native'), nothing else. Nothing is deleted: members are ended, leads are marked lost.
-- Nothing is sent to families from here yet (messages come with the template library, switched off until wording is approved).

-- Is the School OS on for this school?
create or replace function public.os_on(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from schools where id = p_school and connection = 'native' and status <> 'ended')
$$;
-- Can the caller use this school's School OS? (its own team only; MAM staff are not let in by their MAM role)
create or replace function public.os_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select os_on(p_school) and in_school(p_school)
$$;
revoke all on function public.os_on(uuid), public.os_member(uuid) from public, anon;
grant execute on function public.os_on(uuid), public.os_member(uuid) to authenticated;

-- ---------- settings: the school's own name, logo, colours, programs, plans and modules ----------
create table public.os_settings (
  school_id uuid primary key references public.schools(id) on delete cascade,
  brand_name text,                                   -- the name families see (the school's name if empty)
  logo_url text check (logo_url is null or logo_url ~ '^https://'),
  colour text not null default '#1f2937' check (colour ~ '^#[0-9a-fA-F]{6}$'),
  programs text[] not null default '{}',             -- e.g. Little Dragons 3-5, Kids 6-12, Teens and Adults
  plans text[] not null default '{}',                -- e.g. "Twice a week, $45 a week"
  start_style text not null default 'rolling' check (start_style in ('rolling','terms')),
  modules text[] not null default '{trials,absent,roll}' check (modules <@ array['trials','absent','roll']::text[]),
  absent_days int not null default 10 check (absent_days between 5 and 60),
  timezone text not null default 'Australia/Sydney',
  roll_started date,                                 -- the first day the roll was used (set by the database)
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);

-- ---------- students and leads (one row per child or adult student; the parent's details on the same row) ----------
create table public.os_students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  age int check (age between 1 and 99),
  parent_name text,
  phone text,
  email text,
  program text,
  plan text,
  source text,                                       -- where the lead came from (website, Facebook, walk-in, friend)
  -- lead: enquired; booked: trial booked; came: came to the trial; active: member; hold: on hold; ended: cancelled; lost: didn't join
  status text not null default 'lead' check (status in ('lead','booked','came','active','hold','ended','lost')),
  trial_at timestamptz,
  joined_on date,
  ended_on date,
  reason text,                                       -- why they ended, went on hold or didn't join
  last_seen date,                                    -- last class, from the roll
  next_step text,
  next_on date,
  notes text,
  imported boolean not null default false,           -- came in from an import: not counted as a new lead or join this week
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index os_students_school on public.os_students(school_id, status);

-- What happened and when (written by the database when a status changes); the weekly numbers are counted from these.
create table public.os_events (
  id bigint generated always as identity primary key,
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.os_students(id) on delete cascade,
  kind text not null check (kind in ('lead','booked','came','active','back','hold','ended','lost')),
  at timestamptz not null default now(),
  by uuid references public.people(id) on delete set null
);
create index os_events_school on public.os_events(school_id, at);

-- The class roll: one row per student per day they trained.
create table public.os_checkins (
  student_id uuid not null references public.os_students(id) on delete cascade,
  day date not null,
  school_id uuid not null references public.schools(id) on delete cascade,
  by uuid references public.people(id) on delete set null,
  at timestamptz not null default now(),
  primary key (student_id, day)
);
create index os_checkins_school on public.os_checkins(school_id, day);

-- Follow-up calls and messages the team made (trial follow-up, absent calls). A record only: nothing is sent from here.
create table public.os_followups (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.os_students(id) on delete cascade,
  kind text not null default 'other' check (kind in ('trial','absent','other')),
  outcome text not null check (outcome in ('talked','message','no_answer','coming_back','not_coming')),
  note text,
  by uuid references public.people(id) on delete set null,
  at timestamptz not null default now()
);
create index os_followups_student on public.os_followups(student_id, at desc);

alter table public.os_settings enable row level security;
alter table public.os_students enable row level security;
alter table public.os_events enable row level security;
alter table public.os_checkins enable row level security;
alter table public.os_followups enable row level security;

-- Settings: the school's team and MAM read them; the school's owner/admin write them.
create policy os_settings_read on public.os_settings for select to authenticated using (is_mam() or in_school(school_id));
create policy os_settings_write on public.os_settings for insert to authenticated
  with check (os_on(school_id) and school_role(school_id) in ('owner','admin'));
create policy os_settings_update on public.os_settings for update to authenticated
  using (os_on(school_id) and school_role(school_id) in ('owner','admin')) with check (os_on(school_id) and school_role(school_id) in ('owner','admin'));

-- Family details: the school's own team only. Anyone on the team can add and update (front desk and instructors run the
-- roll and the trials); nobody deletes. Events are written only by the database.
create policy os_students_read on public.os_students for select to authenticated using (os_member(school_id));
create policy os_students_insert on public.os_students for insert to authenticated with check (os_member(school_id));
create policy os_students_update on public.os_students for update to authenticated using (os_member(school_id)) with check (os_member(school_id));
create policy os_events_read on public.os_events for select to authenticated using (os_member(school_id));
create policy os_checkins_read on public.os_checkins for select to authenticated using (os_member(school_id));
create policy os_checkins_insert on public.os_checkins for insert to authenticated with check (os_member(school_id));
-- A tick on the roll can be taken back the same day (a mistap), and only that day.
create policy os_checkins_undo on public.os_checkins for delete to authenticated
  using (os_member(school_id) and day >= (now() at time zone 'Australia/Sydney')::date - 1);
create policy os_followups_read on public.os_followups for select to authenticated using (os_member(school_id));
create policy os_followups_insert on public.os_followups for insert to authenticated with check (os_member(school_id));

revoke all on public.os_settings, public.os_students, public.os_events, public.os_checkins, public.os_followups from anon;

-- ---------- the weekly numbers, worked out from the School OS for MAM ----------
-- Writes this week's row in kpi_weekly (source 'native'). Counts come from this week's events; active students and
-- absent 2+ weeks are a snapshot as of now, so last week's row keeps the snapshot from the last change made that week.
create or replace function public.os_rollup(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  tz text := coalesce((select timezone from os_settings where school_id = p_school), 'Australia/Sydney');
  d date := (now() at time zone tz)::date;
  wk date := date_trunc('week', d)::date;
  t0 timestamptz := (wk::timestamp at time zone tz);
  t1 timestamptz := ((wk + 7)::timestamp at time zone tz);
  roll boolean := coalesce((select 'roll' = any(modules) from os_settings where school_id = p_school), true);
  roll_from date := (select roll_started from os_settings where school_id = p_school);
  r record;
begin
  if not os_on(p_school) then return; end if;
  select
    (select count(*) from os_students where school_id = p_school and status = 'active') as active_students,
    count(*) filter (where kind = 'booked') as trials_booked,
    count(*) filter (where kind = 'came') as trials_shown,
    count(*) filter (where kind = 'active') as joined,
    count(*) filter (where kind = 'ended') as cancels,
    count(*) filter (where kind = 'hold') as holds,
    -- only once the roll has been used for 2 weeks, or every member would look absent
    case when roll and roll_from <= d - 14 then (select count(*) from os_students where school_id = p_school and status = 'active'
                          and greatest(coalesce(last_seen, joined_on, roll_from), roll_from) < d - 14) end as absent_2w
  into r from os_events where school_id = p_school and at >= t0 and at < t1;
  insert into kpi_weekly (school_id, week_start, active_students, trials_booked, trials_shown, joined, cancels, holds, absent_2w, source, entered_by, entered_at)
  values (p_school, wk, r.active_students, r.trials_booked, r.trials_shown, r.joined, r.cancels, r.holds, r.absent_2w, 'native', null, now())
  on conflict (school_id, week_start) do update set
    active_students = excluded.active_students, trials_booked = excluded.trials_booked, trials_shown = excluded.trials_shown,
    joined = excluded.joined, cancels = excluded.cancels, holds = excluded.holds, absent_2w = excluded.absent_2w,
    source = 'native', entered_by = null, entered_at = now();
end $$;
revoke all on function public.os_rollup(uuid) from public, anon, authenticated;

-- The school's team can ask for the numbers to be worked out again (for example on a Monday before anything has changed).
create or replace function public.os_numbers_now(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not os_member(p_school) then raise exception 'Not your school.'; end if;
  perform os_rollup(p_school);
end $$;
revoke all on function public.os_numbers_now(uuid) from public, anon;
grant execute on function public.os_numbers_now(uuid) to authenticated;

-- ---------- what the database does when a student changes ----------
create or replace function public.os_students_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tz text := coalesce((select timezone from os_settings where school_id = new.school_id), 'Australia/Sydney');
  d date := (now() at time zone tz)::date;
begin
  if tg_op = 'UPDATE' then
    if new.school_id <> old.school_id then raise exception 'A student can''t be moved to another school.'; end if;
    new.created_at := old.created_at; new.imported := old.imported;
  end if;
  new.updated_at := now(); new.updated_by := my_person_id();
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status = 'active' and new.joined_on is null then new.joined_on := d; end if;
    if new.status = 'active' then new.ended_on := null; end if;
    if new.status = 'ended' and new.ended_on is null then new.ended_on := d; end if;
    if new.status in ('lead','booked','came') then new.joined_on := null; new.ended_on := null; end if;
  end if;
  return new;
end $$;
create trigger os_students_stamp before insert or update on public.os_students for each row execute function public.os_students_stamp();

create or replace function public.os_students_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    -- Imported students aren't counted as new leads or joins this week.
    if not (tg_op = 'INSERT' and new.imported) then
      insert into os_events (school_id, student_id, kind, by)
      values (new.school_id, new.id, case when tg_op = 'UPDATE' and old.status = 'hold' and new.status = 'active' then 'back' else new.status end, my_person_id());
    end if;
  end if;
  perform os_rollup(new.school_id);
  return null;
end $$;
create trigger os_students_after after insert or update on public.os_students for each row execute function public.os_students_after();

-- A tick on the roll: stamps who and when, moves last_seen, and a booked trial who turns up has come to the trial.
create or replace function public.os_checkins_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.by := my_person_id(); new.at := now();
  if (select school_id from os_students where id = new.student_id) is distinct from new.school_id then raise exception 'That student is at another school.'; end if;
  return new;
end $$;
create trigger os_checkins_stamp before insert on public.os_checkins for each row execute function public.os_checkins_stamp();
create or replace function public.os_checkins_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into os_settings (school_id, roll_started) values (new.school_id, new.day)
    on conflict (school_id) do update set roll_started = least(coalesce(os_settings.roll_started, excluded.roll_started), excluded.roll_started);
    update os_students set last_seen = greatest(coalesce(last_seen, new.day), new.day),
      status = case when status = 'booked' then 'came' else status end
    where id = new.student_id;
  else
    update os_students set last_seen = (select max(day) from os_checkins where student_id = old.student_id) where id = old.student_id;
  end if;
  return null;
end $$;
create trigger os_checkins_after after insert or delete on public.os_checkins for each row execute function public.os_checkins_after();

create or replace function public.os_settings_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now(); new.updated_by := my_person_id();
  -- roll_started is the database's to set (from the roll); a settings save can't change it
  if pg_trigger_depth() = 1 then new.roll_started := case when tg_op = 'UPDATE' then old.roll_started end; end if;
  return new;
end $$;
create trigger os_settings_stamp before insert or update on public.os_settings for each row execute function public.os_settings_stamp();

create or replace function public.os_followups_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.at := now(); new.by := my_person_id();
  if (select school_id from os_students where id = new.student_id) is distinct from new.school_id then raise exception 'That student is at another school.'; end if;
  return new;
end $$;
create trigger os_followups_stamp before insert on public.os_followups for each row execute function public.os_followups_stamp();

revoke all on function public.os_students_stamp(), public.os_students_after(), public.os_checkins_stamp(), public.os_checkins_after(),
  public.os_settings_stamp(), public.os_followups_stamp() from public, anon, authenticated;

-- A school on the School OS doesn't type its numbers in any more: the typed-numbers policies already only allow source 'typed',
-- and a native row can't be changed by the school.

-- Record this file as applied for scripts/migrate.sh (it was applied through the Supabase connector).
create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0007_school_os.sql') on conflict do nothing;
