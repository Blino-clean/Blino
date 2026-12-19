-- Urlopy sprzątaczek: manager/owner może zarządzać blokadami; sprzątaczka swoimi
alter table cleaner_unavailability enable row level security;
grant select, insert, update, delete on cleaner_unavailability to authenticated;

drop policy if exists "Managers manage unavailability" on cleaner_unavailability;
create policy "Managers manage unavailability" on cleaner_unavailability
  for all
  using (get_my_role() in ('manager','owner'))
  with check (get_my_role() in ('manager','owner'));

drop policy if exists "cleaner_manage_own_unavailability" on cleaner_unavailability;
create policy "cleaner_manage_own_unavailability" on cleaner_unavailability
  for all
  using (cleaner_id = auth.uid())
  with check (cleaner_id = auth.uid());
