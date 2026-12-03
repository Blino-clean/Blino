-- ============================================================
-- BLINO — Uzupełnienia schematu dla algorytmu przypisywania
-- Uruchom w Supabase SQL Editor
-- ============================================================

-- Dodaj brakujące kolumny do profiles (jeśli jeszcze nie istnieją)
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS city              TEXT,
  ADD COLUMN IF NOT EXISTS avg_rating        NUMERIC(3,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_assigned_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_active         BOOLEAN DEFAULT true;

-- Dodaj assigned_at do bookings (moment przypisania)
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ;

-- Dodaj notes do bookings (notatki systemowe — np. "brak sprzątaczek")
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS notes TEXT;

-- Indeksy dla algorytmu
CREATE INDEX IF NOT EXISTS idx_bookings_scheduled_date     ON bookings(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_bookings_cleaner_status     ON bookings(cleaner_id, status);
CREATE INDEX IF NOT EXISTS idx_profiles_role_active        ON profiles(role, is_active);
CREATE INDEX IF NOT EXISTS idx_profiles_city               ON profiles(city);
CREATE INDEX IF NOT EXISTS idx_profiles_last_assigned      ON profiles(last_assigned_at);

-- ============================================================
-- Funkcja automatycznej aktualizacji avg_rating po nowej opinii
-- ============================================================
CREATE OR REPLACE FUNCTION update_cleaner_avg_rating()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  UPDATE profiles
  SET avg_rating = (
    SELECT ROUND(AVG(rating)::NUMERIC, 2)
    FROM reviews
    WHERE cleaner_id = NEW.cleaner_id
  )
  WHERE id = NEW.cleaner_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_update_avg_rating ON reviews;
CREATE TRIGGER trg_update_avg_rating
  AFTER INSERT OR UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION update_cleaner_avg_rating();

-- ============================================================
-- Widok: v_cleaner_workload — obciążenie sprzątaczek w bieżącym miesiącu
-- ============================================================
CREATE OR REPLACE VIEW v_cleaner_workload AS
SELECT
  p.id            AS cleaner_id,
  p.full_name,
  p.city,
  p.avg_rating,
  p.is_active,
  p.last_assigned_at,
  COUNT(b.id)                                    AS bookings_this_month,
  COALESCE(SUM(b.actual_hours), 0)             AS hours_this_month,
  COALESCE(SUM(b.cleaner_payout), 0)              AS earnings_this_month
FROM profiles p
LEFT JOIN bookings b
  ON  b.cleaner_id = p.id
  AND b.status IN ('assigned', 'confirmed', 'in_progress', 'completed')
  AND DATE_TRUNC('month', b.scheduled_date::DATE) = DATE_TRUNC('month', CURRENT_DATE)
WHERE p.role = 'cleaner'
GROUP BY p.id, p.full_name, p.city, p.avg_rating, p.is_active, p.last_assigned_at;

-- ============================================================
-- Widok: v_booking_assignments — pełne dane przypisań
-- ============================================================
CREATE OR REPLACE VIEW v_booking_assignments AS
SELECT
  b.id              AS booking_id,
  b.status,
  b.scheduled_date,
  b.scheduled_time,
  b.actual_hours,
  b.total_price,
  b.cleaner_payout,
  b.assigned_at,
  b.notes,
  a.city            AS booking_city,
  c.full_name       AS cleaner_name,
  c.city            AS cleaner_city,
  c.avg_rating      AS cleaner_rating,
  cl.full_name      AS client_name
FROM bookings b
LEFT JOIN client_addresses a  ON a.id = b.address_id
LEFT JOIN profiles c          ON c.id = b.cleaner_id
LEFT JOIN profiles cl         ON cl.id = b.client_id;

-- Grant na widoki
GRANT SELECT ON v_cleaner_workload    TO authenticated;
GRANT SELECT ON v_booking_assignments TO authenticated;
