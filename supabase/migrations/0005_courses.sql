-- Phase 4: courses. A course has modules; a module has lessons and an optional quiz. People take a course when they
-- have access: given by MAM, approved from a request, or included with Platinum (anyone at an active Platinum school,
-- for courses marked so). Every lesson view is logged. A school's owner/admin sees their own people's progress.
-- Quiz answers are kept in a table only MAM can read; quizzes are marked by submit_quiz(), certificates issued by
-- claim_certificate(), so neither can be written directly.

-- ---------- the courses ----------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  program_key text references public.programs(key) on delete set null,
  title text not null,
  summary text not null default '',
  published boolean not null default false,
  included_platinum boolean not null default false,  -- everyone at an active Platinum school can take it
  pass_mark int not null default 80 check (pass_mark between 1 and 100),
  certificate boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  sort int not null default 0
);
create index course_modules_course on public.course_modules(course_id, sort);
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  module_id uuid not null references public.course_modules(id) on delete cascade,
  title text not null,
  video_url text,
  body text not null default '',
  sort int not null default 0
);
create index lessons_module on public.lessons(module_id, sort);
create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  module_id uuid not null references public.course_modules(id) on delete cascade,
  question text not null,
  options text[] not null check (cardinality(options) between 2 and 6),
  sort int not null default 0
);
create index quiz_questions_module on public.quiz_questions(module_id, sort);
-- The right answer to each question (0 = the first option). MAM only.
create table public.quiz_keys (
  question_id uuid primary key references public.quiz_questions(id) on delete cascade,
  answer int not null check (answer >= 0)
);

