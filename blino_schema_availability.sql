-- ============================================================
-- BLINO — Tabela dostępności sprzątaczek
-- Uruchom w Supabase SQL Editor
-- ============================================================

-- Dostępność tygodniowa (powtarzalna)
DROP TABLE IF EXISTS cleaner_availability CASCADE;
CREATE TABLE IF NOT EXISTS cleaner_availability (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cleaner_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  day_of_week     SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Niedziela, 1=Poniedziałek...6=Sobota
  start_time      TIME NOT NULL,  -- np. '08:00'
  end_time        TIME NOT NULL,  -- np. '18:00'
  created_at      TIMESTAMPTZ DEFAULT now(),
  UNIQUE (cleaner_id, day_of_week)
);

-- Blokady jednorazowe (urlop, choroba, własna sprawa)
CREATE TABLE IF NOT EXISTS cleaner_unavailability (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cleaner_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_date    DATE NOT NULL,
  reason          TEXT,  -- opcjonalnie: 'urlop', 'choroba', 'sprawy osobiste'
  created_at      TIMESTAMPTZ DEFAULT now(),
  UNIQUE (cleaner_id, blocked_date)
);

-- Indeksy
CREATE INDEX IF NOT EXISTS idx_cleaner_availability_cleaner ON cleaner_availability(cleaner_id);
CREATE INDEX IF NOT EXISTS idx_cleaner_availability_day     ON cleaner_availability(day_of_week);
CREATE INDEX IF NOT EXISTS idx_cleaner_unavail_cleaner      ON cleaner_unavailability(cleaner_id);
CREATE INDEX IF NOT EXISTS idx_cleaner_unavail_date         ON cleaner_unavailability(blocked_date);

-- RLS
ALTER TABLE cleaner_availability    ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleaner_unavailability  ENABLE ROW LEVEL SECURITY;

-- Sprzątaczka widzi tylko swoje wpisy
CREATE POLICY "cleaner_see_own_availability"
  ON cleaner_availability FOR SELECT
  USING (cleaner_id = auth.uid());

CREATE POLICY "cleaner_manage_own_availability"
  ON cleaner_availability FOR ALL
  USING (cleaner_id = auth.uid());

-- Manager/owner widzi wszystkich
CREATE POLICY "manager_see_all_availability"
  ON cleaner_availability FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid()
        AND role IN ('manager', 'owner')
    )
  );

CREATE POLICY "cleaner_see_own_unavailability"
  ON cleaner_unavailability FOR SELECT
  USING (cleaner_id = auth.uid());

CREATE POLICY "cleaner_manage_own_unavailability"
  ON cleaner_unavailability FOR ALL
  USING (cleaner_id = auth.uid());

CREATE POLICY "manager_see_all_unavailability"
  ON cleaner_unavailability FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid()
        AND role IN ('manager', 'owner')
    )
  );

-- ============================================================
-- Przykładowe dane testowe
-- (Uruchom TYLKO w środowisku testowym — zastąp UUID prawdziwymi id sprzątaczek)
-- ============================================================

/*
-- Sprzątaczka dostępna Pon-Pt 8:00-18:00
INSERT INTO cleaner_availability (cleaner_id, day_of_week, start_time, end_time)
SELECT id, d, '08:00', '18:00'
FROM profiles
CROSS JOIN (VALUES (1),(2),(3),(4),(5)) AS t(d)
WHERE role = 'cleaner'
LIMIT 5;

-- Sprzątaczka dostępna Sob 9:00-14:00
INSERT INTO cleaner_availability (cleaner_id, day_of_week, start_time, end_time)
SELECT id, 6, '09:00', '14:00'
FROM profiles
WHERE role = 'cleaner'
LIMIT 2;
*/
