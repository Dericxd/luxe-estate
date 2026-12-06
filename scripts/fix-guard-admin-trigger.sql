-- =============================================================================
-- LuxeEstate: Corregir 403 en PATCH /rest/v1/user_roles (trigger guard_admin)
-- Ejecuta este script en el SQL Editor de Supabase.
-- =============================================================================

-- 0) Diagnóstico opcional (debe devolver false antes de ejecutar el arreglo)
-- select has_schema_privilege('authenticated', 'private', 'usage');

create or replace function private.guard_admin_role_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'admin'::public.user_role
     and old.role is distinct from new.role
     and (select auth.uid()) is not null
     and not (select private.is_admin()) then
    raise exception 'Only an active system admin can assign the admin role'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function private.guard_admin_role_assignment() from public, anon, authenticated;
