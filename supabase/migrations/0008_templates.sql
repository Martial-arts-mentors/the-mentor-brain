-- Phase 7 (first part): the template library. MAM writes message flows (trial texts, after-trial follow-up, absent,
-- cancel save, win-back) and event kits (holiday camp, Parents' Night Out, grading prep, birthday parties). A school on the
-- School OS installs its own copy, which starts switched OFF; its owner/admin edits the wording and approves it. Changing
-- approved wording takes the approval away and switches the copy off again. No emoji in any message.
-- Nothing is sent from here: sending through the school's own GHL is a later step. Event booking pages and rosters come
-- with the family-facing pages (Phase 6, still to do).

create table public.tpl_templates (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('flow','event')),
  title text not null,
  summary text not null default '',
  trigger text not null default '',      -- flows: when it starts ("A trial is booked"); events: when to run it
  details text not null default '',      -- events: what it is, a price guide, staff and numbers
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),   -- [{"when","days","channel":"sms"|"email","subject","body"}]
  tasks jsonb not null default '[]'::jsonb check (jsonb_typeof(tasks) = 'array'),   -- events: [{"days_before","task"}]
  bm_week int check (bm_week is null or bm_week > 0),  -- the Business Mastery week it goes with (holiday camp: 34)
  published boolean not null default false,
  version int not null default 1,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);

create table public.tpl_installs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  template_id uuid references public.tpl_templates(id) on delete set null,
  template_version int not null default 1,
  kind text not null check (kind in ('flow','event')),
  title text not null,
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  tasks jsonb not null default '[]'::jsonb check (jsonb_typeof(tasks) = 'array'),   -- events: [{"days_before","task","done"}]
  event_date date,
  approved_at timestamptz,
  approved_by uuid references public.people(id) on delete set null,
  switched_on boolean not null default false check (not switched_on or approved_at is not null),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index tpl_installs_school on public.tpl_installs(school_id);

alter table public.tpl_templates enable row level security;
alter table public.tpl_installs enable row level security;

-- Templates: MAM reads all and its owners/admins write; a school on the School OS reads the published ones.
create policy tpl_templates_read on public.tpl_templates for select to authenticated
  using (is_mam() or (published and exists (select 1 from school_people sp where sp.person_id = my_person_id() and os_on(sp.school_id))));
create policy tpl_templates_write on public.tpl_templates for all to authenticated using (is_mam_admin()) with check (is_mam_admin());

-- Installed copies: MAM and the school's team read them (no family details in them); only the school's owner/admin change
-- them (MAM can't approve a school's wording for it). New copies come from tpl_install(). Nothing is deleted: archive instead.
create policy tpl_installs_read on public.tpl_installs for select to authenticated using (is_mam() or in_school(school_id));
create policy tpl_installs_update on public.tpl_installs for update to authenticated
  using (os_on(school_id) and school_role(school_id) in ('owner','admin')) with check (os_on(school_id) and school_role(school_id) in ('owner','admin'));
revoke all on public.tpl_templates, public.tpl_installs from anon;

-- No emoji in messages (the same rule as AMA OS and ADA Hub).
create or replace function public.tpl_no_emoji(p_steps jsonb) returns boolean
language sql immutable set search_path = public as $$
  select not exists (select 1 from jsonb_array_elements(p_steps) s
    where coalesce(s->>'body','') || coalesce(s->>'subject','') ~ '[\u2600-\u27BF\U0001F000-\U0001FAFF\uFE0F]')
$$;
alter table public.tpl_templates add constraint tpl_templates_no_emoji check (tpl_no_emoji(steps));
alter table public.tpl_installs add constraint tpl_installs_no_emoji check (tpl_no_emoji(steps));

create or replace function public.tpl_templates_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now(); new.updated_by := my_person_id();
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    -- a new version when the content changes, so schools can see MAM has updated it
    if (new.steps, new.tasks, new.details, new.trigger) is distinct from (old.steps, old.tasks, old.details, old.trigger) then new.version := old.version + 1;
    else new.version := old.version; end if;
  else new.version := 1;
  end if;
  return new;
end $$;
create trigger tpl_templates_stamp before insert or update on public.tpl_templates for each row execute function public.tpl_templates_stamp();

