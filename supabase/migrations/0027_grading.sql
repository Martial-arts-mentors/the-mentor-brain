-- Grading System (key grading), an add-on: built and ready, a monthly price, no setup fee.
-- A school plans a grading day (gr_events). The hub shows who is ready: classes since their last grading against the
-- minimum for their belt (ih_curriculum.min_classes). Staff invite the students they choose (gr_entries); each family
-- gets its own page (/<slug>/grading/<token>, served by the mb-grading edge function) to say yes or no and see the fee.
-- On the day staff record each result (pass, not yet, absent) with a tick for each part of the syllabus, then finish
-- the grading: students who passed move up to their new belt. Families see the result on the same page.
-- Fee, payment page, what to bring and the messages live in hub_config.cfg.grading. No card details are taken.
-- Nothing that matters is deleted: a grading is archived; an entry is archived.
update public.hub_systems set tier = 'addon', price_setup = null where key = 'grading';

create table public.gr_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  on_date date not null,
  start_time text not null check (start_time ~ '^\d{2}:\d{2}$'),
  end_time text check (end_time is null or (end_time ~ '^\d{2}:\d{2}$' and end_time > start_time)),
  place text,
  fee numeric(8,2) check (fee is null or fee >= 0),
  programs text[] not null default '{}',     -- which programs grade that day; empty means all
  notes text,                                -- for families: what to bring, when to arrive
  status text not null default 'planned' check (status in ('planned','done')),
  done_at timestamptz,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index gr_events_school on public.gr_events(school_id, on_date);

create table public.gr_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  event_id uuid not null references public.gr_events(id) on delete cascade,
  student_id uuid references public.os_students(id) on delete set null,
  token uuid not null unique default gen_random_uuid(),   -- the family's own page
  student_name text not null check (char_length(student_name) between 1 and 120),
  parent_name text,
  mobile text,
  email text,
  program text,
  from_belt text,
  to_belt text not null check (char_length(to_belt) between 1 and 60),
  classes int,                               -- classes since their last grading, when invited
  reply text not null default 'waiting' check (reply in ('waiting','yes','no')),
  replied_at timestamptz,
  paid_at timestamptz,
  result text check (result is null or result in ('pass','not_yet','absent')),
  scores jsonb not null default '{}'::jsonb check (jsonb_typeof(scores) = 'object'),   -- {"Kihon": "ok", "Kata": "work"}
  result_note text,                          -- for the family
  staff_notes text,
  graded_at timestamptz,
  graded_by uuid references public.people(id) on delete set null,
  belt_done boolean not null default false,  -- the student's belt was moved up
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null,
  unique (event_id, student_id)
);
create index gr_entries_school on public.gr_entries(school_id, event_id);
create index gr_entries_student on public.gr_entries(student_id);

create trigger gr_events_stamp before insert or update on public.gr_events for each row execute function public.hub_rec_stamp();
create trigger gr_entries_stamp before insert or update on public.gr_entries for each row execute function public.hub_rec_stamp();
-- An entry stays with its grading and its school.
create or replace function public.gr_entry_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.event_id <> old.event_id or (old.student_id is not null and new.student_id is not null and new.student_id <> old.student_id) then raise exception 'This can''t be moved.'; end if;
  end if;
  if not exists (select 1 from gr_events e where e.id = new.event_id and e.school_id = new.school_id) then raise exception 'That grading is for another school.'; end if;
  if new.student_id is not null and not exists (select 1 from os_students s where s.id = new.student_id and s.school_id = new.school_id) then raise exception 'That student is at another school.'; end if;
  if new.result is not null then
    if tg_op = 'INSERT' then new.graded_at := now(); new.graded_by := my_person_id();
    elsif new.result is distinct from old.result then new.graded_at := now(); new.graded_by := my_person_id(); end if;
  end if;
  return new;
end $$;
create trigger gr_entries_guard before insert or update on public.gr_entries for each row execute function public.gr_entry_guard();
revoke all on function public.gr_entry_guard() from public, anon, authenticated;

alter table public.gr_events enable row level security;
alter table public.gr_entries enable row level security;
-- The school's team reads, adds and changes them while the school has the module; nobody deletes.
create policy gr_events_read on public.gr_events for select to authenticated using (can_use(school_id, 'grading'));
create policy gr_events_add on public.gr_events for insert to authenticated with check (can_use(school_id, 'grading'));
create policy gr_events_change on public.gr_events for update to authenticated using (can_use(school_id, 'grading')) with check (can_use(school_id, 'grading'));
create policy gr_entries_read on public.gr_entries for select to authenticated using (can_use(school_id, 'grading'));
create policy gr_entries_add on public.gr_entries for insert to authenticated with check (can_use(school_id, 'grading'));
create policy gr_entries_change on public.gr_entries for update to authenticated using (can_use(school_id, 'grading')) with check (can_use(school_id, 'grading'));
-- The super admin, as on every other table (0018).
do $$ declare t text; begin
  foreach t in array array['gr_events','gr_entries'] loop
    execute format('create policy %I on public.%I for select using (is_super())', t || '_super_read', t);
    execute format('create policy %I on public.%I for insert with check (is_super())', t || '_super_add', t);
    execute format('create policy %I on public.%I for update using (is_super()) with check (is_super())', t || '_super_change', t);
    execute format('create trigger %I after insert or update on public.%I for each row execute function super_log_write()', t || '_super_log', t);
  end loop;
end $$;

insert into mb_admin.schema_migrations (name) values ('0027_grading.sql') on conflict do nothing;
