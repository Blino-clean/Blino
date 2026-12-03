-- ============================================================
-- BLINO — Database Webhook: SMS po zmianie statusu bookingu
-- ============================================================
-- Zamiast pg_trigger + http extension, używamy Supabase Database Webhooks
-- (Dashboard → Database → Webhooks → Create Webhook)
--
-- Konfiguracja w Supabase Dashboard:
--
-- Webhook 1: booking-status-sms
--   Table:  bookings
--   Events: UPDATE
--   URL:    https://<twoj-projekt>.supabase.co/functions/v1/booking-status-webhook
--   Headers:
--     Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
--     Content-Type: application/json
--
-- Alternatywnie — przez pg_net (poniżej):
-- ============================================================

-- Opcja A: pg_net (jeśli masz extension pg_net aktywny w Supabase)
-- Wymaga: Dashboard → Database → Extensions → pg_net → Enable

CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION notify_booking_status_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_event TEXT;
  v_url   TEXT;
  v_key   TEXT;
BEGIN
  -- Uruchom tylko gdy status faktycznie się zmienił
  IF OLD.status = NEW.status THEN
    RETURN NEW;
  END IF;

  -- Mapuj status na event SMS
  v_event := CASE NEW.status
    WHEN 'confirmed'   THEN 'confirmed'
    WHEN 'in_progress' THEN 'in_progress'
    WHEN 'completed'   THEN 'completed'
    WHEN 'cancelled'   THEN 'cancelled'
    ELSE NULL
  END;

  -- Pomiń statusy które nie triggerują SMS
  -- (assigned obsługuje assign-cleaner bezpośrednio)
  IF v_event IS NULL OR NEW.status = 'assigned' THEN
    RETURN NEW;
  END IF;

  -- URL Edge Function (ustaw jako zmienną lub hardcode tymczasowo)
  -- Produkcja: przechowaj URL w tabeli app_settings lub jako secret
  v_url := current_setting('app.supabase_url', true) || '/functions/v1/send-sms';
  v_key := current_setting('app.service_role_key', true);

  -- Wywołaj Edge Function asynchronicznie przez pg_net
  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer ' || v_key
    ),
    body    := jsonb_build_object(
      'bookingId', NEW.id::text,
      'event',     v_event
    )
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Nigdy nie blokuj transakcji przez błąd SMS
  RAISE WARNING '[notify_booking_status_change] error: %', SQLERRM;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_booking_status_sms ON bookings;
CREATE TRIGGER trg_booking_status_sms
  AFTER UPDATE OF status ON bookings
  FOR EACH ROW
  EXECUTE FUNCTION notify_booking_status_change();

-- ============================================================
-- Ustaw zmienne konfiguracyjne (raz, w SQL Editor):
-- ALTER DATABASE postgres SET app.supabase_url = 'https://TWOJ_PROJEKT.supabase.co';
-- ALTER DATABASE postgres SET app.service_role_key = 'TWOJ_SERVICE_ROLE_KEY';
-- ============================================================

-- ============================================================
-- Opcja B: Supabase Database Webhooks (prostsze, bez pg_net)
-- Nie wymaga SQL — konfiguracja tylko przez Dashboard:
--
-- Dashboard → Database → Webhooks → + Create a new hook
--   Name:   booking-status-sms
--   Table:  public.bookings
--   Events: ✅ UPDATE
--   Type:   HTTP Request
--   URL:    https://TWOJ_PROJEKT.supabase.co/functions/v1/booking-status-webhook
--   Method: POST
--   Headers:
--     Authorization: Bearer <SERVICE_ROLE_KEY>
-- ============================================================
