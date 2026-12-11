-- Pakiety "na miarę": klient wybiera liczbę sprzątań i długość jednego sprzątania.
alter table public.client_packages add column if not exists hours_per_cleaning numeric(4,1) not null default 3;

insert into public.package_definitions (id, name, cleanings, total_price, price_each, saving, is_active, sort_order)
values ('pkg_custom', 'Pakiet na miarę', 0, 0, 0, 0, false, 99)
on conflict (id) do nothing;

create or replace function public.package_discount(p_cleanings int)
returns numeric language sql stable as $$
  select case
    when p_cleanings >= 20 then coalesce((select value from app_settings where key = 'pkg_disc_20'), 0.11)
    when p_cleanings >= 10 then coalesce((select value from app_settings where key = 'pkg_disc_10'), 0.08)
    when p_cleanings >= 5  then coalesce((select value from app_settings where key = 'pkg_disc_5'),  0.05)
    else 0 end
$$;

-- Zakup (tryb testowy: bez płatności). Cena liczona po stronie bazy.
create or replace function public.buy_package(p_cleanings int, p_hours numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rate numeric; v_each numeric; v_total numeric; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Brak sesji'; end if;
  if p_cleanings < 5 or p_cleanings > 30 then raise exception 'Liczba sprzątań: od 5 do 30'; end if;
  if p_hours < 1 or p_hours > 8 or p_hours <> floor(p_hours) then raise exception 'Długość sprzątania: od 1 do 8 godzin'; end if;
  select value into v_rate from app_settings where key = 'hourly_rate';
  v_rate := coalesce(v_rate, 75);
  v_each := round(p_hours * v_rate * (1 - package_discount(p_cleanings)), 2);
  v_total := v_each * p_cleanings;
  insert into client_packages(client_id, package_def_id, total_cleanings, used_cleanings, price_each, total_paid, status, hours_per_cleaning, notes)
  values (auth.uid(), 'pkg_custom', p_cleanings, 0, v_each, v_total, 'active', p_hours, '[TEST MODE] zakup bez płatności')
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'price_each', v_each, 'total', v_total);
end $$;
grant execute on function public.buy_package(int, numeric) to authenticated;

-- Widok z długością sprzątania (nowa kolumna na końcu)
create or replace view public.v_client_package_summary as
select cp.client_id, cp.id as package_id, pd.name as package_name, cp.total_cleanings, cp.used_cleanings,
       cp.remaining, cp.price_each, cp.total_paid, cp.status, cp.purchased_at, cp.expires_at,
       cp.remaining * cp.price_each as remaining_value,
       cp.hours_per_cleaning
from client_packages cp
join package_definitions pd on pd.id = cp.package_def_id
where cp.status = 'active';
grant select on public.v_client_package_summary to authenticated;

-- Użycie pakietu: tylko pakiet o tej samej długości co zamówienie.
-- Zamówienie na dziś: schodzi 1 sprzątanie, a klient płaci osobno dopłatę (zlecenie zostaje "czeka na płatność").
drop function if exists public.use_package_cleaning(uuid, uuid);
create or replace function public.use_package_cleaning(p_client_id uuid, p_booking_id uuid)
returns table (ok boolean, package_id uuid, remaining int, price_each numeric, surcharge numeric)
language plpgsql security definer set search_path = public as $$
declare
  v_pkg client_packages%rowtype; v_b bookings%rowtype;
  v_fee numeric := 0; v_share numeric;
begin
  if auth.uid() is null or auth.uid() <> p_client_id then raise exception 'Brak uprawnień'; end if;
  select * into v_b from bookings where id = p_booking_id and client_id = p_client_id;
  if not found then raise exception 'Nie znaleziono zamówienia'; end if;
  if v_b.status <> 'pending_payment' then raise exception 'To zamówienie nie czeka na płatność'; end if;

  select value into v_share from app_settings where key = 'cleaner_share';
  v_share := coalesce(v_share, 0.82);
  if v_b.scheduled_date = (v_b.created_at at time zone 'Europe/Warsaw')::date then
    select value into v_fee from app_settings where key = 'same_day_fee';
    v_fee := coalesce(v_fee, 30);
  end if;
  -- Środki czystości od sprzątaczki (20 zł) nie wchodzą w cenę pakietu
  if v_b.supplies_by_cleaner then
    v_fee := v_fee + coalesce((select value from app_settings where key = 'supplies_fee'), 20);
  end if;

  select * into v_pkg from client_packages
  where client_id = p_client_id and status = 'active'
    and used_cleanings < total_cleanings
    and hours_per_cleaning = v_b.duration_hours
    and (expires_at is null or expires_at > now())
  order by purchased_at asc limit 1 for update;

  if not found then
    return query select false, null::uuid, 0, 0::numeric, 0::numeric;
    return;
  end if;

  update client_packages
  set used_cleanings = used_cleanings + 1,
      status = case when used_cleanings + 1 >= total_cleanings then 'exhausted' else 'active' end
  where id = v_pkg.id;

  if v_fee > 0 then
    update bookings
    set total_price = v_fee,
        cleaner_price = round((v_pkg.price_each + v_fee) * v_share, 2),
        notes = coalesce(notes, '') || ' [pakiet:' || v_pkg.id::text || ']'
    where id = p_booking_id;
  else
    update bookings
    set status = 'paid', paid_at = now(),
        total_price = v_pkg.price_each,
        cleaner_price = round(v_pkg.price_each * v_share, 2),
        notes = coalesce(notes, '') || ' [pakiet:' || v_pkg.id::text || ']'
    where id = p_booking_id;
  end if;

  return query select true, v_pkg.id, v_pkg.total_cleanings - v_pkg.used_cleanings - 1, v_pkg.price_each, v_fee;
end $$;
grant execute on function public.use_package_cleaning(uuid, uuid) to authenticated;

insert into public.app_settings(key, value, label) values ('supplies_fee', 20, 'Środki czystości od sprzątaczki (zł)') on conflict (key) do nothing;

insert into public.app_settings(key, value, label) values
  ('pkg_disc_5',  0.05, 'Rabat pakietu 5–9 sprzątań (0.05 = 5%)'),
  ('pkg_disc_10', 0.08, 'Rabat pakietu 10–19 sprzątań (0.08 = 8%)'),
  ('pkg_disc_20', 0.11, 'Rabat pakietu od 20 sprzątań (0.11 = 11%)')
on conflict (key) do nothing;
