-- Phase 5: Sales Lab call practice. Claude plays the parent; the staff member types or speaks their side; the call is scored
-- against the call's checklist. MAM writes calls for every school; a school's owner/admin can add its own calls and its own
-- Playbook wording for MAM's calls. Practice calls and scores are written only by the mb-practice function (service role),
-- so nobody can change their own score. Practice only: nothing goes to any family.

create table public.practice_scenarios (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,   -- null: MAM's, for every school
  title text not null,
  situation text not null,          -- what the staff member is told ("A parent filled in the form 3 minutes ago")
  parent text not null,             -- who the parent is and what they really want (only Claude sees this)
  opener text not null,             -- the parent's first line
  checklist text[] not null default '{}',
  published boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- A school's own wording for one of MAM's calls (their Playbook lines), used when scoring their staff.
create table public.practice_wording (
  school_id uuid not null references public.schools(id) on delete cascade,
  scenario_id uuid not null references public.practice_scenarios(id) on delete cascade,
  wording text not null default '',
  updated_at timestamptz not null default now(),
  primary key (school_id, scenario_id)
);
create table public.practice_calls (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  scenario_id uuid references public.practice_scenarios(id) on delete set null,
  title text not null,                -- the call's title when it was practised
  level text not null default 'normal' check (level in ('easy','normal','hard')),
  turns jsonb not null default '[]'::jsonb,   -- [{"r":"parent"|"staff","t":"..."}]
  status text not null default 'open' check (status in ('open','scored')),
  score int check (score between 0 and 100),
  result jsonb,                       -- summary, checklist, what went well, what to change, a better line
  created_at timestamptz not null default now(),
  scored_at timestamptz
);
create index practice_calls_person on public.practice_calls(person_id, created_at desc);
create index practice_calls_school on public.practice_calls(school_id, created_at desc);

-- Can the caller write this school's calls and wording? (its owner/admin, or MAM)
create or replace function public.leads_school(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_mam() or school_role(p_school) in ('owner','admin')
$$;
revoke all on function public.leads_school(uuid) from public, anon;
grant execute on function public.leads_school(uuid) to authenticated;

alter table public.practice_scenarios enable row level security;
alter table public.practice_wording enable row level security;
alter table public.practice_calls enable row level security;

-- Calls: MAM's published ones to everyone signed in; a school's own to its people. MAM sees all. Owners/admins write their school's.
create policy practice_scenarios_read on public.practice_scenarios for select to authenticated
  using (is_mam() or (published and ((school_id is null and my_person_id() is not null) or in_school(school_id))) or (school_id is not null and leads_school(school_id)));
create policy practice_scenarios_mam on public.practice_scenarios for all to authenticated
  using (school_id is null and is_mam_admin()) with check (school_id is null and is_mam_admin());
create policy practice_scenarios_school on public.practice_scenarios for all to authenticated
  using (school_id is not null and leads_school(school_id)) with check (school_id is not null and leads_school(school_id));

create policy practice_wording_read on public.practice_wording for select to authenticated using (is_mam() or in_school(school_id));
create policy practice_wording_write on public.practice_wording for all to authenticated using (leads_school(school_id)) with check (leads_school(school_id));

-- Practice calls: read by the person, their school's owner/admin and MAM. No direct writes (the function writes them).
create policy practice_calls_read on public.practice_calls for select to authenticated
  using (is_mam() or person_id = my_person_id() or leads_person(person_id));

create or replace function public.practice_stamp() returns trigger
language plpgsql security definer set search_path = public as $$ begin new.updated_at := now(); return new; end $$;
create trigger practice_scenarios_stamp before update on public.practice_scenarios for each row execute function public.practice_stamp();
create trigger practice_wording_stamp before update on public.practice_wording for each row execute function public.practice_stamp();
revoke all on function public.practice_stamp() from public, anon, authenticated;

revoke all on public.practice_scenarios, public.practice_wording, public.practice_calls from anon;

-- MAM's starting calls, written for any school. They start as drafts: MAM checks the wording, then publishes them.
insert into public.practice_scenarios (title, situation, parent, opener, checklist, sort) values
 ('New enquiry: call back fast', 'A parent filled in the website form 3 minutes ago. Call them back.',
  'Sarah, mum of Leo (6). Filled in the form on her phone at work. A bit rushed, interested but hasn''t decided. Asks what age groups there are and whether he needs any experience.',
  'Hello, Sarah speaking?',
  array['Says who they are and why they''re calling','Asks about the child (name, age, why martial arts)','Listens and uses what the parent says','Explains the trial simply','Books a day and time for the trial','Confirms the parent''s details and what to bring'], 10),
 ('Booking the trial class', 'The parent is happy to book. Find the right class and book the trial.',
  'Daniel, dad of twins Mia and Noah (8). Works shifts, wants a weekday after 4:30. Wonders if the twins can be in the same class and what to wear.',
  'Yeah hi, it''s Daniel. You rang about the martial arts?',
  array['Finds out what times suit the family','Answers the question about the twins clearly','Books a specific class','Says what to wear and when to arrive','Checks for anything the instructor should know'], 20),
 ('After the trial: it''s too expensive', 'After the trial, the parent says the price is too much.',
  'Michelle, mum of Ava (9). Ava loved the trial. Michelle is comparing with a cheaper club down the road and says it''s a lot per week. She is open if she sees the value.',
  'Look, she really enjoyed it, but honestly it''s a lot more than we were expecting.',
  array['Acknowledges the concern without arguing','Asks what matters most to the parent','Links the value to what the child got from the trial','Offers the option that suits the family','Asks for a clear decision or next step'], 30),
 ('After the trial: we''ll think about it', 'Follow-up call two days after the trial.',
  'Tom, dad of Zac (7). Zac enjoyed it. Tom says they''ll think about it; the real reason is that Saturday sport clashes and he isn''t sure about the commitment.',
  'Oh hi. Yeah, we''re still thinking about it, to be honest.',
  array['Asks how the child felt about the trial','Gently finds the real reason','Solves the real reason (for example, another class time)','Asks for the decision','Agrees a clear next step'], 40),
 ('A family wants to cancel', 'A parent rings to cancel.',
  'Craig, dad of Ethan (11). Says money is tight. Ethan wants to keep going. Craig is firm at first but would listen to an option that fits the budget.',
  'Yeah, I''m ringing to cancel Ethan''s membership.',
  array['Thanks them for calling and stays calm','Asks why, and listens','Asks how the student feels about stopping','Offers a hold or a plan that fits','Respects the decision if they still want to cancel','Says exactly what happens next'], 50),
 ('Absent student', 'The student has missed two weeks. Call the parent.',
  'Amira, mum of Yusuf (8). He''s been sick and then lost his routine. She feels a bit guilty. Would come back with a nudge and a clear class to come to.',
  'Oh hello, yes?',
  array['Says the school has missed the student','Asks how the student is, without blame','Finds out what got in the way','Books a specific class to come back to','Lets the instructor know to welcome them back'], 60);

-- Record this file as applied for scripts/migrate.sh (it was applied through the Supabase connector).
create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0006_practice.sql') on conflict do nothing;
