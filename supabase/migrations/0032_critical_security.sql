-- Four critical security fixes.
-- 1. Only a super admin can change who signs in as whom, or who is a MAM owner or admin. MAM owners and admins can still
--    add people and coaches, and fix a name or mobile.
-- 2. Being MAM staff no longer lets anyone into a school: only a super admin (or the school's own owner and admins, for
--    their staff) can put someone on a school's team. Nobody can delete a person or a school from the app.
-- 3. One open card payment per booking, and a second payment for the same booking is flagged.
-- 4. Tries are counted in one step in the database, so many at once can't slip past a limit.

-- ---------- 1. people ----------
create or replace function public.people_super_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare boss text[] := array['owner','admin'];
begin
  if new.super and new.mam_role is distinct from 'owner' then raise exception 'A super admin must be a MAM owner.'; end if;
  -- no signed-in person: the database itself or an edge function that has done its own checks
  if auth.uid() is null or is_super() then return new; end if;
  if tg_op = 'INSERT' then
    if new.super then raise exception 'Only a super admin can change this.'; end if;
    if new.user_id is not null then raise exception 'Only a super admin can set someone''s sign-in.'; end if;
    if new.mam_role = any(boss) then raise exception 'Only a super admin can add a MAM owner or admin.'; end if;
    return new;
  end if;
  -- someone's first sign-in (link_me): their own login, on the row with their own email, and nothing else
  if old.user_id is null and new.user_id = auth.uid() and old.email = lower(auth.jwt() ->> 'email')
     and to_jsonb(new) - 'user_id' = to_jsonb(old) - 'user_id' then return new; end if;
  if new.id <> old.id or new.email <> old.email or new.user_id is distinct from old.user_id then
    raise exception 'Only a super admin can change the email someone signs in with.'; end if;
  if new.super is distinct from old.super then raise exception 'Only a super admin can change this.'; end if;
  if new.mam_role is distinct from old.mam_role and (old.mam_role = any(boss) or new.mam_role = any(boss)) then
    raise exception 'Only a super admin can change who is a MAM owner or admin.'; end if;
  if new.active <> old.active and old.mam_role = any(boss) then
    raise exception 'Only a super admin can turn a MAM owner or admin on or off.'; end if;
  return new;
end $$;

drop policy if exists people_write on public.people;
create policy people_add on public.people for insert to authenticated with check (is_mam_admin());
create policy people_change on public.people for update to authenticated using (is_mam_admin()) with check (is_mam_admin());
-- no delete: people are turned off, not deleted

-- ---------- 2. who is on a school's team ----------
drop policy if exists school_people_write on public.school_people;
-- adding and changing: school_people_super_add and school_people_super_change (0018); everyone else goes through hub_add_staff
create policy school_people_super_remove on public.school_people for delete to authenticated using (is_super());

drop policy if exists schools_write on public.schools;
create policy schools_add on public.schools for insert to authenticated with check (is_mam());
create policy schools_change on public.schools for update to authenticated using (is_mam()) with check (is_mam());
-- no delete: a school is ended, not deleted

-- The school's own owner and admins (and the super admin, who counts as every school's owner). Not other MAM staff.
create or replace function public.hub_add_staff(p_school uuid, p_name text, p_email text, p_mobile text, p_role text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; e text := lower(trim(p_email));
begin
  if not coalesce(public.school_role(p_school) in ('owner','admin'), false) then raise exception 'Only the school''s owner can add staff.'; end if;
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
create or replace function public.hub_remove_staff(p_school uuid, p_person uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.school_role(p_school) in ('owner','admin'), false) then raise exception 'Only the school''s owner can change the team.'; end if;
  if p_person = public.my_person_id() then raise exception 'You can''t take yourself off.'; end if;
  if exists (select 1 from school_people where school_id = p_school and person_id = p_person and role = 'owner') then raise exception 'The owner stays on the team.'; end if;
  delete from school_people where school_id = p_school and person_id = p_person;
end $$;
-- Roles and permissions: the school's owner, or the super admin.
create or replace function public.perm_owner(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.school_role(p_school) = 'owner', false)
$$;

-- ---------- 3. card payments ----------
-- extra: paid when the booking was already paid (the school refunds one of them in Stripe)
alter table public.pay_sessions add column extra boolean not null default false;
create unique index pay_sessions_one_open on public.pay_sessions(kind, ref_id) where status = 'open';

-- Mark one payment and its booking paid, together. Asked twice for the same payment, it changes nothing the second time.
create or replace function public.pay_settle(p_session text) returns void
language plpgsql security definer set search_path = public as $$
declare s pay_sessions; n int;
begin
  select * into s from pay_sessions where session_id = p_session for update;
  if not found or s.status = 'paid' then return; end if;
  if s.kind = 'grading' then update gr_entries set paid_at = now() where id = s.ref_id and school_id = s.school_id and paid_at is null;
  elsif s.kind = 'camp' then update hc_bookings set paid_at = now() where id = s.ref_id and school_id = s.school_id and paid_at is null;
  elsif s.kind = 'lessons' then update pl_lessons set paid_at = now() where id = s.ref_id and school_id = s.school_id and paid_at is null;
  else update bp_bookings set deposit_paid_at = now() where id = s.ref_id and school_id = s.school_id and deposit_paid_at is null; end if;
  get diagnostics n = row_count;
  update pay_sessions set status = 'paid', paid_at = now(), extra = (n = 0) where id = s.id;
end $$;
revoke all on function public.pay_settle(text) from public, anon, authenticated;
grant execute on function public.pay_settle(text) to service_role;

-- ---------- 4. counting tries ----------
-- Adds one try for this connection this hour and says whether it's still within the limit. One statement, so tries sent
-- at the same moment are counted one after another. A home's IPv6 addresses (a /64) count as one connection.
create or replace function public.take_try(p_what text, p_ip text, p_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare k text := coalesce(nullif(p_ip, ''), 'unknown'); c int;
begin
  begin
    if family(k::inet) = 6 then k := host(network(set_masklen(k::inet, 64))); end if;
  exception when others then null; end;
  insert into mh_tries as t (ip, hour, n) values (left(p_what || ':' || k, 120), date_trunc('hour', now()), 1)
    on conflict (ip, hour) do update set n = t.n + 1 returning n into c;
  return c <= p_limit;
end $$;
-- A try that turned out right doesn't count.
create or replace function public.give_try_back(p_what text, p_ip text) returns void
language plpgsql security definer set search_path = public as $$
declare k text := coalesce(nullif(p_ip, ''), 'unknown');
begin
  begin
    if family(k::inet) = 6 then k := host(network(set_masklen(k::inet, 64))); end if;
  exception when others then null; end;
  update mh_tries set n = greatest(n - 1, 0) where ip = left(p_what || ':' || k, 120) and hour = date_trunc('hour', now());
end $$;
revoke all on function public.take_try(text, text, int), public.give_try_back(text, text) from public, anon, authenticated;
grant execute on function public.take_try(text, text, int), public.give_try_back(text, text) to service_role;

insert into mb_admin.schema_migrations (name) values ('0032_critical_security.sql') on conflict do nothing;
