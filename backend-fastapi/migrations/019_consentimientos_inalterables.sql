-- 019: los consentimientos no se pueden editar ni borrar, ni siquiera con la clave secreta del backend.
-- Ejecutar en Supabase SQL Editor. Se puede ejecutar más de una vez (idempotente).
--
-- La 018 quitó los permisos a anon y authenticated, pero service_role conservaba los que Supabase le da por
-- defecto en las tablas nuevas (UPDATE, DELETE, TRUNCATE...). La prueba de seguridad lo detectó.
-- Se deja igual que registro_actividad (migración 014): solo leer y agregar.

BEGIN;

REVOKE ALL ON public.consentimientos FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.consentimientos TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;

-- Verificación: debe devolver solo INSERT y SELECT.
-- select privilege_type from information_schema.role_table_grants
--  where table_schema = 'public' and table_name = 'consentimientos' and grantee = 'service_role' order by 1;
