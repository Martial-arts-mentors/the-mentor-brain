-- Super admin: a MAM owner who can see and change everything in every school, as if they were that school's owner.
-- Who has it is set on people.super. Only a super admin (or the service role) can give it or take it away.
-- What stays locked even for a super admin: signed forms, what a family sent, a record's school, and deleting
-- (archive instead). Every change a super admin makes is written to super_log, which MAM's team can read.

alter table people add column if not exists super boolean not null default false;

create or replace function public.is_super() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from people where user_id = auth.uid() and active and super)
$$;

-- Only a super admin can change who is one.
create or replace function public.people_super_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_super()
     and (case when tg_op = 'INSERT' then new.super else new.super is distinct from old.super end) then
    raise exception 'Only a super admin can change this.';
  end if;
  if new.super and new.mam_role is distinct from 'owner' then raise exception 'A super admin must be a MAM owner.'; end if;
  return new;
end $$;
drop trigger if exists people_super_guard on people;
create trigger people_super_guard before insert or update on people for each row execute function people_super_guard();

-- The school helpers every policy uses: a super admin is in every school, as its owner, with every hub open.
create or replace function public.in_school(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or exists (select 1 from school_people sp join people p on p.id = sp.person_id
                 where sp.school_id = p_school and p.user_id = auth.uid() and p.active)
$$;
create or replace function public.school_role(p_school uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when is_super() then 'owner' else (select sp.role from school_people sp join people p on p.id = sp.person_id
  where sp.school_id = p_school and p.user_id = auth.uid() and p.active limit 1) end
$$;
create or replace function public.fd_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (in_school(p_school) and (has_system(p_school, 'admin_hub') or os_on(p_school)))
$$;
create or replace function public.ih_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (in_school(p_school) and has_system(p_school, 'instructor_hub'))
$$;
create or replace function public.os_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (os_on(p_school) and in_school(p_school))
$$;
create or replace function public.can_use(p_school uuid, p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (public.in_school(p_school) and public.has_system(p_school, p_key))
$$;
create or replace function public.leads_person(p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or exists (select 1 from school_people a join school_people b on a.school_id = b.school_id
                 where a.person_id = my_person_id() and a.role in ('owner','admin') and b.person_id = p_person)
$$;
create or replace function public.is_mam_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from people where user_id = auth.uid() and active and (mam_role in ('owner','admin') or super))
$$;

-- What a super admin changed, and where.
create table if not exists super_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  person_id uuid references people(id),
  school_id uuid,
  tbl text not null,
  op text not null,
  row_id text,
  fields text[]
);
create index if not exists super_log_at on super_log (at desc);
alter table super_log enable row level security;
drop policy if exists super_log_read on super_log;
create policy super_log_read on super_log for select using (is_mam());

create or replace function public.super_log_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare n jsonb := to_jsonb(new); o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
begin
  if is_super() then
    insert into super_log (person_id, school_id, tbl, op, row_id, fields)
    values (my_person_id(), nullif(coalesce(n->>'school_id', case when tg_table_name = 'schools' then n->>'id' end), '')::uuid,
      tg_table_name, lower(tg_op), coalesce(n->>'id', n->>'school_id'),
      (select array_agg(k order by k) from jsonb_object_keys(n) k
        where tg_op = 'INSERT' or (n->k) is distinct from (o->k) and k not in ('updated_at','updated_by')));
  end if;
  return null;
end $$;

-- Every table: the super admin can read, add and change anything (not delete), and every change is logged.
do $$
declare t text;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relname not in ('super_log','mh_tries') loop
    execute format('drop policy if exists %I on %I', t || '_super_read', t);
    execute format('drop policy if exists %I on %I', t || '_super_add', t);
    execute format('drop policy if exists %I on %I', t || '_super_change', t);
    execute format('create policy %I on %I for select using (is_super())', t || '_super_read', t);
    execute format('create policy %I on %I for insert with check (is_super())', t || '_super_add', t);
    execute format('create policy %I on %I for update using (is_super()) with check (is_super())', t || '_super_change', t);
    execute format('drop trigger if exists %I on %I', t || '_super_log', t);
    execute format('create trigger %I after insert or update on %I for each row execute function super_log_write()', t || '_super_log', t);
  end loop;
end $$;

revoke execute on function public.super_log_write() from public, anon, authenticated;
revoke execute on function public.people_super_guard() from public, anon, authenticated;
revoke execute on function public.is_super() from public, anon;
