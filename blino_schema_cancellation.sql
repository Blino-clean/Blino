-- ============================================================
-- BLINO — Anulowanie rezerwacji po stronie bazy (uruchom w Supabase SQL Editor)
-- ============================================================
-- Dlaczego: klient nie ma polityki UPDATE na bookings, wiec anulowanie
-- z przegladarki bylo blokowane przez RLS, a limit 12h dalo sie obejsc.
-- Ta funkcja (SECURITY DEFINER) sama pilnuje wlasciciela, statusu i godzin.
--
-- Zasady (rekomendacja, do potwierdzenia w regulaminie):
--   >= 12h przed wizyta  -> bezplatnie (zwrot / sprzatanie wraca do pakietu)
--   12h - 3h             -> oplata 50% ceny
--   < 3h                 -> oplata 100% ceny
--   Nieoplacona (pending_payment) -> zawsze bezplatnie
--   Sprzataczka dostaje 82% oplaty (ta sama zasada co zawsze).
--   Pakiet: bezplatnie = sprzatanie wraca na saldo; pozno = sprzatanie przepada.
--   Zwroty kartą/BLIK: zapisywane jako refund_status='pending' do recznego
--   zwrotu przez managera (do czasu integracji zwrotow w Przelewy24).
-- ============================================================

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS cancelled_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_by  UUID,
  ADD COLUMN IF NOT EXISTS cancel_fee    NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS refund_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS refund_status TEXT
    CHECK (refund_status IN ('pending','done'));

CREATE OR REPLACE FUNCTION cancel_booking(
  p_booking_id UUID,
  p_dry_run    BOOLEAN DEFAULT false
)
RETURNS TABLE (
  ok            BOOLEAN,
  reason        TEXT,
  fee           NUMERIC,
  refund        NUMERIC,
  package_back  BOOLEAN,
  hours_until   NUMERIC,
  package_booking BOOLEAN
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b          bookings%ROWTYPE;
  v_start    TIMESTAMPTZ;
  v_hours    NUMERIC;
  v_paid     BOOLEAN;
  v_pct      NUMERIC := 0;
  v_fee      NUMERIC := 0;
  v_refund   NUMERIC := 0;
  v_pkg_txt  TEXT;
  v_pkg_id   UUID;
  v_pkg_back BOOLEAN := false;
BEGIN
  SELECT * INTO b FROM bookings WHERE id = p_booking_id FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'not_found', 0::NUMERIC, 0::NUMERIC, false, 0::NUMERIC, false; RETURN;
  END IF;
  IF b.client_id IS DISTINCT FROM auth.uid() THEN
    RETURN QUERY SELECT false, 'forbidden', 0::NUMERIC, 0::NUMERIC, false, 0::NUMERIC, false; RETURN;
  END IF;
  IF b.status NOT IN ('pending_payment','paid','assigned','confirmed') THEN
    RETURN QUERY SELECT false, 'not_cancellable', 0::NUMERIC, 0::NUMERIC, false, 0::NUMERIC, false; RETURN;
  END IF;

  v_start := (b.scheduled_date + b.scheduled_time) AT TIME ZONE 'Europe/Warsaw';
  v_hours := EXTRACT(EPOCH FROM (v_start - now())) / 3600.0;

  IF v_hours <= 0 THEN
    RETURN QUERY SELECT false, 'already_started', 0::NUMERIC, 0::NUMERIC, false, v_hours, false; RETURN;
  END IF;

  v_paid := b.paid_at IS NOT NULL OR b.status IN ('paid','assigned','confirmed');

  IF v_paid THEN
    v_pct := CASE WHEN v_hours >= 12 THEN 0 WHEN v_hours >= 3 THEN 0.5 ELSE 1 END;
  END IF;

  -- Czy booking byl oplacony z pakietu? (znacznik w notes: [pakiet:<uuid>])
  v_pkg_txt := substring(COALESCE(b.notes,'') FROM '\[pakiet:([0-9a-fA-F-]{36})\]');
  IF v_pkg_txt IS NOT NULL THEN v_pkg_id := v_pkg_txt::UUID; END IF;

  IF v_paid AND v_pkg_id IS NOT NULL THEN
    IF v_pct = 0 THEN
      v_pkg_back := true;
    ELSE
      v_fee := b.total_price;
    END IF;
  ELSIF v_paid THEN
    v_fee    := ROUND(b.total_price * v_pct, 2);
    v_refund := b.total_price - v_fee;
  END IF;

  IF NOT p_dry_run THEN
    IF v_pkg_back THEN
      UPDATE client_packages
      SET used_cleanings = GREATEST(used_cleanings - 1, 0),
          status = 'active'
      WHERE id = v_pkg_id AND status IN ('active','exhausted');
    END IF;

    UPDATE bookings
    SET status        = 'cancelled',
        cancelled_at  = now(),
        cancelled_by  = auth.uid(),
        cancel_fee    = v_fee,
        refund_amount = v_refund,
        refund_status = CASE WHEN v_refund > 0 THEN 'pending' ELSE NULL END,
        cleaner_price = ROUND(v_fee * 0.82, 2),
        notes         = COALESCE(notes,'') || ' [anulowano ' || to_char(now(),'YYYY-MM-DD HH24:MI')
                        || ' ' || round(v_hours,1)::text || 'h przed, oplata ' || v_fee::text || ']'
    WHERE id = p_booking_id;
  END IF;

  RETURN QUERY SELECT true, NULL::TEXT, v_fee, v_refund, v_pkg_back, v_hours, (v_paid AND v_pkg_id IS NOT NULL);
END;
$$;

REVOKE ALL ON FUNCTION cancel_booking(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION cancel_booking(UUID, BOOLEAN) TO authenticated;
