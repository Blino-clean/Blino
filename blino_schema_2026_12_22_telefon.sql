-- ============================================================
-- BLINO — telefon klienta i sprzątaczki (22.12.2026)
-- Telefon wpisany przy rejestracji nie trafiał do profilu. Można uruchomić wielokrotnie.
-- ============================================================

-- 1. Nowe konto: zapisujemy też telefon
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, full_name, role, phone)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name',
    coalesce((new.raw_user_meta_data->>'role')::user_role, 'client'),
    nullif(left(trim(coalesce(new.raw_user_meta_data->>'phone', '')), 30), ''));

  if (new.raw_user_meta_data->>'role') = 'cleaner' then
    insert into public.cleaner_profiles(user_id) values (new.id);
  end if;
  return new;
end $$;

-- 2. Uzupełnienie kont, które podały telefon przy rejestracji
update public.profiles p set phone = left(trim(u.raw_user_meta_data->>'phone'), 30)
  from auth.users u
 where u.id = p.id and coalesce(p.phone, '') = '' and trim(coalesce(u.raw_user_meta_data->>'phone', '')) <> '';

-- 3. Admin widzi kod do domofonu w zleceniu (tylko odczyt)
drop policy if exists "Managers read addresses" on public.client_addresses;
create policy "Managers read addresses" on public.client_addresses for select
  using (get_my_role()::text in ('manager','owner'));

-- ---------- Kontrola ----------
select 'Rejestracja zapisuje telefon' as co,
       case when pg_get_functiondef('public.handle_new_user'::regproc) ilike '%phone%' then 'OK' else 'BRAK' end as stan
union all select 'Admin widzi kod do domofonu',
       case when exists (select 1 from pg_policies where tablename = 'client_addresses' and policyname = 'Managers read addresses') then 'OK' else 'BRAK' end;
