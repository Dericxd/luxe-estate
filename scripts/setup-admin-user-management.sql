-- =============================================================================
-- LuxeEstate: Gestión de contraseñas de usuarios por administradores del sistema
-- Ejecuta este script en el SQL Editor de tu proyecto de Supabase.
-- Requiere haber ejecutado antes setup-user-roles.sql (private.is_admin()).
--
-- NOTA: Las contraseñas en Supabase NO se guardan en public.user_roles;
-- Supabase Auth las almacena cifradas (bcrypt) en auth.users.encrypted_password.
-- Esta función permite a un admin activo del sistema restablecer la contraseña
-- de otro usuario de forma segura sin usar SUPABASE_SERVICE_ROLE_KEY.
-- =============================================================================

create or replace function public.admin_set_user_password(
  target_user uuid,
  new_password text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'forbidden';
  end if;

  if target_user = (select auth.uid()) then
    raise exception 'cannot change own password from admin modal';
  end if;

  if new_password is null or length(new_password) < 6 then
    raise exception 'password too short';
  end if;

  update auth.users
     set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where id = target_user;

  if not found then
    raise exception 'user not found';
  end if;

  -- Revocar refresh tokens activos para forzar re-autenticación con la nueva contraseña
  delete from auth.refresh_tokens
   where user_id = target_user::text;
end;
$$;

revoke execute on function public.admin_set_user_password(uuid, text) from public, anon;
grant execute on function public.admin_set_user_password(uuid, text) to authenticated;

-- Confirmar automáticamente el correo de usuarios creados desde /admin
create or replace function public.admin_confirm_user_email(
  target_user uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'forbidden';
  end if;

  update auth.users
     set email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where id = target_user;
end;
$$;

revoke execute on function public.admin_confirm_user_email(uuid) from public, anon;
grant execute on function public.admin_confirm_user_email(uuid) to authenticated;
