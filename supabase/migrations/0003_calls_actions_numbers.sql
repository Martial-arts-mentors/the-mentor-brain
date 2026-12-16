-- Phase 1: coaching calls, actions, weekly numbers, and a read-only copy of MAM's GHL contacts.
-- MAM staff see and change everything. A school's people see their own school's finished calls and actions,
-- can tick off their own school's actions, and the school's owner/admin enters the weekly numbers.

-- The caller's role at a school ('owner','admin','instructor','desk'), or null.
create or replace function public.school_role(p_school uuid) returns text
language sql stable security definer set search_path = public as $$
  select sp.role from school_people sp join people p on p.id = sp.person_id
  where sp.school_id = p_school and p.user_id = auth.uid() and p.active limit 1
$$;
revoke all on function public.school_role(uuid) from public, anon;
grant execute on function public.school_role(uuid) to authenticated;

-- ---------- coaching calls ----------
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  coach_id uuid references public.people(id) on delete set null,
  call_date date not null default current_date,
  status text not null default 'open' check (status in ('open','done')),
  notes text not null default '',
  summary text,                     -- what the school sees once the call is done
  bm_week_before int,
  bm_week_after int,
  minutes int,
  created_by uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index calls_school on public.calls(school_id, call_date desc);

-- ---------- actions ----------
create table public.actions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  call_id uuid references public.calls(id) on delete set null,
  title text not null,
  side text not null default 'school' check (side in ('school','mam')),   -- who does it: the school or MAM
  owner_id uuid references public.people(id) on delete set null,
  due date,
  status text not null default 'open' check (status in ('open','done','dropped')),
  done_at timestamptz,
  done_by uuid references public.people(id) on delete set null,
  created_by uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);
create index actions_open on public.actions(status, due);
create index actions_school on public.actions(school_id);

-- ---------- weekly numbers (one row per school per week, week = the Monday) ----------
create table public.kpi_weekly (
  school_id uuid not null references public.schools(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  active_students int check (active_students >= 0),
  trials_booked int check (trials_booked >= 0),
  trials_shown int check (trials_shown >= 0),
  joined int check (joined >= 0),
  cancels int check (cancels >= 0),
  holds int check (holds >= 0),
  absent_2w int check (absent_2w >= 0),
  note text,
  source text not null default 'typed' check (source in ('typed','ama_os','ada_hub','native')),
  entered_by uuid references public.people(id) on delete set null,
  entered_at timestamptz not null default now(),
  primary key (school_id, week_start)
);

-- ---------- MAM's GHL contacts (written only by the mb-ghl function) ----------
create table public.ghl_contacts (
  id text primary key,
  name text,
  email text,
  phone text,
  tags text[] not null default '{}',
  source text,
  added_at timestamptz,
  pulled_at timestamptz not null default now()
);
create index ghl_contacts_email on public.ghl_contacts(lower(email));

-- ---------- row level security ----------
alter table public.calls enable row level security;
alter table public.actions enable row level security;
alter table public.kpi_weekly enable row level security;
alter table public.ghl_contacts enable row level security;

create policy calls_mam on public.calls for all to authenticated using (is_mam()) with check (is_mam());
create policy calls_school_read on public.calls for select to authenticated using (status = 'done' and in_school(school_id));

create policy actions_mam on public.actions for all to authenticated using (is_mam()) with check (is_mam());
create policy actions_school_read on public.actions for select to authenticated using (in_school(school_id));
-- A school's people can only tick their own school's actions (the actions_guard trigger below limits what they change).
create policy actions_school_tick on public.actions for update to authenticated
  using (in_school(school_id) and side = 'school') with check (in_school(school_id) and side = 'school');

create policy kpi_mam on public.kpi_weekly for all to authenticated using (is_mam()) with check (is_mam());
create policy kpi_school_read on public.kpi_weekly for select to authenticated using (in_school(school_id));
create policy kpi_school_insert on public.kpi_weekly for insert to authenticated
  with check (school_role(school_id) in ('owner','admin') and source = 'typed');
create policy kpi_school_update on public.kpi_weekly for update to authenticated
  using (school_role(school_id) in ('owner','admin') and source = 'typed')
  with check (school_role(school_id) in ('owner','admin') and source = 'typed');

create policy ghl_contacts_mam on public.ghl_contacts for select to authenticated using (is_mam());

-- School people may only tick an action done (or back to open); everything else about it is MAM's to change.
create or replace function public.actions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_mam() then return new; end if;
  if new.title is distinct from old.title or new.side is distinct from old.side or new.owner_id is distinct from old.owner_id
     or new.due is distinct from old.due or new.school_id is distinct from old.school_id or new.call_id is distinct from old.call_id
     or new.status not in ('open','done') then
    raise exception 'Only Martial Arts Mentors can change this action.';
  end if;
  new.done_at := case when new.status = 'done' then coalesce(new.done_at, now()) else null end;
  new.done_by := case when new.status = 'done' then my_person_id() else null end;
  return new;
end $$;
create trigger actions_guard before update on public.actions for each row execute function public.actions_guard();
revoke all on function public.actions_guard() from public, anon, authenticated;

revoke all on public.calls, public.actions, public.kpi_weekly, public.ghl_contacts from anon;

-- Record this file as applied for scripts/migrate.sh (it was applied through the Supabase connector).
create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0003_calls_actions_numbers.sql') on conflict do nothing;
