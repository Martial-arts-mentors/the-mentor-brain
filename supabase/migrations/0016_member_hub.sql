-- The Member Hub: the school's own app for its families (parents sign in on their phone), with Dojo Quest, the kids' game.
-- Families see only their school's name, logo and colours, never MAM's. They sign in once per phone with an 8-digit code
-- the front desk makes in the Admin Hub (only a hash of the code is kept, and it works once, within 14 days).
-- Everything families see or send goes through the mb-member edge function, which reads and writes only that family's rows.
-- Requests from families (an absence, a make-up class, changed details, a prize from the game) land in the Admin Hub.
-- Only the school's own team sees any of it: there is no MAM policy on any table here. Nothing is deleted: phones are
-- signed out (ended_at), requests are marked done or declined.

-- ---------- sign-in codes from the front desk ----------
create table public.mh_codes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  family_id uuid not null references public.fd_families(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null default now() + interval '14 days',
  used_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null
);
create index mh_codes_family on public.mh_codes(family_id, created_at desc);

-- ---------- a family's signed-in phones ----------
create table public.mh_devices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  family_id uuid not null references public.fd_families(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  device text,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references public.people(id) on delete set null
);
create index mh_devices_family on public.mh_devices(family_id);

-- ---------- what families send from the app ----------
create table public.mh_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  family_id uuid not null references public.fd_families(id) on delete cascade,
  student_id uuid references public.os_students(id) on delete set null,
  kind text not null check (kind in ('absence','makeup','details','prize','message')),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000),
  status text not null default 'new' check (status in ('new','done','declined')),
  note text,
  created_at timestamptz not null default now(),
  done_by uuid references public.people(id) on delete set null,
  done_at timestamptz
);
create index mh_requests_school on public.mh_requests(school_id, status, created_at desc);

-- ---------- Dojo Quest: one save per student ----------
create table public.mh_game (
  student_id uuid primary key references public.os_students(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  save jsonb not null default '{}' check (jsonb_typeof(save) = 'object' and pg_column_size(save) < 20000),
  updated_at timestamptz not null default now()
);
create index mh_game_school on public.mh_game(school_id);

alter table public.mh_codes enable row level security;
alter table public.mh_devices enable row level security;
alter table public.mh_requests enable row level security;
alter table public.mh_game enable row level security;

-- The school's Admin Hub team makes codes, sees which phones are signed in (and signs one out), and works the requests.
create policy mh_codes_read on public.mh_codes for select to authenticated using (fd_member(school_id));
create policy mh_codes_add on public.mh_codes for insert to authenticated
  with check (fd_member(school_id) and used_at is null
    and exists (select 1 from public.fd_families f where f.id = family_id and f.school_id = mh_codes.school_id));
create policy mh_devices_read on public.mh_devices for select to authenticated using (fd_member(school_id));
create policy mh_devices_end on public.mh_devices for update to authenticated using (fd_member(school_id)) with check (fd_member(school_id));
create policy mh_requests_read on public.mh_requests for select to authenticated using (fd_member(school_id));
create policy mh_requests_change on public.mh_requests for update to authenticated using (fd_member(school_id)) with check (fd_member(school_id));
create policy mh_game_read on public.mh_game for select to authenticated using (fd_member(school_id) or ih_member(school_id));

-- Staff may only sign a phone out or work a request, not rewrite what the family sent.
create or replace function public.mh_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'mh_devices' then
    if new.family_id <> old.family_id or new.school_id <> old.school_id or new.token_hash <> old.token_hash or new.created_at <> old.created_at then
      raise exception 'Only signing a phone out can be changed.';
    end if;
    if new.ended_at is not null and old.ended_at is null and auth.uid() is not null then new.ended_by := my_person_id(); end if;
    if old.ended_at is not null and auth.uid() is not null then raise exception 'This phone is already signed out.'; end if;
  else
    if new.family_id <> old.family_id or new.school_id <> old.school_id or new.kind <> old.kind or new.data <> old.data
       or new.created_at <> old.created_at or new.student_id is distinct from old.student_id then
      raise exception 'What the family sent can''t be changed.';
    end if;
    if new.status <> old.status and auth.uid() is not null then new.done_by := my_person_id(); new.done_at := now(); end if;
  end if;
  return new;
end $$;
create or replace function public.mh_codes_stamp() returns trigger language plpgsql set search_path = public as $$
begin new.created_by := my_person_id(); new.created_at := now(); new.expires_at := now() + interval '14 days'; return new; end $$;
create trigger mh_codes_stamp before insert on public.mh_codes for each row execute function public.mh_codes_stamp();
create trigger mh_devices_guard before update on public.mh_devices for each row execute function public.mh_guard();
create trigger mh_requests_guard before update on public.mh_requests for each row execute function public.mh_guard();

revoke all on public.mh_codes, public.mh_devices, public.mh_requests, public.mh_game from anon;

insert into mb_admin.schema_migrations (name) values ('0016_member_hub.sql') on conflict do nothing;
