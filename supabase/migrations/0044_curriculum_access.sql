-- Curriculum Builder (0044): $49 a month for up to 3 programs, and who sees how much of the year.
-- Owners, admins and anyone given "Full year of lesson plans" (head instructors, program directors) see all 52 weeks.
-- Everyone else at the school sees one month at a time: this month's weeks, the week still running from last month,
-- and the coming week near the end of the month. The database enforces it, not just the screen.

update public.hub_systems set price_month = 49, blurb = 'Your own 52-week curriculum for up to 3 programs, built with you in minutes.'
where key = 'curriculum_builder';

create or replace function public.perm_keys() returns text[]
language sql immutable set search_path = public as $$
  select array['admin_hub','instructor_hub','school_os','birthday_party','holiday_camp','private_lessons','grading','kids_curriculum',
               'manage','approve','fees','records','numbers','payments','curriculum_year']
$$;

-- Is a builder week (its Monday, as text) open to someone who sees one month at a time?
create or replace function public.cb_week_open(p_starts text) returns boolean
language plpgsql stable set search_path = public as $$
declare d date; t date := syd_day(); m date := date_trunc('month', syd_day())::date;
begin
  begin d := p_starts::date; exception when others then return false; end;
  return d >= m - 6 and d < greatest((m + interval '1 month')::date, t + 8);
end $$;
revoke all on function public.cb_week_open(text) from public, anon;
grant execute on function public.cb_week_open(text) to authenticated, service_role;

drop policy if exists hub_items_read on public.hub_items;
create policy hub_items_read on public.hub_items for select to authenticated using (
  public.is_mam()
  or (school_id is null and published and exists (select 1 from school_people sp where sp.person_id = public.my_person_id()
        and public.has_system(sp.school_id, public.hub_system_of(kind))))
  or (school_id is not null and public.can_use(school_id, public.hub_system_of(kind))
      and (coalesce(fields->>'builder', '') <> '1' or public.has_perm(school_id, 'curriculum_year') or public.cb_week_open(fields->>'starts'))));
