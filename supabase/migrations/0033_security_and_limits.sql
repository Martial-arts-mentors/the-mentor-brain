-- The rest of the security review, and the spending limits.
-- Sections: permissions, invitations, private notes, one-time keys, the game, sign-up and sign-in, AI spending, logos, spare rights.

-- ---------- helpers: daily counters and off switches ----------
create table public.mh_days (what text not null, day date not null, n int not null default 0, primary key (what, day));
alter table public.mh_days enable row level security;
create or replace function public.syd_day() returns date language sql stable set search_path = public as $$ select (now() at time zone 'Australia/Sydney')::date $$;
create or replace function public.syd_start() returns timestamptz language sql stable set search_path = public as $$ select (now() at time zone 'Australia/Sydney')::date::timestamp at time zone 'Australia/Sydney' $$;
-- One connection: a home's IPv6 addresses (a /64) count as one.
create or replace function public.one_ip(p_ip text) returns text language plpgsql immutable set search_path = public as $$
declare k text := coalesce(nullif(p_ip, ''), 'unknown');
begin
  if family(k::inet) = 6 then return host(network(set_masklen(k::inet, 64))); end if; return k;
exception when others then return k; end $$;
-- Adds one for today (Sydney) and says whether it's still within the limit.
create or replace function public.take_day(p_what text, p_who text, p_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into mh_days as t (what, day, n) values (left(p_what || ':' || one_ip(p_who), 120), syd_day(), 1)
    on conflict (what, day) do update set n = t.n + 1 returning n into c;
  if random() < 0.02 then delete from mh_days where day < syd_day() - 3; end if;
  return c <= p_limit;
end $$;
create or replace function public.take_try(p_what text, p_ip text, p_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into mh_tries as t (ip, hour, n) values (left(p_what || ':' || one_ip(p_ip), 120), date_trunc('hour', now()), 1)
    on conflict (ip, hour) do update set n = t.n + 1 returning n into c;
  if random() < 0.02 then delete from mh_tries where hour < now() - interval '2 days'; end if; -- old counts aren't kept
  return c <= p_limit;
end $$;

-- What MAM's super admin can turn off at once if something runs away.
create table public.off_switches (key text primary key check (key in ('ai','practice','signup','emails')), off boolean not null default false,
  updated_at timestamptz not null default now(), updated_by uuid references public.people(id));
insert into public.off_switches (key) values ('ai'), ('practice'), ('signup'), ('emails');
alter table public.off_switches enable row level security;
create policy off_switches_read on public.off_switches for select to authenticated using (is_super());
create policy off_switches_change on public.off_switches for update to authenticated using (is_super()) with check (is_super());
create or replace function public.off_switches_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin new.key := old.key; new.updated_at := now(); new.updated_by := my_person_id(); return new; end $$;
create trigger off_switches_stamp before update on public.off_switches for each row execute function public.off_switches_stamp();
create or replace function public.is_off(p_key text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select off from off_switches where key = p_key), false) $$;

-- ---------- permissions ----------
-- Families, enrolments, holds, cancellations, messages: the Admin Hub tick only. An add-on no longer opens them.
create or replace function public.fd_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (in_school(p_school) and (has_system(p_school, 'admin_hub') or os_on(p_school))
    and (my_perms(p_school) is null or 'admin_hub' = any(my_perms(p_school))))
$$;
-- The student list with medical notes: the School OS or Admin Hub tick.
create or replace function public.os_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (os_on(p_school) and in_school(p_school)
    and (my_perms(p_school) is null or my_perms(p_school) && array['school_os','admin_hub']))
$$;
-- Who came to class (days only): also the add-ons that count classes.
create or replace function public.roll_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (os_on(p_school) and in_school(p_school)
    and (my_perms(p_school) is null or my_perms(p_school) && array['school_os','admin_hub','grading','private_lessons']))
$$;
drop policy os_checkins_read on public.os_checkins;
create policy os_checkins_read on public.os_checkins for select to authenticated using (roll_member(school_id));
-- Whether a payment came through: anyone whose work takes payments.
create or replace function public.pay_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or (in_school(p_school) and (my_perms(p_school) is null
    or my_perms(p_school) && array['admin_hub','school_os','grading','private_lessons','birthday_party','holiday_camp','payments']))
$$;
drop policy pay_accounts_read on public.pay_accounts;
drop policy pay_sessions_read on public.pay_sessions;
create policy pay_accounts_read on public.pay_accounts for select to authenticated using (pay_member(school_id) or is_mam());
create policy pay_sessions_read on public.pay_sessions for select to authenticated using (pay_member(school_id) or is_mam());

-- Staff records, audits, incidents, other people's scorecards and results: the Records tick.
create or replace function public.leads_person(p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super() or exists (select 1 from school_people a join school_people b on a.school_id = b.school_id
                 where a.person_id = my_person_id() and b.person_id = p_person and has_perm(a.school_id, 'records'))
$$;
drop policy practice_calls_read on public.practice_calls;
create policy practice_calls_read on public.practice_calls for select to authenticated
  using (is_mam() or person_id = my_person_id() or (school_id is not null and has_perm(school_id, 'records')));
drop policy ih_staff_read on public.ih_staff;
drop policy ih_staff_add on public.ih_staff;
drop policy ih_staff_change on public.ih_staff;
create policy ih_staff_read on public.ih_staff for select to authenticated using (in_school(school_id) and has_system(school_id, 'instructor_hub') and (has_perm(school_id, 'records') or person_id = my_person_id()));
create policy ih_staff_add on public.ih_staff for insert to authenticated with check (has_system(school_id, 'instructor_hub') and has_perm(school_id, 'records'));
create policy ih_staff_change on public.ih_staff for update to authenticated using (has_system(school_id, 'instructor_hub') and has_perm(school_id, 'records')) with check (has_system(school_id, 'instructor_hub') and has_perm(school_id, 'records'));
drop policy ih_audits_read on public.ih_audits;
drop policy ih_audits_add on public.ih_audits;
create policy ih_audits_read on public.ih_audits for select to authenticated using (in_school(school_id) and has_system(school_id, 'instructor_hub') and (has_perm(school_id, 'records') or person_id = my_person_id()));
create policy ih_audits_add on public.ih_audits for insert to authenticated with check (has_system(school_id, 'instructor_hub') and has_perm(school_id, 'records'));
drop policy ih_incidents_read on public.ih_incidents;
drop policy ih_incidents_change on public.ih_incidents;
create policy ih_incidents_read on public.ih_incidents for select to authenticated using (has_perm(school_id, 'records') or ((ih_member(school_id) or fd_member(school_id)) and created_by = my_person_id()));
create policy ih_incidents_change on public.ih_incidents for update to authenticated
  using (has_perm(school_id, 'records') or ((ih_member(school_id) or fd_member(school_id)) and created_by = my_person_id() and status = 'open'))
  with check (has_perm(school_id, 'records') or ((ih_member(school_id) or fd_member(school_id)) and created_by = my_person_id() and status = 'open'));
drop policy hub_kpis_read on public.hub_kpis;
drop policy hub_kpis_add on public.hub_kpis;
drop policy hub_kpis_change on public.hub_kpis;
create or replace function public.kpi_mine(p_school uuid, p_hub text, p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select has_perm(p_school, 'records') or (can_use(p_school, p_hub || '_hub') and (p_person = my_person_id()
    or (p_person is null and p_hub = 'admin' and (school_role(p_school) = 'desk' or has_perm(p_school, 'manage')))))
$$;
create policy hub_kpis_read on public.hub_kpis for select to authenticated using (has_perm(school_id, 'records') or (in_school(school_id) and (person_id = my_person_id() or person_id is null)));
create policy hub_kpis_add on public.hub_kpis for insert to authenticated with check (can_use(school_id, hub || '_hub') and kpi_mine(school_id, hub, person_id));
create policy hub_kpis_change on public.hub_kpis for update to authenticated using (kpi_mine(school_id, hub, person_id)) with check (can_use(school_id, hub || '_hub') and kpi_mine(school_id, hub, person_id));

-- For someone who runs gradings but can't open the student list: names, program and belt, how to reach the parent. No medical notes.
create or replace function public.staff_kids(p_school uuid)
returns table (id uuid, school_id uuid, family_id uuid, name text, age int, program text, rank text, status text, joined_on date, last_seen date, parent_name text, phone text, email text)
language sql stable security definer set search_path = public as $$
  select k.id, k.school_id, k.family_id, k.name, k.age, k.program, k.rank, k.status, k.joined_on, k.last_seen,
    coalesce(nullif(concat_ws(' ', f.first_name, f.last_name), ''), k.parent_name), coalesce(f.mobile, k.phone), coalesce(f.email, k.email)
  from os_students k left join fd_families f on f.id = k.family_id
  where k.school_id = p_school and k.status = 'active' and can_use(p_school, 'grading')
$$;
-- Today's trials for the instructor taking the class: a first name and the class, nothing else.
create or replace function public.staff_trials(p_school uuid) returns table (id uuid, school_id uuid, student_id uuid, student_name text, at timestamptz, class_label text, status text)
language sql stable security definer set search_path = public as $$
  select t.id, t.school_id, t.student_id, split_part(k.name, ' ', 1), t.at, t.class_label, t.status from fd_trials t join os_students k on k.id = t.student_id
  where t.school_id = p_school and t.status = 'booked' and t.at between now() - interval '1 day' and now() + interval '1 day' and ih_member(p_school)
$$;
-- Moves a student to the belt they passed for. Only what the grading says.
create or replace function public.grade_up(p_entry uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e gr_entries;
begin
  select * into e from gr_entries where id = p_entry for update;
  if not found or not can_use(e.school_id, 'grading') then raise exception 'You can''t change this grading.'; end if;
  if e.result is distinct from 'pass' then raise exception 'They haven''t passed yet.'; end if;
  if e.belt_done then return; end if;
  if e.student_id is not null then update os_students set rank = e.to_belt where id = e.student_id and school_id = e.school_id; end if;
  update gr_entries set belt_done = true where id = e.id;
end $$;
-- A guest from a party becomes an enquiry, for staff who only run parties.
create or replace function public.party_lead(p_school uuid, p_name text, p_parent text, p_phone text, p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_use(p_school, 'birthday_party') then raise exception 'You can''t do this at this school.'; end if;
  if not (has_system(p_school, 'admin_hub') or os_on(p_school)) then raise exception 'Your school needs the Admin Hub or School OS to keep an enquiry list.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Add their name.'; end if;
  insert into os_students (school_id, name, parent_name, phone, email, source, status)
  values (p_school, left(trim(p_name), 120), nullif(left(trim(coalesce(p_parent, '')), 120), ''), nullif(left(trim(coalesce(p_phone, '')), 30), ''), nullif(left(lower(trim(coalesce(p_email, ''))), 200), ''), 'Birthday party', 'lead');
end $$;

-- A price or a limit typed as text or a number.
create or replace function public.as_num(p text) returns numeric language sql immutable set search_path = public as $$
  select case when p ~ '^\s*-?\d+(\.\d+)?\s*$' then p::numeric end $$;
-- Is this hold inside the school's own rules? The same sum as the screen: the reason's own number of weeks.
create or replace function public.hold_inside(p_school uuid, p_reason text, p_from date, p_to date) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare c jsonb := coalesce((select cfg from hub_config where school_id = p_school), '{}'); r jsonb; w numeric; wks numeric := round((p_to - p_from) / 7.0, 1); own boolean := false;
begin
  if jsonb_typeof(c->'hold_reasons') = 'array' then
    for r in select x from jsonb_array_elements(c->'hold_reasons') x where coalesce(x->>'label', '') <> '' loop
      own := true; if r->>'label' = p_reason then w := as_num(r->>'weeks'); exit; end if;
    end loop;
  end if;
  if not own and p_reason = 'Sick or injured' then w := coalesce(nullif(as_num(c->>'hold_max_weeks'), 0), 8); end if;
  return coalesce(w > 0 and wks > 0 and wks <= w, false);
end $$;
-- Holds and early stops outside the rules are decided by someone with the Approve tick.
create or replace function public.fd_holds_ok() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or has_perm(new.school_id, 'approve') then return new; end if;
  if tg_op = 'INSERT' or (new.reason, new.start_on, new.back_on, new.within_terms) is distinct from (old.reason, old.start_on, old.back_on, old.within_terms) then
    new.within_terms := hold_inside(new.school_id, new.reason, new.start_on, new.back_on);
    if not new.within_terms and new.status not in ('pending','makeups','declined','withdrawn','duplicate') then raise exception 'This hold is outside your terms, so it needs approval first.'; end if;
  end if;
  if tg_op = 'INSERT' then
    if new.status not in ('pending','makeups','approved') then raise exception 'A new hold starts as a request.'; end if;
    new.decided_by := null; new.decided_at := null; return new;
  end if;
  if old.status in ('pending','declined') and new.status <> old.status and new.status not in ('withdrawn','duplicate','makeups') then
    raise exception 'Only someone who can approve holds can decide this.'; end if;
  if new.status = 'approved' and old.status not in ('approved') then raise exception 'Only someone who can approve holds can decide this.'; end if;
  new.decided_by := old.decided_by; new.decided_at := old.decided_at;
  return new;
end $$;
create trigger fd_holds_ok before insert or update on public.fd_holds for each row execute function public.fd_holds_ok();
create or replace function public.fd_cancels_ok() returns trigger
language plpgsql security definer set search_path = public as $$
declare days int; short boolean;
begin
  if auth.uid() is null or has_perm(new.school_id, 'approve') then return new; end if;
  days := coalesce(nullif(as_num((select cfg->>'notice_days' from hub_config where school_id = new.school_id)), 0), 30)::int;
  short := new.outcome = 'cancelling' and new.last_class_on is not null and new.last_class_on < coalesce(new.notice_on, syd_day()) + days;
  if tg_op = 'INSERT' then
    if new.status not in ('saved','to_sign') then raise exception 'A cancellation starts with the family signing it.'; end if;
    if new.outcome = 'cancelling' then new.notice_days := days; end if;
    new.early_stop := new.early_stop or short; new.decided_by := null; new.decided_at := null; return new;
  end if;
  if old.early_stop and not new.early_stop then raise exception 'Only someone who can approve early stops can decide this.'; end if;
  if (new.last_class_on, new.notice_on, new.notice_days) is distinct from (old.last_class_on, old.notice_on, old.notice_days) then
    if short and not old.early_stop then raise exception 'Stopping before the notice ends needs approval.'; end if; end if;
  if new.status is distinct from old.status then
    if (old.status = 'pending' and new.status not in ('withdrawn','duplicate')) or new.status = 'approved_early'
       or (new.early_stop and new.status in ('notice','stopped') and old.status not in ('notice','approved_early')) then
      raise exception 'Only someone who can approve early stops can decide this.'; end if;
  end if;
  new.decided_by := old.decided_by; new.decided_at := old.decided_at;
  return new;
end $$;
create trigger fd_cancels_ok before insert or update on public.fd_cancels for each row execute function public.fd_cancels_ok();
-- Prices on an enrolment are the school's own list, unless the person can change fees.
create or replace function public.fd_enrolments_ok() returns trigger
language plpgsql security definer set search_path = public as $$
declare ms jsonb; s jsonb; m jsonb; most numeric := 0;
begin
  if auth.uid() is null or has_perm(new.school_id, 'fees') then return new; end if;
  if tg_op = 'UPDATE' and new.plan is not distinct from old.plan then return new; end if;
  ms := (select cfg->'memberships' from hub_config where school_id = new.school_id);
  if ms is null or jsonb_typeof(ms) <> 'array' or jsonb_array_length(ms) = 0 then return new; end if; -- no price list yet: nothing to compare with
  for s in select x from jsonb_array_elements(case when jsonb_typeof(new.plan->'students') = 'array' then new.plan->'students' else '[]' end) x loop
    select x into m from jsonb_array_elements(ms) x where x->>'name' = s->>'membership' limit 1;
    if m is null then raise exception 'Pick a membership from your school''s list.'; end if;
    if as_num(m->>'weekly') is distinct from as_num(s->>'weekly') then raise exception 'Only someone who can change fees can change the price.'; end if;
    most := greatest(most, coalesce(as_num(m->>'startup'), 0));
  end loop;
  if coalesce(as_num(new.plan->>'startup'), 0) <> most then raise exception 'Only someone who can change fees can change the start-up cost.'; end if;
  return new;
end $$;
create trigger fd_enrolments_ok before insert or update on public.fd_enrolments for each row execute function public.fd_enrolments_ok();

-- ---------- staff: invitations, and nobody gives more than they have ----------
create table public.school_invites (
  id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade, person_id uuid references public.people(id) on delete cascade,
  email text not null, name text not null, role text not null, role_id uuid references public.school_roles(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled','added')),
  invited_by uuid references public.people(id), created_at timestamptz not null default now(), answered_at timestamptz);
create index school_invites_school on public.school_invites (school_id, created_at desc);
create unique index school_invites_one on public.school_invites (school_id, person_id) where status = 'pending';
alter table public.school_invites enable row level security; -- read and changed only through the functions below
-- What a role lets someone do. Empty (null) means everything.
create or replace function public.role_perms(p_role text, p_role_id uuid, p_perms text[]) returns text[]
language sql stable security definer set search_path = public as $$
  select case when p_role = 'owner' then null when p_role_id is not null then coalesce((select perms from school_roles where id = p_role_id), '{}')
    when p_perms is not null then p_perms when p_role = 'admin' then null
    when p_role = 'desk' then array['admin_hub','school_os','birthday_party','holiday_camp','private_lessons','grading','kids_curriculum']
    else array['instructor_hub','school_os','birthday_party','holiday_camp','private_lessons','grading','kids_curriculum'] end
$$;
create or replace function public.can_give(p_school uuid, p_want text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select my_perms(p_school) is null or (p_want is not null and p_want <@ my_perms(p_school))
$$;
drop function public.hub_add_staff(uuid, text, text, text, text);
-- Someone new to MAM Hub goes straight on the team. Someone already here is asked first: nothing about them is shared until
-- they say yes (returns nothing then). At most 20 a day per school, and the same address once a week.
create or replace function public.hub_add_staff(p_school uuid, p_name text, p_email text, p_mobile text, p_role text, p_role_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; e text := lower(trim(p_email)); on_ boolean; rl text := p_role; nm text := left(trim(coalesce(p_name, '')), 120);
begin
  if not coalesce(school_role(p_school) in ('owner','admin'), false) then raise exception 'Only the school''s owner can add staff.'; end if;
  if p_role_id is not null then
    select perm_base(perms) into rl from school_roles where id = p_role_id and school_id = p_school and not archived;
    if rl is null then raise exception 'That role isn''t at this school.'; end if;
  elsif p_role is null or p_role not in ('admin','instructor','desk') then raise exception 'Pick a role: admin, instructor or front desk.'; end if;
  if not can_give(p_school, role_perms(rl, p_role_id, null)) then raise exception 'You can only give access you have yourself. Ask the owner.'; end if;
  if e is null or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 200 then raise exception 'That email doesn''t look right.'; end if;
  if nm = '' then raise exception 'Add their name.'; end if;
  perform pg_advisory_xact_lock(hashtext('staff:' || p_school));
  if exists (select 1 from school_people sp join people p on p.id = sp.person_id where sp.school_id = p_school and p.email = e) then raise exception 'They''re already on your team.'; end if;
  if exists (select 1 from school_invites where school_id = p_school and email = e and status in ('pending','declined','cancelled') and created_at > now() - interval '7 days') then
    raise exception 'You''ve already asked them this week. You can ask again 7 days after the last time.'; end if;
  if (select count(*) from school_invites where school_id = p_school and created_at >= syd_start()) >= 20 then raise exception 'That''s 20 people added today, the most for one day. Try again tomorrow.'; end if;
  select id, active into pid, on_ from people where email = e;
  if pid is null then
    insert into people (email, name, mobile) values (e, nm, nullif(left(trim(coalesce(p_mobile, '')), 30), '')) returning id into pid;
    insert into school_people (school_id, person_id, role, role_id) values (p_school, pid, rl, p_role_id);
    insert into school_invites (school_id, person_id, email, name, role, role_id, status, invited_by, answered_at) values (p_school, pid, e, nm, rl, p_role_id, 'added', my_person_id(), now());
    return pid;
  end if;
  -- asked: they see it when they next sign in. Someone who was turned off never does, and the school isn't told why.
  update school_invites set status = 'cancelled', answered_at = now() where school_id = p_school and person_id = pid and status = 'pending';
  insert into school_invites (school_id, person_id, email, name, role, role_id, invited_by) values (p_school, pid, e, nm, rl, p_role_id, my_person_id());
  return null;
end $$;
create or replace function public.hub_remove_staff(p_school uuid, p_person uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t school_people;
begin
  if not coalesce(school_role(p_school) in ('owner','admin'), false) then raise exception 'Only the school''s owner can change the team.'; end if;
  if p_person = my_person_id() then raise exception 'You can''t take yourself off.'; end if;
  select * into t from school_people where school_id = p_school and person_id = p_person;
  if not found then return; end if;
  if t.role = 'owner' then raise exception 'The owner stays on the team.'; end if;
  if not can_give(p_school, role_perms(t.role, t.role_id, t.perms)) then raise exception 'They have more access than you. Ask the owner.'; end if;
  delete from school_people where school_id = p_school and person_id = p_person;
end $$;
-- The signed-in person's own invitations.
create or replace function public.my_invites() returns table (id uuid, school text, role text, role_name text, invited_by text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.id, coalesce(st.brand_name, s.name), i.role, r.name, p.name, i.created_at from school_invites i join schools s on s.id = i.school_id
    left join school_setup st on st.school_id = i.school_id left join school_roles r on r.id = i.role_id left join people p on p.id = i.invited_by
  where i.person_id = my_person_id() and i.status = 'pending' and s.status <> 'ended' order by i.created_at
$$;
create or replace function public.hub_answer_invite(p_invite uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = public as $$
declare i school_invites; rl text;
begin
  select * into i from school_invites where id = p_invite and person_id = my_person_id() and status = 'pending' for update;
  if not found then raise exception 'That invitation has ended.'; end if;
  if p_yes is true then
    rl := i.role;
    if i.role_id is not null then select perm_base(perms) into rl from school_roles where id = i.role_id and not archived; if rl is null then raise exception 'That role has changed. Ask the school to invite you again.'; end if; end if;
    insert into school_people (school_id, person_id, role, role_id) values (i.school_id, i.person_id, rl, i.role_id) on conflict do nothing;
  end if;
  update school_invites set status = case when p_yes is true then 'accepted' else 'declined' end, answered_at = now() where id = i.id;
end $$;
-- People a school has asked who haven't answered: only what the school typed itself.
create or replace function public.team_invites() returns table (id uuid, school_id uuid, name text, email text, role text, role_id uuid, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.id, i.school_id, i.name, i.email, i.role, i.role_id, i.created_at from school_invites i where i.status = 'pending' and school_role(i.school_id) in ('owner','admin') order by i.created_at
$$;
create or replace function public.hub_cancel_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update school_invites set status = 'cancelled', answered_at = now() where id = p_invite and status = 'pending' and coalesce(school_role(school_id) in ('owner','admin'), false);
  if not found then raise exception 'That invitation has ended.'; end if;
end $$;

-- ---------- MAM's private notes ----------
-- The old columns stay but are always blank: anything written to them goes to these tables, which only MAM can read.
create table public.call_notes (call_id uuid primary key references public.calls(id) on delete cascade deferrable initially deferred, school_id uuid not null, notes text not null default '', updated_at timestamptz not null default now());
create table public.school_private (school_id uuid primary key references public.schools(id) on delete cascade deferrable initially deferred, notes text, updated_at timestamptz not null default now());
alter table public.call_notes enable row level security;
alter table public.school_private enable row level security;
create policy call_notes_mam on public.call_notes for select to authenticated using (is_mam());
create policy school_private_mam on public.school_private for select to authenticated using (is_mam());
insert into public.call_notes (call_id, school_id, notes) select id, school_id, notes from public.calls where notes <> '';
insert into public.school_private (school_id, notes) select id, notes from public.schools where coalesce(notes, '') <> '';
create or replace function public.call_notes_move() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if length(new.notes) > 20000 then raise exception 'Those notes are too long. The most is 20,000 characters.'; end if;
  if tg_op = 'UPDATE' or coalesce(new.notes, '') <> '' then
    insert into call_notes (call_id, school_id, notes) values (new.id, new.school_id, coalesce(new.notes, '')) on conflict (call_id) do update set notes = excluded.notes, updated_at = now(); end if;
  new.notes := ''; return new;
end $$;
create or replace function public.school_notes_move() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if length(new.notes) > 20000 then raise exception 'Those notes are too long. The most is 20,000 characters.'; end if;
  if tg_op = 'UPDATE' or coalesce(new.notes, '') <> '' then
    insert into school_private (school_id, notes) values (new.id, new.notes) on conflict (school_id) do update set notes = excluded.notes, updated_at = now(); end if;
  new.notes := null; return new;
end $$;
do $$ begin
  alter table public.calls disable trigger user; alter table public.schools disable trigger user;
  update public.calls set notes = '' where notes <> ''; update public.schools set notes = null where notes is not null;
  alter table public.calls enable trigger user; alter table public.schools enable trigger user;
end $$;
create trigger call_notes_move before insert or update of notes on public.calls for each row execute function public.call_notes_move();
create trigger school_notes_move before insert or update of notes on public.schools for each row execute function public.school_notes_move();
create trigger call_notes_super_log after insert or update on public.call_notes for each row execute function public.super_log_write();
create trigger school_private_super_log after insert or update on public.school_private for each row execute function public.super_log_write();

-- ---------- one-time keys: the same form sent twice is one booking ----------
create table public.once_keys (key text primary key, at timestamptz not null default now(), answer jsonb);
alter table public.once_keys enable row level security;
-- {go}: do the work. {answer}: it's done, here's the first answer. {wait}: it's being done right now.
create or replace function public.once_start(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a jsonb;
begin
  if random() < 0.02 then delete from once_keys where at < now() - interval '2 days'; end if;
  insert into once_keys as o (key) values (left(p_key, 200)) on conflict (key) do update set at = now() where o.answer is null and o.at < now() - interval '2 minutes';
  if found then return '{"go":true}'; end if;
  select answer into a from once_keys where key = left(p_key, 200);
  return case when a is null then '{"wait":true}'::jsonb else jsonb_build_object('answer', a) end;
end $$;
create or replace function public.once_end(p_key text, p_answer jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_answer is null then delete from once_keys where key = left(p_key, 200) and answer is null;
  else update once_keys set answer = p_answer where key = left(p_key, 200); end if;
end $$;

-- ---------- the game: coins are counted here, one step at a time ----------
alter table public.mh_game add column earn_day date, add column earned int not null default 0;
create or replace function public.game_save(p_school uuid, p_student uuid, p_save jsonb, p_a_day int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g mh_game; had int; want int := greatest(coalesce(as_num(p_save->>'coins'), 0), 0)::int; up int; today_ int;
begin
  insert into mh_game (student_id, school_id) values (p_student, p_school) on conflict (student_id) do nothing;
  select * into g from mh_game where student_id = p_student for update;
  had := greatest(coalesce(as_num(g.save->>'coins'), 0), 0)::int; today_ := case when g.earn_day = syd_day() then g.earned else 0 end;
  up := least(greatest(want - had, 0), greatest(p_a_day - today_, 0));
  g.save := p_save || jsonb_build_object('coins', case when want > had then had + up else want end);
  update mh_game set save = g.save, earn_day = syd_day(), earned = today_ + up, updated_at = now() where student_id = p_student;
  return g.save;
end $$;
create or replace function public.game_prize(p_school uuid, p_family uuid, p_student uuid, p_prize text, p_cost int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g mh_game; had int;
begin
  select * into g from mh_game where student_id = p_student for update;
  had := greatest(coalesce(as_num(g.save->>'coins'), 0), 0)::int;
  if not found or p_cost is null or p_cost <= 0 or had < p_cost then return '{"error":"coins"}'; end if;
  if (select count(*) from mh_requests where student_id = p_student and kind = 'prize' and status = 'new') >= 3 then return '{"error":"open"}'; end if;
  g.save := g.save || jsonb_build_object('coins', had - p_cost);
  update mh_game set save = g.save, updated_at = now() where student_id = p_student;
  insert into mh_requests (school_id, family_id, student_id, kind, data) values (p_school, p_family, p_student, 'prize', jsonb_build_object('prize', p_prize, 'cost', p_cost::text));
  return jsonb_build_object('save', g.save);
end $$;

-- ---------- sign-up and sign-in ----------
-- One inbox, however it's written: capitals, +tags, and Gmail's dots.
create or replace function public.email_norm(p text) returns text language sql immutable set search_path = public as $$
  select case when d in ('gmail.com','googlemail.com') then replace(l, '.', '') || '@gmail.com' else l || '@' || d end
  from (select split_part(split_part(lower(trim(p)), '@', 1), '+', 1) l, split_part(lower(trim(p)), '@', 2) d) x
$$;
-- A new school waits here until its owner opens the link sent to their email. Nothing is made before that.
create table public.pending_signups (id uuid primary key default gen_random_uuid(), email text not null, norm text not null, name text not null, mobile text, school text not null, city text,
  created_at timestamptz not null default now(), done_at timestamptz, school_id uuid references public.schools(id) on delete set null);
create index pending_signups_email on public.pending_signups (email); create index pending_signups_norm on public.pending_signups (norm);
alter table public.pending_signups enable row level security;
-- Saves a sign-up. 'off' or 'slow' are said out loud; everything else looks the same to whoever asked.
create or replace function public.signup_ask(p_email text, p_name text, p_mobile text, p_school text, p_city text, p_ip text) returns text
language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email)); n text := email_norm(p_email);
begin
  if is_off('signup') then return 'off'; end if;
  if not take_day('signup', p_ip, 3) then return 'slow'; end if;
  if random() < 0.1 then delete from pending_signups where done_at is null and created_at < now() - interval '30 days'; end if;
  -- one free trial per person: they already have a school (or work at MAM), under this address or the same inbox written another way
  if exists (select 1 from people p where email_norm(p.email) = n and (p.mam_role is not null or not p.active or exists (select 1 from school_people sp where sp.person_id = p.id and sp.role = 'owner')))
     or exists (select 1 from pending_signups where norm = n and done_at is not null) then return 'same'; end if;
  delete from pending_signups where norm = n and done_at is null;
  insert into pending_signups (email, norm, name, mobile, school, city) values (e, n, left(p_name, 120), nullif(left(p_mobile, 30), ''), left(p_school, 120), nullif(left(p_city, 80), ''));
  return 'saved';
end $$;
create or replace function public.link_me() returns people
language plpgsql security definer set search_path = public as $$
declare me people; em text := lower(auth.jwt() ->> 'email'); w pending_signups; sid uuid;
begin
  if auth.uid() is null or em is null then raise exception 'not signed in'; end if;
  select * into me from people where user_id = auth.uid();
  if found and not me.active then return null; end if;
  if not found then
    -- only an address that has been proven by opening the link
    if not exists (select 1 from auth.users where id = auth.uid() and lower(email) = em and email_confirmed_at is not null) then return null; end if;
    update people set user_id = auth.uid() where email = em and user_id is null and active returning * into me;
  end if;
  select * into w from pending_signups where email = em and done_at is null and created_at > now() - interval '7 days' order by created_at desc limit 1;
  if w.id is null or (me.id is null and exists (select 1 from people where email = em)) then return me; end if;
  perform pg_advisory_xact_lock(hashtext('signup'));
  select * into w from pending_signups where id = w.id and done_at is null for update;
  if not found then return me; end if;
  if exists (select 1 from people p where email_norm(p.email) = w.norm and (p.mam_role is not null or exists (select 1 from school_people sp where sp.person_id = p.id and sp.role = 'owner'))) then
    update pending_signups set done_at = now() where id = w.id; return me; end if;
  if is_off('signup') then if me.id is not null then return me; end if; raise exception 'New schools are paused right now. Please try again later.'; end if;
  if (select count(*) from pending_signups where done_at >= syd_start() and school_id is not null) >= 40 then
    if me.id is not null then return me; end if;
    raise exception 'Lots of schools are joining today. Your sign-up is saved: please sign in again tomorrow.'; end if;
  if me.id is null then insert into people (email, name, mobile) values (em, w.name, w.mobile) returning * into me;
    update people set user_id = auth.uid() where id = me.id returning * into me;
  elsif not exists (select 1 from school_invites where person_id = me.id and status = 'accepted') then
    -- they signed up themselves: any school that had already typed in their address has to ask them
    with gone as (delete from school_people sp using school_invites i where sp.person_id = me.id and i.person_id = me.id and i.school_id = sp.school_id and i.status = 'added' and sp.role <> 'owner'
      and not exists (select 1 from practice_calls c where c.person_id = me.id) returning i.id)
    update school_invites set status = 'pending', answered_at = null where id in (select id from gone);
  end if;
  insert into schools (name, city, plan, status, started, notes) values (w.school, w.city, 'trial', 'active', syd_day(), 'Signed up on the web.') returning id into sid;
  insert into school_people (school_id, person_id, role) values (sid, me.id, 'owner');
  insert into school_setup (school_id, brand_name) values (sid, w.school);
  update pending_signups set done_at = now(), school_id = sid where id = w.id;
  return me;
end $$;
-- Sign-in links only go to people who are in the hub or have just signed up.
create or replace function public.signin_gate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from people where email = lower(new.email) and active) or exists (select 1 from pending_signups where email = lower(new.email) and created_at > now() - interval '7 days') then return new; end if;
  raise exception 'This email isn''t in MAM Hub.';
end $$;
create trigger mam_signin_gate before insert on auth.users for each row execute function public.signin_gate();
-- Sign-in emails: 1 a minute and 5 an hour to one address, 200 a day in total.
create table public.mail_sends (id bigint generated always as identity primary key, email text not null, at timestamptz not null default now());
create index mail_sends_at on public.mail_sends (at); create index mail_sends_email on public.mail_sends (email, at);
alter table public.mail_sends enable row level security;
create or replace function public.mail_take(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare e text := email_norm(p_email); boss boolean := exists (select 1 from people where email = lower(p_email) and super and active);
begin
  perform pg_advisory_xact_lock(hashtext('mail'));
  delete from mail_sends where at < now() - interval '2 days';
  if is_off('emails') and not boss then return 'off'; end if;
  if exists (select 1 from mail_sends where email = e and at > now() - interval '1 minute') then return 'minute'; end if;
  if (select count(*) from mail_sends where email = e and at > now() - interval '1 hour') >= 5 then return 'hour'; end if;
  if (select count(*) from mail_sends where at >= syd_start()) >= 200 and not boss then return 'day'; end if;
  insert into mail_sends (email) values (e); return 'ok';
end $$;

-- ---------- AI spending ----------
-- Every call to Claude is written down before it starts, with the most it could cost, then settled at what it did cost.
create table public.ai_jobs (id uuid primary key default gen_random_uuid(), person_id uuid not null references public.people(id) on delete cascade, school_id uuid references public.schools(id) on delete set null,
  kind text not null check (kind in ('reply','score','summary')), ref uuid, hold numeric(8,4) not null, cost numeric(8,4), started_at timestamptz not null default now(), ended_at timestamptz);
create index ai_jobs_at on public.ai_jobs (started_at); create index ai_jobs_open on public.ai_jobs (started_at) where ended_at is null; create index ai_jobs_ref on public.ai_jobs (ref) where kind = 'summary';
alter table public.ai_jobs enable row level security;
create policy ai_jobs_read on public.ai_jobs for select to authenticated using (is_super());
-- {ok, id} to go ahead, or {ok: false, error} in plain words. US dollars, by Sydney day.
create or replace function public.ai_start(p_person uuid, p_school uuid, p_kind text, p_ref uuid, p_hold numeric, p_ip text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare jid uuid; t0 timestamptz := syd_start(); no text; tomorrow text := ' It starts again tomorrow.';
begin
  if not take_try('ai', p_ip, 60) then return jsonb_build_object('ok', false, 'error', 'That''s a lot of requests from this connection. Try again in an hour.'); end if;
  perform pg_advisory_xact_lock(hashtext('ai'));
  update ai_jobs set ended_at = now(), cost = hold where ended_at is null and started_at < now() - interval '3 minutes'; -- it never came back: count the most it could have cost
  if is_off('ai') or (p_kind in ('reply','score') and is_off('practice')) then no := 'This is switched off for now. Please try again later.';
  elsif exists (select 1 from ai_jobs where person_id = p_person and ended_at is null) then no := 'Claude is still on your last one. Wait for it to finish, then try again.';
  elsif (select count(*) from ai_jobs where ended_at is null) >= 10 then no := 'Claude is busy. Try again in a minute.';
  elsif p_kind = 'summary' and (select count(*) from ai_jobs where person_id = p_person and kind = 'summary' and started_at >= t0) >= 30 then no := 'That''s 30 summaries today, the most for one day.' || tomorrow;
  elsif p_kind = 'summary' and (select count(*) from ai_jobs where ref = p_ref and kind = 'summary') >= 5 then no := 'This call has been summarised 5 times, the most for one call. Edit the summary by hand.';
  elsif (select coalesce(sum(coalesce(cost, hold)), 0) from ai_jobs where person_id = p_person and started_at >= t0) + p_hold > 2 then no := 'You''ve reached today''s limit for Claude.' || tomorrow;
  elsif p_school is not null and (select coalesce(sum(coalesce(cost, hold)), 0) from ai_jobs where school_id = p_school and started_at >= t0) + p_hold > 6 then no := 'Your school has reached today''s limit for Claude.' || tomorrow;
  elsif (select coalesce(sum(coalesce(cost, hold)), 0) from ai_jobs where started_at >= t0) + p_hold > 20 then no := 'MAM Hub has reached today''s limit for Claude.' || tomorrow; end if;
  if no is not null then return jsonb_build_object('ok', false, 'error', no); end if;
  insert into ai_jobs (person_id, school_id, kind, ref, hold) values (p_person, p_school, p_kind, p_ref, p_hold) returning id into jid;
  return jsonb_build_object('ok', true, 'id', jid);
end $$;
create or replace function public.ai_end(p_id uuid, p_cost numeric) returns void language sql security definer set search_path = public as $$
  update ai_jobs set ended_at = now(), cost = coalesce(p_cost, hold) where id = p_id and ended_at is null $$;
-- A new practice call: 10 a day each; a school on a free trial has 5 in total.
create or replace function public.practice_start(p_person uuid, p_school uuid, p_scenario uuid, p_level text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c practice_calls; sc practice_scenarios;
begin
  if is_off('ai') or is_off('practice') then return '{"ok":false,"error":"Practice calls are switched off for now. Please try again later."}'; end if;
  perform pg_advisory_xact_lock(hashtext('practice'));
  if (select count(*) from practice_calls where person_id = p_person and created_at >= syd_start()) >= 10 then
    return '{"ok":false,"error":"That''s 10 practice calls today, the most for one day. Have a break and come back tomorrow."}'; end if;
  if p_school is not null and (select plan from schools where id = p_school) = 'trial' and not exists (select 1 from subscriptions where school_id = p_school and status in ('active','past_due'))
     and (select count(*) from practice_calls where school_id = p_school) >= 5 then
    return '{"ok":false,"error":"Your free trial comes with 5 practice calls for the school, and they''ve been used. Choose a plan to keep practising."}'; end if;
  select * into sc from practice_scenarios where id = p_scenario;
  if not found then return '{"ok":false,"error":"Pick a call."}'; end if;
  insert into practice_calls (person_id, school_id, scenario_id, title, level, turns) values (p_person, p_school, sc.id, sc.title, p_level, jsonb_build_array(jsonb_build_object('r', 'parent', 't', sc.opener))) returning * into c;
  return jsonb_build_object('ok', true, 'call', to_jsonb(c));
end $$;
-- What gets sent to Claude has a size limit.
create or replace function public.practice_len() returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(new);
begin
  if greatest(length(r->>'title'), length(r->>'situation'), length(r->>'parent'), length(r->>'opener'), length(r->>'wording'), length(r->>'checklist')) > 2000 then
    raise exception 'That''s too long. The most is 2,000 characters in a box.'; end if;
  return new;
end $$;
create trigger practice_scenarios_len before insert or update on public.practice_scenarios for each row execute function public.practice_len();
create trigger practice_wording_len before insert or update on public.practice_wording for each row execute function public.practice_len();

-- ---------- logos: only through the mb-logo function, which looks inside the file ----------
drop policy if exists logos_add on storage.objects;
drop policy if exists logos_change on storage.objects;
update storage.buckets set file_size_limit = 307200 where id = 'logos';

-- ---------- spare rights ----------
-- Signed-out visitors use the edge functions only, never the tables.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon;
revoke all on public.mh_days, public.mh_tries, public.school_invites, public.once_keys, public.pending_signups, public.mail_sends from authenticated;
revoke insert, update, delete on public.call_notes, public.school_private, public.ai_jobs from authenticated;
revoke insert, delete on public.off_switches from authenticated;
alter function public.perm_keys() set search_path = public;
alter function public.perm_base(text[]) set search_path = public;
do $$ declare f record; begin
  -- used inside rules and table checks, so signed-in people need them; nobody else does
  for f in select p.oid::regprocedure s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
    ('perm_keys','perm_base','perm_owner','hub_system_of','hub_numbers_ok','tpl_no_emoji','fd_member','os_member','roll_member','pay_member','leads_person','kpi_mine','as_num','syd_day','syd_start',
     'staff_kids','staff_trials','grade_up','party_lead','hub_add_staff','hub_remove_staff','my_invites','hub_answer_invite','team_invites','hub_cancel_invite','link_me') loop
    execute format('revoke all on function %s from public, anon', f.s); execute format('grant execute on function %s to authenticated, service_role', f.s); end loop;
  -- triggers, and steps only the edge functions take
  for f in select p.oid::regprocedure s, p.prorettype = 'trigger'::regtype trg from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
    ('school_roles_touch','mh_guard','mh_codes_stamp','rls_auto_enable','off_switches_stamp','fd_holds_ok','fd_cancels_ok','fd_enrolments_ok','call_notes_move','school_notes_move','signin_gate','practice_len',
     'take_day','take_try','is_off','one_ip','role_perms','can_give','hold_inside','once_start','once_end','game_save','game_prize','signup_ask','email_norm','mail_take','ai_start','ai_end','practice_start') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s); execute format('grant execute on function %s to service_role', f.s); end loop;
end $$;

insert into mb_admin.schema_migrations (name) values ('0033_security_and_limits.sql') on conflict do nothing;
