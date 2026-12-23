-- MAM's platform fee on payments schools take through the hub (0040). Families pay the school through the school's own
-- Stripe (Stripe Connect, Standard accounts, direct charges): the money is the school's and goes to the school. When the
-- fee is on, Stripe moves MAM's share (an "application fee", a percentage of each online payment for a camp, party,
-- private lesson or grading) to MAM's Stripe account as part of the same payment. MAM never holds a school's money.
-- Off for everyone until a MAM admin switches it on (settings 'platform_fee'), which waits for MAM's own company and
-- Stripe account, the platform terms schools agree to, and GST on the fee. A school can have its own rate, or none.

create table if not exists public.platform_fees (
  school_id uuid primary key references public.schools(id) on delete cascade,
  percent numeric(4,2) not null check (percent >= 0 and percent <= 10),
  note text,
  updated_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.platform_fees enable row level security;
drop policy if exists platform_fees_read on public.platform_fees;
create policy platform_fees_read on public.platform_fees for select to authenticated using (is_mam() or in_school(school_id));
drop policy if exists platform_fees_write on public.platform_fees;
create policy platform_fees_write on public.platform_fees for all to authenticated using (is_mam_admin()) with check (is_mam_admin());

-- What MAM's share was on each payment page, so the statement adds up exactly what Stripe moved.
alter table public.pay_sessions add column if not exists fee_cents int not null default 0 check (fee_cents >= 0);

insert into public.settings (key, value) values ('platform_fee', jsonb_build_object('on', false, 'percent', 2.5)) on conflict (key) do nothing;

-- Schools see whether a fee applies to them (the rate only, nothing else in settings).
create or replace function public.platform_fee_for(p_school uuid) returns numeric
language sql security definer set search_path = '' stable as $$
  select case when coalesce((select (value->>'on')::boolean from public.settings where key = 'platform_fee'), false)
    then coalesce((select percent from public.platform_fees where school_id = p_school), (select (value->>'percent')::numeric from public.settings where key = 'platform_fee'), 0)
    else 0 end
  where public.is_mam() or public.in_school(p_school) or auth.role() = 'service_role' or current_setting('role', true) = 'service_role';
$$;
revoke all on function public.platform_fee_for(uuid) from public, anon;
grant execute on function public.platform_fee_for(uuid) to authenticated, service_role;
