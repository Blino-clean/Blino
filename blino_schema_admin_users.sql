-- Blino: zarządzanie użytkownikami z panelu admina (usuwanie kont, zmiana roli)
-- Uruchom raz w Supabase -> SQL Editor.

-- Pomocnicza: kasuje rekurencyjnie dane powiązane z podanymi id (tylko schemat public)
create or replace function public.admin_purge(p_tbl regclass, p_ids uuid[], p_depth int default 0)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  fk record; child_ids uuid[]; has_id boolean;
begin
  if p_depth > 12 then raise exception 'zbyt głębokie powiązania'; end if;
  for fk in
    select c.conrelid::regclass as child, a.attname as child_col
    from pg_constraint c
    join pg_attribute a  on a.attrelid  = c.conrelid  and a.attnum  = c.conkey[1]
    join pg_attribute pa on pa.attrelid = c.confrelid and pa.attnum = c.confkey[1]
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    where c.contype = 'f' and c.confrelid = p_tbl
      and array_length(c.conkey,1) = 1
      and pa.attname = 'id' and n.nspname = 'public'
      and c.conrelid <> p_tbl
  loop
    select exists(select 1 from pg_attribute
                  where attrelid = fk.child and attname = 'id'
                    and attnum > 0 and not attisdropped
                    and atttypid = 'uuid'::regtype) into has_id;
    if has_id then
      execute format('select coalesce(array_agg(id), ''{}''::uuid[]) from %s where %I = any($1)',
                     fk.child, fk.child_col) into child_ids using p_ids;
      if coalesce(array_length(child_ids,1),0) > 0 then
        perform public.admin_purge(fk.child, child_ids, p_depth + 1);
      end if;
    end if;
    execute format('delete from %s where %I = any($1)', fk.child, fk.child_col) using p_ids;
  end loop;
end $$;
revoke all on function public.admin_purge(regclass, uuid[], int) from public, anon, authenticated;

-- Usuwanie użytkownika (tylko właściciel; nie siebie, nie innego właściciela)
create or replace function public.admin_delete_user(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare caller_role text; target_role text;
begin
  select role::text into caller_role from profiles where id = auth.uid();
  if caller_role is distinct from 'owner' then
    return jsonb_build_object('ok', false, 'reason', 'Tylko właściciel może usuwać konta.');
  end if;
  if p_user_id = auth.uid() then
    return jsonb_build_object('ok', false, 'reason', 'Nie możesz usunąć własnego konta.');
  end if;
  select role::text into target_role from profiles where id = p_user_id;
  if target_role = 'owner' then
    return jsonb_build_object('ok', false, 'reason', 'Nie można usunąć konta właściciela.');
  end if;
  perform public.admin_purge('auth.users'::regclass, array[p_user_id]);
  delete from auth.users where id = p_user_id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- Zmiana roli (tylko właściciel; bez nadawania roli właściciela)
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
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.admin_set_role(uuid, text) to authenticated;
