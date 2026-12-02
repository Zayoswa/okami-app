-- 021: fecha de nacimiento del cliente en la reserva.
-- Ejecutar en Supabase SQL Editor. Se puede ejecutar más de una vez (idempotente).
--
-- cliente_nacimiento: se pide al crear o editar una reserva, para que el consentimiento informado
-- creado desde la reserva la traiga completada (el tatuador no la vuelve a escribir).
-- Queda opcional en la tabla: las reservas existentes no la tienen y se completa al editarlas.
-- No cambia okami_guardar_reserva ni okami_listar_reservas: FastAPI guarda y lee este campo.

BEGIN;

ALTER TABLE public.reservas ADD COLUMN IF NOT EXISTS cliente_nacimiento date;

ALTER TABLE public.reservas DROP CONSTRAINT IF EXISTS reservas_cliente_nacimiento_valida;
ALTER TABLE public.reservas ADD CONSTRAINT reservas_cliente_nacimiento_valida
  CHECK (cliente_nacimiento IS NULL OR cliente_nacimiento >= DATE '1900-01-01');

COMMENT ON COLUMN public.reservas.cliente_nacimiento IS 'Fecha de nacimiento del cliente (para el consentimiento informado).';

NOTIFY pgrst, 'reload schema';
COMMIT;

-- Verificación: debe aparecer la columna.
-- select column_name, data_type from information_schema.columns
-- where table_schema = 'public' and table_name = 'reservas' and column_name = 'cliente_nacimiento';
