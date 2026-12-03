-- 023: cuentas con contraseña temporal ("pendiente de creación").
-- El administrador registra a la persona con nombre, correo y rol; el sistema genera una contraseña temporal.
-- Mientras clave_temporal = true la cuenta solo puede entrar para crear su propia contraseña (6 a 16 caracteres);
-- al hacerlo pasa a false y recién ahí usa la app con su rol.
-- Idempotente: se puede pegar más de una vez en el SQL Editor de Supabase.

ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS clave_temporal boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.usuarios.clave_temporal IS
  'true: la cuenta entra con una contraseña temporal y debe crear la suya en el primer inicio de sesión.';

NOTIFY pgrst, 'reload schema';
