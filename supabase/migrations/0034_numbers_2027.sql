-- 2027 accountability numbers (Mark's 2027 plan): every school's starting point for the year (active students on
-- 1 January), its weekly membership fee, and, only if the school chooses to share it, its weekly revenue.
-- Benchmarks across MAM schools come from kpi_benchmarks(): medians and top quarters only, never a school's own figures,
-- and nothing until at least 3 schools have numbers.

alter table public.kpi_weekly add column if not exists revenue numeric(12,2) check (revenue >= 0);

create table if not exists public.school_numbers (
  school_id uuid not null references public.schools(id),
  year int not null check (year between 2020 and 2100),
  students_1jan int check (students_1jan >= 0),
  fee_weekly numeric(8,2) check (fee_weekly >= 0),
  share_revenue boolean not null default false,
  updated_by uuid references public.people(id),
  updated_at timestamptz not null default now(),
  primary key (school_id, year)
);
alter table public.school_numbers enable row level security;
create policy sn_mam on public.school_numbers for all to authenticated using (is_mam()) with check (is_mam());
create policy sn_school_read on public.school_numbers for select to authenticated using (in_school(school_id));
create policy sn_school_insert on public.school_numbers for insert to authenticated with check (public.has_perm(school_id, 'numbers'));
create policy sn_school_update on public.school_numbers for update to authenticated
  using (public.has_perm(school_id, 'numbers')) with check (public.has_perm(school_id, 'numbers'));
revoke all on public.school_numbers from anon;
grant select, insert, update on public.school_numbers to authenticated;

-- Benchmarks over the last 8 weeks of active schools with numbers. Rates: trials that came of those booked, joined of
-- those that came, and per month: net growth and stops as a share of active students. "top" is the top quarter's mark
-- (for stops, the lowest quarter).
create or replace function public.kpi_benchmarks() returns table (metric text, median numeric, top numeric, schools int)
language sql stable security definer set search_path = public, pg_temp as $$
  with w as (
    select k.school_id, sum(k.trials_booked) b, sum(k.trials_shown) sh, sum(k.joined) j, sum(k.cancels) c, avg(k.active_students) a
    from kpi_weekly k join schools s on s.id = k.school_id and s.status = 'active'
    where k.week_start >= current_date - 56
    group by k.school_id),
  r as (
    select 'show_rate' m, sh::numeric / nullif(b, 0) v from w
    union all select 'join_rate', j::numeric / nullif(sh, 0) from w
    union all select 'net_month', (j - c)::numeric / nullif(a, 0) / 2 from w
    union all select 'stops_month', c::numeric / nullif(a, 0) / 2 from w)
  select m, round(percentile_cont(0.5) within group (order by v)::numeric, 4),
    round((case when m = 'stops_month' then percentile_cont(0.25) within group (order by v) else percentile_cont(0.75) within group (order by v) end)::numeric, 4),
    count(*)::int
  from r where v is not null and public.my_person_id() is not null
  group by m having count(*) >= 3;
$$;
revoke all on function public.kpi_benchmarks() from public, anon;
grant execute on function public.kpi_benchmarks() to authenticated;
