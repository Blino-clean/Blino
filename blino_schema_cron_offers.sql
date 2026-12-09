-- ============================================================
-- BLINO — Cron: obsluga ofert bez odpowiedzi (co 5 minut)
-- Uruchom w Supabase SQL Editor PO wdrozeniu funkcji expire-offers:
--   supabase functions deploy expire-offers
-- Wymaga tych samych ustawien co przypomnienia (app.supabase_url, app.service_role_key).
-- Opcjonalnie dodaj Secrets: ADMIN_ALERT_EMAIL (adres do alertow), RESEND_API_KEY.
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'blino-expire-offers',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url     := current_setting('app.supabase_url') || '/functions/v1/expire-offers',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer ' || current_setting('app.service_role_key')
    ),
    body    := '{}'::jsonb
  );
  $$
);
-- Sprawdz:  SELECT * FROM cron.job;
-- Usun:     SELECT cron.unschedule('blino-expire-offers');
