-- ============================================================
-- BLINO — Supabase Schema
-- Run this in Supabase SQL Editor (Database → SQL Editor → New query)
-- ============================================================

-- EXTENSIONS
create extension if not exists "uuid-ossp";

-- ENUMS
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE user_role AS ENUM ('client', 'cleaner', 'manager', 'owner');
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'service_type') THEN
    CREATE TYPE service_type AS ENUM ('standard', 'deep', 'airbnb', 'move_in_out');
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'booking_status') THEN
    CREATE TYPE booking_status AS ENUM ('pending_payment','paid','assigned','confirmed','in_progress','completed','cancelled','refunded');
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    CREATE TYPE payment_status AS ENUM ('pending','paid','refunded','failed');
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payout_status') THEN
    CREATE TYPE payout_status AS ENUM ('pending','processing','paid','failed');
  END IF;
END $$;

-- ============================================================
-- TABLES
-- ============================================================

create table if not exists profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  full_name text,
  phone text,
  role user_role not null default 'client',
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists cleaner_profiles (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references profiles(id) on delete cascade not null unique,
  bio text,
  experience_years int default 0,
  hourly_rate numeric(10,2) default 85,
  languages text[] default array['pl'],
  is_active bool default true,
  is_verified bool default false,
  rating numeric(3,2) default 0,
  total_jobs int default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists cleaner_availability (
  id uuid primary key default uuid_generate_v4(),
  cleaner_id uuid references cleaner_profiles(id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  is_available bool default true,
  unique(cleaner_id, date, start_time)
);

create table if not exists client_addresses (
  id uuid primary key default uuid_generate_v4(),
  client_id uuid references profiles(id) on delete cascade,
  label text not null default 'Dom',
  street text not null,
  city text not null,
  postal_code text not null,
  floor text,
  access_notes text,
  is_default bool default false,
  created_at timestamptz default now()
);

create table if not exists bookings (
  id uuid primary key default uuid_generate_v4(),
  client_id uuid references profiles(id) not null,
  cleaner_id uuid references cleaner_profiles(id),
  address_id uuid references client_addresses(id) not null,
  service_type service_type not null,
  status booking_status not null default 'pending_payment',
  scheduled_date date not null,
  scheduled_time time not null,
  estimated_hours numeric(4,2) not null,
  actual_hours numeric(4,2),
  base_price numeric(10,2) not null,
  total_price numeric(10,2) not null,
  platform_commission numeric(10,2) not null,
  cleaner_payout numeric(10,2) not null,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists payments (
  id uuid primary key default uuid_generate_v4(),
  booking_id uuid references bookings(id) not null,
  amount numeric(10,2) not null,
  status payment_status default 'pending',
  provider text default 'przelewy24',
  provider_order_id text,
  provider_session_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists checklist_templates (
  id uuid primary key default uuid_generate_v4(),
  service_type service_type not null unique,
  name text not null,
  items jsonb not null default '[]'
);

create table if not exists booking_checklists (
  id uuid primary key default uuid_generate_v4(),
  booking_id uuid references bookings(id) on delete cascade not null unique,
  cleaner_id uuid references cleaner_profiles(id) not null,
  items jsonb not null default '[]',
  completed_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists post_job_surveys (
  id uuid primary key default uuid_generate_v4(),
  booking_id uuid references bookings(id) on delete cascade not null unique,
  cleaner_id uuid references cleaner_profiles(id) not null,
  condition_on_arrival int check (condition_on_arrival between 1 and 5),
  duration_actual numeric(4,2),
  client_present bool default false,
  issues_found text,
  extra_work_done text,
  notes text,
  created_at timestamptz default now()
);

create table if not exists reviews (
  id uuid primary key default uuid_generate_v4(),
  booking_id uuid references bookings(id) not null unique,
  client_id uuid references profiles(id) not null,
  cleaner_id uuid references cleaner_profiles(id) not null,
  rating int check (rating between 1 and 5) not null,
  comment text,
  created_at timestamptz default now()
);

create table if not exists cleaner_payouts (
  id uuid primary key default uuid_generate_v4(),
  cleaner_id uuid references cleaner_profiles(id) not null,
  booking_id uuid references bookings(id) not null,
  amount numeric(10,2) not null,
  status payout_status default 'pending',
  paid_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists notifications (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references profiles(id) on delete cascade not null,
  title text not null,
  body text not null,
  type text not null,
  data jsonb,
  read_at timestamptz,
  created_at timestamptz default now()
);

-- ============================================================
-- VIEW: financial_stats
-- ============================================================
create or replace view financial_stats as
select
  to_char(date_trunc('month', b.created_at), 'YYYY-MM') as month,
  count(*) filter (where b.status = 'completed') as completed_bookings,
  coalesce(sum(b.total_price) filter (where b.status = 'completed'), 0) as gross_revenue,
  coalesce(sum(b.platform_commission) filter (where b.status = 'completed'), 0) as blino_revenue,
  coalesce(sum(b.cleaner_payout) filter (where b.status = 'completed'), 0) as cleaner_payouts,
  coalesce(avg(b.total_price) filter (where b.status = 'completed'), 0) as avg_order_value,
  coalesce(avg(r.rating), 0) as avg_rating,
  count(distinct b.client_id) filter (where b.status = 'completed') as active_clients
from bookings b
left join reviews r on r.booking_id = b.id
group by date_trunc('month', b.created_at)
order by month desc;

-- ============================================================
-- FUNCTIONS
-- ============================================================

create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into profiles(id, email, full_name, role)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name',
    coalesce((new.raw_user_meta_data->>'role')::user_role, 'client'));

  if (new.raw_user_meta_data->>'role') = 'cleaner' then
    insert into cleaner_profiles(user_id) values (new.id);
  end if;
  return new;
end; $$;

create or replace function update_cleaner_rating()
returns trigger language plpgsql as $$
begin
  update cleaner_profiles set
    rating = (select avg(rating) from reviews where cleaner_id = new.cleaner_id),
    total_jobs = (select count(*) from reviews where cleaner_id = new.cleaner_id)
  where id = new.cleaner_id;
  return new;
end; $$;

create or replace function get_my_role()
returns user_role language sql stable security definer as $$
  select role from profiles where id = auth.uid();
$$;

create or replace function auto_assign_cleaner(p_booking_id uuid)
returns uuid language plpgsql as $$
declare
  v_booking bookings%rowtype;
  v_cleaner_id uuid;
begin
  select * into v_booking from bookings where id = p_booking_id;

  select cp.id into v_cleaner_id
  from cleaner_profiles cp
  where cp.is_verified = true and cp.is_active = true
    and not exists (
      select 1 from bookings b2
      where b2.cleaner_id = cp.id
        and b2.scheduled_date = v_booking.scheduled_date
        and b2.status not in ('cancelled','refunded')
    )
    and exists (
      select 1 from cleaner_availability ca
      where ca.cleaner_id = cp.id
        and ca.date = v_booking.scheduled_date
        and ca.is_available = true
    )
  order by cp.rating desc
  limit 1;

  if v_cleaner_id is not null then
    update bookings set cleaner_id = v_cleaner_id, status = 'assigned'
    where id = p_booking_id;
  end if;

  return v_cleaner_id;
end; $$;

-- ============================================================
-- TRIGGERS
-- ============================================================

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

drop trigger if exists on_review_created on reviews;
create trigger on_review_created
  after insert on reviews
  for each row execute function update_cleaner_rating();

drop trigger if exists set_updated_at_profiles on profiles;
create trigger set_updated_at_profiles
  before update on profiles
  for each row execute function set_updated_at();

drop trigger if exists set_updated_at_bookings on bookings;
create trigger set_updated_at_bookings
  before update on bookings
  for each row execute function set_updated_at();

drop trigger if exists set_updated_at_cleaner_profiles on cleaner_profiles;
create trigger set_updated_at_cleaner_profiles
  before update on cleaner_profiles
  for each row execute function set_updated_at();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

alter table profiles enable row level security;
alter table cleaner_profiles enable row level security;
alter table client_addresses enable row level security;
alter table bookings enable row level security;
alter table payments enable row level security;
alter table booking_checklists enable row level security;
alter table post_job_surveys enable row level security;
alter table reviews enable row level security;
alter table notifications enable row level security;

-- profiles
drop policy if exists "Users can view own profile" on profiles;
create policy "Users can view own profile" on profiles for select using (auth.uid() = id);
drop policy if exists "Users can update own profile" on profiles;
create policy "Users can update own profile" on profiles for update using (auth.uid() = id);
drop policy if exists "Managers/owners can view all" on profiles;
create policy "Managers/owners can view all" on profiles for select using (get_my_role() in ('manager','owner'));

-- cleaner_profiles
drop policy if exists "Anyone can view active verified cleaners" on cleaner_profiles;
create policy "Anyone can view active verified cleaners" on cleaner_profiles for select using (is_verified = true and is_active = true);
drop policy if exists "Cleaners can update own profile" on cleaner_profiles;
create policy "Cleaners can update own profile" on cleaner_profiles for update using (user_id = auth.uid());
drop policy if exists "Managers can view all cleaner profiles" on cleaner_profiles;
create policy "Managers can view all cleaner profiles" on cleaner_profiles for select using (get_my_role() in ('manager','owner'));

-- client_addresses
drop policy if exists "Clients own their addresses" on client_addresses;
create policy "Clients own their addresses" on client_addresses for all using (client_id = auth.uid());

-- bookings
drop policy if exists "Clients see own bookings" on bookings;
create policy "Clients see own bookings" on bookings for select using (client_id = auth.uid());
drop policy if exists "Cleaners see assigned bookings" on bookings;
create policy "Cleaners see assigned bookings" on bookings for select using (
  cleaner_id in (select id from cleaner_profiles where user_id = auth.uid())
);
drop policy if exists "Cleaners update assigned bookings" on bookings;
create policy "Cleaners update assigned bookings" on bookings for update using (
  cleaner_id in (select id from cleaner_profiles where user_id = auth.uid())
);
drop policy if exists "Clients create bookings" on bookings;
create policy "Clients create bookings" on bookings for insert with check (client_id = auth.uid());
drop policy if exists "Managers see all bookings" on bookings;
create policy "Managers see all bookings" on bookings for all using (get_my_role() in ('manager','owner'));

-- notifications
drop policy if exists "Users see own notifications" on notifications;
create policy "Users see own notifications" on notifications for all using (user_id = auth.uid());

-- ============================================================
-- INDEXES
-- ============================================================

create index if not exists idx_bookings_client on bookings(client_id);
create index if not exists idx_bookings_cleaner on bookings(cleaner_id);
create index if not exists idx_bookings_status on bookings(status);
create index if not exists idx_bookings_date on bookings(scheduled_date);
create index if not exists idx_availability on cleaner_availability(cleaner_id, date);
create index if not exists idx_notifications_user on notifications(user_id, read_at);
create index if not exists idx_reviews_cleaner on reviews(cleaner_id);

-- ============================================================
-- SEED: Checklist templates
-- ============================================================

insert into checklist_templates (service_type, name, items) values
('standard', 'Sprzątanie standardowe', '[
  {"id":"s1","label":"Odkurzanie podłóg","required":true,"done":false},
  {"id":"s2","label":"Mycie podłóg","required":true,"done":false},
  {"id":"s3","label":"Czyszczenie toalety","required":true,"done":false},
  {"id":"s4","label":"Mycie umywalki i lustra","required":true,"done":false},
  {"id":"s5","label":"Czyszczenie kuchni (blaty, zlew)","required":true,"done":false},
  {"id":"s6","label":"Wycieranie kurzu z mebli","required":true,"done":false},
  {"id":"s7","label":"Wyrzucenie śmieci","required":false,"done":false},
  {"id":"s8","label":"Zmiana pościeli (jeśli dostarczona)","required":false,"done":false},
  {"id":"s9","label":"Mycie okien (wewnętrzna strona)","required":false,"done":false},
  {"id":"s10","label":"Czyszczenie mikrofalówki","required":false,"done":false}
]'),
('deep', 'Sprzątanie gruntowne', '[
  {"id":"d1","label":"Odkurzanie wszystkich powierzchni","required":true,"done":false},
  {"id":"d2","label":"Mycie podłóg z użyciem środków czyszczących","required":true,"done":false},
  {"id":"d3","label":"Szorowanie toalety i armatury","required":true,"done":false},
  {"id":"d4","label":"Mycie prysznica/wanny","required":true,"done":false},
  {"id":"d5","label":"Czyszczenie glazury i fugów","required":true,"done":false},
  {"id":"d6","label":"Mycie okien (obie strony)","required":true,"done":false},
  {"id":"d7","label":"Czyszczenie lodówki w środku","required":true,"done":false},
  {"id":"d8","label":"Czyszczenie piekarnika","required":true,"done":false},
  {"id":"d9","label":"Wycieranie kurzu z listew i mebli","required":true,"done":false},
  {"id":"d10","label":"Mycie balkonowych drzwi i parapetów","required":false,"done":false}
]'),
('airbnb', 'Sprzątanie Airbnb', '[
  {"id":"a1","label":"Zmiana wszystkiej pościeli","required":true,"done":false},
  {"id":"a2","label":"Wymiana ręczników","required":true,"done":false},
  {"id":"a3","label":"Mycie łazienki do połysku","required":true,"done":false},
  {"id":"a4","label":"Mycie naczyń i kuchni","required":true,"done":false},
  {"id":"a5","label":"Odkurzanie i mycie podłóg","required":true,"done":false},
  {"id":"a6","label":"Uzupełnienie środków (mydło, papier)","required":true,"done":false},
  {"id":"a7","label":"Sprawdzenie pilotów i urządzeń","required":true,"done":false},
  {"id":"a8","label":"Wyrzucenie wszystkich śmieci","required":true,"done":false},
  {"id":"a9","label":"Dezynfekcja klamek i powierzchni kontaktowych","required":true,"done":false},
  {"id":"a10","label":"Zdjęcia mieszkania po sprzątaniu","required":false,"done":false}
]'),
('move_in_out', 'Zdanie/Przejęcie lokalu', '[
  {"id":"m1","label":"Gruntowne mycie wszystkich podłóg","required":true,"done":false},
  {"id":"m2","label":"Mycie okien (obie strony)","required":true,"done":false},
  {"id":"m3","label":"Czyszczenie wszystkich szafek w środku i na zewnątrz","required":true,"done":false},
  {"id":"m4","label":"Mycie urządzeń AGD w środku","required":true,"done":false},
  {"id":"m5","label":"Szorowanie łazienki i toalety","required":true,"done":false},
  {"id":"m6","label":"Usunięcie plam i zacieków ze ścian","required":true,"done":false},
  {"id":"m7","label":"Czyszczenie listew i grzejników","required":true,"done":false},
  {"id":"m8","label":"Dezynfekcja wszystkich powierzchni","required":true,"done":false},
  {"id":"m9","label":"Usunięcie wszystkich odpadów","required":true,"done":false},
  {"id":"m10","label":"Zdjęcia dokumentacyjne","required":false,"done":false}
]')
on conflict (service_type) do update set
  name = excluded.name,
  items = excluded.items;
