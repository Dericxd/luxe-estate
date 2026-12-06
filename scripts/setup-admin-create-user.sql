-- =============================================================================
-- LuxeEstate: Creación ATÓMICA de usuarios por un administrador del sistema
-- Ejecuta este script en el SQL Editor de Supabase.
-- Requiere setup-user-roles.sql (private.is_admin() y trigger de user_roles).
--
-- En una sola transacción: crea el usuario en auth.users (contraseña cifrada
-- con bcrypt, correo YA confirmado), su identidad de email y su rol en
-- public.user_roles. Si algo falla, no queda nada a medias.
-- =============================================================================

create or replace function public.admin_create_user(
  p_email text,
  p_password text,
  p_full_name text,
  p_role public.user_role default 'viewer',
  p_status public.user_status default 'active'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(trim(p_email));
begin
  if not (select private.is_admin()) then
    raise exception 'forbidden';
  end if;

  if v_email is null or v_email = '' then
    raise exception 'invalid email';
  end if;

  if p_password is null or length(p_password) < 6 then
    raise exception 'password too short';
  end if;

  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'email_exists';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    v_email, extensions.crypt(p_password, extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', p_full_name, 'email_verified', true),
    now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider,
    last_sign_in_at, created_at, updated_at
  )
  values (
    gen_random_uuid(), v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
    'email', now(), now(), now()
  );

  -- El trigger on_auth_user_created ya pudo crear la fila 'viewer';
  -- aquí se fija el rol/estado real elegido por el admin.
  insert into public.user_roles (id, email, full_name, role, status)
  values (v_id, v_email, p_full_name, p_role, p_status)
  on conflict (id) do update
    set role = excluded.role,
        status = excluded.status,
        full_name = excluded.full_name,
        updated_at = now();

  return v_id;
end;
$$;

revoke execute on function public.admin_create_user(text, text, text, public.user_role, public.user_status) from public, anon;
grant execute on function public.admin_create_user(text, text, text, public.user_role, public.user_status) to authenticated;

-- Refrescar el schema cache de PostgREST para que las funciones RPC sean visibles
notify pgrst, 'reload schema';
