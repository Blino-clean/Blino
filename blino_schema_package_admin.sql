-- Usuwanie pakietu przez admina (z wpisem w dzienniku)
create or replace function public.admin_delete_package(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare v client_packages%rowtype; v_name text; v_email text;
begin
  if coalesce(get_my_role()::text,'') not in ('manager','owner') then
    return jsonb_build_object('ok', false, 'reason', 'Brak uprawnień.');
  end if;
  select * into v from client_packages where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'Nie znaleziono pakietu.');
  end if;
  select full_name, email into v_name, v_email from profiles where id = v.client_id;
  perform public.admin_log('package_deleted', p_id::text, jsonb_build_object(
    'target_name', v_name, 'target_email', v_email, 'target_role', 'client',
    'package', v.total_cleanings || ' × ' || v.hours_per_cleaning || ' h',
    'used', v.used_cleanings, 'total', v.total_cleanings));
  delete from client_packages where id = p_id;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.admin_delete_package(uuid) to authenticated;
