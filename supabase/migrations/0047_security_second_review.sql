-- Second security review (26 Dec 2026): the features added in 0034 to 0046. Each rule is enforced here, not on the screen.

-- ---------- who counts as a client ----------
-- A school on a plan, or a trial with a live subscription (a school made from a Stripe payment starts as a trial).
create or replace function public.client_school(p_school uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from schools s where s.id = p_school and s.status = 'active' and (s.plan <> 'trial'
    or exists (select 1 from subscriptions b where b.school_id = s.id and b.status in ('active','trialing','past_due'))));
$$;
revoke all on function public.client_school(uuid) from public, anon, authenticated;

-- The school a payment belongs to, from the payer's email: the one school they own, or, if they own none, the one they run
-- and agreed to join. Being typed in as staff by somebody else never counts. More than one: nothing, and MAM links it.
create or replace function public.buyer_school(p_email text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select id from people where email = lower(trim(p_email)) and active),
  own as (select sp.school_id from school_people sp join me on me.id = sp.person_id join schools s on s.id = sp.school_id
          where sp.role = 'owner' and s.status <> 'ended'),
  run as (select distinct sp.school_id from school_people sp join me on me.id = sp.person_id join schools s on s.id = sp.school_id
          join school_invites i on i.school_id = sp.school_id and i.person_id = sp.person_id and i.status = 'accepted'
          where sp.role = 'admin' and s.status <> 'ended'),
  pick as (select school_id from own union all select school_id from run where not exists (select 1 from own))
  select jsonb_build_object('school', case when count(*) = 1 then min(school_id::text) end, 'many', count(*) > 1) from pick;
$$;
revoke all on function public.buyer_school(text) from public, anon, authenticated;
grant execute on function public.buyer_school(text) to service_role;

-- ---------- recaps and weekly numbers ----------
-- A recap lives in call_drafts, which only MAM can read, until a coach approves it. Writing it again takes it back there.
create table if not exists public.call_drafts (
  call_id uuid primary key references public.calls(id) on delete cascade deferrable initially deferred,
  recap jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.call_drafts enable row level security;
drop policy if exists call_drafts_mam on public.call_drafts;
create policy call_drafts_mam on public.call_drafts for select to authenticated using (is_mam());
revoke all on public.call_drafts from anon, authenticated;
grant select on public.call_drafts to authenticated;

create or replace function public.call_recap_move() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.recap_status = 'approved' then
    if new.recap is null then select recap into new.recap from call_drafts where call_id = new.id; end if;
    delete from call_drafts where call_id = new.id;
  elsif new.recap is not null then
    insert into call_drafts (call_id, recap) values (new.id, new.recap) on conflict (call_id) do update set recap = excluded.recap, updated_at = now();
    new.recap := null;
  end if;
  return new;
end $$;
revoke all on function public.call_recap_move() from public, anon, authenticated;
drop trigger if exists call_recap_move on public.calls;
create trigger call_recap_move before insert or update of recap, recap_status on public.calls for each row execute function public.call_recap_move();
update public.calls set recap = recap where recap is not null and recap_status <> 'approved';

-- Calls, weekly numbers and the starting point are for the owner and anyone they give "Weekly numbers and coaching".
drop policy if exists calls_school_read on public.calls;
create policy calls_school_read on public.calls for select to authenticated using (status = 'done' and public.has_perm(school_id, 'numbers'));
drop policy if exists kpi_school_read on public.kpi_weekly;
create policy kpi_school_read on public.kpi_weekly for select to authenticated using (public.has_perm(school_id, 'numbers'));
drop policy if exists sn_school_read on public.school_numbers;
create policy sn_school_read on public.school_numbers for select to authenticated using (public.has_perm(school_id, 'numbers'));

-- ---------- benchmarks ----------
-- Client schools only (free trials don't count), and nothing until at least 5 have the measure.
create or replace function public.kpi_benchmarks() returns table (metric text, median numeric, top numeric, schools int)
language sql stable security definer set search_path = public, pg_temp as $$
  with w as (
    select k.school_id, sum(k.trials_booked) b, sum(k.trials_shown) sh, sum(k.joined) j, sum(k.cancels) c, avg(k.active_students) a
    from kpi_weekly k where k.week_start >= current_date - 56 and public.client_school(k.school_id)
    group by k.school_id),
  r as (
    select 'show_rate' m, sh::numeric / nullif(b, 0) v from w
    union all select 'join_rate', j::numeric / nullif(sh, 0) from w
    union all select 'net_month', (j - c)::numeric / nullif(a, 0) / 2 from w
    union all select 'stops_month', c::numeric / nullif(a, 0) / 2 from w)
  select m, round(percentile_cont(0.5) within group (order by v)::numeric, 4),
    round((case when m = 'stops_month' then percentile_cont(0.25) within group (order by v) else percentile_cont(0.75) within group (order by v) end)::numeric, 4),
    count(*)::int
  from r where v is not null and public.my_person_id() is not null
  group by m having count(*) >= 5;
$$;
revoke all on function public.kpi_benchmarks() from public, anon;
grant execute on function public.kpi_benchmarks() to authenticated;

-- ---------- notifications ----------
-- Only the browsers' own notification services, and a person's 10 newest devices.
delete from public.push_subscriptions where endpoint !~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)/';
alter table public.push_subscriptions drop constraint if exists push_endpoint_ok;
alter table public.push_subscriptions add constraint push_endpoint_ok check (length(endpoint) <= 2000 and length(p256dh) <= 200 and length(auth) <= 100
  and endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)/');
create or replace function public.push_newest() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from push_subscriptions where id in (select id from push_subscriptions where person_id = new.person_id and endpoint <> new.endpoint order by created_at desc, id offset 9);
  return new;
end $$;
revoke all on function public.push_newest() from public, anon, authenticated;
drop trigger if exists push_newest on public.push_subscriptions;
create trigger push_newest after insert on public.push_subscriptions for each row execute function public.push_newest();

-- Each thing that happens is announced once. Only the mb-push function writes here.
create table if not exists public.push_events (key text primary key, at timestamptz not null default now());
alter table public.push_events enable row level security;
revoke all on public.push_events from anon, authenticated;

-- ---------- the Curriculum Builder ----------
-- Builds are written and marked as added only by the mb-curriculum function, so the 3-program limit can't be reset.
drop policy if exists curriculum_builds_mark on public.curriculum_builds;
revoke insert, update, delete on public.curriculum_builds from authenticated;

-- ---------- referrals ----------
-- The reward, dates and MAM's notes are set here, never by the school. Up to 10 a school a day.
create or replace function public.referral_new() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('referral:' || new.school_id));
  if (select count(*) from referrals where school_id = new.school_id and created_at >= syd_start()) >= 10 then
    raise exception 'That''s 10 referrals today, the most for one day. Try again tomorrow.'; end if;
  new.status := 'new'; new.reward := 'none'; new.reward_days := 30; new.reward_note := null; new.handled_by := null; new.created_at := now(); new.updated_at := now();
  return new;
