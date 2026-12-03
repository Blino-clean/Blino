-- ============================================================
-- Blino — payment schema additions (run in Supabase SQL Editor)
-- ============================================================

-- 1. Kolumny płatności na tabeli bookings
alter table bookings
  add column if not exists p24_token    text,           -- token z P24 register
  add column if not exists p24_order_id bigint,         -- orderId z webhooka P24
  add column if not exists paid_at      timestamptz;    -- kiedy płatność potwierdzona

-- 2. Indeks na p24_order_id (do szybkiego lookup w webhooku)
create index if not exists idx_bookings_p24_order on bookings(p24_order_id);

-- 3. Automatyczne anulowanie nieopłaconych rezerwacji po 30 minutach
--    Uruchamiaj jako pg_cron lub Edge Function (cron co 5 min)
--    Przykład pg_cron (wymaga rozszerzenia pg_cron w Supabase):
--
--    select cron.schedule(
--      'expire-unpaid-bookings',
--      '*/5 * * * *',
--      $$
--        update bookings
--        set status = 'cancelled'
--        where status = 'pending_payment'
--          and created_at < now() - interval '30 minutes';
--      $$
--    );
--
-- Jeśli pg_cron nie jest dostępne, użyj Supabase Edge Function z schedulerem.

-- 4. Same-day surcharge — widok pomocniczy
--    (logika naliczania dopłaty jest w kreatorze rezerwacji w JS,
--     ten widok pozwala ją audytować)
create or replace view v_same_day_bookings as
  select
    id,
    client_id,
    scheduled_date,
    total_price,
    status,
    created_at,
    (scheduled_date = created_at::date) as is_same_day
  from bookings;
