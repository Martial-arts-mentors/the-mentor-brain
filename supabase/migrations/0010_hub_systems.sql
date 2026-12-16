-- MAM Hub systems. The hub (Business Mastery, coaching, numbers) is included; each system around it is an upgrade a school
-- has or doesn't: "core" (Instructor Hub, Admin Hub) or "done for you". The live training (Sales Lab, Instructor Academy,
-- 1:1 mentoring) is the people side. MAM switches a system on for a school by hand, or it comes on by itself while the
-- school pays for the program it is linked to, or because the school is on Platinum and the system is part of Platinum.

create table public.hub_systems (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  name text not null,
  blurb text not null default '',
  tier text not null check (tier in ('included','core','dfy','live')),
  program_key text references public.programs(key) on update cascade on delete set null, -- paying for this turns it on
  in_platinum boolean not null default false,                                           -- Platinum schools get it
  active boolean not null default true,
  sort int not null default 0
);

create table public.school_systems (
  school_id uuid not null references public.schools(id) on delete cascade,
  system_key text not null references public.hub_systems(key) on update cascade,
  switched_on boolean not null default true,
  note text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null,
  primary key (school_id, system_key)
);

-- A school owner asking about a system they don't have yet.
create table public.system_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  system_key text not null references public.hub_systems(key) on update cascade,
  person_id uuid references public.people(id) on delete set null default public.my_person_id(),
  message text check (char_length(message) <= 1000),
  status text not null default 'open' check (status in ('open','done')),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid references public.people(id) on delete set null
);
create unique index system_requests_one_open on public.system_requests(school_id, system_key) where status = 'open';

-- Does this school have this system? Included systems: every active school. Otherwise switched on by MAM, paid for, or Platinum.
-- A row switched off by MAM wins over the program and Platinum (so MAM can turn one off).
create or replace function public.has_system(p_school uuid, p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from hub_systems h join schools s on s.id = p_school
    left join school_systems ss on ss.school_id = s.id and ss.system_key = h.key
    where h.key = p_key and h.active and s.status <> 'ended'
      and coalesce(ss.switched_on,
            h.tier = 'included'
            or (h.in_platinum and s.plan = 'platinum')
            or (h.program_key is not null and exists (select 1 from subscriptions b where b.school_id = s.id
                  and b.program_key = h.program_key and b.status in ('active','trialing','past_due'))))
  )
