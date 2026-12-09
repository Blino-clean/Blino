-- ============================================================
-- BLINO — Hardening bezpieczenstwa (uruchom w Supabase SQL Editor)
-- ============================================================
-- Najpierw uruchom blino_audit_queries.sql i sprawdz biezace polityki.
-- Ta migracja nie zmienia polityk RLS, tylko dodaje triggery, ktore
-- zamykaja eskalacje uprawnien. Jest idempotentna.
--
-- 1) Rejestracja: nowy profil moze miec role tylko 'client' lub 'cleaner'.
--    Wczesniej handle_new_user brala role z danych podanych przy
--    rejestracji, wiec kazdy mogl sie zarejestrowac jako owner/manager.
-- 2) Uzytkownik nie moze sam sobie zmienic role, is_active, ocen.
-- 3) Sprzataczka nie moze sama sie zweryfikowac ani zmienic ocen/stawki.
-- 4) Klient nie moze zlozyc zamowienia ponizej ceny minimalnej
--    ani od razu ze statusem 'paid'.
--
-- Konta manager/owner nadajesz z SQL Editor (tam auth.uid() jest NULL):
--   update profiles set role = 'manager' where email = '...';
-- ============================================================

-- 1) Nowy profil: tylko client / cleaner ------------------------------------
create or replace function sanitize_new_profile_role()
returns trigger language plpgsql as $$
begin
  if new.role::text not in ('client','cleaner') then
    new.role := 'client';
  end if;
  return new;
end; $$;

drop trigger if exists trg_sanitize_new_profile_role on profiles;
create trigger trg_sanitize_new_profile_role
  before insert on profiles
  for each row execute function sanitize_new_profile_role();

-- 2) Ochrona pol w profiles ----------------------------------------------------
-- Zwykly zalogowany uzytkownik (nie manager/owner) nie zmieni chronionych pol.
-- SQL Editor / service role (auth.uid() IS NULL) oraz triggery zagniezdzone
-- (np. przeliczanie ocen po opinii, pg_trigger_depth() > 1) sa pomijane.
create or replace function protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := to_jsonb(old);
begin
  if auth.uid() is null or pg_trigger_depth() > 1 then
    return new;
  end if;
  if coalesce(get_my_role()::text, 'client') in ('manager','owner') then
    return new;
  end if;

  new := jsonb_populate_record(new, jsonb_build_object(
    'role',             v_old->'role',
    'is_active',        v_old->'is_active',
    'rating',           v_old->'rating',
    'avg_rating',       v_old->'avg_rating',
    'last_assigned_at', v_old->'last_assigned_at'
  ));
  return new;
end; $$;

drop trigger if exists trg_protect_profile_fields on profiles;
create trigger trg_protect_profile_fields
  before update on profiles
  for each row execute function protect_profile_fields();

-- 3) Ochrona pol w cleaner_profiles -------------------------------------------
create or replace function protect_cleaner_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := to_jsonb(old);
begin
  if auth.uid() is null or pg_trigger_depth() > 1 then
    return new;
  end if;
  if coalesce(get_my_role()::text, 'client') in ('manager','owner') then
    return new;
  end if;

  new := jsonb_populate_record(new, jsonb_build_object(
    'is_verified', v_old->'is_verified',
    'rating',      v_old->'rating',
    'total_jobs',  v_old->'total_jobs',
    'hourly_rate', v_old->'hourly_rate'
  ));
  return new;
end; $$;

drop trigger if exists trg_protect_cleaner_profile_fields on cleaner_profiles;
create trigger trg_protect_cleaner_profile_fields
  before update on cleaner_profiles
  for each row execute function protect_cleaner_profile_fields();

-- 3b) Przeliczanie ssredniej oceny dziala z uprawnieniami wlasciciela funkcji
--     (inaczej RLS blokowal aktualizacje profilu sprzataczki przez klienta).
do $$
begin
  if exists (select 1 from pg_proc where proname = 'update_cleaner_avg_rating') then
    alter function update_cleaner_avg_rating() security definer set search_path = public;
  end if;
  if exists (select 1 from pg_proc where proname = 'update_cleaner_rating') then
    alter function update_cleaner_rating() security definer set search_path = public;
  end if;
end $$;

-- 4) Zamowienia: status startowy i cena minimalna -----------------------------
create or replace function guard_booking_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_j     jsonb := to_jsonb(new);
  v_hours numeric := nullif(v_j->>'duration_hours','')::numeric;
  v_rate  constant numeric := 75;   -- stawka bazowa zl/h (zmien razem z RATE w kodzie)
begin
  if auth.uid() is null then
    return new;
  end if;
  if coalesce(get_my_role()::text, 'client') in ('manager','owner') then
    return new;
  end if;

  if new.client_id is distinct from auth.uid() then
    raise exception 'forbidden';
  end if;

  new.status := 'pending_payment';
  new := jsonb_populate_record(new, jsonb_build_object('paid_at', null));

  if v_hours is not null and new.total_price < round(v_hours * v_rate, 2) then
    raise exception 'invalid_price: minimum % zl dla % h', round(v_hours * v_rate, 2), v_hours;
  end if;
  return new;
end; $$;

drop trigger if exists trg_guard_booking_insert on bookings;
create trigger trg_guard_booking_insert
  before insert on bookings
  for each row execute function guard_booking_insert();
