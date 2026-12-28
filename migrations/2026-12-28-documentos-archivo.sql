-- 2026-12-28 — La lista de documentos deja de traer los PDF.
--
-- Los adjuntos viven en documents.fields como base64. La aplicacion los pedia
-- todos al entrar (20 MB) y la consulta pasaba del limite de 8 s: fallaba la
-- carga entera y todo salia vacio. Esta columna dice que documento tiene archivo
-- sin abrir el archivo: se calcula al guardar, no al leer.
--
-- Orden de despliegue: base primero, cliente despues.
-- Rollback: 2026-12-28-documentos-archivo.rollback.sql (antes, volver el cliente)

alter table public.documents
  add column if not exists archivo_nombre text generated always as (
    case when fields->>'pdfData' is not null or fields->>'pdfDatos' is not null
      then coalesce(nullif(fields->>'pdfName', ''), nullif(fields->>'pdfNombre', ''), 'documento.pdf')
    end
  ) stored;
