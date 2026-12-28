-- Antes de esto: devolver los archivos a documents.fields desde
-- documents_pdf_respaldo y volver el cliente anterior.
drop policy if exists documentos_leer on storage.objects;
drop policy if exists documentos_subir on storage.objects;
drop policy if exists documentos_borrar on storage.objects;
-- El bucket no se borra por SQL si tiene archivos: vaciarlo con la API de Storage.
