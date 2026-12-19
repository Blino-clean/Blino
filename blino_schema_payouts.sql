-- Wypłaty sprzątaczek: status per zlecenie + zbiorcze oznaczanie przez admina

alter table bookings add column if not exists payout_status text not null default 'pending';
alter table bookings add column if not exists payout_paid_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_payout_status_chk') then
    alter table bookings add constraint bookings_payout_status_chk check (payout_status in ('pending','paid'));
  end if;
end $$;
create index if not exists idx_bookings_payout on bookings(cleaner_id, payout_status);

-- Tylko menedżer/właściciel (lub serwer) może zmienić status wypłaty
create or replace function public.protect_payout_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.payout_status is distinct from old.payout_status
      or new.payout_paid_at is distinct from old.payout_paid_at)
     and auth.uid() is not null
     and get_my_role() not in ('manager','owner') then
    new.payout_status := old.payout_status;
    new.payout_paid_at := old.payout_paid_at;
  end if;
  return new;
end $$;
drop trigger if exists trg_protect_payout_fields on bookings;
create trigger trg_protect_payout_fields before update on bookings
  for each row execute function protect_payout_fields();

-- Oznacz wszystkie oczekujące zlecenia sprzątaczki jako wypłacone
create or replace function public.admin_mark_payout(p_cleaner_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_n int; v_sum numeric;
begin
  if get_my_role() not in ('manager','owner') then
    return jsonb_build_object('ok', false, 'reason', 'Brak uprawnień');
  end if;
  select count(*), coalesce(sum(cleaner_price), 0) into v_n, v_sum
    from bookings
   where cleaner_id = p_cleaner_id and payout_status = 'pending'
     and (status = 'completed' or (status = 'cancelled' and coalesce(cleaner_price, 0) > 0));
  if v_n = 0 then return jsonb_build_object('ok', false, 'reason', 'Brak zleceń do wypłaty'); end if;

  update bookings set payout_status = 'paid', payout_paid_at = now()
   where cleaner_id = p_cleaner_id and payout_status = 'pending'
     and (status = 'completed' or (status = 'cancelled' and coalesce(cleaner_price, 0) > 0));

  perform public.admin_log('payout_done', p_cleaner_id::text,
    jsonb_build_object('payout_amount', v_sum, 'payout_jobs', v_n));
  return jsonb_build_object('ok', true, 'jobs', v_n, 'amount', v_sum);
end $$;
revoke all on function public.admin_mark_payout(uuid) from public, anon;
grant execute on function public.admin_mark_payout(uuid) to authenticated;
