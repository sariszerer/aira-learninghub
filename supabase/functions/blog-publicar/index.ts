// Avisa a Vercel que el contenido del blog cambió, para que reconstruya el sitio.
//
// Solo con content:manage. El sitio (aira-sitio-web) es estático: lee de la base
// los artículos publicados cuando se construye, y este aviso es lo que lo hace
// construirse. La dirección del Deploy Hook de Vercel solo puede lanzar una
// construcción de la rama main, no leer ni tocar nada más, y vive aquí, nunca
// en el navegador.

import { ErrorHttp, exigirPermiso, json, servir } from "../_shared/http.ts";

servir(async (req) => {
  await exigirPermiso(req, "content:manage");
  const gancho = Deno.env.get("SITIO_DEPLOY_HOOK");
  if (!gancho) return json({ configurado: false });

  const r = await fetch(gancho, { method: "POST" });
  if (!r.ok) {
    // 404 significa que el Deploy Hook fue borrado o regenerado en Vercel.
    console.error("Vercel respondió", r.status, await r.text());
    throw new ErrorHttp(502, r.status === 404 || r.status === 401 || r.status === 403
      ? "Vercel rechazó el aviso (el enlace de publicación ya no es válido). Avisa a quien administra el sitio."
      : "Vercel no respondió bien. Intenta de nuevo en un minuto.");
  }
  return json({ configurado: true, ok: true });
});
