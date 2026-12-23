-- Weekly packs (0045): the Curriculum Builder writes each week's full pack (class plan, teaching tools, set-up, family talk,
-- take-home sheet) into that week's lesson plan (hub_items.fields.pack). A pack is its own kind of Claude job: up to 60 a school a day.
-- Packs and builds count against the school's daily Claude limit, not one person's, so an owner can prepare a month for 3 programs at once.

alter table public.ai_jobs drop constraint if exists ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check check (kind in ('reply', 'score', 'summary', 'curriculum', 'pack'));

-- ai_start as in 0043, with the pack rule added.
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
  elsif p_kind = 'pack' and (select count(*) from ai_jobs where school_id = p_school and kind = 'pack' and started_at >= t0) >= 60 then no := 'That''s 60 weekly packs today for your school, the most for one day.' || tomorrow;
  elsif p_kind not in ('pack', 'curriculum') and (select coalesce(sum(coalesce(cost, hold)), 0) from ai_jobs where person_id = p_person and started_at >= t0) + p_hold > 2 then no := 'You''ve reached today''s limit for Claude.' || tomorrow;
  elsif p_school is not null and (select coalesce(sum(coalesce(cost, hold)), 0) from ai_jobs where school_id = p_school and started_at >= t0) + p_hold > 6 then no := 'Your school has reached today''s limit for Claude.' || tomorrow;
  elsif (select coalesce(sum(coalesce(cost, hold)), 0) from ai_jobs where started_at >= t0) + p_hold > 20 then no := 'MAM Hub has reached today''s limit for Claude.' || tomorrow; end if;
  if no is not null then return jsonb_build_object('ok', false, 'error', no); end if;
  insert into ai_jobs (person_id, school_id, kind, ref, hold) values (p_person, p_school, p_kind, p_ref, p_hold) returning id into jid;
  return jsonb_build_object('ok', true, 'id', jid);
end $$;
