-- Recenzje sprzątaczek wystawiane przez klientów po ukończeniu zlecenia
create table if not exists reviews (
  id uuid primary key default uuid_generate_v4(),
  booking_id uuid references bookings(id) on delete cascade not null unique,
  client_id  uuid references profiles(id) on delete set null,
  cleaner_id uuid references profiles(id) on delete cascade not null,
  score      smallint not null check (score between 1 and 5),
  comment    text,
  reply      text,           -- odpowiedź sprzątaczki
  created_at timestamptz default now()
);

alter table reviews enable row level security;

-- Klient widzi i tworzy tylko swoje recenzje
drop policy if exists "Clients manage own reviews" on reviews;
create policy "Clients manage own reviews" on reviews
  for all using (client_id = auth.uid());

-- Sprzątaczka widzi swoje recenzje i może dodać odpowiedź
drop policy if exists "Cleaners read own reviews" on reviews;
create policy "Cleaners read own reviews" on reviews
  for select using (cleaner_id = auth.uid());

drop policy if exists "Cleaners reply to own reviews" on reviews;
create policy "Cleaners reply to own reviews" on reviews
  for update using (cleaner_id = auth.uid())
  with check (cleaner_id = auth.uid());

-- Manager/owner widzi wszystkie
drop policy if exists "Admins see all reviews" on reviews;
create policy "Admins see all reviews" on reviews
  for all using (
    exists (
      select 1 from profiles
      where id = auth.uid() and role in ('manager', 'owner')
    )
  );

create index if not exists idx_reviews_cleaner on reviews(cleaner_id);
create index if not exists idx_reviews_booking on reviews(booking_id);
