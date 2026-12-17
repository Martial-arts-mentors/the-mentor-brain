-- Each school gets its own web address for everything its families open:
--   /<slug>/member   the Member Hub app        /<slug>/join   the open joining form
--   /<slug>/enrol/<token>, /<slug>/hold/<token>, /<slug>/cancel/<token>   links staff send
-- The slug lives on the school's setup, so the owner (or an admin) changes it with the rest of their branding.
-- A new setup gets one made from its name; the owner can change it in Admin Hub > Settings > Contact.
alter table public.school_setup add column if not exists slug text;
alter table public.school_setup add constraint school_setup_slug_ok check (
  slug is null or (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$'
  and slug not in ('img','fonts','vendor','demo','starter','functions','api','app','admin','hub','www','member','join','enrol','hold','cancel','family','index','sw','config','manifest','mam','login','help','assets','static')));
create unique index if not exists school_setup_slug on public.school_setup (slug);

-- Makes a free slug from a name: lower case, letters, numbers and dashes, with -2, -3 ... if it's taken.
create or replace function public.slug_from(p_name text, p_school uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare base text := trim(both '-' from regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '-', 'g')); s text; n int := 1;
begin
  base := left(trim(both '-' from base), 36);
  if base = '' or base !~ '^[a-z0-9]' then base := 'school'; end if;
  if base in ('img','fonts','vendor','demo','starter','functions','api','app','admin','hub','www','member','join','enrol','hold','cancel','family','index','sw','config','manifest','mam','login','help','assets','static') then base := base || '-school'; end if;
  s := base;
  while exists (select 1 from school_setup where slug = s and school_id <> p_school) loop n := n + 1; s := base || '-' || n; end loop;
  return s;
end $$;
revoke all on function public.slug_from(text, uuid) from public, anon, authenticated;

create or replace function public.school_setup_slug() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.slug is null or new.slug = '' then
    new.slug := public.slug_from(coalesce(new.brand_name, (select name from schools where id = new.school_id)), new.school_id);
  end if;
  return new;
end $$;
revoke all on function public.school_setup_slug() from public, anon, authenticated;
drop trigger if exists school_setup_slug on public.school_setup;
create trigger school_setup_slug before insert or update of slug on public.school_setup for each row execute function public.school_setup_slug();

update public.school_setup set slug = public.slug_from(coalesce(brand_name, (select name from schools s where s.id = school_id)), school_id) where slug is null;
