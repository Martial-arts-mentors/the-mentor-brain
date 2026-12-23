-- Curriculum Builder (0046): next month's full weeks are written ahead, every hour, a few at a time (mb-curriculum-hook),
-- so instructors always have the full week ready when their month opens. It does nothing until the Claude key is added.
do $$ begin
  perform cron.unschedule('mam-curriculum') where exists (select 1 from cron.job where jobname = 'mam-curriculum');
  perform cron.schedule('mam-curriculum', '15 * * * *', $job$
    select net.http_post(
      url := 'https://cicdhquuwkxwmkshtkzg.supabase.co/functions/v1/mb-curriculum-hook',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select secret from mb_admin.cron_keys where name = 'daily')),
      body := '{"act":"daily"}'::jsonb,
      timeout_milliseconds := 300000);
  $job$);
end $$;
