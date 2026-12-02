// Avisa a GitHub que el contenido del blog cambió, para que reconstruya el sitio.
//
// Solo con content:manage. El sitio (aira-sitio-web) es estático: lee de la base
// los artículos publicados cuando se construye, y este aviso es lo que lo hace
// construirse. El token de GitHub (permiso Actions: lectura y escritura, solo en
// ese repositorio) solo puede lanzar flujos, no tocar el código, y vive aquí,
// nunca en el navegador.

import { ErrorHttp, exigirPermiso, json, servir } from "../_shared/http.ts";

const REPO = Deno.env.get("SITIO_REPO") ?? "JorgeRojas2712/aira-sitio-web";
const FLUJO = "sitio.yml";

servir(async (req) => {
  await exigirPermiso(req, "content:manage");
  const token = Deno.env.get("SITIO_DISPARO_TOKEN");
  if (!token) return json({ configurado: false });

  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${FLUJO}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "aira-blog-publicar",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  if (r.status !== 204) {
    // 401/403/404 casi siempre significan token vencido o sin acceso al repositorio.
    console.error("GitHub respondió", r.status, await r.text());
    throw new ErrorHttp(502, r.status === 401 || r.status === 403 || r.status === 404
      ? "GitHub rechazó el aviso (el token venció o perdió acceso). Avisa a quien administra el sitio."
      : "GitHub no respondió bien. Intenta de nuevo en un minuto.");
  }
  return json({ configurado: true, ok: true });
});
