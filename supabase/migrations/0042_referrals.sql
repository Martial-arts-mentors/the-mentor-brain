-- Referrals (0042): a Business Mastery school refers another school owner from the hub. MAM follows it up; when the
-- referred school joins, the school that referred them earns 30 days added to its membership (Mark's decision,
-- 23 Dec 2026), shown as owed until MAM has added it in Stripe and marks it given. Each referral is the referring
-- school's own: its owners and admins see theirs; MAM sees and handles all of them.

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,       -- the school that referred
  referred_by uuid references public.people(id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),               -- the owner being referred
  school_name text check (char_length(school_name) <= 160),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (char_length(phone) <= 40),
  note text check (char_length(note) <= 600),
  status text not null default 'new' check (status in ('new', 'contacted', 'joined', 'not_now')),
  reward_days int not null default 30 check (reward_days between 0 and 365),
  reward text not null default 'none' check (reward in ('none', 'owed', 'given')),
  reward_note text,
  handled_by uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists referrals_school on public.referrals(school_id, created_at desc);
alter table public.referrals enable row level security;
drop policy if exists referrals_read on public.referrals;
create policy referrals_read on public.referrals for select to authenticated using (is_mam() or leads_school(school_id));
drop policy if exists referrals_add on public.referrals;
create policy referrals_add on public.referrals for insert to authenticated
  with check (leads_school(school_id) and referred_by = my_person_id() and status = 'new' and reward = 'none');
drop policy if exists referrals_mam on public.referrals;
create policy referrals_mam on public.referrals for update to authenticated using (is_mam()) with check (is_mam());

-- When MAM marks a referral joined, the reward becomes owed (once).
create or replace function public.referral_reward() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'joined' and old.status <> 'joined' and new.reward = 'none' then new.reward := 'owed'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists referrals_reward on public.referrals;
create trigger referrals_reward before update on public.referrals for each row execute function public.referral_reward();
