-- MAM's own money, watched every day so no payment slips through (0038).
-- A copy of MAM's Stripe: every subscription and every unpaid invoice, read each morning and kept up to date by Stripe's
-- webhook. A failed payment alerts MAM straight away and again at 3, 7 and 14 days while it's still unpaid. Old unpaid
-- invoices wait for a decision (chase or void). Nothing here is shown to clients and nothing is sent to them.

alter table public.subscriptions add column if not exists customer_name text;
alter table public.subscriptions add column if not exists customer_email text;
alter table public.subscriptions add column if not exists interval_count int;
alter table public.subscriptions add column if not exists product_name text;
alter table public.subscriptions add column if not exists synced_at timestamptz;

create table if not exists public.mam_invoices (
  id text primary key check (id ~ '^in_[A-Za-z0-9]+$'),   -- the Stripe invoice
  customer_ref text,
  customer_name text,
  customer_email text,
  school_id uuid references public.schools(id) on delete set null,
  subscription_ref text,
  what text,                                  -- the first line of the invoice, e.g. "Business Mastery"
  amount_cents int not null default 0,        -- still owing
  currency text not null default 'aud',
  status text not null check (status in ('draft', 'open', 'paid', 'void', 'uncollectible')),
  attempts int not null default 0,
  next_attempt_at timestamptz,
  invoice_at timestamptz,                     -- when Stripe made the invoice
  link text,                                  -- Stripe's own page where the client can pay it
  decision text check (decision in ('chase', 'void', 'leave')),
  decision_note text,
  decided_by uuid references public.people(id) on delete set null,
  decided_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists mam_invoices_open on public.mam_invoices(status, invoice_at) where status = 'open';

-- Each alert is sent once: the first failure, then day 3, 7 and 14 while the invoice is still open.
create table if not exists public.money_alerts (
  invoice_id text not null references public.mam_invoices(id) on delete cascade,
  stage text not null check (stage in ('failed', 'd3', 'd7', 'd14')),
  sent_at timestamptz not null default now(),
  primary key (invoice_id, stage)
);

alter table public.mam_invoices enable row level security;
alter table public.money_alerts enable row level security;
drop policy if exists mam_invoices_read on public.mam_invoices;
create policy mam_invoices_read on public.mam_invoices for select to authenticated using (is_mam());
drop policy if exists mam_invoices_decide on public.mam_invoices;
create policy mam_invoices_decide on public.mam_invoices for update to authenticated using (is_mam_admin()) with check (is_mam_admin());
drop policy if exists money_alerts_read on public.money_alerts;
create policy money_alerts_read on public.money_alerts for select to authenticated using (is_mam());

insert into public.settings (key, value) values ('money', jsonb_build_object('alerts', true)) on conflict (key) do nothing;

-- The morning check, 15 minutes after the nurture run, with the same database-only key.
do $$ begin
  perform cron.unschedule('mam-money') where exists (select 1 from cron.job where jobname = 'mam-money');
  perform cron.schedule('mam-money', '45 21 * * *', $job$
    select net.http_post(
      url := 'https://cicdhquuwkxwmkshtkzg.supabase.co/functions/v1/mb-money-hook',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select secret from mb_admin.cron_keys where name = 'daily')),
      body := '{"act":"daily"}'::jsonb,
      timeout_milliseconds := 60000);
  $job$);
end $$;
