-- Gradings in time slots: each grading can be split into slots, each for chosen belts (by program), e.g.
-- 9:00 white and yellow, 10:30 orange and green. A student goes in the slot for their belt unless staff move them
-- (gr_entries.slot). The family's page and Member Hub show their child's slot time.
alter table public.gr_events add column slots jsonb not null default '[]'::jsonb check (jsonb_typeof(slots) = 'array');
-- [{id, start: '09:00', end: '10:00', belts: ['Kids Karate|White', ...], label}]
alter table public.gr_entries add column slot text check (slot is null or char_length(slot) <= 40);
insert into mb_admin.schema_migrations (name) values ('0029_grading_slots.sql') on conflict do nothing;
