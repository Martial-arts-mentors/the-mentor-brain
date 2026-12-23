-- The Curriculum Builder (0043): a paid add-on inside the Instructor Hub's Lesson plans. The owner answers a few
-- questions about a program (ages, belts, class length, floor space, instructor ratio, what they teach now) and Claude
-- drafts a 52-week curriculum from MAM's structure: weekly focus, warm-up, drills, game and mat chat, a character theme
-- each month, review weeks before gradings. The owner reviews it and adds it to their lesson plans, where it can be edited.
-- It replaces the Kids Curriculum Library in the catalogue (MAM offers the builder, not its own kids curriculum).
-- Priced per program: $99 a month for each program a school builds.

insert into public.hub_systems (key, name, blurb, tier, sort, price_month, active)
values ('curriculum_builder', 'Curriculum Builder', 'Your own 52-week curriculum for each program, built with you in minutes.', 'addon', 40, 99, true)
on conflict (key) do update set name = excluded.name, blurb = excluded.blurb, active = true;
-- Paid through MAM's Stripe like the other add-ons: a live subscription to the program 'curriculum_builder' unlocks it.
-- One subscription is one program; a school building three programs has three.
insert into public.programs (key, name, kind, sort) values ('curriculum_builder', 'Curriculum Builder', 'tool', 60) on conflict (key) do nothing;
update public.hub_systems set program_key = 'curriculum_builder' where key = 'curriculum_builder';
update public.hub_systems set active = false where key = 'kids_curriculum';  -- schools that have it keep it; nobody new is offered it

-- Each draft Claude writes, kept so the owner can come back to it and MAM can see what was built.
create table if not exists public.curriculum_builds (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  program text not null check (char_length(program) between 1 and 80),
  inputs jsonb not null default '{}',
  plan jsonb,
  status text not null default 'draft' check (status in ('draft', 'added')),
  created_by uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  added_at timestamptz
);
create index if not exists curriculum_builds_school on public.curriculum_builds(school_id, created_at desc);
alter table public.curriculum_builds enable row level security;
drop policy if exists curriculum_builds_read on public.curriculum_builds;
create policy curriculum_builds_read on public.curriculum_builds for select to authenticated using (is_mam() or leads_school(school_id));
drop policy if exists curriculum_builds_mark on public.curriculum_builds;
create policy curriculum_builds_mark on public.curriculum_builds for update to authenticated using (leads_school(school_id)) with check (leads_school(school_id));
-- New builds are written only by the mb-curriculum function (it checks the school has the add-on and the limits).

-- Claude limits: a build is its own kind, up to 6 a school a day.
alter table public.ai_jobs drop constraint if exists ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check check (kind in ('reply', 'score', 'summary', 'curriculum'));

-- ai_start as in 0033, with the curriculum rule added.
create or replace function public.ai_start(p_person uuid, p_school uuid, p_kind text, p_ref uuid, p_hold numeric, p_ip text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare jid uuid; t0 timestamptz := syd_start(); no text; tomorrow text := ' It starts again tomorrow.';
begin
  if not take_try('ai', p_ip, 60) then return jsonb_build_object('ok', false, 'error', 'That''s a lot of requests from this connection. Try again in an hour.'); end if;
  perform pg_advisory_xact_lock(hashtext('ai'));
  update ai_jobs set ended_at = now(), cost = hold where ended_at is null and started_at < now() - interval '3 minutes'; -- it never came back: count the most it could have cost
  if is_off('ai') or (p_kind in ('reply','score') and is_off('practice')) then no := 'This is switched off for now. Please try again later.';
  elsif exists (select 1 from ai_jobs where person_id = p_person and ended_at is null) then no := 'Claude is still on your last one. Wait for it to finish, then try again.';
  elsif (select count(*) from ai_jobs where ended_at is null) >= 10 then no := 'Claude is busy. Try again in a minute.';
  elsif p_kind = 'summary' and (select count(*) from ai_jobs where person_id = p_person and kind = 'summary' and started_at >= t0) >= 30 then no := 'That''s 30 summaries today, the most for one day.' || tomorrow;
  elsif p_kind = 'summary' and (select count(*) from ai_jobs where ref = p_ref and kind = 'summary') >= 5 then no := 'This call has been summarised 5 times, the most for one call. Edit the summary by hand.';
  elsif p_kind = 'curriculum' and (select count(*) from ai_jobs where school_id = p_school and kind = 'curriculum' and started_at >= t0) >= 6 then no := 'That''s 6 curriculum builds today for your school, the most for one day.' || tomorrow;
  elsif (select coalesce(sum(coalesce(cost, hold)), 0) from ai_jobs where person_id = p_person and started_at >= t0) + p_hold > 2 then no := 'You''ve reached today''s limit for Claude.' || tomorrow;
  elsif p_school is not null and (select coalesce(sum(coalesce(cost, hold)), 0) from ai_jobs where school_id = p_school and started_at >= t0) + p_hold > 6 then no := 'Your school has reached today''s limit for Claude.' || tomorrow;
  elsif (select coalesce(sum(coalesce(cost, hold)), 0) from ai_jobs where started_at >= t0) + p_hold > 20 then no := 'MAM Hub has reached today''s limit for Claude.' || tomorrow; end if;
  if no is not null then return jsonb_build_object('ok', false, 'error', no); end if;
  insert into ai_jobs (person_id, school_id, kind, ref, hold) values (p_person, p_school, p_kind, p_ref, p_hold) returning id into jid;
  return jsonb_build_object('ok', true, 'id', jid);
end $$;
