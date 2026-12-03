-- ============================================================
-- BLINO — Tabela pakietów abonamentowych
-- Uruchom w Supabase SQL Editor
-- ============================================================

-- Definicje pakietów (statyczna tabela konfiguracyjna)
CREATE TABLE IF NOT EXISTS package_definitions (
  id            TEXT PRIMARY KEY,  -- 'pkg_5', 'pkg_10', 'pkg_20'
  name          TEXT NOT NULL,     -- 'Pakiet 5 sprzątań'
  cleanings     INT  NOT NULL,     -- liczba sprzątań w pakiecie
  total_price   NUMERIC(10,2) NOT NULL,  -- cena łączna
  price_each    NUMERIC(10,2) NOT NULL,  -- cena za 1 sprzątanie
  saving        NUMERIC(10,2) NOT NULL,  -- oszczędność vs jednorazowe
  is_active     BOOLEAN DEFAULT true,
  sort_order    INT DEFAULT 0
);

INSERT INTO package_definitions (id, name, cleanings, total_price, price_each, saving, sort_order)
VALUES
  ('pkg_5',  'Pakiet 5 sprzątań',  5,  1070, 214, 55,  1),
  ('pkg_10', 'Pakiet 10 sprzątań', 10, 2070, 207, 180, 2),
  ('pkg_20', 'Pakiet 20 sprzątań', 20, 4000, 200, 500, 3)
ON CONFLICT (id) DO UPDATE SET
  total_price = EXCLUDED.total_price,
  price_each  = EXCLUDED.price_each,
  saving      = EXCLUDED.saving,
  is_active   = EXCLUDED.is_active;

-- Zakupione pakiety przez klientów
CREATE TABLE IF NOT EXISTS client_packages (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id         UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  package_def_id    TEXT NOT NULL REFERENCES package_definitions(id),
  total_cleanings   INT  NOT NULL,  -- ile sprzątań w pakiecie
  used_cleanings    INT  NOT NULL DEFAULT 0,  -- ile już wykorzystano
  remaining         INT GENERATED ALWAYS AS (total_cleanings - used_cleanings) STORED,
  price_each        NUMERIC(10,2) NOT NULL,  -- cena za sprzątanie w momencie zakupu
  total_paid        NUMERIC(10,2) NOT NULL,  -- łączna kwota zapłacona
  status            TEXT NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'exhausted', 'cancelled')),
  purchased_at      TIMESTAMPTZ DEFAULT now(),
  expires_at        TIMESTAMPTZ,  -- NULL = nie wygasa
  notes             TEXT,         -- np. "darmowe sprzątanie jako rekompensata"
  created_at        TIMESTAMPTZ DEFAULT now()
);

-- Indeksy
CREATE INDEX IF NOT EXISTS idx_client_packages_client    ON client_packages(client_id);
CREATE INDEX IF NOT EXISTS idx_client_packages_status    ON client_packages(client_id, status);

-- RLS
ALTER TABLE package_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_packages     ENABLE ROW LEVEL SECURITY;

-- Każdy może czytać definicje pakietów
CREATE POLICY "public_read_package_definitions"
  ON package_definitions FOR SELECT USING (true);

-- Klient widzi tylko swoje pakiety
CREATE POLICY "client_see_own_packages"
  ON client_packages FOR SELECT
  USING (client_id = auth.uid());

-- Manager/owner widzi wszystkie
CREATE POLICY "manager_see_all_packages"
  ON client_packages FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role IN ('manager', 'owner')
    )
  );

-- ============================================================
-- Funkcja: użyj sprzątania z pakietu przy bookingu
-- Wywoływana przy tworzeniu bookingu z pakietu
-- ============================================================
CREATE OR REPLACE FUNCTION use_package_cleaning(
  p_client_id  UUID,
  p_booking_id UUID
)
RETURNS TABLE (
  ok            BOOLEAN,
  package_id    UUID,
  remaining     INT,
  price_each    NUMERIC
) LANGUAGE plpgsql AS $$
DECLARE
  v_pkg client_packages%ROWTYPE;
BEGIN
  -- Znajdź aktywny pakiet z wolnymi sprzątaniami (najstarszy najpierw)
  SELECT * INTO v_pkg
  FROM client_packages
  WHERE client_id = p_client_id
    AND status = 'active'
    AND used_cleanings < total_cleanings
    AND (expires_at IS NULL OR expires_at > now())
  ORDER BY purchased_at ASC
  LIMIT 1
  FOR UPDATE;  -- lock żeby nie zużyć dwa razy

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::UUID, 0, 0::NUMERIC;
    RETURN;
  END IF;

  -- Odlicz jedno sprzątanie
  UPDATE client_packages
  SET used_cleanings = used_cleanings + 1,
      status = CASE
        WHEN used_cleanings + 1 >= total_cleanings THEN 'exhausted'
        ELSE 'active'
      END
  WHERE id = v_pkg.id;

  -- Ustaw booking jako opłacony z pakietu
  UPDATE bookings
  SET status         = 'paid',
      paid_at        = now(),
      total_price    = v_pkg.price_each,
      cleaner_price  = v_pkg.price_each * 0.82,
      notes          = COALESCE(notes, '') || ' [pakiet:' || v_pkg.id::text || ']'
  WHERE id = p_booking_id;

  RETURN QUERY SELECT
    true,
    v_pkg.id,
    v_pkg.total_cleanings - v_pkg.used_cleanings - 1,
    v_pkg.price_each;
END;
$$;

-- ============================================================
-- Widok: v_client_package_summary — aktywne pakiety z saldem
-- ============================================================
CREATE OR REPLACE VIEW v_client_package_summary AS
SELECT
  cp.client_id,
  cp.id              AS package_id,
  pd.name            AS package_name,
  cp.total_cleanings,
  cp.used_cleanings,
  cp.remaining,
  cp.price_each,
  cp.total_paid,
  cp.status,
  cp.purchased_at,
  cp.expires_at,
  -- Szacowana wartość pozostałych sprzątań
  cp.remaining * cp.price_each AS remaining_value
FROM client_packages cp
JOIN package_definitions pd ON pd.id = cp.package_def_id
WHERE cp.status = 'active';

GRANT SELECT ON v_client_package_summary TO authenticated;
GRANT SELECT ON package_definitions TO anon, authenticated;
