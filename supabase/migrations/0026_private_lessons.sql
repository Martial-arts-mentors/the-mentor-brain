-- Private Lesson Booking (key private_lessons), an add-on: built and ready, a monthly price, no setup fee.
-- Each instructor who teaches privates sets their weekly hours (pl_teachers). Families book a lesson type with an
-- instructor at a free time on the school's own page (/<slug>/lessons), served by the mb-lessons edge function.
-- Staff mark lessons done (with what they worked on), no-show or paid. No card details: families pay on the
-- school's own payment page. Lesson types, rules and messages live in hub_config.cfg.privates.
-- Nothing that matters is deleted: a lesson is cancelled or archived; an instructor is switched off.
update public.hub_systems set tier = 'addon', price_setup = null where key = 'private_lessons';

create table public.pl_teachers (
  school_id uuid not null references public.schools(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  active boolean not null default true,
  hours jsonb not null default '[]'::jsonb check (jsonb_typeof(hours) = 'array'),   -- [{day: 'Mon', from: '15:00', to: '18:00'}]
  bio text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null,
  primary key (school_id, person_id)
);

create table public.pl_lessons (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),   -- the family's own page: /<slug>/lessons/<token>
  person_id uuid references public.people(id) on delete set null,   -- the instructor
  lesson jsonb not null default '{}'::jsonb,                        -- what they chose, as it was then: {name, minutes, price}
  on_date date not null,
  start_time text not null check (start_time ~ '^\d{2}:\d{2}$'),
  end_time text not null check (end_time ~ '^\d{2}:\d{2}$' and end_time > start_time),
  status text not null default 'booked' check (status in ('booked','done','no_show','cancelled')),
  student_name text not null check (char_length(student_name) between 1 and 120),
  student_age int check (student_age is null or student_age between 1 and 99),
  parent_name text not null check (char_length(parent_name) between 1 and 120),
  mobile text not null check (char_length(mobile) between 6 and 30),
  email text,
  notes text,                -- what the family wrote
  worked_on text,            -- what the instructor covered, after the lesson
  staff_notes text,
  paid_at timestamptz,
  agreed_at timestamptz,
  source text not null default 'online' check (source in ('online','staff')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index pl_lessons_school on public.pl_lessons(school_id, on_date);

create trigger pl_lessons_stamp before insert or update on public.pl_lessons for each row execute function public.hub_rec_stamp();
create or replace function public.pl_teachers_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.school_id <> old.school_id or new.person_id <> old.person_id) then raise exception 'This can''t be moved.'; end if;
  if not exists (select 1 from school_people sp where sp.school_id = new.school_id and sp.person_id = new.person_id) then raise exception 'That person isn''t on this school''s team.'; end if;
  new.updated_at := now(); new.updated_by := my_person_id(); return new;
end $$;
create trigger pl_teachers_stamp before insert or update on public.pl_teachers for each row execute function public.pl_teachers_stamp();

-- Families booking online: the instructor's time is checked and taken in one step, so two families can't both get it.
-- Only the mb-lessons edge function calls this.
create or replace function public.pl_book(p_school uuid, p_row jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare who uuid := (p_row->>'person_id')::uuid; d date := (p_row->>'on_date')::date; a text := p_row->>'start_time'; z text := p_row->>'end_time'; tok uuid;
begin
  perform pg_advisory_xact_lock(hashtext('pl:' || who::text));
  if not exists (select 1 from pl_teachers t where t.school_id = p_school and t.person_id = who and t.active) then raise exception 'no_teacher'; end if;
  if exists (select 1 from pl_lessons l where l.person_id = who and l.on_date = d and l.status in ('booked','done') and not l.archived and l.start_time < z and l.end_time > a) then raise exception 'taken'; end if;
  insert into pl_lessons (school_id, person_id, lesson, on_date, start_time, end_time, student_name, student_age, parent_name, mobile, email, notes, agreed_at, source)
  values (p_school, who, p_row->'lesson', d, a, z, p_row->>'student_name', nullif(p_row->>'student_age', '')::int, p_row->>'parent_name', p_row->>'mobile',
          nullif(p_row->>'email', ''), nullif(p_row->>'notes', ''), now(), 'online')
  returning token into tok;
  return tok;
end $$;
revoke all on function public.pl_book(uuid, jsonb), public.pl_teachers_stamp() from public, anon, authenticated;

alter table public.pl_teachers enable row level security;
alter table public.pl_lessons enable row level security;
-- Lessons: the school's team reads, adds and changes them while the school has the module; nobody deletes.
create policy pl_lessons_read on public.pl_lessons for select to authenticated using (can_use(school_id, 'private_lessons'));
create policy pl_lessons_add on public.pl_lessons for insert to authenticated with check (can_use(school_id, 'private_lessons'));
create policy pl_lessons_change on public.pl_lessons for update to authenticated using (can_use(school_id, 'private_lessons')) with check (can_use(school_id, 'private_lessons'));
-- Hours: the team reads them; each instructor sets their own, and the owner or an admin sets anyone's.
create policy pl_teachers_read on public.pl_teachers for select to authenticated using (can_use(school_id, 'private_lessons'));
create policy pl_teachers_add on public.pl_teachers for insert to authenticated
  with check (can_use(school_id, 'private_lessons') and (hub_lead(school_id) or person_id = my_person_id()));
create policy pl_teachers_change on public.pl_teachers for update to authenticated
  using (can_use(school_id, 'private_lessons') and (hub_lead(school_id) or person_id = my_person_id()))
  with check (can_use(school_id, 'private_lessons') and (hub_lead(school_id) or person_id = my_person_id()));
-- The super admin, as on every other table (0018).
do $$ declare t text; begin
  foreach t in array array['pl_teachers','pl_lessons'] loop
    execute format('create policy %I on public.%I for select using (is_super())', t || '_super_read', t);
    execute format('create policy %I on public.%I for insert with check (is_super())', t || '_super_add', t);
    execute format('create policy %I on public.%I for update using (is_super()) with check (is_super())', t || '_super_change', t);
    execute format('create trigger %I after insert or update on public.%I for each row execute function super_log_write()', t || '_super_log', t);
  end loop;
end $$;

insert into mb_admin.schema_migrations (name) values ('0026_private_lessons.sql') on conflict do nothing;
