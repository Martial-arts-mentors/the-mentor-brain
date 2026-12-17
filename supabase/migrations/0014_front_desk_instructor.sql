-- The Admin Hub end to end (fact finding, trial booking, digital enrolment, holds, cancellations, the family card) and the
-- Instructor Hub's curriculum, training records and safety (incidents). Every school sets its own classes, memberships,
-- wording, rules and lists in hub_config; MAM's defaults fill anything left empty (in the app).
-- Family and incident details are readable only by the school's own team: there is no MAM policy on any table here.
-- Families open their enrolment, hold or cancellation form from a link with a random token; the mb-family edge function
-- serves it with the school's own branding and writes only to that one row. No card or bank details are taken here:
-- the family is sent to the school's billing provider's own page.
-- Nothing is deleted: records are archived, removed with a reason, or voided with a reason.

-- ---------- who can use what ----------
-- Admin side: the school's team, with the Admin Hub (or the School OS) on.
create or replace function public.fd_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select in_school(p_school) and (has_system(p_school, 'admin_hub') or os_on(p_school))
$$;
-- Instructor side: the school's team, with the Instructor Hub on.
create or replace function public.ih_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select in_school(p_school) and has_system(p_school, 'instructor_hub')
$$;
create or replace function public.hub_lead(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(school_role(p_school) in ('owner','admin'), false)
$$;
revoke all on function public.fd_member(uuid), public.ih_member(uuid), public.hub_lead(uuid) from public, anon;
grant execute on function public.fd_member(uuid), public.ih_member(uuid), public.hub_lead(uuid) to authenticated;

-- The School OS's students and their history are shared with the Admin Hub (the same families, one record each).
-- os_rollup still only writes weekly numbers for School OS schools, so typed weekly numbers are never overwritten.
drop policy os_students_read on public.os_students;
drop policy os_students_insert on public.os_students;
drop policy os_students_update on public.os_students;
drop policy os_events_read on public.os_events;
drop policy os_followups_read on public.os_followups;
drop policy os_followups_insert on public.os_followups;
create policy os_students_read on public.os_students for select to authenticated using (os_member(school_id) or fd_member(school_id));
create policy os_students_insert on public.os_students for insert to authenticated with check (os_member(school_id) or fd_member(school_id));
create policy os_students_update on public.os_students for update to authenticated
  using (os_member(school_id) or fd_member(school_id)) with check (os_member(school_id) or fd_member(school_id));
create policy os_events_read on public.os_events for select to authenticated using (os_member(school_id) or fd_member(school_id));
create policy os_followups_read on public.os_followups for select to authenticated using (os_member(school_id) or fd_member(school_id));
create policy os_followups_insert on public.os_followups for insert to authenticated with check (os_member(school_id) or fd_member(school_id));

-- ---------- the school's own settings for both hubs ----------
create table public.hub_config (
  school_id uuid primary key references public.schools(id) on delete cascade,
  cfg jsonb not null default '{}' check (jsonb_typeof(cfg) = 'object' and pg_column_size(cfg) < 200000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
alter table public.hub_config enable row level security;
create policy hub_config_read on public.hub_config for select to authenticated using (in_school(school_id));
create policy hub_config_add on public.hub_config for insert to authenticated with check (hub_lead(school_id));
create policy hub_config_change on public.hub_config for update to authenticated using (hub_lead(school_id)) with check (hub_lead(school_id));

-- ---------- families ----------
create table public.fd_families (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text,
  mobile text,
  email text,
  address text,
  emergency_name text,
  emergency_phone text,
  factfind jsonb not null default '{}' check (jsonb_typeof(factfind) = 'object'),
  heard text,
  referred_by text,
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index fd_families_school on public.fd_families(school_id);
alter table public.os_students add column family_id uuid references public.fd_families(id) on delete set null,
  add column dob date, add column medical text, add column membership text, add column rank text;
create index os_students_family on public.os_students(family_id);

-- ---------- trials ----------
create table public.fd_trials (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  family_id uuid not null references public.fd_families(id) on delete cascade,
  student_id uuid not null references public.os_students(id) on delete cascade,
  class_label text not null default '',
  at timestamptz not null,
  status text not null default 'booked' check (status in ('booked','attended','absent','rebooked','removed','enrolled')),
  remove_reason text check (remove_reason is null or remove_reason in ('duplicate','spam','mistake','family_cancelled','other')),
  remove_note text,
  outcome text,              -- the last follow-up outcome
  next_on date,              -- when to call again
  rec jsonb not null default '{}' check (jsonb_typeof(rec) = 'object'),  -- the staff recommendation: membership, promo
  notes text,
  rebooked_from uuid references public.fd_trials(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null,
  check (status <> 'removed' or remove_reason is not null),
  check (remove_reason is distinct from 'other' or length(trim(coalesce(remove_note, ''))) > 0)
);
create index fd_trials_school on public.fd_trials(school_id, at);

-- Every call or message about a family (trial follow-up, enrolment chase, a note). A record only: nothing is sent from here.
create table public.fd_contacts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  family_id uuid not null references public.fd_families(id) on delete cascade,
  trial_id uuid references public.fd_trials(id) on delete set null,
  outcome text not null check (outcome in ('enrolled','member','rec_sent','rebooked','call_again','no_answer','not_interested','not_now','note')),
  note text,
  next_on date,
  at timestamptz not null default now(),
  by uuid references public.people(id) on delete set null
);
create index fd_contacts_family on public.fd_contacts(family_id, at desc);

-- ---------- terms (versioned; a new version is a new row) ----------
create table public.fd_terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  version int not null,
  body text not null check (length(trim(body)) > 0 and char_length(body) <= 30000),
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  unique (school_id, version)
);

-- ---------- digital enrolment ----------
create table public.fd_enrolments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  family_id uuid not null references public.fd_families(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  plan jsonb not null default '{}' check (jsonb_typeof(plan) = 'object'),        -- per student: membership, weekly price; promo; start date
  status text not null default 'sent' check (status in ('sent','started','signed','enrolled','cancelled')),
  draft jsonb not null default '{}' check (jsonb_typeof(draft) = 'object' and pg_column_size(draft) < 100000),
  submitted jsonb check (submitted is null or jsonb_typeof(submitted) = 'object'),
  terms_id uuid references public.fd_terms(id) on delete set null,
  signed_name text,
  signature text check (signature is null or (signature ~ '^data:image/png;base64,' and char_length(signature) < 300000)),
  signed_at timestamptz,
  photo_ok boolean,
  payment_done_at timestamptz,
  payment_done_by uuid references public.people(id) on delete set null,
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index fd_enrolments_school on public.fd_enrolments(school_id, created_at desc);

-- ---------- holds ----------
create table public.fd_holds (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  family_id uuid not null references public.fd_families(id) on delete cascade,
  student_ids uuid[] not null check (cardinality(student_ids) between 1 and 8),
  reason text not null check (reason in ('medical','away','other')),
  reason_note text,
  certificate text check (certificate is null or certificate in ('received','to_follow')),
  offered text,
  start_on date not null,
  back_on date not null check (back_on > start_on),
  their_words text,          -- the family sees this on the form they sign
  staff_notes text,
  dealt_by uuid references public.people(id) on delete set null,
  within_terms boolean not null default true,
  status text not null default 'pending' check (status in ('pending','approved','signed','paused','on_hold','resumed','declined','makeups')),
  token uuid not null unique default gen_random_uuid(),
  signed_name text,
  signature text check (signature is null or (signature ~ '^data:image/png;base64,' and char_length(signature) < 300000)),
  signed_at timestamptz,
  decided_by uuid references public.people(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index fd_holds_school on public.fd_holds(school_id, created_at desc);

-- ---------- cancellations ----------
create table public.fd_cancels (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  family_id uuid not null references public.fd_families(id) on delete cascade,
  student_ids uuid[] not null check (cardinality(student_ids) between 1 and 8),
  reason text not null,
  their_words text,
  offered text,
  outcome text not null check (outcome in ('staying','cancelling')),
  saved_with text,           -- what kept them (staying)
  notice_days int not null default 30 check (notice_days between 0 and 365),
  notice_on date,            -- the day notice was given
  last_class_on date,
  last_payment_on date,
  uniform_balance numeric(8,2),
  early_stop boolean not null default false,
  status text not null default 'saved' check (status in ('saved','to_sign','pending','approved_early','notice','withdrawn','duplicate','stopped')),
  staff_notes text,
  dealt_by uuid references public.people(id) on delete set null,
  token uuid not null unique default gen_random_uuid(),
  signed_name text,
  signature text check (signature is null or (signature ~ '^data:image/png;base64,' and char_length(signature) < 300000)),
  signed_at timestamptz,
  decided_by uuid references public.people(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index fd_cancels_school on public.fd_cancels(school_id, created_at desc);

-- ---------- curriculum ----------
create table public.ih_curriculum (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  program text not null,
  belt text not null,
  ord int not null default 0,
  min_classes int check (min_classes is null or min_classes between 0 and 1000),
  next_belt text,
  sections jsonb not null default '[]' check (jsonb_typeof(sections) = 'array' and pg_column_size(sections) < 100000), -- [{name, moves:[{name, video, notes}]}]
  published boolean not null default false,
  archived boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null,
  unique (school_id, program, belt)
);

-- ---------- staff records: checks, onboarding, program sign-offs ----------
create table public.ih_staff (
  school_id uuid not null references public.schools(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  level text,
  wwcc_number text,
  wwcc_expiry date,
  first_aid_expiry date,
  onboarding jsonb not null default '{}' check (jsonb_typeof(onboarding) = 'object'),  -- item: date done
  signoffs jsonb not null default '{}' check (jsonb_typeof(signoffs) = 'object'),      -- program: {step: date done}
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null,
  primary key (school_id, person_id)
);

create table public.ih_audits (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  class_label text,
  on_day date not null default current_date,
  scores jsonb not null default '{}' check (jsonb_typeof(scores) = 'object'),  -- item: 0, 1 or 2
  pct int check (pct between 0 and 100),
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null
);
create index ih_audits_person on public.ih_audits(school_id, person_id, on_day desc);

-- ---------- incidents (never deleted; voided with a reason) ----------
create table public.ih_incidents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  kind text not null,
  severity text not null check (severity in ('minor','moderate','serious')),
  at timestamptz not null,
  place text,
  person_name text not null,
  person_type text not null check (person_type in ('student','parent','staff','visitor')),
  person_age int check (person_age between 0 and 120),
  what text not null check (length(trim(what)) > 0),
  injury text,
  body_part text,
  first_aid text,
  first_aid_by text,
  ambulance boolean not null default false,
  hospital boolean not null default false,
  witnesses text,
  parent_told jsonb not null default '{}' check (jsonb_typeof(parent_told) = 'object'),  -- how, when, by, said
  child_safety boolean not null default false,
  notifiable boolean not null default false,
  regulator_ref text,
  actions text,
  status text not null default 'open' check (status in ('open','reviewed','closed','void')),
  void_reason text,
  reviewed_by uuid references public.people(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null,
  check (status <> 'void' or length(trim(coalesce(void_reason, ''))) > 0)
);
create index ih_incidents_school on public.ih_incidents(school_id, at desc);

-- ---------- stamps: who changed it and when; a record can't move school ----------
create or replace function public.hub_rec_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new);
begin
  if tg_op = 'UPDATE' then
    if new.school_id <> old.school_id then raise exception 'A record can''t be moved to another school.'; end if;
    if j ? 'created_at' then new := jsonb_populate_record(new, jsonb_build_object('created_at', old.created_at, 'created_by', to_jsonb(old)->'created_by')); end if;
    if j ? 'token' then new := jsonb_populate_record(new, jsonb_build_object('token', old.token)); end if;
  elsif j ? 'created_by' then
    new := jsonb_populate_record(new, jsonb_build_object('created_by', my_person_id()));
  end if;
  if j ? 'updated_at' then new := jsonb_populate_record(new, jsonb_build_object('updated_at', now(), 'updated_by', my_person_id())); end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['hub_config','fd_families','fd_trials','fd_terms','fd_enrolments','fd_holds','fd_cancels','ih_curriculum','ih_staff','ih_audits','ih_incidents'] loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.hub_rec_stamp()', t || '_stamp', t);
  end loop;
end $$;
-- A contact is stamped with who made it.
create or replace function public.fd_contacts_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.by := my_person_id(); new.at := now(); return new; end $$;
create trigger fd_contacts_stamp before insert on public.fd_contacts for each row execute function public.fd_contacts_stamp();
-- Once signed, the family's signature and what they signed can't be changed by staff.
create or replace function public.fd_signed_lock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.signed_at is not null and (new.signature is distinct from old.signature or new.signed_name is distinct from old.signed_name or new.signed_at is distinct from old.signed_at) then
    raise exception 'A signed form can''t be changed.';
  end if;
  return new;
end $$;
create trigger fd_enrolments_lock before update on public.fd_enrolments for each row execute function public.fd_signed_lock();
create trigger fd_holds_lock before update on public.fd_holds for each row execute function public.fd_signed_lock();
create trigger fd_cancels_lock before update on public.fd_cancels for each row execute function public.fd_signed_lock();
revoke all on function public.hub_rec_stamp(), public.fd_contacts_stamp(), public.fd_signed_lock() from public, anon, authenticated;

-- ---------- access ----------
alter table public.fd_families enable row level security;
alter table public.fd_trials enable row level security;
alter table public.fd_contacts enable row level security;
alter table public.fd_terms enable row level security;
alter table public.fd_enrolments enable row level security;
alter table public.fd_holds enable row level security;
alter table public.fd_cancels enable row level security;
alter table public.ih_curriculum enable row level security;
alter table public.ih_staff enable row level security;
alter table public.ih_audits enable row level security;
alter table public.ih_incidents enable row level security;

-- Front desk records: anyone on the school's team with the Admin Hub reads, adds and updates; nobody deletes.
do $$ declare t text; begin
  foreach t in array array['fd_families','fd_trials','fd_enrolments','fd_holds','fd_cancels'] loop
    execute format('create policy %I on public.%I for select to authenticated using (fd_member(school_id))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (fd_member(school_id))', t || '_add', t);
    execute format('create policy %I on public.%I for update to authenticated using (fd_member(school_id)) with check (fd_member(school_id))', t || '_change', t);
  end loop;
end $$;
create policy fd_contacts_read on public.fd_contacts for select to authenticated using (fd_member(school_id));
create policy fd_contacts_add on public.fd_contacts for insert to authenticated with check (fd_member(school_id));
-- Terms: the team reads them; the owner or an admin adds a new version.
create policy fd_terms_read on public.fd_terms for select to authenticated using (fd_member(school_id));
create policy fd_terms_add on public.fd_terms for insert to authenticated with check (fd_member(school_id) and hub_lead(school_id));

-- Curriculum: the team reads it (instructors only see published belts); the owner or an admin changes it.
create policy ih_curriculum_read on public.ih_curriculum for select to authenticated using (ih_member(school_id) and (published or hub_lead(school_id)));
create policy ih_curriculum_add on public.ih_curriculum for insert to authenticated with check (ih_member(school_id) and hub_lead(school_id));
create policy ih_curriculum_change on public.ih_curriculum for update to authenticated using (ih_member(school_id) and hub_lead(school_id)) with check (ih_member(school_id) and hub_lead(school_id));
-- Staff records and class audits: the owner or an admin sees and keeps everyone's; staff see their own.
create policy ih_staff_read on public.ih_staff for select to authenticated using (ih_member(school_id) and (hub_lead(school_id) or person_id = my_person_id()));
create policy ih_staff_add on public.ih_staff for insert to authenticated with check (ih_member(school_id) and hub_lead(school_id));
create policy ih_staff_change on public.ih_staff for update to authenticated using (ih_member(school_id) and hub_lead(school_id)) with check (ih_member(school_id) and hub_lead(school_id));
create policy ih_audits_read on public.ih_audits for select to authenticated using (ih_member(school_id) and (hub_lead(school_id) or person_id = my_person_id()));
create policy ih_audits_add on public.ih_audits for insert to authenticated with check (ih_member(school_id) and hub_lead(school_id));
-- Incidents: anyone on the team with either hub reports one; the owner or an admin sees all and reviews, closes or voids;
-- others see and can add to the ones they reported while they're open.
create policy ih_incidents_read on public.ih_incidents for select to authenticated
  using ((ih_member(school_id) or fd_member(school_id)) and (hub_lead(school_id) or created_by = my_person_id()));
create policy ih_incidents_add on public.ih_incidents for insert to authenticated
  with check ((ih_member(school_id) or fd_member(school_id)) and status = 'open');
create policy ih_incidents_change on public.ih_incidents for update to authenticated
  using ((ih_member(school_id) or fd_member(school_id)) and (hub_lead(school_id) or (created_by = my_person_id() and status = 'open')))
  with check ((ih_member(school_id) or fd_member(school_id)) and (hub_lead(school_id) or status = 'open'));

revoke all on public.hub_config, public.fd_families, public.fd_trials, public.fd_contacts, public.fd_terms, public.fd_enrolments, public.fd_holds,
  public.fd_cancels, public.ih_curriculum, public.ih_staff, public.ih_audits, public.ih_incidents from anon;

insert into mb_admin.schema_migrations (name) values ('0014_front_desk_instructor.sql') on conflict do nothing;
