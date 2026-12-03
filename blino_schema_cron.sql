-- ============================================================
-- BLINO — Cron job: wysyłaj przypomnienia SMS codziennie o 18:00
-- Uruchom w Supabase SQL Editor
-- ============================================================

-- Włącz rozszerzenie pg_cron (raz, jeśli nie jest włączone)
-- Dashboard → Database → Extensions → pg_cron → Enable
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Ustaw URL projektu (podmień TWOJ_PROJECT_REF)
-- Możesz też ustawić przez: ALTER DATABASE postgres SET app.supabase_url = '...';

-- ============================================================
-- Cron job: codziennie o 18:00 UTC (20:00 PL czasu letniego / 19:00 zimowego)
-- ============================================================
SELECT cron.schedule(
  'blino-daily-reminders',           -- nazwa joba (unikalna)
  '0 16 * * *',                      -- 16:00 UTC = 18:00 Polska (czas zimowy)
  $$
  SELECT net.http_post(
    url     := current_setting('app.supabase_url') || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer ' || current_setting('app.service_role_key')
    ),
    body    := '{}'::jsonb
  );
  $$
);

-- ============================================================
-- Sprawdź zaplanowane joby:
-- SELECT * FROM cron.job;
--
-- Usuń job jeśli trzeba:
-- SELECT cron.unschedule('blino-daily-reminders');
--
-- Historia wykonań:
-- SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 20;
-- ============================================================

-- ============================================================
-- Ustaw zmienne konfiguracyjne (raz):
-- ALTER DATABASE postgres SET app.supabase_url = 'https://TWOJ_PROJECT_REF.supabase.co';
-- ALTER DATABASE postgres SET app.service_role_key = 'TWOJ_SERVICE_ROLE_KEY';
-- ============================================================
