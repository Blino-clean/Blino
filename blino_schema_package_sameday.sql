-- Zamówienia "na dziś" (z dopłatą) nie mogą być opłacone pakietem.
-- Dopłata ma być zawsze wyszczególniona i zapłacona, więc taki booking płaci się w całości kartą/BLIK.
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
  v_b   bookings%ROWTYPE;
BEGIN
  SELECT * INTO v_b FROM bookings WHERE id = p_booking_id AND client_id = p_client_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono zamówienia';
  END IF;
  IF v_b.scheduled_date = (v_b.created_at AT TIME ZONE 'Europe/Warsaw')::date THEN
    RAISE EXCEPTION 'Zamówienia na dziś (z dopłatą) opłaca się kartą lub BLIK-iem, nie pakietem.';
  END IF;

  SELECT * INTO v_pkg
  FROM client_packages
  WHERE client_id = p_client_id
    AND status = 'active'
    AND used_cleanings < total_cleanings
    AND (expires_at IS NULL OR expires_at > now())
  ORDER BY purchased_at ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::UUID, 0, 0::NUMERIC;
    RETURN;
  END IF;

  UPDATE client_packages
  SET used_cleanings = used_cleanings + 1,
      status = CASE
        WHEN used_cleanings + 1 >= total_cleanings THEN 'exhausted'
        ELSE 'active'
      END
  WHERE id = v_pkg.id;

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
