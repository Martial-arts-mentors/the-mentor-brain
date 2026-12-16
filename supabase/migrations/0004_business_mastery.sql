-- Phase 3: Business Mastery weeks and each school's work on them (the owner portal).
-- MAM owners/admins write the weeks. Signed-in school people read published weeks. A school's owner/admin fills in the
-- worksheet, ticks the to-do list and marks a week implemented; MAM coaches read it all and leave a coach's note.

-- ---------- the curriculum: one row per week ----------
create table public.bm_weeks (
  week int primary key check (week > 0),
  title text not null,
  video_url text,
  lesson text not null default '',
  worksheet text[] not null default '{}',   -- questions the owner answers
  todo text[] not null default '{}',        -- "what to do this week"
  module text,                              -- the School OS module this week switches on (for example holiday_camp), later
  published boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);

-- ---------- a school's work on a week ----------
create table public.bm_progress (
  school_id uuid not null references public.schools(id) on delete cascade,
  week int not null check (week > 0),
  status text not null default 'started' check (status in ('started','implemented')),
  answers jsonb not null default '{}'::jsonb,   -- keyed by the question's text
  todo_done text[] not null default '{}',       -- the to-do items ticked, by their text
  note text,                                    -- the owner's note when they mark it implemented
  implemented_at timestamptz,
  implemented_by uuid references public.people(id) on delete set null,
  coach_note text,                              -- MAM's reply; only MAM changes it
  coach_note_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null,
  primary key (school_id, week)
);
create index bm_progress_updated on public.bm_progress(school_id, updated_at desc);

-- ---------- row level security ----------
alter table public.bm_weeks enable row level security;
alter table public.bm_progress enable row level security;

create policy bm_weeks_read on public.bm_weeks for select to authenticated using (is_mam() or (published and my_person_id() is not null));
create policy bm_weeks_write on public.bm_weeks for all to authenticated using (is_mam_admin()) with check (is_mam_admin());

create policy bm_progress_mam on public.bm_progress for all to authenticated using (is_mam()) with check (is_mam());
create policy bm_progress_school_read on public.bm_progress for select to authenticated using (in_school(school_id));
create policy bm_progress_school_insert on public.bm_progress for insert to authenticated
  with check (school_role(school_id) in ('owner','admin'));
create policy bm_progress_school_update on public.bm_progress for update to authenticated
  using (school_role(school_id) in ('owner','admin')) with check (school_role(school_id) in ('owner','admin'));

-- Stamps who changed what; keeps the coach's note MAM's; and when a school marks the week it is on implemented,
-- moves the school on to the next week.
create or replace function public.bm_progress_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare was text := case when tg_op = 'UPDATE' then old.status else null end;
begin
  if not is_mam() then
    if tg_op = 'INSERT' then new.coach_note := null; new.coach_note_at := null;
    elsif new.coach_note is distinct from old.coach_note or new.coach_note_at is distinct from old.coach_note_at
       or new.school_id is distinct from old.school_id or new.week is distinct from old.week then
      raise exception 'Only Martial Arts Mentors can change that.';
    end if;
  elsif tg_op = 'INSERT' and new.coach_note is not null or tg_op = 'UPDATE' and new.coach_note is distinct from old.coach_note then
    new.coach_note_at := now();
  end if;
  new.updated_at := now();
  new.updated_by := my_person_id();
  if new.status = 'implemented' and was is distinct from 'implemented' then
    new.implemented_at := now(); new.implemented_by := my_person_id();
    update schools set bm_week = new.week + 1 where id = new.school_id and (bm_week is null or bm_week = new.week);
  elsif new.status = 'started' then
    new.implemented_at := null; new.implemented_by := null;
  else
    new.implemented_at := old.implemented_at; new.implemented_by := old.implemented_by;
  end if;
  if tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  return new;
end $$;
create trigger bm_progress_stamp before insert or update on public.bm_progress for each row execute function public.bm_progress_stamp();
revoke all on function public.bm_progress_stamp() from public, anon, authenticated;

create or replace function public.bm_weeks_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.updated_at := now(); new.updated_by := my_person_id(); return new; end $$;
create trigger bm_weeks_stamp before insert or update on public.bm_weeks for each row execute function public.bm_weeks_stamp();
revoke all on function public.bm_weeks_stamp() from public, anon, authenticated;

revoke all on public.bm_weeks, public.bm_progress from anon;

-- Record this file as applied for scripts/migrate.sh (it was applied through the Supabase connector).
create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0004_business_mastery.sql') on conflict do nothing;
