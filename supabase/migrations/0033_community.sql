-- Community (Mark's 2027 plan): The Mat (members help members), Ask the Mentors (questions MAM answers in a batch,
-- kept as a library) and Wins. Members are the people of MAM's client schools; MAM staff moderate.
-- Members can post and reply, never mark a reply as a mentor answer or approve one, and never answer a question meant
-- for the mentors. An open question is seen only by its own school and MAM; once answered, every member sees it.
-- Nothing is deleted: posts and replies are hidden.

create or replace function public.cm_member() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_mam() or exists (
    select 1 from school_people sp join schools s on s.id = sp.school_id
    where sp.person_id = public.my_person_id() and s.status = 'active');
$$;
revoke all on function public.cm_member() from public, anon;
grant execute on function public.cm_member() to authenticated;

create table if not exists public.cm_posts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('post','question','win','week')),
  space text check (space in ('sales','ops','retention','team','general')),
  title text not null check (length(title) between 1 and 160),
  body text not null default '' check (length(body) <= 5000),
  school_id uuid references public.schools(id),
  author_id uuid not null references public.people(id) default public.my_person_id(),
  status text not null default 'open' check (status in ('open','call','answered')),
  pinned boolean not null default false,
  featured boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index if not exists cm_posts_last on public.cm_posts (last_at desc);

create table if not exists public.cm_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.cm_posts(id),
  author_id uuid not null references public.people(id) default public.my_person_id(),
  body text not null check (length(body) between 1 and 5000),
  is_mentor boolean not null default false,
  approved boolean not null default false,
  approved_by uuid references public.people(id),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists cm_replies_post on public.cm_replies (post_id, created_at);

alter table public.cm_posts enable row level security;
alter table public.cm_replies enable row level security;

create policy cm_posts_mam on public.cm_posts for all to authenticated using (is_mam()) with check (is_mam());
create policy cm_posts_read on public.cm_posts for select to authenticated using (
  public.cm_member() and (not hidden or author_id = public.my_person_id())
  and (kind <> 'question' or status = 'answered' or in_school(school_id)));
create policy cm_posts_add on public.cm_posts for insert to authenticated with check (
  public.cm_member() and author_id = public.my_person_id() and kind in ('post','question','win')
  and status = 'open' and not pinned and not featured and not hidden
  and (school_id is null or in_school(school_id)));

create policy cm_replies_mam on public.cm_replies for all to authenticated using (is_mam()) with check (is_mam());
create policy cm_replies_read on public.cm_replies for select to authenticated using (
  public.cm_member() and (not hidden or author_id = public.my_person_id())
  and exists (select 1 from cm_posts p where p.id = post_id));
create policy cm_replies_add on public.cm_replies for insert to authenticated with check (
  public.cm_member() and author_id = public.my_person_id() and not is_mentor and not approved and approved_by is null and not hidden
  and exists (select 1 from cm_posts p where p.id = post_id and p.kind <> 'question' and not p.hidden));

-- A reply moves its post up the list (the post's author can't update the post themselves).
create or replace function public.cm_bump() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update cm_posts set last_at = now() where id = new.post_id;
  return new;
end $$;
drop trigger if exists cm_bump on public.cm_replies;
create trigger cm_bump after insert on public.cm_replies for each row execute function public.cm_bump();
revoke all on function public.cm_bump() from public, anon, authenticated;

revoke all on public.cm_posts, public.cm_replies from anon;
grant select, insert, update on public.cm_posts, public.cm_replies to authenticated;
