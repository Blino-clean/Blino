-- ============================================================
-- BLINO — narzędzia panelu admina (uruchom raz w Supabase SQL Editor)
-- Zawiera: dziennik zdarzeń, ustawienia, reklamacje, zwroty, weryfikację sprzątaczek.
-- ============================================================

-- ---------- 1) Dziennik zdarzeń ----------
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_name text,
  action text not null,
  target text,
  details jsonb not null default '{}'::jsonb
);
alter table public.admin_audit_log enable row level security;
drop policy if exists audit_select on public.admin_audit_log;
create policy audit_select on public.admin_audit_log for select
  using (get_my_role()::text in ('manager','owner'));

create or replace function public.admin_log(p_action text, p_target text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  insert into admin_audit_log(actor_id, actor_name, action, target, details)
  select auth.uid(), coalesce(p.full_name, p.email), p_action, p_target, coalesce(p_details,'{}'::jsonb)
  from (select 1) x left join profiles p on p.id = auth.uid();
end $$;
revoke all on function public.admin_log(text, text, jsonb) from public, anon, authenticated;

-- ---------- 2) Ustawienia ----------
create table if not exists public.app_settings (
  key text primary key,
  value numeric not null,
  label text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.app_settings enable row level security;
drop policy if exists settings_select on public.app_settings;
create policy settings_select on public.app_settings for select using (true);

insert into public.app_settings(key, value, label) values
  ('hourly_rate',       75,   'Stawka za godzinę (zł)'),
  ('same_day_fee',      30,   'Dopłata za zlecenie na dziś (zł)'),
  ('same_day_min_hours',2,    'Minimalne wyprzedzenie dla zlecenia na dziś (godz.)'),
  ('cleaner_share',     0.82, 'Udział sprzątaczki (0.82 = 82%)'),
  ('cancel_free_hours', 12,   'Bezpłatne anulowanie do (godz. przed wizytą)'),
  ('cancel_half_hours', 3,    'Opłata częściowa do (godz. przed wizytą); poniżej = 100%'),
  ('cancel_half_pct',   0.5,  'Opłata częściowa (0.5 = 50% ceny)')
on conflict (key) do nothing;

create or replace function public.admin_update_setting(p_key text, p_value numeric)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare old_v numeric;
begin
  if coalesce(get_my_role()::text,'') <> 'owner' then
    return jsonb_build_object('ok', false, 'reason', 'Tylko właściciel może zmieniać ustawienia.');
  end if;
  select value into old_v from app_settings where key = p_key;
  if not found then return jsonb_build_object('ok', false, 'reason', 'Nieznane ustawienie.'); end if;
  if (p_key in ('cleaner_share','cancel_half_pct') or p_key like 'pkg_disc_%') and (p_value < 0 or p_value > 1) then
    return jsonb_build_object('ok', false, 'reason', 'Wartość musi być między 0 a 1.');
  end if;
  if p_key = 'hourly_rate' and (p_value < 20 or p_value > 500) then
    return jsonb_build_object('ok', false, 'reason', 'Stawka musi być między 20 a 500 zł.');
  end if;
  if p_value < 0 then return jsonb_build_object('ok', false, 'reason', 'Wartość nie może być ujemna.'); end if;
  update app_settings set value = p_value, updated_at = now(), updated_by = auth.uid() where key = p_key;
  perform public.admin_log('setting_changed', p_key, jsonb_build_object('old', old_v, 'new', p_value));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_update_setting(text, numeric) from public, anon;
grant execute on function public.admin_update_setting(text, numeric) to authenticated;

-- Walidacja ceny przy tworzeniu zamówienia czyta stawkę z ustawień
create or replace function guard_booking_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_j     jsonb := to_jsonb(new);
  v_hours numeric := nullif(v_j->>'duration_hours','')::numeric;
  v_rate  numeric := coalesce((select value from app_settings where key = 'hourly_rate'), 75);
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

-- Anulowanie czyta progi i udział sprzątaczki z ustawień
CREATE OR REPLACE FUNCTION public.cancel_booking(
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
  s_free     NUMERIC := COALESCE((SELECT value FROM app_settings WHERE key='cancel_free_hours'), 12);
  s_half     NUMERIC := COALESCE((SELECT value FROM app_settings WHERE key='cancel_half_hours'), 3);
  s_pct      NUMERIC := COALESCE((SELECT value FROM app_settings WHERE key='cancel_half_pct'), 0.5);
  s_share    NUMERIC := COALESCE((SELECT value FROM app_settings WHERE key='cleaner_share'), 0.82);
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
    v_pct := CASE WHEN v_hours >= s_free THEN 0 WHEN v_hours >= s_half THEN s_pct ELSE 1 END;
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
        cleaner_price = ROUND(v_fee * s_share, 2),
        notes         = COALESCE(notes,'') || ' [anulowano ' || to_char(now(),'YYYY-MM-DD HH24:MI')
                        || ' ' || round(v_hours,1)::text || 'h przed, oplata ' || v_fee::text || ']'
    WHERE id = p_booking_id;
  END IF;

  RETURN QUERY SELECT true, NULL::TEXT, v_fee, v_refund, v_pkg_back, v_hours, (v_paid AND v_pkg_id IS NOT NULL);
END;
$$;


REVOKE ALL ON FUNCTION public.cancel_booking(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_booking(UUID, BOOLEAN) TO authenticated;

-- ---------- 3) Zwroty ----------
create or replace function public.admin_mark_refunded(p_booking_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare amt numeric;
begin
  if coalesce(get_my_role()::text,'') not in ('manager','owner') then
    return jsonb_build_object('ok', false, 'reason', 'Brak uprawnień.');
  end if;
  update bookings set refund_status = 'done'
  where id = p_booking_id and refund_status = 'pending'
  returning refund_amount into amt;
  if not found then return jsonb_build_object('ok', false, 'reason', 'Brak oczekującego zwrotu.'); end if;
  perform public.admin_log('refund_done', p_booking_id::text, jsonb_build_object('amount', amt));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_mark_refunded(uuid) from public, anon;
grant execute on function public.admin_mark_refunded(uuid) to authenticated;

-- ---------- 4) Weryfikacja sprzątaczek ----------
create or replace function public.admin_review_cleaner(p_user_id uuid, p_approve boolean)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
begin
  if coalesce(get_my_role()::text,'') not in ('manager','owner') then
    return jsonb_build_object('ok', false, 'reason', 'Brak uprawnień.');
  end if;
  if not exists (select 1 from profiles where id = p_user_id and role::text = 'cleaner') then
    return jsonb_build_object('ok', false, 'reason', 'To nie jest konto sprzątaczki.');
  end if;
  insert into cleaner_profiles(user_id, is_verified, is_active)
  values (p_user_id, p_approve, p_approve)
  on conflict (user_id) do update set is_verified = p_approve, is_active = p_approve;
  begin
    update profiles set is_active = p_approve where id = p_user_id;
  exception when undefined_column then null;
  end;
  perform public.admin_log(case when p_approve then 'cleaner_approved' else 'cleaner_rejected' end, p_user_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_review_cleaner(uuid, boolean) from public, anon;
grant execute on function public.admin_review_cleaner(uuid, boolean) to authenticated;

-- ---------- 5) Reklamacje ----------
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  author_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  booking_id uuid references bookings(id) on delete cascade,
  category text not null default 'other',
  message text not null check (char_length(message) between 5 and 2000),
  status text not null default 'new' check (status in ('new','in_progress','closed')),
  admin_note text
);
alter table public.complaints enable row level security;
drop policy if exists complaints_insert on public.complaints;
create policy complaints_insert on public.complaints for insert
  with check (author_id = auth.uid() and status = 'new' and admin_note is null);
drop policy if exists complaints_select on public.complaints;
create policy complaints_select on public.complaints for select
  using (author_id = auth.uid() or get_my_role()::text in ('manager','owner'));
create index if not exists complaints_status_idx on public.complaints(status, created_at desc);

create or replace function public.admin_set_complaint(p_id uuid, p_status text, p_note text)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
begin
  if coalesce(get_my_role()::text,'') not in ('manager','owner') then
    return jsonb_build_object('ok', false, 'reason', 'Brak uprawnień.');
  end if;
  if p_status not in ('new','in_progress','closed') then
    return jsonb_build_object('ok', false, 'reason', 'Nieprawidłowy status.');
  end if;
  update complaints set status = p_status, admin_note = nullif(p_note,'') where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'Nie znaleziono zgłoszenia.'); end if;
  perform public.admin_log('complaint_' || p_status, p_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_set_complaint(uuid, text, text) from public, anon;
grant execute on function public.admin_set_complaint(uuid, text, text) to authenticated;

-- ---------- 6) Usuwanie kont i zmiana ról — teraz z wpisem w dzienniku ----------
create or replace function public.admin_delete_user(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare caller_role text; target_role text; target_email text;
begin
  select role::text into caller_role from profiles where id = auth.uid();
  if caller_role is distinct from 'owner' then
    return jsonb_build_object('ok', false, 'reason', 'Tylko właściciel może usuwać konta.');
  end if;
  if p_user_id = auth.uid() then
    return jsonb_build_object('ok', false, 'reason', 'Nie możesz usunąć własnego konta.');
  end if;
  select role::text, email into target_role, target_email from profiles where id = p_user_id;
  if target_role = 'owner' then
    return jsonb_build_object('ok', false, 'reason', 'Nie można usunąć konta właściciela.');
  end if;
  perform public.admin_purge('auth.users'::regclass, array[p_user_id]);
  delete from auth.users where id = p_user_id;
  perform public.admin_log('user_deleted', p_user_id::text, jsonb_build_object('email', target_email, 'role', target_role));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_set_role(p_user_id uuid, p_role text)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare caller_role text; target_role text;
begin
  select role::text into caller_role from profiles where id = auth.uid();
  if caller_role is distinct from 'owner' then
    return jsonb_build_object('ok', false, 'reason', 'Tylko właściciel może zmieniać role.');
  end if;
  if p_role not in ('client','cleaner','manager') then
    return jsonb_build_object('ok', false, 'reason', 'Nieprawidłowa rola.');
  end if;
  select role::text into target_role from profiles where id = p_user_id;
  if p_user_id = auth.uid() or target_role = 'owner' then
    return jsonb_build_object('ok', false, 'reason', 'Nie można zmienić roli właściciela.');
  end if;
  execute format('update profiles set role = %L where id = %L', p_role, p_user_id);
  perform public.admin_log('role_changed', p_user_id::text, jsonb_build_object('from', target_role, 'to', p_role));
  return jsonb_build_object('ok', true);
end $$;