$$;
-- Can the caller use this system at this school? (that school's own team; MAM staff see MAM's side through their own policies)
create or replace function public.can_use(p_school uuid, p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.in_school(p_school) and public.has_system(p_school, p_key)
$$;
revoke all on function public.has_system(uuid, text), public.can_use(uuid, text) from public, anon;
grant execute on function public.has_system(uuid, text), public.can_use(uuid, text) to authenticated;

-- Everything a school has, for the app (MAM, or the school's own people).
create or replace function public.school_systems_now(p_school uuid) returns table (system_key text, has boolean, why text)
language sql stable security definer set search_path = public as $$
  select h.key, public.has_system(p_school, h.key),
    case when ss.switched_on is false then 'switched off by MAM'
         when ss.switched_on then 'switched on by MAM'
         when h.tier = 'included' then 'included'
         when h.in_platinum and s.plan = 'platinum' then 'part of Platinum'
         when h.program_key is not null and exists (select 1 from subscriptions b where b.school_id = s.id and b.program_key = h.program_key
               and b.status in ('active','trialing','past_due')) then 'paid for'
         else null end
  from hub_systems h join schools s on s.id = p_school
  left join school_systems ss on ss.school_id = s.id and ss.system_key = h.key
  where h.active and (public.is_mam() or public.in_school(p_school))
$$;
revoke all on function public.school_systems_now(uuid) from public, anon;
grant execute on function public.school_systems_now(uuid) to authenticated;

alter table public.hub_systems enable row level security;
alter table public.school_systems enable row level security;
alter table public.system_requests enable row level security;

create policy hub_systems_read on public.hub_systems for select to authenticated using (true);
create policy hub_systems_write on public.hub_systems for all to authenticated using (public.is_mam_admin()) with check (public.is_mam_admin());

create policy school_systems_read on public.school_systems for select to authenticated using (public.is_mam() or public.in_school(school_id));
create policy school_systems_write on public.school_systems for insert to authenticated with check (public.is_mam_admin());
create policy school_systems_update on public.school_systems for update to authenticated using (public.is_mam_admin()) with check (public.is_mam_admin());

create policy system_requests_read on public.system_requests for select to authenticated using (public.is_mam() or public.in_school(school_id));
create policy system_requests_ask on public.system_requests for insert to authenticated
  with check (public.school_role(school_id) in ('owner','admin') and status = 'open' and person_id = public.my_person_id());
create policy system_requests_done on public.system_requests for update to authenticated using (public.is_mam()) with check (public.is_mam());

create or replace function public.school_systems_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now(); new.updated_by := public.my_person_id();
  return new;
end $$;
create trigger school_systems_stamp before insert or update on public.school_systems for each row execute function public.school_systems_stamp();
create or replace function public.system_requests_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if (new.school_id, new.system_key, new.person_id, new.message, new.created_at) is distinct from (old.school_id, old.system_key, old.person_id, old.message, old.created_at) then
      raise exception 'Only the status of a request can change.';
    end if;
    if new.status = 'done' and old.status <> 'done' then new.done_at := now(); new.done_by := public.my_person_id(); end if;
  end if;
  return new;
end $$;
create trigger system_requests_stamp before insert or update on public.system_requests for each row execute function public.system_requests_stamp();
revoke all on function public.school_systems_stamp(), public.system_requests_stamp() from public, anon, authenticated;

insert into public.hub_systems (key, name, blurb, tier, sort) values
  ('hub',               'MAM Hub',                    'Business Mastery, coaching calls, your actions and your numbers.', 'included', 0),
  ('instructor_hub',    'Instructor Hub',             'Curriculum, training, KPIs.',                    'core', 10),
  ('admin_hub',         'Admin Hub',                  'Front desk training, scripts, KPIs.',            'core', 20),
  ('employment_pack',   'Employment Pack Builder',    'Contracts and packs for every hire.',            'dfy', 30),
  ('kids_curriculum',   'Kids Curriculum Library',    'Full-year plans for every age.',                 'dfy', 40),
  ('nurture',           'Nurture Sequences',          'Enquiry to 3+ years, ready to load.',            'dfy', 50),
  ('retention',         'Retention System',           'Win-backs, hold and cancel saves.',              'dfy', 60),
  ('birthday_party',    'Birthday Party System',      'Bookings, deposits, staffing.',                  'dfy', 70),
  ('holiday_camp',      'Holiday Camp System',        'Bookings, payments, rosters.',                   'dfy', 80),
  ('private_lessons',   'Private Lesson Booking',     'Availability, rates, online booking.',           'dfy', 90),
  ('grading',           'Grading System',             'Eligibility, invites, results.',                 'dfy', 100),
  ('member_app',        'Member Hub App',             'Progress, videos, badges.',                      'dfy', 110),
  ('child_safety',      'Staff Child Safety Course',  'Yearly compliance, tracked.',                    'dfy', 120),
  ('growth_planner',    'Growth Planner',             'Plan your year, step by step.',                  'dfy', 130),
  ('sales_lab',         'Sales Lab',                  'Live sales training for your front desk and sales team, run by MAM.', 'live', 200),
  ('instructor_academy','Instructor Academy',         'Live training for your instructors, run by MAM.', 'live', 210),
  ('mentoring',         '1:1 Mentoring',              'Bespoke training for your school, with accountability and implementation.', 'live', 220);
-- Platinum and Instructor Academy are existing programs; link them so paying for one lights it up.
update public.hub_systems set program_key = 'instructor_academy' where key = 'instructor_academy' and exists (select 1 from public.programs where key = 'instructor_academy');
update public.hub_systems set in_platinum = true where key = 'mentoring';

-- Record this file as applied for scripts/migrate.sh (it was applied through the Supabase connector).
create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0010_hub_systems.sql') on conflict do nothing;
