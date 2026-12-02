-- 022: RUT de cada tatuador en su perfil (public.usuarios).
-- Ejecutar en Supabase SQL Editor. Se puede ejecutar más de una vez (idempotente).
--
-- usuarios.rut: RUT del tatuador en forma canónica (solo dígitos y K, sin puntos ni guion; ej. 12345678K).
-- Lo registra administración o recepción en Usuarios / Tatuadores. El consentimiento informado lo toma de aquí:
-- el tatuador ya no lo escribe ni lo puede cambiar.
-- Único: dos usuarios no pueden tener el mismo RUT.
-- Los tatuadores que ya existían toman el RUT de su último consentimiento (si tienen uno y nadie más lo usa).
-- No cambia funciones SQL: FastAPI lee y guarda esta columna.

BEGIN;

ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS rut text;

ALTER TABLE public.usuarios DROP CONSTRAINT IF EXISTS usuarios_rut_formato;
ALTER TABLE public.usuarios ADD CONSTRAINT usuarios_rut_formato
  CHECK (rut IS NULL OR rut ~ '^[0-9]{1,9}[0-9K]$');

CREATE UNIQUE INDEX IF NOT EXISTS usuarios_rut_unico ON public.usuarios (rut) WHERE rut IS NOT NULL;

COMMENT ON COLUMN public.usuarios.rut IS 'RUT del tatuador (canónico, ej. 12345678K). El consentimiento informado lo toma de aquí.';

-- RUT de los tatuadores existentes: el de su último consentimiento.
WITH ultimo AS (
  SELECT DISTINCT ON (c.tatuador) c.tatuador, c.tatuador_rut
  FROM public.consentimientos c
  WHERE c.tatuador IS NOT NULL AND c.tatuador_rut ~ '^[0-9]{1,9}[0-9K]$'
  ORDER BY c.tatuador, c.folio DESC
), unicos AS (
  SELECT u.tatuador, u.tatuador_rut FROM ultimo u
  WHERE (SELECT count(*) FROM ultimo x WHERE x.tatuador_rut = u.tatuador_rut) = 1
)
UPDATE public.usuarios us SET rut = unicos.tatuador_rut
FROM unicos
WHERE us.id = unicos.tatuador AND us.rut IS NULL
  AND NOT EXISTS (SELECT 1 FROM public.usuarios otro WHERE otro.rut = unicos.tatuador_rut);

NOTIFY pgrst, 'reload schema';
COMMIT;

-- Verificación: tatuadores y su RUT (los que aparecen sin RUT hay que completarlos en Usuarios).
-- select u.nombre, u.rut from public.usuarios u join public.rol r on r.id = u.rol
-- where lower(trim(r.nombre)) = 'tatuador' order by u.nombre;