-- ---------- access ----------
create table public.enrolments (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  source text not null default 'given' check (source in ('given','request','order')),
  status text not null default 'active' check (status in ('active','ended')),
  ends date,
  given_by uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (person_id, course_id)
);
create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  note text,
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  decided_by uuid references public.people(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index access_requests_one_pending on public.access_requests(person_id, course_id) where status = 'pending';

-- ---------- progress ----------
create table public.lesson_progress (
  person_id uuid not null references public.people(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  first_viewed_at timestamptz not null default now(),
  last_viewed_at timestamptz not null default now(),
  views int not null default 1,
  done_at timestamptz,
  primary key (person_id, lesson_id)
);
create index lesson_progress_course on public.lesson_progress(course_id, person_id);
create table public.lesson_views (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.people(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  viewed_at timestamptz not null default now()
);
create index lesson_views_person on public.lesson_views(person_id, viewed_at desc);
create table public.quiz_results (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  module_id uuid not null references public.course_modules(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  score int not null,
  total int not null,
  passed boolean not null,
  answers jsonb not null default '{}'::jsonb,
  taken_at timestamptz not null default now()
);
create index quiz_results_person on public.quiz_results(person_id, course_id);
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  code text unique not null default upper(substr(md5(gen_random_uuid()::text), 1, 10)),
  person_id uuid not null references public.people(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  issued_at timestamptz not null default now(),
  unique (person_id, course_id)
);

-- ---------- helpers ----------
-- Can the caller take this course? MAM always; others need a published course and live access.
create or replace function public.can_take(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_mam() or exists (
    select 1 from courses c where c.id = p_course and c.published and (
      exists (select 1 from enrolments e where e.course_id = c.id and e.person_id = my_person_id()
              and e.status = 'active' and (e.ends is null or e.ends >= current_date))
      or (c.included_platinum and exists (select 1 from school_people sp join schools s on s.id = sp.school_id
              where sp.person_id = my_person_id() and s.plan = 'platinum' and s.status = 'active'))))
$$;
-- Is the caller an owner/admin at a school this person belongs to?
create or replace function public.leads_person(p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from school_people a join school_people b on a.school_id = b.school_id
                 where a.person_id = my_person_id() and a.role in ('owner','admin') and b.person_id = p_person)
$$;
revoke all on function public.can_take(uuid), public.leads_person(uuid) from public, anon;
grant execute on function public.can_take(uuid), public.leads_person(uuid) to authenticated;

-- Marks a module's quiz. p_answers: {"<question id>": <option index>}. Returns the stored result (without the key).
create or replace function public.submit_quiz(p_module uuid, p_answers jsonb) returns quiz_results
language plpgsql security definer set search_path = public as $$
declare m course_modules; c courses; me uuid := my_person_id(); n int; right_ int; r quiz_results;
begin
  select * into m from course_modules where id = p_module;
  if not found then raise exception 'No such module.'; end if;
  select * into c from courses where id = m.course_id;
  if me is null or not can_take(c.id) then raise exception 'You don''t have access to this course.'; end if;
  select count(*), count(*) filter (where (p_answers ->> q.id::text)::int = k.answer)
    into n, right_ from quiz_questions q join quiz_keys k on k.question_id = q.id where q.module_id = p_module;
  if n = 0 then raise exception 'This module has no quiz.'; end if;
  insert into quiz_results (person_id, module_id, course_id, score, total, passed, answers)
    values (me, p_module, c.id, right_, n, right_ * 100 >= n * c.pass_mark, coalesce(p_answers, '{}'::jsonb))
    returning * into r;
  return r;
end $$;
-- Issues the caller's certificate once every lesson is done and every quiz passed. Returns it (or the one already issued).
create or replace function public.claim_certificate(p_course uuid) returns certificates
language plpgsql security definer set search_path = public as $$
declare c courses; me uuid := my_person_id(); r certificates;
begin
  select * into c from courses where id = p_course;
  if not found or not c.certificate then raise exception 'This course has no certificate.'; end if;
  if me is null or not can_take(p_course) then raise exception 'You don''t have access to this course.'; end if;
  if exists (select 1 from lessons l where l.course_id = p_course and not exists
             (select 1 from lesson_progress p where p.lesson_id = l.id and p.person_id = me and p.done_at is not null)) then
    raise exception 'Finish every lesson first.';
  end if;
  if exists (select 1 from course_modules m where m.course_id = p_course
             and exists (select 1 from quiz_questions q where q.module_id = m.id)
             and not exists (select 1 from quiz_results x where x.module_id = m.id and x.person_id = me and x.passed)) then
    raise exception 'Pass every quiz first.';
  end if;
  insert into certificates (person_id, course_id) values (me, p_course) on conflict (person_id, course_id) do nothing;
  select * into r from certificates where person_id = me and course_id = p_course;
  return r;
end $$;
revoke all on function public.submit_quiz(uuid, jsonb), public.claim_certificate(uuid) from public, anon;
grant execute on function public.submit_quiz(uuid, jsonb), public.claim_certificate(uuid) to authenticated;

-- A request that is approved gives access straight away; the decision is stamped.
create or replace function public.access_requests_decide() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.decided_by := my_person_id(); new.decided_at := now();
    if new.status = 'approved' then
      insert into enrolments (person_id, course_id, source, given_by) values (new.person_id, new.course_id, 'request', my_person_id())
        on conflict (person_id, course_id) do update set status = 'active', ends = null, source = 'request', given_by = excluded.given_by;
    end if;
  end if;
  return new;
end $$;
create trigger access_requests_decide before update on public.access_requests for each row execute function public.access_requests_decide();
revoke all on function public.access_requests_decide() from public, anon, authenticated;

create or replace function public.courses_stamp() returns trigger
language plpgsql security definer set search_path = public as $$ begin new.updated_at := now(); return new; end $$;
create trigger courses_stamp before update on public.courses for each row execute function public.courses_stamp();
revoke all on function public.courses_stamp() from public, anon, authenticated;

-- A learner opens a lesson: counts the view and logs it. Marks it done (or not done). Learners can't write progress directly.
create or replace function public.view_lesson(p_lesson uuid) returns lesson_progress
language plpgsql security definer set search_path = public as $$
declare me uuid := my_person_id(); cid uuid; r lesson_progress;
begin
  select course_id into cid from lessons where id = p_lesson;
  if cid is null or me is null or not can_take(cid) then raise exception 'You don''t have access to this lesson.'; end if;
  insert into lesson_views (person_id, lesson_id) values (me, p_lesson);
  insert into lesson_progress (person_id, lesson_id, course_id) values (me, p_lesson, cid)
    on conflict (person_id, lesson_id) do update set views = lesson_progress.views + 1, last_viewed_at = now()
    returning * into r;
  return r;
end $$;
create or replace function public.finish_lesson(p_lesson uuid, p_done boolean default true) returns lesson_progress
language plpgsql security definer set search_path = public as $$
declare me uuid := my_person_id(); cid uuid; r lesson_progress;
begin
  select course_id into cid from lessons where id = p_lesson;
  if cid is null or me is null or not can_take(cid) then raise exception 'You don''t have access to this lesson.'; end if;
  insert into lesson_progress (person_id, lesson_id, course_id, done_at) values (me, p_lesson, cid, case when p_done then now() end)
    on conflict (person_id, lesson_id) do update set done_at = case when p_done then coalesce(lesson_progress.done_at, now()) end
    returning * into r;
  return r;
end $$;
revoke all on function public.view_lesson(uuid), public.finish_lesson(uuid, boolean) from public, anon;
grant execute on function public.view_lesson(uuid), public.finish_lesson(uuid, boolean) to authenticated;

-- ---------- row level security ----------
alter table public.courses enable row level security;
alter table public.course_modules enable row level security;
alter table public.lessons enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_keys enable row level security;
alter table public.enrolments enable row level security;
alter table public.access_requests enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.lesson_views enable row level security;
alter table public.quiz_results enable row level security;
alter table public.certificates enable row level security;

-- Anyone signed in sees the list of published courses; the content only with access. MAM owners/admins write courses.
create policy courses_read on public.courses for select to authenticated using (is_mam() or (published and my_person_id() is not null));
create policy courses_write on public.courses for all to authenticated using (is_mam_admin()) with check (is_mam_admin());
create policy course_modules_read on public.course_modules for select to authenticated using (can_take(course_id));
create policy course_modules_write on public.course_modules for all to authenticated using (is_mam_admin()) with check (is_mam_admin());
create policy lessons_read on public.lessons for select to authenticated using (can_take(course_id));
create policy lessons_write on public.lessons for all to authenticated using (is_mam_admin()) with check (is_mam_admin());
create policy quiz_questions_read on public.quiz_questions for select to authenticated using (can_take(course_id));
create policy quiz_questions_write on public.quiz_questions for all to authenticated using (is_mam_admin()) with check (is_mam_admin());
create policy quiz_keys_mam on public.quiz_keys for select to authenticated using (is_mam());
create policy quiz_keys_write on public.quiz_keys for all to authenticated using (is_mam_admin()) with check (is_mam_admin());

-- Access: MAM staff give it and decide requests. People see their own; a school's owner/admin sees their people's.
create policy enrolments_read on public.enrolments for select to authenticated using (is_mam() or person_id = my_person_id() or leads_person(person_id));
create policy enrolments_mam on public.enrolments for all to authenticated using (is_mam()) with check (is_mam());
create policy access_requests_read on public.access_requests for select to authenticated using (is_mam() or person_id = my_person_id() or leads_person(person_id));
create policy access_requests_ask on public.access_requests for insert to authenticated
  with check (person_id = my_person_id() and status = 'pending' and decided_by is null and (school_id is null or in_school(school_id)));
create policy access_requests_mam on public.access_requests for update to authenticated using (is_mam()) with check (is_mam());

-- Progress: written only through view_lesson(), finish_lesson(), submit_quiz() and claim_certificate().
-- Read by the learner, their school's owner/admin and MAM. The view log is MAM's and the learner's own.
create policy lesson_progress_read on public.lesson_progress for select to authenticated using (is_mam() or person_id = my_person_id() or leads_person(person_id));
create policy lesson_views_read on public.lesson_views for select to authenticated using (is_mam() or person_id = my_person_id());
create policy quiz_results_read on public.quiz_results for select to authenticated using (is_mam() or person_id = my_person_id() or leads_person(person_id));
create policy certificates_read on public.certificates for select to authenticated using (is_mam() or person_id = my_person_id() or leads_person(person_id));

revoke all on public.courses, public.course_modules, public.lessons, public.quiz_questions, public.quiz_keys, public.enrolments,
  public.access_requests, public.lesson_progress, public.lesson_views, public.quiz_results, public.certificates from anon;

-- Record this file as applied for scripts/migrate.sh (it was applied through the Supabase connector).
create schema if not exists mb_admin;
create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
insert into mb_admin.schema_migrations (name) values ('0005_courses.sql') on conflict do nothing;
