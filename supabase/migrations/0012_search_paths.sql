-- MAM Hub: pin the search path of two small helpers from 0011 (the Supabase security advisor flags any function without one).
alter function public.hub_system_of(text) set search_path = public;
alter function public.hub_numbers_ok(jsonb) set search_path = public;

create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0012_search_paths.sql') on conflict do nothing;
