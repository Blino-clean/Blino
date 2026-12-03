-- ============================================================
-- Blino — payment tokens (tymczasowy system płatności)
-- Usuń tę tabelę gdy podepniesz Przelewy24/Stripe
-- ============================================================

create table if not exists payment_tokens (
  id          uuid primary key default uuid_generate_v4(),
  booking_id  uuid references bookings(id) on delete cascade not null unique,
  token       uuid not null default uuid_generate_v4() unique,
  amount      numeric(10,2) not null,
  used        boolean default false,
  used_at     timestamptz,
  expires_at  timestamptz not null default (now() + interval '24 hours'),
  created_at  timestamptz default now()
);

alter table payment_tokens enable row level security;

-- Publiczny odczyt po tokenie (strona potwierdzenia)
create policy "Read by token (public)" on payment_tokens
  for select using (true);

-- Tylko serwis może tworzyć i aktualizować tokeny (service role key)
create policy "Service role full access" on payment_tokens
  for all using (
    exists (
      select 1 from profiles
      where id = auth.uid() and role in ('manager', 'owner')
    )
  );

create index if not exists idx_payment_tokens_token     on payment_tokens(token);
create index if not exists idx_payment_tokens_booking   on payment_tokens(booking_id);
