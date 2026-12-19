-- Wnioski urlopowe sprzątaczek: sprzątaczka składa wniosek, admin zatwierdza.
-- Dopiero zatwierdzony urlop blokuje dni w cleaner_unavailability (tego używa assign-cleaner).

create table if not exists cleaner_leave_requests (
  id          uuid primary key default gen_random_uuid(),
  cleaner_id  uuid not null references profiles(id) on delete cascade,
  date_from   date not null,
  date_to     date not null,
  reason      text,
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by  uuid references profiles(id),
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  check (date_to >= date_from),
  check (date_to - date_from <= 60)
);
create index if not exists idx_leave_cleaner on cleaner_leave_requests(cleaner_id);
create index if not exists idx_leave_status  on cleaner_leave_requests(status);

alter table cleaner_leave_requests enable row level security;
grant select, insert, delete on cleaner_leave_requests to authenticated;

drop policy if exists "leave_cleaner_select_own" on cleaner_leave_requests;
create policy "leave_cleaner_select_own" on cleaner_leave_requests
  for select using (cleaner_id = auth.uid());

drop policy if exists "leave_cleaner_insert_own" on cleaner_leave_requests;
create policy "leave_cleaner_insert_own" on cleaner_leave_requests
  for insert with check (cleaner_id = auth.uid() and status = 'pending' and date_from >= current_date);

drop policy if exists "leave_cleaner_delete_pending" on cleaner_leave_requests;
create policy "leave_cleaner_delete_pending" on cleaner_leave_requests
  for delete using (cleaner_id = auth.uid() and status = 'pending');

drop policy if exists "leave_managers_select" on cleaner_leave_requests;
create policy "leave_managers_select" on cleaner_leave_requests
  for select using (get_my_role() in ('manager','owner'));

-- Sprzątaczka nie ustawia sobie już sama blokad (tylko czyta swoje)
drop policy if exists "cleaner_manage_own_unavailability" on cleaner_unavailability;
drop policy if exists "cleaner_see_own_unavailability" on cleaner_unavailability;
create policy "cleaner_see_own_unavailability" on cleaner_unavailability
  for select using (cleaner_id = auth.uid());

-- Decyzja admina
create or replace function public.admin_decide_leave(p_id uuid, p_approve boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare r cleaner_leave_requests%rowtype; clash int := 0;
begin
  if get_my_role() not in ('manager','owner') then
    return jsonb_build_object('ok', false, 'reason', 'Brak uprawnień');
  end if;
  select * into r from cleaner_leave_requests where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'Nie znaleziono wniosku'); end if;
  if r.status <> 'pending' then return jsonb_build_object('ok', false, 'reason', 'Wniosek był już rozpatrzony'); end if;

  update cleaner_leave_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_id;

  if p_approve then
    insert into cleaner_unavailability (cleaner_id, blocked_date, reason)
    select r.cleaner_id, d::date, coalesce(nullif(r.reason, ''), 'urlop')
      from generate_series(r.date_from, r.date_to, interval '1 day') d
    on conflict (cleaner_id, blocked_date) do nothing;

    select count(*) into clash from bookings
     where cleaner_id = r.cleaner_id
       and status in ('assigned','confirmed','paid')
       and scheduled_date between r.date_from and r.date_to;
  end if;

  perform public.admin_log(
    case when p_approve then 'leave_approved' else 'leave_rejected' end,
    r.cleaner_id::text,
    jsonb_build_object('leave_from', r.date_from, 'leave_to', r.date_to, 'leave_reason', r.reason)
  );
  return jsonb_build_object('ok', true, 'clash', clash);
end;
$$;
revoke all on function public.admin_decide_leave(uuid, boolean) from public, anon;
grant execute on function public.admin_decide_leave(uuid, boolean) to authenticated;
