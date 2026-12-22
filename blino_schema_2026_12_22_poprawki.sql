-- ============================================================
-- BLINO — duże poprawki z 22.12.2026 (po przeglądzie kodu)
-- Uruchom W CAŁOŚCI w Supabase → SQL Editor, PRZED wdrożeniem funkcji i strony.
-- Można uruchomić wielokrotnie. Na końcu pokazuje tabelkę kontrolną.
-- ============================================================

-- ---------- 1. Ustawienia ----------
insert into public.app_settings(key, value, label) values
  ('test_payments', 1, 'Tryb testowy płatności: 1 = zamówienia bez zapłaty, 0 = tylko prawdziwe płatności')
on conflict (key) do nothing;
update public.app_settings set label = 'Udział sprzątaczki (0.80 = 80%)' where key = 'cleaner_share';

create or replace function public.app_setting(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select value from app_settings where key = p_key), p_default)
$$;

-- ---------- 2. Zamówienie: cenę, adres i status ustala baza, nie przeglądarka ----------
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
drop trigger if exists trg_guard_booking_insert on public.bookings;
create trigger trg_guard_booking_insert before insert on public.bookings
  for each row execute function public.guard_booking_insert();

-- Bezpośredni zapis z przeglądarki: klient nie zmienia nic, sprzątaczka tylko status krok po kroku.
-- Funkcje serwera (security definer) i klucz serwisowy działają jako inny użytkownik bazy, więc przechodzą.
create or replace function public.guard_booking_update()
returns trigger language plpgsql set search_path = public as $$
declare v_from text := old.status::text; v_to text := new.status::text;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if coalesce(get_my_role()::text, 'client') in ('manager','owner') then return new; end if;
  if old.cleaner_id is not distinct from auth.uid() and (
       (v_from = 'assigned'    and v_to in ('confirmed','in_progress')) or
       (v_from = 'confirmed'   and v_to = 'in_progress') or
       (v_from = 'in_progress' and v_to = 'completed')) then
    return jsonb_populate_record(old, jsonb_build_object('status', v_to, 'updated_at', now()));
  end if;
  raise exception 'forbidden_booking_update';
end $$;
drop trigger if exists trg_guard_booking_update on public.bookings;
create trigger trg_guard_booking_update before update on public.bookings
  for each row execute function public.guard_booking_update();

