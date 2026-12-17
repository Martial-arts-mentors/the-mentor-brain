-- Card payments through each school's own Stripe (Stripe Connect, Standard accounts). A school links its own Stripe
-- account (Stripe's own onboarding: MAM Hub never sees card or bank details). Families then pay a grading fee, camp
-- booking, private lesson or party deposit on Stripe Checkout, straight into the school's account, and it's marked paid.
-- Only the mb-stripe edge function writes these tables (it checks who is asking); the school's team can read them.
create table public.pay_accounts (
  school_id uuid primary key references public.schools(id) on delete cascade,
  stripe_account text not null check (stripe_account ~ '^acct_[A-Za-z0-9]+$'),
  charges_enabled boolean not null default false,
  details_submitted boolean not null default false,
  mode text not null default 'test' check (mode in ('test','live')),
  card_on boolean not null default true,          -- the owner can turn card payments off without unlinking
  connected_at timestamptz not null default now(),
  checked_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create table public.pay_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  kind text not null check (kind in ('grading','camp','lessons','party')),
  ref_id uuid not null,                            -- the entry or booking being paid for
  session_id text not null unique,
  amount_cents int not null check (amount_cents > 0),
  status text not null default 'open' check (status in ('open','paid','expired')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index pay_sessions_open on public.pay_sessions(school_id) where status = 'open';
alter table public.pay_accounts enable row level security;
alter table public.pay_sessions enable row level security;
do $$ declare t text; begin
  foreach t in array array['pay_accounts','pay_sessions'] loop
    execute format('create policy %I on public.%I for select to authenticated using (fd_member(school_id) or is_mam())', t || '_read', t);
    execute format('create policy %I on public.%I for select using (is_super())', t || '_super_read', t);
  end loop;
end $$;
insert into mb_admin.schema_migrations (name) values ('0030_stripe_connect.sql') on conflict do nothing;
