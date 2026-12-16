-- The Mentor Brain: core schema (Phase 0). People, client schools, who belongs to which school, MAM's programs.
-- Everything is locked by RLS: MAM staff see every school; a school's people see only their own school.
create extension if not exists pgcrypto;

-- ---------- people ----------
-- One row per person. mam_role is set only for Martial Arts Mentors staff (owner, admin, coach).
create table public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email text unique not null check (email = lower(email)),
  name text not null,
  mobile text,
  mam_role text check (mam_role in ('owner','admin','coach')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- client schools ----------
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text,
  plan text not null default 'program' check (plan in ('platinum','program','trial')),
  status text not null default 'active' check (status in ('active','paused','ended')),
  connection text not null default 'none' check (connection in ('none','native','ama_os','ada_hub')),
  started date,
  bm_week int check (bm_week is null or bm_week > 0),
  coach_id uuid references public.people(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

-- A person's role at a school (owner, admin, instructor, desk). One person can belong to several schools.
create table public.school_people (
  school_id uuid not null references public.schools(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  role text not null default 'instructor' check (role in ('owner','admin','instructor','desk')),
  created_at timestamptz not null default now(),
  primary key (school_id, person_id)
);
create index school_people_person on public.school_people(person_id);

-- ---------- MAM's programs ----------
create table public.programs (
  key text primary key,
  name text not null,
  kind text not null check (kind in ('coaching','course','tool')),
  active boolean not null default true,
  sort int not null default 0
);
insert into public.programs (key, name, kind, sort) values
  ('platinum',           'Platinum',                            'coaching', 10),
  ('business_mastery',   'Business Mastery',                    'coaching', 20),
  ('instructor_academy', 'Instructor Academy',                  'course',   30),
  ('sales_lab',          'Sales Lab',                           'course',   40),
  ('ld_curriculum',      'Little Dragons Curriculum',           'course',   50),
  ('ld_resources',       'Little Dragons Instructor Resources', 'course',   60),
  ('staff_onboarding',   'Staff Onboarding',                    'course',   70),
  ('epb',                'Employment Pack Builder',             'tool',     80);

-- ---------- helpers (used by RLS) ----------
create or replace function public.my_person_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from people where user_id = auth.uid() and active limit 1
$$;
create or replace function public.is_mam() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from people where user_id = auth.uid() and active and mam_role is not null)
$$;
create or replace function public.is_mam_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from people where user_id = auth.uid() and active and mam_role in ('owner','admin'))
$$;
create or replace function public.in_school(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from school_people sp join people p on p.id = sp.person_id
                 where sp.school_id = p_school and p.user_id = auth.uid() and p.active)
$$;
create or replace function public.shares_school(p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from school_people a join school_people b on a.school_id = b.school_id
                 where a.person_id = p_person and b.person_id = public.my_person_id())
$$;

-- On sign-in: link the Supabase login to the people row with the same email. Returns null for an email nobody added.
-- There is no "first sign-in becomes owner": the first owner is added straight in the database (kept out of this public repo):
--   insert into public.people (email, name, mam_role) values ('<owner email>', '<owner name>', 'owner');
create or replace function public.link_me() returns people
language plpgsql security definer set search_path = public as $$
declare me people; em text := lower(auth.jwt() ->> 'email');
begin
  if auth.uid() is null or em is null then raise exception 'not signed in'; end if;
  select * into me from people where user_id = auth.uid() and active;
  if found then return me; end if;
  update people set user_id = auth.uid() where email = em and user_id is null and active returning * into me;
  return me;
end $$;
revoke all on function public.link_me() from public, anon;
grant execute on function public.link_me() to authenticated;
revoke all on function public.my_person_id(), public.is_mam(), public.is_mam_admin(), public.in_school(uuid), public.shares_school(uuid) from public, anon;
grant execute on function public.my_person_id(), public.is_mam(), public.is_mam_admin(), public.in_school(uuid), public.shares_school(uuid) to authenticated;

-- ---------- row level security ----------
alter table public.people enable row level security;
alter table public.schools enable row level security;
alter table public.school_people enable row level security;
alter table public.programs enable row level security;

-- people: MAM staff see everyone; others see themselves and the people at their schools. Only MAM owners/admins add or change people.
create policy people_read on public.people for select to authenticated
  using (is_mam() or user_id = auth.uid() or shares_school(id));
create policy people_write on public.people for all to authenticated
  using (is_mam_admin()) with check (is_mam_admin());

-- schools: MAM staff see and change every school; a school's people see their own school.
create policy schools_read on public.schools for select to authenticated
  using (is_mam() or in_school(id));
create policy schools_write on public.schools for all to authenticated
  using (is_mam()) with check (is_mam());

-- school_people: MAM staff manage who belongs where; a school's people see their own school's list.
create policy school_people_read on public.school_people for select to authenticated
  using (is_mam() or in_school(school_id));
create policy school_people_write on public.school_people for all to authenticated
  using (is_mam()) with check (is_mam());

-- programs: anyone signed in can read the list; only MAM owners/admins change it.
create policy programs_read on public.programs for select to authenticated using (true);
create policy programs_write on public.programs for all to authenticated
  using (is_mam_admin()) with check (is_mam_admin());

-- Nothing is readable without signing in.
revoke all on public.people, public.schools, public.school_people, public.programs from anon;
