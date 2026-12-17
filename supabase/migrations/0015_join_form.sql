-- The school's open joining form (family.html?k=join, served by mb-family): a link for the school's website, or opened on
-- the front desk tablet. Its key and on/off switch live in hub_config.cfg (join_key, join_on, join_intro). A signed form
-- makes a new family, its students (as enquiries) and a signed enrolment, which the Admin Hub shows as "set up payment".
-- mh_tries counts forms (and later Member Hub sign-in tries) per connection per hour, so nobody can flood a school's list.
-- Only the edge functions read or write it: there is no policy for anyone else.
create table public.mh_tries (
  ip text not null,
  hour timestamptz not null,
  n int not null default 0,
  primary key (ip, hour)
);
alter table public.mh_tries enable row level security;
revoke all on public.mh_tries from anon, authenticated;

insert into mb_admin.schema_migrations (name) values ('0015_join_form.sql') on conflict do nothing;
