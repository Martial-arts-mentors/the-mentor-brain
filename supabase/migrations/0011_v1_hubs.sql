-- Version 1 of the MAM Hub (Mark's brief, 17 Dec 2026): a setup wizard, the Instructor Hub and the Admin Hub.
-- Staff details only: nothing here holds student or family data. KPIs are typed in each week.
--   school_setup  the school's name, logo, colours, programs and belt ranks, as the owner sets them in the wizard
--   hub_items     lesson plans (Instructor Hub), scripts and the daily checklist (Admin Hub). MAM's templates have no
--                 school; a school adopts them as its own copies and changes them as it likes
--   hub_ticks     the daily front desk checklist, ticked by whoever is on
--   hub_kpis      weekly scorecards: each instructor's own, and the front desk's
--   hub_targets   the owner's target for each number, and what the staff member gets for hitting it
-- Training paths are courses marked for a hub: everyone at a school with that hub can take them.
-- Paying for a program lights up the systems linked to it (program_systems), e.g. the core bundle lights up both hubs.

-- ---------- programs that switch systems on ----------
insert into public.programs (key, name, kind, sort) values
  ('instructor_hub', 'Instructor Hub', 'tool', 90),
  ('admin_hub', 'Admin Hub', 'tool', 91),
  ('core_bundle', 'Instructor Hub + Admin Hub', 'tool', 92)
on conflict (key) do nothing;

create table public.program_systems (
  program_key text not null references public.programs(key) on update cascade on delete cascade,
  system_key text not null references public.hub_systems(key) on update cascade on delete cascade,
  primary key (program_key, system_key)
);
insert into public.program_systems (program_key, system_key)
  select p, s from (values ('instructor_hub','instructor_hub'), ('admin_hub','admin_hub'), ('core_bundle','instructor_hub'), ('core_bundle','admin_hub'),
    ('sales_lab','sales_lab'), ('instructor_academy','instructor_academy'), ('epb','employment_pack')) v(p, s)
  where exists (select 1 from public.programs where key = p) and exists (select 1 from public.hub_systems where key = s);
alter table public.program_systems enable row level security;
create policy program_systems_read on public.program_systems for select to authenticated using (true);
create policy program_systems_write on public.program_systems for all to authenticated using (public.is_mam_admin()) with check (public.is_mam_admin());

-- Paid for: a live subscription to the system's own program, or to any program linked to it.
create or replace function public.paid_for(p_school uuid, p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from subscriptions b where b.school_id = p_school and b.status in ('active','trialing','past_due')
    and (b.program_key = (select program_key from hub_systems where key = p_key)
         or b.program_key in (select program_key from program_systems where system_key = p_key)))
$$;
revoke all on function public.paid_for(uuid, text) from public, anon, authenticated;

create or replace function public.has_system(p_school uuid, p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from hub_systems h join schools s on s.id = p_school
    left join school_systems ss on ss.school_id = s.id and ss.system_key = h.key
    where h.key = p_key and h.active and s.status <> 'ended'
      and coalesce(ss.switched_on, h.tier = 'included' or (h.in_platinum and s.plan = 'platinum') or public.paid_for(s.id, h.key))
  )
$$;
create or replace function public.school_systems_now(p_school uuid) returns table (system_key text, has boolean, why text)
language sql stable security definer set search_path = public as $$
  select h.key, public.has_system(p_school, h.key),
    case when ss.switched_on is false then 'switched off by MAM'
         when ss.switched_on then 'switched on by MAM'
         when h.tier = 'included' then 'included'
         when h.in_platinum and s.plan = 'platinum' then 'part of Platinum'
         when public.paid_for(s.id, h.key) then 'paid for'
         else null end
  from hub_systems h join schools s on s.id = p_school
  left join school_systems ss on ss.school_id = s.id and ss.system_key = h.key
  where h.active and (public.is_mam() or public.in_school(p_school))
$$;

-- ---------- setup ----------
create table public.school_setup (
  school_id uuid primary key references public.schools(id) on delete cascade,
  brand_name text check (char_length(brand_name) <= 120),
  logo_url text check (logo_url is null or logo_url ~ '^https://'),
  colour text not null default '#d4f53c' check (colour ~ '^#[0-9a-fA-F]{6}$'),
  -- [{"name": "Little Dragons", "ages": "3-5", "belts": ["White", "Yellow", ...]}]
  programs jsonb not null default '[]' check (jsonb_typeof(programs) = 'array' and jsonb_array_length(programs) <= 20),
  step int not null default 1 check (step between 1 and 6),
  done_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
alter table public.school_setup enable row level security;
create policy school_setup_read on public.school_setup for select to authenticated using (public.is_mam() or public.in_school(school_id));
create policy school_setup_add on public.school_setup for insert to authenticated
  with check (public.is_mam() or public.school_role(school_id) in ('owner','admin'));
create policy school_setup_change on public.school_setup for update to authenticated
  using (public.is_mam() or public.school_role(school_id) in ('owner','admin'))
  with check (public.is_mam() or public.school_role(school_id) in ('owner','admin'));

-- Owners add their own staff (instructors, front desk, admins), without asking MAM. Returns the person.
create or replace function public.hub_add_staff(p_school uuid, p_name text, p_email text, p_mobile text, p_role text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; e text := lower(trim(p_email));
begin
  if not (coalesce(public.school_role(p_school), '') in ('owner','admin') or public.is_mam_admin()) then raise exception 'Only the school''s owner can add staff.'; end if;
  if p_role not in ('admin','instructor','desk') then raise exception 'Pick a role: admin, instructor or front desk.'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email doesn''t look right.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Add their name.'; end if;
  select id into pid from people where email = e;
  if pid is null then
    insert into people (email, name, mobile) values (e, left(trim(p_name), 120), nullif(left(trim(coalesce(p_mobile, '')), 30), '')) returning id into pid;
  end if;
  if exists (select 1 from school_people where school_id = p_school and person_id = pid) then raise exception 'They''re already on your team.'; end if;
  insert into school_people (school_id, person_id, role) values (p_school, pid, p_role);
  return pid;
end $$;
-- Take someone off the team (their training record stays). Not the owner, and not yourself.
create or replace function public.hub_remove_staff(p_school uuid, p_person uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (coalesce(public.school_role(p_school), '') in ('owner','admin') or public.is_mam_admin()) then raise exception 'Only the school''s owner can change the team.'; end if;
  if p_person = public.my_person_id() then raise exception 'You can''t take yourself off.'; end if;
  if exists (select 1 from school_people where school_id = p_school and person_id = p_person and role = 'owner') then raise exception 'The owner stays on the team.'; end if;
  delete from school_people where school_id = p_school and person_id = p_person;
end $$;
revoke all on function public.hub_add_staff(uuid, text, text, text, text), public.hub_remove_staff(uuid, uuid) from public, anon;
grant execute on function public.hub_add_staff(uuid, text, text, text, text), public.hub_remove_staff(uuid, uuid) to authenticated;

-- ---------- hub content: lesson plans, scripts, the daily checklist ----------
create or replace function public.hub_system_of(p_kind text) returns text
language sql immutable as $$ select case p_kind when 'lesson' then 'instructor_hub' else 'admin_hub' end $$;

create table public.hub_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,      -- empty: one of MAM's templates
  source_id uuid references public.hub_items(id) on delete set null,   -- the template a school's copy came from
  kind text not null check (kind in ('lesson','script','check')),
  section text not null default '' check (char_length(section) <= 80), -- lesson: program or age group; script: category; check: part of the day
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 20000),
  fields jsonb not null default '{}' check (jsonb_typeof(fields) = 'object'), -- lesson: week, focus, warmup, drills, game; script: channel
  sort int not null default 0,
  published boolean not null default true,  -- MAM's templates: false is a draft only MAM sees
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null,
  check (kind <> 'script' or body !~ '[\u2600-\u27BF\U0001F000-\U0001FAFF\uFE0F]')  -- no emoji in scripts
);
create index hub_items_school on public.hub_items(school_id, kind);
create unique index hub_items_one_copy on public.hub_items(school_id, source_id) where school_id is not null and source_id is not null;
alter table public.hub_items enable row level security;
create policy hub_items_read on public.hub_items for select to authenticated using (
  public.is_mam()
  or (school_id is null and published and exists (select 1 from school_people sp where sp.person_id = public.my_person_id()
        and public.has_system(sp.school_id, public.hub_system_of(kind))))
  or (school_id is not null and public.can_use(school_id, public.hub_system_of(kind))));
create policy hub_items_add on public.hub_items for insert to authenticated with check (
  (school_id is null and public.is_mam_admin())
  or (school_id is not null and public.school_role(school_id) in ('owner','admin') and public.has_system(school_id, public.hub_system_of(kind))));
create policy hub_items_change on public.hub_items for update to authenticated
  using ((school_id is null and public.is_mam_admin()) or (school_id is not null and public.school_role(school_id) in ('owner','admin')))
  with check ((school_id is null and public.is_mam_admin())
    or (school_id is not null and public.school_role(school_id) in ('owner','admin') and public.has_system(school_id, public.hub_system_of(kind))));

create or replace function public.hub_items_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.school_id, new.kind, new.source_id, new.created_at) is distinct from (old.school_id, old.kind, old.source_id, old.created_at) then
    raise exception 'That can''t be changed.';
  end if;
  if new.school_id is not null then new.published := true; end if;
  new.updated_at := now(); new.updated_by := public.my_person_id();
  return new;
end $$;
create trigger hub_items_stamp before insert or update on public.hub_items for each row execute function public.hub_items_stamp();
revoke all on function public.hub_items_stamp() from public, anon, authenticated;

-- Copy MAM's published templates of one kind into the school (only the ones it doesn't have yet). Returns how many.
create or replace function public.hub_adopt(p_school uuid, p_kind text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_kind not in ('lesson','script','check') then raise exception 'Unknown kind.'; end if;
  if coalesce(public.school_role(p_school), '') not in ('owner','admin') then raise exception 'Only the school''s owner can do this.'; end if;
  if not public.has_system(p_school, public.hub_system_of(p_kind)) then raise exception 'Your school doesn''t have this hub yet.'; end if;
  insert into hub_items (school_id, source_id, kind, section, title, body, fields, sort)
    select p_school, t.id, t.kind, t.section, t.title, t.body, t.fields, t.sort from hub_items t
    where t.school_id is null and t.kind = p_kind and t.published and not t.archived
      and not exists (select 1 from hub_items c where c.school_id = p_school and c.source_id = t.id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.hub_adopt(uuid, text) from public, anon;
grant execute on function public.hub_adopt(uuid, text) to authenticated;

-- ---------- the daily checklist ----------
create table public.hub_ticks (
  item_id uuid not null references public.hub_items(id) on delete cascade,
  day date not null,
  person_id uuid not null default public.my_person_id() references public.people(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (item_id, day, person_id)
);
alter table public.hub_ticks enable row level security;
create policy hub_ticks_read on public.hub_ticks for select to authenticated using (public.in_school(school_id));
-- Your own ticks, on a day close to today (the school's day can differ from the server's), on your school's checklist.
create policy hub_ticks_tick on public.hub_ticks for insert to authenticated with check (
  person_id = public.my_person_id() and day between current_date - 1 and current_date + 1 and public.can_use(school_id, 'admin_hub')
  and exists (select 1 from hub_items i where i.id = item_id and i.school_id = hub_ticks.school_id and i.kind = 'check'));
create policy hub_ticks_untick on public.hub_ticks for delete to authenticated using (person_id = public.my_person_id() and day >= current_date - 1);

-- ---------- weekly scorecards and targets ----------
create or replace function public.hub_numbers_ok(p jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(p) = 'object' and not exists (select 1 from jsonb_each(p) e
    where jsonb_typeof(e.value) <> 'number' or (e.value)::numeric < 0 or (e.value)::numeric > 100000 or e.key !~ '^[a-z_]{1,40}$')
$$;
create table public.hub_kpis (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  hub text not null check (hub in ('instructor','admin')),
  person_id uuid references public.people(id) on delete cascade,  -- empty: the whole front desk
  week_start date not null check (extract(isodow from week_start) = 1),
  vals jsonb not null default '{}' check (public.hub_numbers_ok(vals)),
  note text check (char_length(note) <= 2000),
  entered_by uuid references public.people(id) on delete set null,
  entered_at timestamptz not null default now(),
  unique nulls not distinct (school_id, hub, person_id, week_start)
);
alter table public.hub_kpis enable row level security;
create policy hub_kpis_read on public.hub_kpis for select to authenticated using (
  public.school_role(school_id) in ('owner','admin') or (public.in_school(school_id) and (person_id = public.my_person_id() or person_id is null)));
-- Staff fill in their own card (or the desk's); the owner fills in anyone's.
create policy hub_kpis_add on public.hub_kpis for insert to authenticated with check (
  public.can_use(school_id, hub || '_hub') and (public.school_role(school_id) in ('owner','admin') or person_id = public.my_person_id()
    or (person_id is null and hub = 'admin' and public.school_role(school_id) = 'desk')));
create policy hub_kpis_change on public.hub_kpis for update to authenticated
  using (public.school_role(school_id) in ('owner','admin') or person_id = public.my_person_id() or (person_id is null and hub = 'admin' and public.school_role(school_id) = 'desk'))
  with check (public.can_use(school_id, hub || '_hub') and (public.school_role(school_id) in ('owner','admin') or person_id = public.my_person_id()
    or (person_id is null and hub = 'admin' and public.school_role(school_id) = 'desk')));
create or replace function public.hub_kpis_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.school_id, new.hub, new.person_id, new.week_start) is distinct from (old.school_id, old.hub, old.person_id, old.week_start) then
    raise exception 'That can''t be changed.';
  end if;
  new.entered_by := public.my_person_id(); new.entered_at := now();
  return new;
end $$;
create trigger hub_kpis_stamp before insert or update on public.hub_kpis for each row execute function public.hub_kpis_stamp();
revoke all on function public.hub_kpis_stamp() from public, anon, authenticated;

create table public.hub_targets (
  school_id uuid not null references public.schools(id) on delete cascade,
  hub text not null check (hub in ('instructor','admin')),
  metric text not null check (metric ~ '^[a-z_]{1,40}$'),
  target numeric check (target >= 0 and target <= 100000),
  reward text check (char_length(reward) <= 300),
  updated_at timestamptz not null default now(),
  primary key (school_id, hub, metric)
);
alter table public.hub_targets enable row level security;
create policy hub_targets_read on public.hub_targets for select to authenticated using (public.in_school(school_id));
create policy hub_targets_add on public.hub_targets for insert to authenticated with check (public.school_role(school_id) in ('owner','admin'));
create policy hub_targets_change on public.hub_targets for update to authenticated
  using (public.school_role(school_id) in ('owner','admin')) with check (public.school_role(school_id) in ('owner','admin'));

-- ---------- training paths: courses marked for a hub ----------
alter table public.courses add column hub text check (hub in ('instructor','admin'));
alter table public.courses add column level int check (level between 1 and 5);  -- certification level within the hub's path
create or replace function public.can_take(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_mam() or exists (
    select 1 from courses c where c.id = p_course and c.published and (
      exists (select 1 from enrolments e where e.course_id = c.id and e.person_id = my_person_id()
              and e.status = 'active' and (e.ends is null or e.ends >= current_date))
      or (c.included_platinum and exists (select 1 from school_people sp join schools s on s.id = sp.school_id
              where sp.person_id = my_person_id() and s.plan = 'platinum' and s.status = 'active'))
      or (c.hub is not null and exists (select 1 from school_people sp
              where sp.person_id = my_person_id() and public.has_system(sp.school_id, c.hub || '_hub')))))
$$;

-- ---------- self-serve plans ----------
alter table public.billing_products add column trial_days int not null default 0 check (trial_days between 0 and 60);
alter table public.billing_products add column school_id uuid references public.schools(id) on delete cascade;  -- a price for one school only (founding rate)
alter table public.billing_products add column blurb text check (char_length(blurb) <= 300);
-- Owners see the plans they can buy: everyone's, and any set up for their school.
create policy billing_products_owner on public.billing_products for select to authenticated using (
  active and provider = 'stripe' and program_key is not null
  and (school_id is null and exists (select 1 from school_people sp where sp.person_id = public.my_person_id() and sp.role in ('owner','admin'))
       or school_id is not null and public.school_role(school_id) in ('owner','admin')));

-- ---------- a fix: tpl_install let through a caller with no role at the school (an unknown role compared as null) ----------
create or replace function public.tpl_install(p_template uuid, p_school uuid) returns public.tpl_installs
language plpgsql security definer set search_path = public as $$
declare t tpl_templates; r tpl_installs;
begin
  if not (coalesce(os_on(p_school), false) and coalesce(school_role(p_school), '') in ('owner','admin')) then raise exception 'Only the school''s owner or admin can install templates.'; end if;
  select * into t from tpl_templates where id = p_template and published;
  if t.id is null then raise exception 'That template isn''t available.'; end if;
  insert into tpl_installs (school_id, template_id, template_version, kind, title, steps, tasks, created_by, updated_by)
  values (p_school, t.id, t.version, t.kind, t.title, t.steps,
          coalesce((select jsonb_agg(x || '{"done": false}'::jsonb) from jsonb_array_elements(t.tasks) x), '[]'::jsonb), my_person_id(), my_person_id())
  returning * into r;
  return r;
end $$;

-- Record this file as applied for scripts/migrate.sh (it was applied through the Supabase connector).
create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0011_v1_hubs.sql') on conflict do nothing;
