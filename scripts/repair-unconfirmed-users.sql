-- =============================================================================
-- LuxeEstate: Reparación de usuarios creados a medias desde /admin
-- Ejecuta en el SQL Editor de Supabase. Edita la lista de correos del PASO 2.
-- =============================================================================

-- PASO 1 (diagnóstico): usuarios sin correo confirmado o sin fila de rol
select
  u.id,
  u.email,
  u.email_confirmed_at,
  r.role,
  r.status
from auth.users u
left join public.user_roles r on r.id = u.id
where u.email_confirmed_at is null
   or r.id is null
order by u.created_at desc;

-- PASO 2: confirmar el correo de los usuarios indicados (edita la lista)
update auth.users
   set email_confirmed_at = now(),
       updated_at = now()
 where email_confirmed_at is null
   and lower(email) in (
     'correo1@ejemplo.com',
     'correo2@ejemplo.com'
   );

-- PASO 3: crear la fila de rol (viewer) para usuarios de auth que no la tengan.
-- Luego ajusta el rol real desde /admin con el botón Editar / Cambiar Rol.
insert into public.user_roles (id, email, full_name, role, status)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(u.raw_user_meta_data->>'full_name', split_part(coalesce(u.email, 'usuario'), '@', 1)),
  'viewer'::public.user_role,
  'active'::public.user_status
from auth.users u
left join public.user_roles r on r.id = u.id
where r.id is null
on conflict (id) do nothing;
