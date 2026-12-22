-- ============================================================
-- BLINO — minimalny czas każdej usługi (22.12.2026)
-- Wartości zmienisz potem w panelu admina → Ustawienia. Można uruchomić wielokrotnie.
-- ============================================================
insert into public.app_settings(key, value, label) values
  ('min_hours_standard',    1, 'Minimum godzin: Standardowe'),
  ('min_hours_deep',        4, 'Minimum godzin: Głębokie'),
  ('min_hours_airbnb',      2, 'Minimum godzin: Airbnb'),
  ('min_hours_move_in_out', 4, 'Minimum godzin: Przeprowadzka')
on conflict (key) do nothing;

-- Baza odrzuca zamówienie krótsze niż minimum (błąd too_short); reszta reguł bez zmian
create or replace function public.guard_booking_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Europe/Warsaw')::date;
  v_start timestamptz := (new.scheduled_date + new.scheduled_time) at time zone 'Europe/Warsaw';
  v_total numeric;
  v_addr  jsonb;
begin
  if auth.uid() is null or coalesce(get_my_role()::text, 'client') in ('manager','owner') then
    return new;
  end if;
  if new.client_id is distinct from auth.uid() then raise exception 'forbidden'; end if;

  if new.duration_hours is null or new.duration_hours < 1 or new.duration_hours > 12
     or new.duration_hours * 2 <> floor(new.duration_hours * 2) then
    raise exception 'invalid_hours';
  end if;
  if new.duration_hours < app_setting('min_hours_' || new.service_type::text, 1) then raise exception 'too_short'; end if;
  if v_start < now() or new.scheduled_date > v_today + 365 then raise exception 'past_date'; end if;
  if new.scheduled_date = v_today
     and v_start < now() + make_interval(mins => (app_setting('same_day_min_hours', 2) * 60)::int - 5) then
    raise exception 'too_late';
  end if;

  v_total := round(new.duration_hours * app_setting('hourly_rate', 75)
    + case when coalesce(new.supplies_by_cleaner, false) then app_setting('supplies_fee', 20) else 0 end
    + case when new.scheduled_date = v_today then app_setting('same_day_fee', 30) else 0 end, 2);
  if abs(coalesce(new.total_price, 0) - v_total) > 0.01 then raise exception 'price_changed'; end if;

  select to_jsonb(a) into v_addr from client_addresses a where a.id = new.address_id and a.client_id = auth.uid();
  if v_addr is null then raise exception 'address_required'; end if;

  -- Kod do domofonu celowo NIE trafia do zlecenia (widzą je też osoby, które dostały tylko ofertę).
  -- Przydzielona sprzątaczka czyta go przez my_job_details().
  new := jsonb_populate_record(new, jsonb_build_object(
    'status', 'pending_payment', 'total_price', v_total,
    'cleaner_price', round(v_total * app_setting('cleaner_share', 0.80), 2),
    'cleaner_id', null, 'paid_at', null, 'cancel_fee', 0, 'refund_amount', 0, 'refund_status', null,
    'payout_status', 'pending', 'payout_paid_at', null, 'created_at', now(),
    'notes', nullif(left(translate(coalesce(new.notes, ''), '[]', '()'), 1000), ''),
    'address_snapshot', jsonb_build_object(
      'street', v_addr->>'street', 'city', v_addr->>'city', 'postal_code', v_addr->>'postal_code',
      'floor', v_addr->>'floor',
      'district', coalesce(nullif(v_addr->>'district', ''), new.address_snapshot->>'district'))
  ));
  return new;
end $$;

-- ---------- Kontrola ----------
select label as co, value::text as stan from public.app_settings where key like 'min_hours_%'
union all select 'Baza pilnuje minimum',
       case when pg_get_functiondef('public.guard_booking_insert'::regproc) ilike '%too_short%' then 'OK' else 'BRAK' end;
