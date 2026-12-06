-- =============================================================================
-- LuxeEstate: Solicitudes de Cambio de Rol (Role Upgrade Requests)
-- Ejecuta este script en el SQL Editor de tu proyecto de Supabase
-- Requiere haber ejecutado antes setup-user-roles.sql
--
-- NOTA: los roles (admin, broker, agent, viewer) son valores de la tabla de la
-- aplicación public.user_roles. NO son roles de Postgres/Supabase. Por eso la
-- columna se llama previous_role (current_role es palabra reservada de Postgres).
-- =============================================================================

create table if not exists public.role_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_roles(id) on delete cascade,
  previous_role public.user_role not null,
  requested_role public.user_role not null,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint role_requests_no_admin_request check (requested_role in ('agent'::public.user_role, 'broker'::public.user_role)),
  constraint role_requests_different_role check (requested_role <> previous_role)
);

-- Idempotencia: si la tabla existía con la columna antigua, renombrarla
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'role_requests' and column_name = 'current_role'
  ) then
    alter table public.role_requests rename column "current_role" to previous_role;
  end if;
end $$;

-- Solo una solicitud pendiente por usuario a la vez
create unique index if not exists role_requests_one_pending_per_user
  on public.role_requests (user_id)
  where status = 'pending';

create index if not exists role_requests_status_idx on public.role_requests (status);
create index if not exists role_requests_user_id_idx on public.role_requests (user_id);

grant select, insert, update on table public.role_requests to authenticated;
alter table public.role_requests enable row level security;

drop policy if exists "role_requests_select" on public.role_requests;
create policy "role_requests_select"
  on public.role_requests
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select private.is_admin())
  );

-- Los usuarios solo pueden crear solicitudes para sí mismos, en estado 'pending',
-- y únicamente hacia 'agent' o 'broker'. El rol 'admin' lo asigna solo un admin del sistema.
drop policy if exists "role_requests_insert_self" on public.role_requests;
create policy "role_requests_insert_self"
  on public.role_requests
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and requested_role in ('agent'::public.user_role, 'broker'::public.user_role)
    and requested_role <> previous_role
  );

-- Solo administradores activos del sistema pueden aprobar o rechazar solicitudes
drop policy if exists "role_requests_update_admin" on public.role_requests;
create policy "role_requests_update_admin"
  on public.role_requests
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- =============================================================================
-- Defensa en profundidad: solo un admin activo del sistema puede asignar el rol
-- 'admin' en user_roles (las operaciones sin sesión, p. ej. SQL Editor, se permiten).
-- =============================================================================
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

drop trigger if exists user_roles_guard_admin on public.user_roles;
create trigger user_roles_guard_admin
  before update of role on public.user_roles
  for each row execute function private.guard_admin_role_assignment();