end $$;
drop trigger if exists referral_new on public.referrals;
create trigger referral_new before insert on public.referrals for each row execute function public.referral_new();
revoke all on function public.referral_new(), public.referral_reward() from public, anon, authenticated;

-- ---------- community and activity ----------
-- Members' posts and replies are dated here, up to 10 posts and 60 replies a day each. MAM isn't limited.
create index if not exists cm_posts_author on public.cm_posts (author_id, created_at desc);
create index if not exists cm_replies_author on public.cm_replies (author_id, created_at desc);
create or replace function public.cm_new() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if is_mam() or auth.uid() is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('cm:' || new.author_id));
  new.created_at := now();
  if tg_table_name = 'cm_posts' then
    if (select count(*) from cm_posts where author_id = new.author_id and created_at >= syd_start()) >= 10 then
      raise exception 'That''s 10 posts today, the most for one day. Try again tomorrow.'; end if;
    new.last_at := now();
  elsif (select count(*) from cm_replies where author_id = new.author_id and created_at >= syd_start()) >= 60 then
    raise exception 'That''s 60 replies today, the most for one day. Try again tomorrow.'; end if;
  return new;
end $$;
revoke all on function public.cm_new() from public, anon, authenticated;
drop trigger if exists cm_new on public.cm_posts;
create trigger cm_new before insert on public.cm_posts for each row execute function public.cm_new();
drop trigger if exists cm_new on public.cm_replies;
create trigger cm_new before insert on public.cm_replies for each row execute function public.cm_new();

-- Visits are dated here. After 500 in a day the rest aren't kept (nobody is stopped from using the hub).
create or replace function public.activity_new() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then return new; end if;
  new.at := now();
  if (select count(*) from activity where person_id = new.person_id and at >= syd_start()) >= 500 then return null; end if;
  return new;
end $$;
revoke all on function public.activity_new() from public, anon, authenticated;
drop trigger if exists activity_new on public.activity;
create trigger activity_new before insert on public.activity for each row execute function public.activity_new();

-- ---------- the Vault ----------
-- For schools in Business Mastery now: Platinum, a Business Mastery week set by MAM, or a live subscription to either.
create or replace function public.vault_member() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from school_people sp join schools s on s.id = sp.school_id
    where sp.person_id = public.my_person_id() and s.status = 'active' and (s.plan = 'platinum' or s.bm_week is not null
      or exists (select 1 from subscriptions b where b.school_id = s.id and b.program_key in ('business_mastery','platinum') and b.status in ('active','trialing','past_due'))));
$$;
revoke all on function public.vault_member() from public, anon;
grant execute on function public.vault_member() to authenticated;
drop policy if exists vault_read on public.vault_items;
create policy vault_read on public.vault_items for select to authenticated using (is_mam() or (not hidden and public.vault_member()));

insert into mb_admin.schema_migrations (name) values ('0047_security_second_review.sql') on conflict do nothing;