-- ---------- 3. Tryb testowy: potwierdzenie "płatności" tylko, gdy włączony ----------
create or replace function public.confirm_test_payment(p_booking_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if app_setting('test_payments', 0) <> 1 then
    return jsonb_build_object('ok', false, 'reason', 'payment_required');
  end if;
  update bookings set status = 'paid', paid_at = now()
   where id = p_booking_id and client_id = auth.uid() and status = 'pending_payment';
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.confirm_test_payment(uuid) from public, anon;
grant execute on function public.confirm_test_payment(uuid) to authenticated;

create or replace function public.buy_package(p_cleanings int, p_hours numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_each numeric; v_total numeric; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Brak sesji'; end if;
  if app_setting('test_payments', 0) <> 1 then
    raise exception 'Zakup pakietów będzie dostępny po uruchomieniu płatności online.';
  end if;
  if p_cleanings < 5 or p_cleanings > 30 then raise exception 'Liczba sprzątań: od 5 do 30'; end if;
  if p_hours < 1 or p_hours > 8 or p_hours <> floor(p_hours) then raise exception 'Długość sprzątania: od 1 do 8 godzin'; end if;
  v_each := round(p_hours * app_setting('hourly_rate', 75) * (1 - package_discount(p_cleanings)), 2);
  v_total := v_each * p_cleanings;
  insert into client_packages(client_id, package_def_id, total_cleanings, used_cleanings, price_each, total_paid, status, hours_per_cleaning, notes)
  values (auth.uid(), 'pkg_custom', p_cleanings, 0, v_each, v_total, 'active', p_hours, '[TEST MODE] zakup bez płatności')
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'price_each', v_each, 'total', v_total);
end $$;
revoke all on function public.buy_package(int, numeric) from public, anon;
grant execute on function public.buy_package(int, numeric) to authenticated;

-- ---------- 4. Pakiety ----------
-- Użycie pakietu. Nowość: dopłata zapisana w znaczniku [doplata:X], a przy darmowym sprzątaniu
-- (rekompensata, cena 0) sprzątaczka dostaje normalną stawkę — koszt ponosi firma.
drop function if exists public.use_package_cleaning(uuid, uuid);
create function public.use_package_cleaning(p_client_id uuid, p_booking_id uuid)
returns table (ok boolean, package_id uuid, remaining int, price_each numeric, surcharge numeric)
language plpgsql security definer set search_path = public as $$
declare v_pkg client_packages%rowtype; v_b bookings%rowtype; v_fee numeric := 0; v_base numeric;
begin
  if auth.uid() is null or auth.uid() <> p_client_id then raise exception 'Brak uprawnień'; end if;
  select * into v_b from bookings where id = p_booking_id and client_id = p_client_id for update;
  if not found then raise exception 'Nie znaleziono zamówienia'; end if;
  if v_b.status <> 'pending_payment' or coalesce(v_b.notes, '') like '%[pakiet:%' then
    raise exception 'To zamówienie nie czeka na płatność';
  end if;

  if v_b.scheduled_date = (v_b.created_at at time zone 'Europe/Warsaw')::date then v_fee := app_setting('same_day_fee', 30); end if;
  if v_b.supplies_by_cleaner then v_fee := v_fee + app_setting('supplies_fee', 20); end if;

  select * into v_pkg from client_packages cp
   where cp.client_id = p_client_id and cp.status = 'active' and cp.used_cleanings < cp.total_cleanings
     and cp.hours_per_cleaning = v_b.duration_hours and (cp.expires_at is null or cp.expires_at > now())
   order by cp.purchased_at limit 1 for update;
  if not found then
    return query select false, null::uuid, 0, 0::numeric, 0::numeric; return;
  end if;

  update client_packages cp set used_cleanings = cp.used_cleanings + 1,
         status = case when cp.used_cleanings + 1 >= cp.total_cleanings then 'exhausted' else 'active' end
   where cp.id = v_pkg.id;

  v_base := case when v_pkg.price_each > 0 then v_pkg.price_each
                 else v_b.duration_hours * app_setting('hourly_rate', 75) end;
  update bookings b set
    status        = case when v_fee > 0 then b.status else 'paid' end,
    paid_at       = case when v_fee > 0 then null else now() end,
    total_price   = case when v_fee > 0 then v_fee else v_pkg.price_each end,
    cleaner_price = round((v_base + v_fee) * app_setting('cleaner_share', 0.80), 2),
    notes         = concat_ws(' ', nullif(b.notes, ''), '[pakiet:' || v_pkg.id || ']',
                              case when v_fee > 0 then '[doplata:' || v_fee || ']' end)
  where b.id = p_booking_id;

  return query select true, v_pkg.id, v_pkg.total_cleanings - v_pkg.used_cleanings - 1, v_pkg.price_each, v_fee;
end $$;
revoke all on function public.use_package_cleaning(uuid, uuid) from public, anon;
grant execute on function public.use_package_cleaning(uuid, uuid) to authenticated;

-- Przyznanie pakietu przez admina: cena liczona z aktualnych ustawień, dowolna długość.
create or replace function public.admin_grant_package(p_client_id uuid, p_cleanings int, p_hours numeric, p_free boolean, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_each numeric; v_id uuid;
begin
  if coalesce(get_my_role()::text, '') not in ('manager','owner') then
    return jsonb_build_object('ok', false, 'reason', 'Brak uprawnień.');
  end if;
  if p_cleanings < 1 or p_cleanings > 30 or p_hours < 1 or p_hours > 8 then
    return jsonb_build_object('ok', false, 'reason', 'Liczba sprzątań 1–30, długość 1–8 godzin.');
  end if;
  v_each := case when p_free then 0 else round(p_hours * app_setting('hourly_rate', 75) * (1 - package_discount(p_cleanings)), 2) end;
  insert into client_packages(client_id, package_def_id, total_cleanings, used_cleanings, price_each, total_paid, status, hours_per_cleaning, notes)
  values (p_client_id, 'pkg_custom', p_cleanings, 0, v_each, v_each * p_cleanings, 'active', p_hours,
          coalesce(nullif(p_note, ''), case when p_free then 'Darmowe sprzątanie — rekompensata' else '[przyznany przez admina]' end))
  returning id into v_id;
  perform public.admin_log('package_granted', p_client_id::text,
    jsonb_build_object('package', p_cleanings || ' × ' || p_hours || ' h', 'price_each', v_each));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.admin_grant_package(uuid, int, numeric, boolean, text) from public, anon;
grant execute on function public.admin_grant_package(uuid, int, numeric, boolean, text) to authenticated;

-- ---------- 5. Anulowanie ----------
create or replace function public.return_package_cleaning(p_notes text)
returns void language sql security definer set search_path = public as $$
  update client_packages set used_cleanings = greatest(used_cleanings - 1, 0), status = 'active'
   where id = substring(coalesce(p_notes, '') from '\[pakiet:([0-9a-fA-F-]{36})\]')::uuid
     and status in ('active','exhausted')
$$;
revoke all on function public.return_package_cleaning(text) from public, anon, authenticated;

-- Klient. Zmiany: nieopłacona dopłata nie zabiera już sprzątania z pakietu, a przy bezpłatnym
-- odwołaniu wraca też zapłacona dopłata.
drop function if exists public.cancel_booking(uuid, boolean);
create function public.cancel_booking(p_booking_id uuid, p_dry_run boolean default false)
returns table (ok boolean, reason text, fee numeric, refund numeric, package_back boolean, hours_until numeric, package_booking boolean)
language plpgsql security definer set search_path = public as $$
declare
  b bookings%rowtype; v_hours numeric; v_paid boolean; v_pct numeric := 0;
  v_fee numeric := 0; v_refund numeric := 0; v_pkg uuid; v_extra numeric; v_back boolean := false; v_cleaner numeric := 0;
begin
  select * into b from bookings where id = p_booking_id for update;
  if not found then return query select false, 'not_found', 0::numeric, 0::numeric, false, 0::numeric, false; return; end if;
  if b.client_id is distinct from auth.uid() then
    return query select false, 'forbidden', 0::numeric, 0::numeric, false, 0::numeric, false; return; end if;
  if b.status::text not in ('pending_payment','paid','assigned','confirmed') then
    return query select false, 'not_cancellable', 0::numeric, 0::numeric, false, 0::numeric, false; return; end if;

  v_hours := extract(epoch from ((b.scheduled_date + b.scheduled_time) at time zone 'Europe/Warsaw' - now())) / 3600.0;
  v_paid  := b.status <> 'pending_payment';
  if v_hours <= 0 and v_paid then
    return query select false, 'already_started', 0::numeric, 0::numeric, false, v_hours, false; return; end if;

  v_pkg   := substring(coalesce(b.notes, '') from '\[pakiet:([0-9a-fA-F-]{36})\]')::uuid;
  v_extra := coalesce(substring(coalesce(b.notes, '') from '\[doplata:([0-9.]+)\]')::numeric, 0);
  if v_paid then
    v_pct := case when v_hours >= app_setting('cancel_free_hours', 12) then 0
                  when v_hours >= app_setting('cancel_half_hours', 3) then app_setting('cancel_half_pct', 0.5) else 1 end;
  end if;

  if v_pkg is not null then
    if v_pct = 0 then
      v_back := true;
      v_refund := case when v_paid then v_extra else 0 end;
    else  -- późno: sprzątanie przepada, sprzątaczka zachowuje swój udział
      v_fee := coalesce((select price_each from client_packages where id = v_pkg), 0) + v_extra;
      v_cleaner := b.cleaner_price;
    end if;
  elsif v_paid then
    v_fee := round(b.total_price * v_pct, 2);
    v_refund := b.total_price - v_fee;
    v_cleaner := round(v_fee * app_setting('cleaner_share', 0.80), 2);
  end if;

  if not p_dry_run then
    if v_back then perform public.return_package_cleaning(b.notes); end if;
    update bookings set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(),
      cancel_fee = v_fee, refund_amount = v_refund, refund_status = case when v_refund > 0 then 'pending' end,
      cleaner_price = v_cleaner,
      notes = concat_ws(' ', nullif(notes, ''), '[anulowano ' || to_char(now() at time zone 'Europe/Warsaw', 'YYYY-MM-DD HH24:MI')
              || ', ' || round(v_hours, 1) || ' h przed, oplata ' || v_fee || ']')
    where id = p_booking_id;
  end if;
  return query select true, null::text, v_fee, v_refund, v_back, v_hours, (v_pkg is not null);
end $$;
revoke all on function public.cancel_booking(uuid, boolean) from public, anon;
grant execute on function public.cancel_booking(uuid, boolean) to authenticated;

-- Admin: firma odwołuje (pełny zwrot, sprzątaczka 0 zł) albo klient nieobecny (100% opłaty).
create or replace function public.admin_cancel_booking(p_booking_id uuid, p_no_show boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype; v_paid boolean; v_pkg uuid; v_extra numeric; v_fee numeric := 0; v_refund numeric := 0; v_cleaner numeric := 0;
begin
  if coalesce(get_my_role()::text, '') not in ('manager','owner') then
    return jsonb_build_object('ok', false, 'reason', 'Brak uprawnień.');
  end if;
  select * into b from bookings where id = p_booking_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'Nie znaleziono zlecenia.'); end if;
  if b.status::text in ('completed','cancelled','refunded') then
    return jsonb_build_object('ok', false, 'reason', 'To zlecenie jest już zamknięte.'); end if;
  v_paid  := b.status <> 'pending_payment';
  v_pkg   := substring(coalesce(b.notes, '') from '\[pakiet:([0-9a-fA-F-]{36})\]')::uuid;
  v_extra := coalesce(substring(coalesce(b.notes, '') from '\[doplata:([0-9.]+)\]')::numeric, 0);

  if p_no_show then
    if not v_paid then return jsonb_build_object('ok', false, 'reason', 'Zlecenie nie jest opłacone.'); end if;
    v_fee := case when v_pkg is null then b.total_price
                  else coalesce((select price_each from client_packages where id = v_pkg), 0) + v_extra end;
    v_cleaner := b.cleaner_price;
  else
    if v_paid then v_refund := case when v_pkg is null then b.total_price else v_extra end; end if;
    if v_pkg is not null then perform public.return_package_cleaning(b.notes); end if;
  end if;

  update bookings set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(),
    cancel_fee = v_fee, refund_amount = v_refund, refund_status = case when v_refund > 0 then 'pending' end,
    cleaner_price = v_cleaner,
    notes = concat_ws(' ', nullif(notes, ''), case when p_no_show then '[klient nieobecny]' else '[anulowane przez firme]' end)
  where id = p_booking_id;
  perform public.admin_log(case when p_no_show then 'booking_no_show' else 'booking_cancelled' end, p_booking_id::text,
    jsonb_build_object('refund', v_refund, 'fee', v_fee));
  return jsonb_build_object('ok', true, 'refund', v_refund, 'fee', v_fee, 'package_back', (v_pkg is not null and not p_no_show));
end $$;
revoke all on function public.admin_cancel_booking(uuid, boolean) from public, anon;
grant execute on function public.admin_cancel_booking(uuid, boolean) to authenticated;

-- Nieopłacone zamówienia wygasają po 24 h albo gdy minie termin wizyty.
create or replace function public.expire_unpaid_bookings()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id, notes from bookings
            where status = 'pending_payment'
              and (created_at < now() - interval '24 hours'
                   or (scheduled_date + scheduled_time) at time zone 'Europe/Warsaw' < now())
            for update skip locked loop
    if r.notes like '%[pakiet:%' then perform public.return_package_cleaning(r.notes); end if;
    update bookings set status = 'cancelled', cancelled_at = now(), cleaner_price = 0,
           notes = concat_ws(' ', nullif(notes, ''), '[wygaslo: brak platnosci]') where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.expire_unpaid_bookings() from public, anon, authenticated;

-- ---------- 6. Oferty: gdy zlecenie nie czeka już na sprzątaczkę, stare oferty znikają ----------
create or replace function public.close_offers_on_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status <> 'paid' then
    update booking_offers set status = 'expired' where booking_id = new.id and status = 'pending';
  end if;
  return new;
end $$;
-- Najwyżej jedna oczekująca oferta na zlecenie (chroni przed podwójnym wysłaniem)
update public.booking_offers set status = 'expired' where status = 'pending' and expires_at < now();
update public.booking_offers o set status = 'expired' where o.status = 'pending'
  and exists (select 1 from public.booking_offers x where x.booking_id = o.booking_id and x.status = 'pending'
              and (x.expires_at, x.id) > (o.expires_at, o.id));
create unique index if not exists uq_booking_offers_pending on public.booking_offers(booking_id) where status = 'pending';
drop trigger if exists trg_close_offers on public.bookings;
create trigger trg_close_offers after update of status on public.bookings
  for each row execute function public.close_offers_on_status();

-- ---------- 7. Szczegóły dla przydzielonej sprzątaczki (telefon klienta, domofon) ----------
create or replace function public.my_job_details()
returns table (booking_id uuid, client_name text, client_phone text, access_notes text)
language sql stable security definer set search_path = public as $$
  select b.id, p.full_name, p.phone, a.access_notes
    from bookings b
    left join profiles p on p.id = b.client_id
    left join client_addresses a on a.id = b.address_id
   where b.cleaner_id = auth.uid() and b.status::text in ('assigned','confirmed','in_progress')
$$;
revoke all on function public.my_job_details() from public, anon;
grant execute on function public.my_job_details() to authenticated;

-- ---------- 8. Opinie ----------
alter table public.reviews add column if not exists score smallint;
alter table public.reviews add column if not exists reply text;
do $$
declare c record;
begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='reviews' and column_name='rating') then
    execute 'update public.reviews set score = rating where score is null';
    execute 'alter table public.reviews alter column rating drop not null';
  end if;
  -- cleaner_id ma wskazywać na profiles (tak używa go aplikacja)
  for c in select con.conname from pg_constraint con
            join pg_attribute a on a.attrelid = con.conrelid and a.attnum = con.conkey[1]
           where con.conrelid = 'public.reviews'::regclass and con.contype = 'f'
             and a.attname = 'cleaner_id' and con.confrelid <> 'public.profiles'::regclass loop
    execute format('alter table public.reviews drop constraint %I', c.conname);
    update public.reviews r set cleaner_id = cp.user_id from public.cleaner_profiles cp where cp.id = r.cleaner_id;
    alter table public.reviews add constraint reviews_cleaner_profile_fkey
      foreign key (cleaner_id) references public.profiles(id) on delete cascade;
  end loop;
end $$;

create or replace function public.guard_review()
returns trigger language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype;
begin
  if auth.uid() is null or coalesce(get_my_role()::text, 'client') in ('manager','owner') then return new; end if;
  if tg_op = 'INSERT' then
    select * into b from bookings where id = new.booking_id and client_id = auth.uid() and status = 'completed';
    if not found or b.cleaner_id is null then raise exception 'review_not_allowed'; end if;
    new.client_id := auth.uid(); new.cleaner_id := b.cleaner_id; new.reply := null;
  elsif old.cleaner_id = auth.uid() then      -- sprzątaczka może zmienić tylko odpowiedź
    new := jsonb_populate_record(old, jsonb_build_object('reply', new.reply));
  else                                         -- klient: tylko ocena i komentarz
    new := jsonb_populate_record(old, jsonb_build_object('score', new.score, 'comment', new.comment));
  end if;
  if new.score is null or new.score < 1 or new.score > 5 then raise exception 'invalid_score'; end if;
  return new;
end $$;
drop trigger if exists trg_guard_review on public.reviews;
create trigger trg_guard_review before insert or update on public.reviews
  for each row execute function public.guard_review();

create or replace function public.refresh_cleaner_rating()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid := coalesce(new.cleaner_id, old.cleaner_id); v_avg numeric;
begin
  select round(avg(score)::numeric, 2) into v_avg from reviews where cleaner_id = v_id;
  update profiles set rating = coalesce(v_avg, 5), avg_rating = coalesce(v_avg, 0) where id = v_id;
  return null;
end $$;
drop trigger if exists on_review_created on public.reviews;
drop trigger if exists trg_update_avg_rating on public.reviews;
drop trigger if exists trg_refresh_cleaner_rating on public.reviews;
create trigger trg_refresh_cleaner_rating after insert or update or delete on public.reviews
  for each row execute function public.refresh_cleaner_rating();

alter table public.reviews enable row level security;
grant select, insert, update on public.reviews to authenticated;
drop policy if exists "Clients manage own reviews" on public.reviews;
create policy "Clients manage own reviews" on public.reviews for all
  using (client_id = auth.uid()) with check (client_id = auth.uid());
drop policy if exists "Clients read all reviews" on public.reviews;
create policy "Clients read all reviews" on public.reviews for select using (get_my_role()::text = 'client');
drop policy if exists "Cleaners read own reviews" on public.reviews;
create policy "Cleaners read own reviews" on public.reviews for select using (cleaner_id = auth.uid());
drop policy if exists "Cleaners reply to own reviews" on public.reviews;
create policy "Cleaners reply to own reviews" on public.reviews for update
  using (cleaner_id = auth.uid()) with check (cleaner_id = auth.uid());
drop policy if exists "Admins see all reviews" on public.reviews;
create policy "Admins see all reviews" on public.reviews for all using (get_my_role()::text in ('manager','owner'));

-- ---------- 9. Profile: opis (bio) zmienia tylko admin ----------
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_old jsonb := to_jsonb(old);
begin
  if auth.uid() is null or pg_trigger_depth() > 1
     or coalesce(get_my_role()::text, 'client') in ('manager','owner') then return new; end if;
  return jsonb_populate_record(new, jsonb_build_object(
    'role', v_old->'role', 'is_active', v_old->'is_active', 'rating', v_old->'rating', 'bio', v_old->'bio',
    'avg_rating', v_old->'avg_rating', 'last_assigned_at', v_old->'last_assigned_at'));
end $$;
drop trigger if exists trg_protect_profile_fields on public.profiles;
create trigger trg_protect_profile_fields before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------- 10. Widoki ----------
-- Zespół dla klientów: tylko zatwierdzone i aktywne, bez telefonu i e-maila, z prawdziwymi liczbami.
create or replace view public.public_cleaners as
  select p.id, p.full_name, p.avatar_url, p.bio, p.city, p.rating, p.districts, p.created_at, p.cities,
         (select count(*) from public.reviews r where r.cleaner_id = p.id)::int as reviews_count,
         (select count(*) from public.bookings b where b.cleaner_id = p.id and b.status = 'completed')::int as jobs_done
    from public.profiles p
   where p.role = 'cleaner' and p.is_active = true
     and exists (select 1 from public.cleaner_profiles cp where cp.user_id = p.id and cp.is_verified);
revoke all on public.public_cleaners from anon;
grant select on public.public_cleaners to authenticated;
drop policy if exists "Clients read cleaner profiles" on public.profiles;

-- Te widoki omijały ochronę wierszy: każdy zalogowany mógł czytać cudze pakiety i zlecenia.
do $$
declare v text;
begin
  if to_regclass('public.v_client_package_summary') is not null then
    alter view public.v_client_package_summary set (security_invoker = true);
  end if;
  foreach v in array array['v_booking_assignments','v_cleaner_workload','v_same_day_bookings','financial_stats'] loop
    if to_regclass('public.' || v) is not null then
      execute format('revoke all on public.%I from anon, authenticated', v);
    end if;
  end loop;
end $$;
drop function if exists public.auto_assign_cleaner(uuid);

-- ---------- 11. Powiadomienia po zmianie statusu ----------
-- Sekret zadań cron (ten sam, który już działa) trafia do sejfu Supabase (Vault), żeby wyzwalacz mógł go użyć.
do $$
declare v text; v_id uuid;
begin
  select substring(command from 'x-cron-secret[''"]\s*[,:]\s*[''"]([^''"]+)[''"]') into v
    from cron.job where command like '%x-cron-secret%' order by jobid desc limit 1;
  if v is null then raise warning 'Nie znaleziono sekretu w zadaniach cron.'; return; end if;
  select id into v_id from vault.secrets where name = 'blino_cron_secret';
  if v_id is null then perform vault.create_secret(v, 'blino_cron_secret', 'Blino: wywołania funkcji z bazy');
  else perform vault.update_secret(v_id, v); end if;
exception when others then raise warning 'Sejf: %', sqlerrm;
end $$;

create or replace function public.notify_booking_status_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_secret text;
begin
  if new.status is not distinct from old.status
     or new.status::text not in ('assigned','in_progress','completed','cancelled')
     or old.status = 'pending_payment' then return new; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'blino_cron_secret';
  if v_secret is null then return new; end if;
  perform net.http_post(
    url := 'https://gcvgifmcgmpvlqqvkrij.supabase.co/functions/v1/booking-status-webhook',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := jsonb_build_object('type', 'UPDATE',
      'record', jsonb_build_object('id', new.id, 'status', new.status),
      'old_record', jsonb_build_object('status', old.status)),
    timeout_milliseconds := 15000);
  return new;
exception when others then
  raise warning '[powiadomienia] %', sqlerrm;   -- błąd powiadomienia nigdy nie blokuje zlecenia
  return new;
end $$;
drop trigger if exists trg_booking_status_sms on public.bookings;
create trigger trg_booking_status_sms after update of status on public.bookings
  for each row execute function public.notify_booking_status_change();

do $$ begin
  perform cron.schedule('blino-expire-unpaid', '17 * * * *', 'select public.expire_unpaid_bookings();');
exception when others then raise warning 'Cron: %', sqlerrm; end $$;

-- ---------- Kontrola ----------
select 'Sekret powiadomień w sejfie' as co,
       case when exists (select 1 from vault.secrets where name = 'blino_cron_secret') then 'OK' else 'BRAK' end as stan
union all select 'Zadanie: wygaszanie nieopłaconych', case when exists (select 1 from cron.job where jobname = 'blino-expire-unpaid') then 'OK' else 'BRAK' end
union all select 'Udział sprzątaczki', public.app_setting('cleaner_share', 0)::text
union all select 'Tryb testowy płatności', public.app_setting('test_payments', 0)::text
union all select 'Zatwierdzone sprzątaczki widoczne dla klientów', (select count(*)::text from public.public_cleaners)
union all select 'Inne wyzwalacze na zleceniach', coalesce((select string_agg(tgname, ', ' order by tgname) from pg_trigger where tgrelid = 'public.bookings'::regclass and not tgisinternal), '-');
