-- Birthday Party System (a done-for-you module, key birthday_party).
-- Families book a party on the school's own page (/<slug>/party), served by the mb-party edge function, which adds a
-- request here. Staff confirm it, assign the team, tick off the run sheet and mark the deposit and balance as paid.
-- No card details are taken: the family pays on the school's own payment page (cfg.party.deposit_link).
-- The school's packages, times and rules live in hub_config.cfg.party.
-- Nothing is deleted: a booking is cancelled or archived.
create table public.bp_bookings (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),   -- the family's own status page: /<slug>/party/<token>
  status text not null default 'requested' check (status in ('requested','confirmed','done','cancelled')),
  package jsonb not null default '{}'::jsonb,              -- what they chose, as it was then: {name, minutes, price, deposit, kids}
  party_on date not null,
  start_time text not null check (start_time ~ '^\d{2}:\d{2}$'),
  child_name text not null check (char_length(child_name) between 1 and 120),
  child_age int check (child_age is null or child_age between 1 and 18),
  kids int check (kids is null or kids between 1 and 60),
  parent_name text not null check (char_length(parent_name) between 1 and 120),
  mobile text not null check (char_length(mobile) between 6 and 30),
  email text,
  notes text,                -- what the family wrote
  staff_notes text,
  staff_ids uuid[] not null default '{}',
  checklist jsonb not null default '{}'::jsonb,            -- run sheet ticks: {item: true}
  deposit_paid_at timestamptz,
  paid_at timestamptz,
  agreed_at timestamptz,     -- the family ticked the party rules
  family_id uuid references public.fd_families(id) on delete set null,
  source text not null default 'online' check (source in ('online','staff')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index bp_bookings_school on public.bp_bookings(school_id, party_on);
-- Two families booking the same time online at once: only one gets it. (Staff can still book a second party at a time.)
create unique index bp_bookings_one_online on public.bp_bookings(school_id, party_on, start_time) where source = 'online' and status <> 'cancelled' and not archived;

create trigger bp_bookings_stamp before insert or update on public.bp_bookings for each row execute function public.hub_rec_stamp();

alter table public.bp_bookings enable row level security;
-- The school's team reads, adds and changes bookings while the school has the module; nobody deletes.
create policy bp_bookings_read on public.bp_bookings for select to authenticated using (can_use(school_id, 'birthday_party'));
create policy bp_bookings_add on public.bp_bookings for insert to authenticated with check (can_use(school_id, 'birthday_party'));
create policy bp_bookings_change on public.bp_bookings for update to authenticated using (can_use(school_id, 'birthday_party')) with check (can_use(school_id, 'birthday_party'));
-- The super admin, as on every other table (0018).
create policy bp_bookings_super_read on public.bp_bookings for select using (is_super());
create policy bp_bookings_super_add on public.bp_bookings for insert with check (is_super());
create policy bp_bookings_super_change on public.bp_bookings for update using (is_super()) with check (is_super());
create trigger bp_bookings_super_log after insert or update on public.bp_bookings for each row execute function super_log_write();

insert into mb_admin.schema_migrations (name) values ('0023_birthday_party.sql') on conflict do nothing;
