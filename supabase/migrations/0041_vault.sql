-- The MAM Vault (0041): every Business Mastery session MAM has taught, in one library inside the hub, by area.
-- The recordings, notes and slides stay where they are, in MAM's GoHighLevel courses (paid content, never moved or
-- changed from here). Each Vault entry can carry a link to its lesson there, which MAM adds on the Vault page.
-- Business Mastery schools can read the Vault; MAM keeps it up to date.

create table if not exists public.vault_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) <= 160),
  area text not null check (area in ('Leads and marketing', 'Sales', 'Retention', 'Classes and programs', 'Systems', 'Team', 'Events', 'Owner and finance')),
  year int not null check (year between 2020 and 2100),
  session int,                                  -- its place in that year's program
  course text,                                  -- the GHL course it's in
  link text check (link is null or link ~ '^https://'),
  kinds text[] not null default array['Recording', 'Notes and slides'],
  blurb text check (blurb is null or char_length(blurb) <= 400),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (year, title)
);
alter table public.vault_items enable row level security;
drop policy if exists vault_read on public.vault_items;
create policy vault_read on public.vault_items for select to authenticated using (is_mam() or (not hidden and exists (select 1 from public.school_people sp where sp.person_id = public.my_person_id())));
drop policy if exists vault_write on public.vault_items;
create policy vault_write on public.vault_items for all to authenticated using (is_mam_admin()) with check (is_mam_admin());

