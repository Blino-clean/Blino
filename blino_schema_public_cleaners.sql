-- Bezpieczny, publiczny widok sprzątaczek dla klientów: bez telefonu i e-maila.
-- Widok działa z uprawnieniami właściciela (omija RLS), dlatego wybieramy tylko bezpieczne kolumny.
create or replace view public.public_cleaners as
  select id, full_name, avatar_url, bio, city, rating, districts, created_at, cities
  from public.profiles
  where role = 'cleaner' and is_active = true;

revoke all on public.public_cleaners from anon;
grant select on public.public_cleaners to authenticated;

-- Klienci nie czytają już profili sprzątaczek bezpośrednio (telefon był widoczny)
drop policy if exists "Clients read cleaner profiles" on public.profiles;
