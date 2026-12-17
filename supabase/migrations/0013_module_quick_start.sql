-- MAM Hub: each module's quick start. When a school gets a module (paid for, or switched on by MAM), its owner sets it up in
-- about 2 minutes, with MAM's defaults filled in. This records when each one was set up, so the hub stops asking.
--   school_setup.modules  {"instructor_hub": "2026-12-17T03:00:00Z", ...}  module key -> when its quick start was finished
-- Written by the school's owner/admin or MAM, as the rest of school_setup is (0011's policies).
alter table public.school_setup add column if not exists modules jsonb not null default '{}'
  check (jsonb_typeof(modules) = 'object');

create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0013_module_quick_start.sql') on conflict do nothing;
