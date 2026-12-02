# src/blog/

Herramientas de AIRA para el blog público (airalearninghub.com/blog, repo aira-sitio-web).

- `ImagenesBlog.jsx` — `/blog-imagenes`, permiso `content:manage`. Sube fotos al bucket público `blog-imagenes` de Storage y da, por cada una, el enlace y el bloque HTML listo (`<figure>` con descripción obligatoria). Avisa que las imágenes son públicas y que las fotos de niños requieren autorización de la familia.

Lógica pura y Storage en `src/lib/imagenesBlog.js` (nombre seguro, tamaño máximo 1600 px, fragmento HTML; se reduce y recodifica en el navegador, así se pierden los datos de ubicación). Migración: `migrations/2026-12-02-blog-imagenes.sql`.
Los artículos viven en el repo aira-sitio-web, no aquí: la imagen se pega en su `es.html` / `en.html`.
