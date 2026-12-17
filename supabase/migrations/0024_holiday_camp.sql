-- Holiday Camp System (a done-for-you module, key holiday_camp).
-- Staff set up each camp (its days, times, places and prices). Families book on the school's own page (/<slug>/camp),
-- served by the mb-camp edge function, choosing the days or the whole camp for one or more children. Staff mark it paid,
-- and sign each child in and out every day. No card details: families pay on the school's own payment page.
-- The rules and messages live in hub_config.cfg.camp. Nothing is deleted: a camp is archived, a booking cancelled.
create table public.hc_camps (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  about text,
  days date[] not null check (cardinality(days) between 1 and 30),   -- the days it runs
  start_time text not null default '09:00' check (start_time ~ '^\d{2}:\d{2}$'),
  end_time text not null default '15:00' check (end_time ~ '^\d{2}:\d{2}$'),
  ages text,
  places int not null default 30 check (places between 1 and 500),   -- children a day
  price_day numeric(8,2) check (price_day is null or price_day >= 0),
  price_all numeric(8,2) check (price_all is null or price_all >= 0), -- the whole camp
  pay_link text check (pay_link is null or pay_link ~ '^https://'),
  open boolean not null default false,                                -- on the booking page
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index hc_camps_school on public.hc_camps(school_id);

create table public.hc_bookings (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  camp_id uuid not null references public.hc_camps(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),   -- the family's own page: /<slug>/camp/<token>
  status text not null default 'booked' check (status in ('booked','cancelled')),
  kids jsonb not null check (jsonb_typeof(kids) = 'array' and jsonb_array_length(kids) between 1 and 6), -- [{name, age, medical}]
  days date[] not null check (cardinality(days) between 1 and 30),
  whole boolean not null default false,
  total numeric(8,2),
  parent_name text not null check (char_length(parent_name) between 1 and 120),
  mobile text not null check (char_length(mobile) between 6 and 30),
  email text,
  pickup text,               -- who else may collect them
  photo_ok boolean not null default false,
  notes text,
  staff_notes text,
  attendance jsonb not null default '{}'::jsonb,           -- {"<kid number>|<date>": {in, out, in_by, out_by, collected_by}}
  paid_at timestamptz,
  agreed_at timestamptz,
  source text not null default 'online' check (source in ('online','staff')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.people(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people(id) on delete set null
);
create index hc_bookings_camp on public.hc_bookings(camp_id);

create trigger hc_camps_stamp before insert or update on public.hc_camps for each row execute function public.hub_rec_stamp();
create trigger hc_bookings_stamp before insert or update on public.hc_bookings for each row execute function public.hub_rec_stamp();
-- A booking stays with its camp.
create or replace function public.hc_booking_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.camp_id <> old.camp_id then raise exception 'A booking can''t be moved to another camp.'; end if;
  if not exists (select 1 from hc_camps c where c.id = new.camp_id and c.school_id = new.school_id) then raise exception 'That camp isn''t at this school.'; end if;
  return new;
end $$;
create trigger hc_bookings_guard before insert or update on public.hc_bookings for each row execute function public.hc_booking_guard();

-- Families booking online: places are checked and taken in one step, so two families can't both get the last place.
-- Only the mb-camp edge function calls this.
create or replace function public.hc_book(p_camp uuid, p_row jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare c hc_camps; d date; n int; want int := jsonb_array_length(p_row->'kids'); days date[]; tok uuid;
begin
  select * into c from hc_camps where id = p_camp and open and not archived for update;
  if not found then raise exception 'camp_closed'; end if;
  select array_agg(x::date order by x::date) into days from jsonb_array_elements_text(p_row->'days') x;
  if days is null or not days <@ c.days then raise exception 'bad_days'; end if;
  foreach d in array days loop
    select coalesce(sum(jsonb_array_length(b.kids)), 0) into n from hc_bookings b where b.camp_id = c.id and b.status = 'booked' and not b.archived and d = any(b.days);
    if n + want > c.places then raise exception 'full:%', d; end if;
  end loop;
  insert into hc_bookings (school_id, camp_id, kids, days, whole, total, parent_name, mobile, email, pickup, photo_ok, notes, agreed_at, source)
  values (c.school_id, c.id, p_row->'kids', days, days = c.days, (p_row->>'total')::numeric, p_row->>'parent_name', p_row->>'mobile', nullif(p_row->>'email', ''),
          nullif(p_row->>'pickup', ''), coalesce((p_row->>'photo_ok')::boolean, false), nullif(p_row->>'notes', ''), now(), 'online')
  returning token into tok;
  return tok;
end $$;
revoke all on function public.hc_book(uuid, jsonb), public.hc_booking_guard() from public, anon, authenticated;

alter table public.hc_camps enable row level security;
alter table public.hc_bookings enable row level security;
-- The school's team reads, adds and changes camps and bookings while the school has the module; nobody deletes.
do $$ declare t text; begin
  foreach t in array array['hc_camps','hc_bookings'] loop
    execute format('create policy %I on public.%I for select to authenticated using (can_use(school_id, ''holiday_camp''))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (can_use(school_id, ''holiday_camp''))', t || '_add', t);
    execute format('create policy %I on public.%I for update to authenticated using (can_use(school_id, ''holiday_camp'')) with check (can_use(school_id, ''holiday_camp''))', t || '_change', t);
    -- the super admin, as on every other table (0018)
    execute format('create policy %I on public.%I for select using (is_super())', t || '_super_read', t);
    execute format('create policy %I on public.%I for insert with check (is_super())', t || '_super_add', t);
    execute format('create policy %I on public.%I for update using (is_super()) with check (is_super())', t || '_super_change', t);
    execute format('create trigger %I after insert or update on public.%I for each row execute function super_log_write()', t || '_super_log', t);
  end loop;
end $$;

insert into mb_admin.schema_migrations (name) values ('0024_holiday_camp.sql') on conflict do nothing;
