-- Settings (MAM staff read, MAM owners/admins change) and the link from a client school to its contact in MAM's GHL.
-- The GHL token is never stored here: it lives in the Supabase secret GHL_TOKEN. Only the location ID is a setting.
create table public.settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
create policy settings_read on public.settings for select to authenticated using (is_mam());
create policy settings_write on public.settings for all to authenticated using (is_mam_admin()) with check (is_mam_admin());
revoke all on public.settings from anon;

insert into public.settings (key, value) values ('ghl', '{"location_id": ""}'::jsonb) on conflict (key) do nothing;

-- The school's owner as a contact in MAM's GHL (for linking orders, payments and messages later).
alter table public.schools add column ghl_contact_id text;
