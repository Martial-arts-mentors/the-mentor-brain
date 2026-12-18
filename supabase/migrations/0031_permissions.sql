-- Permissions each school sets itself. The owner ticks what each named role (or one person) can do; the owner always
-- keeps everything, and only the owner (or MAM's super admin) changes who can do what.
-- Staff with no custom role keep exactly what they had: admins everything, front desk and instructors their own hub
-- plus the add-ons. A custom role narrows what the database lets that person read and change, not just what they see.

-- What a role can tick. Areas: the hubs and add-ons (keys match school_systems where there is one). Management: the rest.
create or replace function public.perm_keys() returns text[]
language sql immutable as $$
  select array['admin_hub','instructor_hub','school_os','birthday_party','holiday_camp','private_lessons','grading','kids_curriculum',
               'manage','approve','fees','records','numbers','payments']
$$;

create table public.school_roles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  perms text[] not null default '{}' check (perms <@ public.perm_keys()),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id)
);
create unique index school_roles_name on public.school_roles(school_id, lower(name)) where not archived;

alter table public.school_people add column role_id uuid references public.school_roles(id) on delete set null;
alter table public.school_people add column perms text[] check (perms is null or perms <@ public.perm_keys());

-- The base role the older policies read (owner/admin checks), kept in step with the ticks: managing the school
-- makes someone an admin underneath, the Admin Hub front desk, anything else an instructor.
create or replace function public.perm_base(p_perms text[]) returns text
language sql immutable as $$
  select case when 'manage' = any(p_perms) then 'admin' when 'admin_hub' = any(p_perms) then 'desk' else 'instructor' end
$$;

-- What the signed-in person can do at a school. Empty (null) means everything.
create or replace function public.my_perms(p_school uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select case when is_super() then null else (
    select case when sp.role = 'owner' then null
                when sp.role_id is not null then coalesce((select r.perms from school_roles r where r.id = sp.role_id), '{}')
                when sp.perms is not null then sp.perms
                when sp.role = 'admin' then null
                when sp.role = 'desk' then array['admin_hub','school_os','birthday_party','holiday_camp','private_lessons','grading','kids_curriculum']
                else array['instructor_hub','school_os','birthday_party','holiday_camp','private_lessons','grading','kids_curriculum'] end
    from school_people sp join people p on p.id = sp.person_id
    where sp.school_id = p_school and p.user_id = auth.uid() and p.active limit 1) end
$$;
create or replace function public.has_perm(p_school uuid, p_perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (in_school(p_school) and (my_perms(p_school) is null or p_perm = any(my_perms(p_school))))
$$;
-- "Changes the school": settings, prices, terms, forms, staff records.
create or replace function public.hub_lead(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_perm(p_school, 'manage')
$$;
-- The front desk's families and students, used by the Admin Hub, the School OS and the add-ons that work with students.
create or replace function public.fd_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (in_school(p_school) and (has_system(p_school, 'admin_hub') or os_on(p_school))
    and (my_perms(p_school) is null or my_perms(p_school) && array['admin_hub','school_os','grading','private_lessons','birthday_party','holiday_camp']))
$$;
create or replace function public.ih_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (in_school(p_school) and has_system(p_school, 'instructor_hub')
    and (my_perms(p_school) is null or my_perms(p_school) && array['instructor_hub','grading','kids_curriculum']))
$$;
create or replace function public.os_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (os_on(p_school) and in_school(p_school)
    and (my_perms(p_school) is null or my_perms(p_school) && array['school_os','admin_hub','grading','private_lessons']))
$$;
create or replace function public.can_use(p_school uuid, p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (public.in_school(p_school) and public.has_system(p_school, p_key)
    and (public.my_perms(p_school) is null or p_key = any(public.my_perms(p_school)) or not (p_key = any(public.perm_keys()))))
$$;
revoke all on function public.my_perms(uuid), public.has_perm(uuid, text) from public, anon;
grant execute on function public.my_perms(uuid), public.has_perm(uuid, text), public.perm_keys(), public.perm_base(text[]) to authenticated;

-- Only the owner (or MAM's super admin and admins) sets roles and permissions.
create or replace function public.perm_owner(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.school_role(p_school) = 'owner', false) or public.is_mam_admin()
$$;
grant execute on function public.perm_owner(uuid) to authenticated;

alter table public.school_roles enable row level security;
create policy school_roles_read on public.school_roles for select to authenticated using (is_mam() or in_school(school_id));
create policy school_roles_insert on public.school_roles for insert to authenticated with check (public.perm_owner(school_id));
create policy school_roles_update on public.school_roles for update to authenticated using (public.perm_owner(school_id)) with check (public.perm_owner(school_id));
-- no delete: roles are archived

create or replace function public.school_roles_touch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now(); new.updated_by := public.my_person_id();
  if new.school_id <> old.school_id then raise exception 'A role stays with its school.'; end if;
  -- everyone with this role moves to the matching base role
  update school_people set role = public.perm_base(new.perms) where role_id = new.id and role <> 'owner';
  if new.archived then update school_people set role_id = null, perms = new.perms where role_id = new.id and role <> 'owner'; end if;
  return new;
end $$;
create trigger school_roles_touch before update on public.school_roles for each row execute function public.school_roles_touch();

-- Give someone a role: a built-in one ('admin', 'desk', 'instructor'), a school role (p_role_id), or their own ticks (p_perms).
create or replace function public.hub_set_access(p_school uuid, p_person uuid, p_role text, p_role_id uuid, p_perms text[]) returns void
language plpgsql security definer set search_path = public as $$
declare rp text[];
begin
  if not public.perm_owner(p_school) then raise exception 'Only the school''s owner can change what people can do.'; end if;
  if not exists (select 1 from school_people where school_id = p_school and person_id = p_person) then raise exception 'They''re not on this team.'; end if;
  if exists (select 1 from school_people where school_id = p_school and person_id = p_person and role = 'owner') then raise exception 'The owner always has everything.'; end if;
  if p_role_id is not null then
    select perms into rp from school_roles where id = p_role_id and school_id = p_school and not archived;
    if rp is null then raise exception 'That role isn''t at this school.'; end if;
    update school_people set role_id = p_role_id, perms = null, role = public.perm_base(rp) where school_id = p_school and person_id = p_person;
  elsif p_perms is not null then
    if not (p_perms <@ public.perm_keys()) then raise exception 'Unknown permission.'; end if;
    update school_people set role_id = null, perms = p_perms, role = public.perm_base(p_perms) where school_id = p_school and person_id = p_person;
  else
    if p_role not in ('admin','instructor','desk') then raise exception 'Pick a role.'; end if;
    update school_people set role_id = null, perms = null, role = p_role where school_id = p_school and person_id = p_person;
  end if;
end $$;
revoke all on function public.hub_set_access(uuid, uuid, text, uuid, text[]) from public, anon;
grant execute on function public.hub_set_access(uuid, uuid, text, uuid, text[]) to authenticated;

-- Weekly numbers follow the "numbers" tick.
drop policy kpi_school_insert on public.kpi_weekly;
drop policy kpi_school_update on public.kpi_weekly;
create policy kpi_school_insert on public.kpi_weekly for insert to authenticated
  with check (public.has_perm(school_id, 'numbers') and source = 'typed');
create policy kpi_school_update on public.kpi_weekly for update to authenticated
  using (public.has_perm(school_id, 'numbers') and source = 'typed')
  with check (public.has_perm(school_id, 'numbers') and source = 'typed');
