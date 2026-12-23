-- The school's Today screen and its 8am summary (0039).
-- today_counts(school) gives what needs doing at a school today, the same way the Admin Hub's Today tab counts it:
-- trials still to come today, trials to check (did they come?), follow-up calls due, holds and cancellations to approve,
-- and the school's open actions due today or overdue. Only the service role calls it (the mb-today-hook function, which
-- sends the 8am summary to owners and admins who turned on "8am summary" on a device). Schools see the same numbers in
-- the app from their own rows.

create or replace function public.today_counts(p_school uuid) returns jsonb
language sql security definer set search_path = '' stable as $$
  with d as (select (now() at time zone 'Australia/Sydney')::date as day)
  select jsonb_build_object(
    'trials_today', (select count(*) from public.fd_trials t, d where t.school_id = p_school and t.status = 'booked' and (t.at at time zone 'Australia/Sydney')::date = d.day and t.at >= now()),
    'trials_check', (select count(*) from public.fd_trials t where t.school_id = p_school and t.status = 'booked' and t.at < now()),
    'calls', (select count(*) from public.fd_trials t, d where t.school_id = p_school and t.status in ('attended', 'absent')
                and coalesce(t.outcome, '') not in ('not_interested', 'not_now', 'enrolled', 'member') and (t.next_on is null or t.next_on <= d.day)
                and not exists (select 1 from public.fd_enrolments e where e.family_id = t.family_id and e.status = 'enrolled')),
    'approve', (select count(*) from public.fd_holds h where h.school_id = p_school and h.status = 'pending')
             + (select count(*) from public.fd_cancels c where c.school_id = p_school and c.status = 'pending'),
    'actions', (select count(*) from public.actions a, d where a.school_id = p_school and a.side = 'school' and a.status = 'open' and a.due is not null and a.due <= d.day)
  );
$$;
revoke all on function public.today_counts(uuid) from public, anon, authenticated;
grant execute on function public.today_counts(uuid) to service_role;

-- 8am Sydney all year: the job runs at 21:00 and 22:00 UTC and the function sends only when it's 8am in Sydney.
do $$ begin
  perform cron.unschedule('mam-today') where exists (select 1 from cron.job where jobname = 'mam-today');
  perform cron.schedule('mam-today', '0 21,22 * * *', $job$
    select net.http_post(
      url := 'https://cicdhquuwkxwmkshtkzg.supabase.co/functions/v1/mb-today-hook',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select secret from mb_admin.cron_keys where name = 'daily')),
      body := '{"act":"daily"}'::jsonb,
      timeout_milliseconds := 60000);
  $job$);
end $$;