-- A school's copy: what it came from can't change; changing the wording takes the approval away and switches it off;
-- approving stamps who and when; archiving switches it off.
create or replace function public.tpl_installs_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.school_id, new.template_id, new.kind, new.created_at, new.created_by) is distinct from (old.school_id, old.template_id, old.kind, old.created_at, old.created_by)
    and pg_trigger_depth() = 1 then
    raise exception 'Only the wording, date, run sheet and switch can be changed.';
  end if;
  new.updated_at := now(); new.updated_by := my_person_id();
  if new.steps is distinct from old.steps then
    new.approved_at := null; new.approved_by := null; new.switched_on := false;
  elsif new.approved_at is not null and old.approved_at is null then
    new.approved_at := now(); new.approved_by := my_person_id();
  elsif new.approved_at is not null then
    new.approved_at := old.approved_at; new.approved_by := old.approved_by;
  else
    new.approved_by := null;
  end if;
  if new.approved_at is null or new.archived then new.switched_on := false; end if;
  return new;
end $$;
create trigger tpl_installs_stamp before update on public.tpl_installs for each row execute function public.tpl_installs_stamp();

-- Install a published template into a school (its owner/admin, School OS on). The copy starts switched off and unapproved.
create or replace function public.tpl_install(p_template uuid, p_school uuid) returns public.tpl_installs
language plpgsql security definer set search_path = public as $$
declare t tpl_templates; r tpl_installs;
begin
  if not (os_on(p_school) and school_role(p_school) in ('owner','admin')) then raise exception 'Only the school''s owner or admin can install templates.'; end if;
  select * into t from tpl_templates where id = p_template and published;
  if t.id is null then raise exception 'That template isn''t available.'; end if;
  insert into tpl_installs (school_id, template_id, template_version, kind, title, steps, tasks, created_by, updated_by)
  values (p_school, t.id, t.version, t.kind, t.title, t.steps,
          coalesce((select jsonb_agg(x || '{"done": false}'::jsonb) from jsonb_array_elements(t.tasks) x), '[]'::jsonb), my_person_id(), my_person_id())
  returning * into r;
  return r;
end $$;
revoke all on function public.tpl_install(uuid, uuid) from public, anon;
grant execute on function public.tpl_install(uuid, uuid) to authenticated;
revoke all on function public.tpl_templates_stamp(), public.tpl_installs_stamp() from public, anon, authenticated;

-- MAM's starting templates, written for any school. They start as drafts: MAM checks the wording, then publishes them.
-- Merge fields: {parent_first_name} {student_first_name} {school_name} {trial_time} {event_date} {booking_link} {staff_name}
insert into public.tpl_templates (kind, title, summary, trigger, steps, sort) values
 ('flow', 'Trial booked', 'Confirms the trial straight away and reminds the family the day before.', 'A trial is booked',
  '[{"when":"Straight away","days":0,"channel":"sms","subject":"","body":"Hi {parent_first_name}, it''s {staff_name} from {school_name}. {student_first_name} is booked in for a free trial on {trial_time}. Comfy clothes and a water bottle is all they need. Reply here if anything changes."},
    {"when":"The day before","days":-1,"channel":"sms","subject":"","body":"Hi {parent_first_name}, just a reminder that {student_first_name}''s trial at {school_name} is tomorrow, {trial_time}. Please arrive 10 minutes early so we can say hello. See you then."}]'::jsonb, 10),
 ('flow', 'After the trial', 'Follows up a family who came to a trial but hasn''t joined yet.', 'A student came to a trial and hasn''t joined',
  '[{"when":"The same evening","days":0,"channel":"sms","subject":"","body":"Hi {parent_first_name}, thanks for bringing {student_first_name} in today. What did they enjoy most? I''d love to hear."},
    {"when":"2 days later","days":2,"channel":"sms","subject":"","body":"Hi {parent_first_name}, it''s {staff_name} from {school_name}. Do you have any questions about {student_first_name} starting? Happy to find a class time that suits you."},
    {"when":"5 days later","days":5,"channel":"email","subject":"{student_first_name}''s next step at {school_name}","body":"Hi {parent_first_name},\n\nThanks again for coming to the trial. If you''d like {student_first_name} to keep going, you can book their first class here: {booking_link}\n\nIf now isn''t the right time, just let us know.\n\n{staff_name}\n{school_name}"}]'::jsonb, 20),
 ('flow', 'Absent student', 'Checks in with a family when a student hasn''t trained for a while.', 'A member is on the absent list',
  '[{"when":"When they go on the absent list","days":0,"channel":"sms","subject":"","body":"Hi {parent_first_name}, we''ve missed {student_first_name} at {school_name} lately. Is everything okay? We''d love to see them back on the mat."},
    {"when":"4 days later, if still away","days":4,"channel":"sms","subject":"","body":"Hi {parent_first_name}, it''s {staff_name}. Would it help to book {student_first_name} into a particular class this week? Just reply with a day that suits."}]'::jsonb, 30),
 ('flow', 'Cancel save', 'Replies when a family asks to cancel, before anything is processed.', 'A family asks to cancel',
  '[{"when":"Straight away","days":0,"channel":"sms","subject":"","body":"Hi {parent_first_name}, thanks for letting us know. Before we process anything, could we have a quick chat? Sometimes a hold or a different plan suits better. I''ll give you a call today. {staff_name}"}]'::jsonb, 40),
 ('flow', 'Win-back', 'Invites former students back a few months after they left.', '3 months after a membership ended',
  '[{"when":"3 months after they left","days":90,"channel":"sms","subject":"","body":"Hi {parent_first_name}, it''s {staff_name} from {school_name}. We''ve been thinking of {student_first_name}. If they''d like to come back, their first week is on us. Reply here and we''ll find a class."}]'::jsonb, 50);
