-- Phase 8: MAM's own billing. What each client school pays MAM for (Platinum, a program), from Stripe, GHL or typed in by
-- MAM, with its status, so coaches see paid / past due / cancelled next to each client. No card details are stored and the
-- app never moves money: Stripe Checkout and the Stripe customer portal do that. Stripe and GHL tell us what happened through
-- webhooks (the mb-billing-hook function), which also give course access when someone buys a course through GHL.
-- Whether MAM moves its payments from GHL to Stripe is decision D4; this works with either.

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete set null,
  program_key text references public.programs(key) on update cascade,
  provider text not null default 'manual' check (provider in ('stripe','ghl','manual')),
  customer_ref text,                 -- Stripe customer id (cus_...) or GHL contact id
  subscription_ref text,             -- Stripe subscription id (sub_...) or GHL order/subscription id
  price_ref text,
  status text not null default 'active' check (status in ('active','trialing','past_due','unpaid','cancelled','incomplete')),
  amount_cents int check (amount_cents >= 0),
  currency text not null default 'aud',
  billing_interval text check (billing_interval in ('week','month','year','once')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, subscription_ref)
);
create index subscriptions_school on public.subscriptions(school_id);

-- What a Stripe price or a GHL product is: which program it pays for, and which course a buyer gets.
create table public.billing_products (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('stripe','ghl')),
  ref text not null,                 -- Stripe price id (price_...) or the GHL product id or exact product name
  label text not null,
  program_key text references public.programs(key) on update cascade,
  course_id uuid references public.courses(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (provider, ref)
);

-- Every webhook received, once each (so a repeated delivery does nothing twice). Contact details from the payload are kept
-- for MAM only; there are never card details in these events.
create table public.billing_events (
  id bigint generated always as identity primary key,
  provider text not null check (provider in ('stripe','ghl')),
  event_id text not null,
  type text not null,
  school_id uuid references public.schools(id) on delete set null,
  summary text,
  handled boolean not null default false,
  error text,
  payload jsonb,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);
create index billing_events_at on public.billing_events(received_at desc);

alter table public.subscriptions enable row level security;
alter table public.billing_products enable row level security;
alter table public.billing_events enable row level security;

-- Subscriptions: MAM reads all; MAM owners/admins add and change them by hand (for GHL or bank-transfer clients);
-- a school's owner/admin can see their own school's billing. Webhooks write with the service role.
create policy subscriptions_mam_read on public.subscriptions for select to authenticated using (is_mam());
create policy subscriptions_mam_write on public.subscriptions for insert to authenticated with check (is_mam_admin() and provider = 'manual');
create policy subscriptions_mam_update on public.subscriptions for update to authenticated using (is_mam_admin()) with check (is_mam_admin());
create policy subscriptions_school_read on public.subscriptions for select to authenticated
  using (school_id is not null and school_role(school_id) in ('owner','admin'));
create policy billing_products_read on public.billing_products for select to authenticated using (is_mam());
create policy billing_products_write on public.billing_products for all to authenticated using (is_mam_admin()) with check (is_mam_admin());
create policy billing_events_read on public.billing_events for select to authenticated using (is_mam());
revoke all on public.subscriptions, public.billing_products, public.billing_events from anon;

create or replace function public.subscriptions_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    -- what Stripe or GHL said can only be changed by them (through the webhook); MAM can still link it to a school and add a note
    if old.provider <> 'manual' and auth.uid() is not null then
      if (new.provider, new.customer_ref, new.subscription_ref, new.price_ref, new.status, new.amount_cents, new.current_period_end, new.cancel_at_period_end)
         is distinct from (old.provider, old.customer_ref, old.subscription_ref, old.price_ref, old.status, old.amount_cents, old.current_period_end, old.cancel_at_period_end) then
        raise exception 'This comes from %: change it there.', initcap(old.provider);
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger subscriptions_stamp before insert or update on public.subscriptions for each row execute function public.subscriptions_stamp();
revoke all on function public.subscriptions_stamp() from public, anon, authenticated;

-- Record this file as applied for scripts/migrate.sh (it was applied through the Supabase connector).
create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0009_billing.sql') on conflict do nothing;
