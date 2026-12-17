-- Add-ons: modules that are built and ready, which a school switches on and sets up itself (a monthly price, no setup fee).
-- Done-for-you stays for modules MAM sets up for each school (a setup fee, then monthly).
alter table public.hub_systems drop constraint if exists hub_systems_tier_check;
alter table public.hub_systems add constraint hub_systems_tier_check check (tier in ('included','core','addon','dfy','live'));
update public.hub_systems set tier = 'addon', price_setup = null where key in ('member_app', 'birthday_party', 'holiday_camp');

insert into mb_admin.schema_migrations (name) values ('0025_addon_tier.sql') on conflict do nothing;
