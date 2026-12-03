-- ============================================================
-- Blino — schema additions (run in Supabase SQL Editor)
-- ============================================================

-- 1. Dodatkowe kolumny do profiles (sprzątaczki)
alter table profiles
  add column if not exists bio          text,
  add column if not exists avatar_url   text,
  add column if not exists city         text,
  add column if not exists is_active    boolean default true;

-- 2. preferred_cleaner_id w bookings
alter table bookings
  add column if not exists preferred_cleaner_id uuid references profiles(id) on delete set null;

create index if not exists idx_bookings_preferred_cleaner on bookings(preferred_cleaner_id);

-- 3. Tabela reviews (jeśli nie istnieje — z blino_schema_reviews.sql)
create table if not exists reviews (
  id         uuid primary key default uuid_generate_v4(),
  booking_id uuid references bookings(id) on delete cascade not null unique,
  client_id  uuid references profiles(id) on delete set null,
  cleaner_id uuid references profiles(id) on delete cascade not null,
  score      smallint not null check (score between 1 and 5),
  comment    text,
  reply      text,
  created_at timestamptz default now()
);

alter table reviews enable row level security;

drop policy if exists "Clients manage own reviews" on reviews;
create policy "Clients manage own reviews" on reviews
  for all using (client_id = auth.uid());

drop policy if exists "Cleaners read own reviews" on reviews;
create policy "Cleaners read own reviews" on reviews
  for select using (cleaner_id = auth.uid());

drop policy if exists "Cleaners reply to own reviews" on reviews;
create policy "Cleaners reply to own reviews" on reviews
  for update using (cleaner_id = auth.uid())
  with check (cleaner_id = auth.uid());

drop policy if exists "Admins see all reviews" on reviews;
create policy "Admins see all reviews" on reviews
  for all using (
    exists (
      select 1 from profiles
      where id = auth.uid() and role in ('manager', 'owner')
    )
  );

-- Klienci mogą czytać wszystkie recenzje (do profili publicznych sprzątaczek)
drop policy if exists "Clients read all reviews" on reviews;
create policy "Clients read all reviews" on reviews
  for select using (
    exists (
      select 1 from profiles
      where id = auth.uid() and role = 'client'
    )
  );

create index if not exists idx_reviews_cleaner on reviews(cleaner_id);
create index if not exists idx_reviews_booking on reviews(booking_id);

-- 4. Klienci mogą czytać profile sprzątaczek (do /cleaners)
drop policy if exists "Clients read cleaner profiles" on profiles;
create policy "Clients read cleaner profiles" on profiles
  for select using (
    role = 'cleaner'
    or id = auth.uid()
    or exists (
      select 1 from profiles p
      where p.id = auth.uid() and p.role in ('manager', 'owner')
    )
  );