insert into public.tpl_templates (kind, title, summary, trigger, details, steps, tasks, bm_week, sort) values
 ('event', 'School holiday program', 'Day camps in the school holidays, run the Business Mastery week 34 way.', 'Each school holidays',
  'Full or half days for kids 5 to 12: martial arts, games and a movie. Price guide: a day rate and a cheaper all-week rate. One instructor for every 8 to 10 kids.',
  '[{"when":"4 weeks before","days":-28,"channel":"email","subject":"Holiday program at {school_name}","body":"Hi {parent_first_name},\n\nOur holiday program is on from {event_date}. Spots are limited. Book here: {booking_link}\n\n{school_name}"},
    {"when":"The day before","days":-1,"channel":"sms","subject":"","body":"Hi {parent_first_name}, see you tomorrow for the holiday program at {school_name}. Please pack lunch, a water bottle and a hat."}]'::jsonb,
  '[{"days_before":42,"task":"Pick the dates and set the prices"},{"days_before":35,"task":"Book the instructors and helpers"},{"days_before":28,"task":"Open bookings and send the first email"},{"days_before":14,"task":"Plan each day hour by hour"},{"days_before":7,"task":"Check the numbers, medical forms and pick-up list"},{"days_before":1,"task":"Send the reminder and set up the room"}]'::jsonb, 34, 60),
 ('event', 'Parents'' Night Out', 'An evening session so parents get a night off.', 'Once a term, on a Friday or Saturday night',
  'Three hours of martial arts games, pizza and a movie. Price guide: one price per child with a sibling discount. Ask parents to book ahead.',
  '[{"when":"2 weeks before","days":-14,"channel":"sms","subject":"","body":"Hi {parent_first_name}, Parents'' Night Out at {school_name} is on {event_date}. Drop {student_first_name} off for games, pizza and a movie. Book here: {booking_link}"}]'::jsonb,
  '[{"days_before":28,"task":"Set the date and price"},{"days_before":14,"task":"Open bookings and send the text"},{"days_before":3,"task":"Order the food and plan the games"},{"days_before":0,"task":"Sign-in and sign-out sheet ready"}]'::jsonb, null, 70),
 ('event', 'Grading prep session', 'A paid session before gradings so students go in ready.', 'Two weeks before each grading',
  'A 60 to 90 minute session going through the grading syllabus. Price guide: one session price. Small groups by belt.',
  '[{"when":"10 days before","days":-10,"channel":"sms","subject":"","body":"Hi {parent_first_name}, {student_first_name}''s grading is coming up. Our prep session on {event_date} goes through everything they need. Book here: {booking_link}"}]'::jsonb,
  '[{"days_before":21,"task":"Set the session times by belt"},{"days_before":10,"task":"Send the text to families with students grading"},{"days_before":2,"task":"Print the syllabus sheets"}]'::jsonb, null, 80),
 ('event', 'Birthday parties', 'Martial arts birthday parties at the school.', 'Any weekend',
  'Two hours: a party class, games and food time. Price guide: a base price for up to 15 kids. A member''s party is a good way to meet new families.',
  '[{"when":"A week before","days":-7,"channel":"sms","subject":"","body":"Hi {parent_first_name}, we''re looking forward to {student_first_name}''s party at {school_name} on {event_date}. Reply with the final numbers when you have them."}]'::jsonb,
  '[{"days_before":14,"task":"Confirm the date, numbers and price"},{"days_before":7,"task":"Send the reminder and ask for final numbers"},{"days_before":0,"task":"Room set up and a staff member to run it"}]'::jsonb, null, 90);

-- Record this file as applied for scripts/migrate.sh (it was applied through the Supabase connector).
create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0008_templates.sql') on conflict do nothing;
