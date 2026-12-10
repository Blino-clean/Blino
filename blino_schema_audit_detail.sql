-- Dziennik: wpisy z imieniem, e-mailem, telefonem i rolą osoby oraz rolą wykonawcy.
create or replace function public.admin_log(p_action text, p_target text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  v_actor_name text; v_actor_role text;
  v_extra jsonb := '{}'::jsonb;
  v_id uuid;
  v_name text; v_email text; v_phone text; v_role text;
  v_date date; v_time text; v_service text; v_client text;
  v_cat text; v_label text;
begin
  select coalesce(full_name, email), role::text into v_actor_name, v_actor_role
  from profiles where id = auth.uid();

  begin v_id := p_target::uuid; exception when others then v_id := null; end;

  if v_id is not null then
    select full_name, email, phone, role::text into v_name, v_email, v_phone, v_role
    from profiles where id = v_id;
    if found then
      v_extra := jsonb_build_object('target_name', v_name, 'target_email', v_email,
                                    'target_phone', v_phone, 'target_role', v_role);
    else
      select b.scheduled_date, b.scheduled_time::text, b.service_type::text, p.full_name
        into v_date, v_time, v_service, v_client
      from bookings b left join profiles p on p.id = b.client_id where b.id = v_id;
      if found then
        v_extra := jsonb_build_object('booking_date', v_date, 'booking_time', v_time,
                                      'booking_service', v_service, 'booking_client', v_client);
      else
        select c.category, p.full_name, p.email into v_cat, v_name, v_email
        from complaints c left join profiles p on p.id = c.author_id where c.id = v_id;
        if found then
          v_extra := jsonb_build_object('complaint_category', v_cat,
                                        'complaint_author', v_name, 'complaint_author_email', v_email);
        end if;
      end if;
    end if;
  else
    select label into v_label from app_settings where key = p_target;
    if v_label is not null then v_extra := jsonb_build_object('setting_label', v_label); end if;
  end if;

  insert into admin_audit_log(actor_id, actor_name, action, target, details)
  values (auth.uid(), v_actor_name, p_action, p_target,
          v_extra || coalesce(p_details, '{}'::jsonb) || jsonb_build_object('actor_role', v_actor_role));
end $$;
revoke all on function public.admin_log(text, text, jsonb) from public, anon, authenticated;

-- Usuwanie konta: wpis do dziennika PRZED usunięciem, żeby zapisać imię i dane osoby.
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
  perform public.admin_log('user_deleted', p_user_id::text, '{}'::jsonb);
  perform public.admin_purge('auth.users'::regclass, array[p_user_id]);
  delete from auth.users where id = p_user_id;
  return jsonb_build_object('ok', true);
end $$;
