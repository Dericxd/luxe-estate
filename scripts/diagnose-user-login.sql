-- =============================================================================
-- LuxeEstate: Diagnóstico de login 400 (/auth/v1/token?grant_type=password)
-- Ejecuta en el SQL Editor de Supabase cambiando el correo y la contraseña.
-- =============================================================================

-- 1. Estado del usuario en auth.users
select
  id,
  email,
  email_confirmed_at,
  aud,
  role,
  banned_until,
  encrypted_password is not null as has_password,
  confirmation_token is null as token_null
from auth.users
where lower(email) = 'correo@ejemplo.com';

-- 2. Verifica que la contraseña coincide con el hash guardado
select
  encrypted_password = extensions.crypt('LA_CONTRASEÑA', encrypted_password) as password_matches
from auth.users
where lower(email) = 'correo@ejemplo.com';

-- 3. Identidad y fila de rol en la aplicación
select provider, provider_id
from auth.identities
where user_id = (select id from auth.users where lower(email) = 'correo@ejemplo.com');

select role, status
from public.user_roles
where lower(email) = 'correo@ejemplo.com';
