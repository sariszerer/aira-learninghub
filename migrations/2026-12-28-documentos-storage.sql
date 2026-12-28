-- 2026-12-28 — Los PDF del expediente salen de la base y van a Storage.
--
-- documents.fields guarda la ruta (pdfPath). El archivo vive en el bucket
-- privado `documentos`, en <id del documento>/<huella>.pdf.
--
-- Leer un archivo exige poder leer su documento: la politica consulta
-- public.documents con el RLS de quien pide. Subir exige algun permiso de
-- escribir documentos. Nadie puede sobreescribir (no hay politica de update).
--
-- Orden de despliegue: base, despues cliente, despues mover los archivos.
-- Rollback: 2026-12-28-documentos-storage.rollback.sql

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 26214400, array['application/pdf'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists documentos_leer on storage.objects;
create policy documentos_leer on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (
    exists (select 1 from public.documents d where d.id = (storage.foldername(objects.name))[1])
    -- quien sube necesita verlo antes de que exista la fila
    or owner_id = (select auth.uid())::text
    -- quien borra un paciente borra sus archivos despues de la fila
    or public.has_perm('patient:delete')
  ));

drop policy if exists documentos_subir on storage.objects;
create policy documentos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (
    public.has_perm('document:create') or public.has_perm('document:edit:own')
    or public.has_perm('document:edit:any') or public.has_perm('gabinete:session:create')
    or public.has_perm('gabinete:supervision:write')
  ));

drop policy if exists documentos_borrar on storage.objects;
create policy documentos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'documentos' and public.has_perm('patient:delete'));

commit;