insert into public.vault_items (title, area, year, session, course) values
('Fact Finding 101', 'Sales', 2026, 1, 'Business Mastery Program (2026)'),
('Objection Handling Basics', 'Sales', 2026, 2, 'Business Mastery Program (2026)'),
('Marketing', 'Leads and marketing', 2026, 3, 'Business Mastery Program (2026)'),
('Attention Basics', 'Leads and marketing', 2026, 4, 'Business Mastery Program (2026)'),
('Timetable Fixes', 'Classes and programs', 2026, 5, 'Business Mastery Program (2026)'),
('Starter Upgrade Programs', 'Sales', 2026, 6, 'Business Mastery Program (2026)'),
('Instructor Pathways', 'Team', 2026, 7, 'Business Mastery Program (2026)'),
('Social Media Basics', 'Leads and marketing', 2026, 8, 'Business Mastery Program (2026)'),
('Handling Holds/Cancellations', 'Retention', 2026, 9, 'Business Mastery Program (2026)'),
('Absentee Follow Up Systems', 'Retention', 2026, 10, 'Business Mastery Program (2026)'),
('Retention Events', 'Retention', 2026, 11, 'Business Mastery Program (2026)'),
('Culture Foundations', 'Team', 2026, 12, 'Business Mastery Program (2026)'),
('Advanced Objection Handling', 'Sales', 2026, 13, 'Business Mastery Program (2026)'),
('Call/DM Conversion', 'Sales', 2026, 14, 'Business Mastery Program (2026)'),
('Enrolment Conference Deep Dive', 'Sales', 2026, 15, 'Business Mastery Program (2026)'),
('High Value Offer Stacks', 'Sales', 2026, 16, 'Business Mastery Program (2026)'),
('Ratio Planning', 'Classes and programs', 2026, 17, 'Business Mastery Program (2026)'),
('Class Flow', 'Classes and programs', 2026, 18, 'Business Mastery Program (2026)'),
('Program Launching', 'Classes and programs', 2026, 19, 'Business Mastery Program (2026)'),
('Instructor KPIs & Front Desk Systems', 'Team', 2026, 20, 'Business Mastery Program (2026)'),
('Progress Checks', 'Retention', 2026, 21, 'Business Mastery Program (2026)'),
('Risk Tracking', 'Retention', 2026, 22, 'Business Mastery Program (2026)'),
('Parent Communication Systems', 'Retention', 2026, 23, 'Business Mastery Program (2026)'),
('Belt Progression Systems', 'Retention', 2026, 24, 'Business Mastery Program (2026)'),
('Sales KPIs', 'Sales', 2026, 25, 'Business Mastery Program (2026)'),
('Daily Lead-Gen Habits', 'Leads and marketing', 2026, 26, 'Business Mastery Program (2026)'),
('Multi-Channel Lead Sources Offer', 'Leads and marketing', 2026, 27, 'Business Mastery Program (2026)'),
('Calendar Planning', 'Systems', 2026, 28, 'Business Mastery Program (2026)'),
('CRM Automation', 'Systems', 2026, 29, 'Business Mastery Program (2026)'),
('Enrolment Pipelines', 'Systems', 2026, 30, 'Business Mastery Program (2026)'),
('Reporting Dashboards', 'Systems', 2026, 31, 'Business Mastery Program (2026)'),
('SOP Templates', 'Systems', 2026, 32, 'Business Mastery Program (2026)'),
('Birthday Parties', 'Events', 2026, 33, 'Business Mastery Program (2026)'),
('Holiday Camps', 'Events', 2026, 34, 'Business Mastery Program (2026)'),
('Parents'' Night Out', 'Events', 2026, 35, 'Business Mastery Program (2026)'),
('Community Referral Events', 'Leads and marketing', 2026, 36, 'Business Mastery Program (2026)'),
('CRM Follow-Up', 'Systems', 2026, 37, 'Business Mastery Program (2026)'),
('Automation', 'Systems', 2026, 38, 'Business Mastery Program (2026)'),
('90-Day Sales Funnel', 'Leads and marketing', 2026, 39, 'Business Mastery Program (2026)'),
('Referral Engines including Reactivation Campaigns', 'Leads and marketing', 2026, 40, 'Business Mastery Program (2026)'),
('Instructor Pathway Mastery', 'Team', 2026, 41, 'Business Mastery Program (2026)'),
('Staff Reviews & KPIs', 'Team', 2026, 42, 'Business Mastery Program (2026)'),
('Hiring & Training', 'Team', 2026, 43, 'Business Mastery Program (2026)'),
('Building Positive Team Culture', 'Team', 2026, 44, 'Business Mastery Program (2026)'),
('Creating Long-Term Loyalty', 'Retention', 2026, 45, 'Business Mastery Program (2026)'),
('Internal Social Media', 'Retention', 2026, 46, 'Business Mastery Program (2026)'),
('Teen Leadership Development', 'Classes and programs', 2026, 47, 'Business Mastery Program (2026)'),
('Parent Relationship Mastery', 'Retention', 2026, 48, 'Business Mastery Program (2026)'),
('Generating Attention', 'Leads and marketing', 2025, 1, '12 Week Business Mastery (2025)'),
('Fact Finding', 'Sales', 2025, 2, '12 Week Business Mastery (2025)'),
('Objection Handling', 'Sales', 2025, 3, '12 Week Business Mastery (2025)'),
('Setting & Closing', 'Sales', 2025, 4, '12 Week Business Mastery (2025)'),
('Mastering Your Timetable', 'Classes and programs', 2025, 5, '12 Week Business Mastery (2025)'),
('Upgrade Programs', 'Sales', 2025, 6, '12 Week Business Mastery (2025)'),
('Staff Succession Plans', 'Team', 2025, 7, '12 Week Business Mastery (2025)'),
('Calendar & Social Media', 'Systems', 2025, 8, '12 Week Business Mastery (2025)'),
('Holds & Cancels', 'Retention', 2025, 9, '12 Week Business Mastery (2025)'),
('Follow Up Systems', 'Retention', 2025, 10, '12 Week Business Mastery (2025)'),
('Revenue Generating Events', 'Events', 2025, 11, '12 Week Business Mastery (2025)'),
('Creating Culture & Community', 'Team', 2025, 12, '12 Week Business Mastery (2025)')
on conflict (year, title) do nothing;
