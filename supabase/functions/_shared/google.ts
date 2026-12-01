// Lectura del calendario del centro con la cuenta de servicio de Google.
//
// Lo usan la agenda (función calendario) y el agente de cumplimiento
// (función recordatorios). Antes vivía solo en calendario; se separó para que
// los dos lean el mismo calendario de la misma manera.

export const CALENDARIO = "airalearninghub@gmail.com";
const AMBITO = "https://www.googleapis.com/auth/calendar.readonly";

function base64url(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemABytes(pem: string) {
  const cuerpo = pem
    .replace(/-----BEGIN [^-]+-----/, "")
    .replace(/-----END [^-]+-----/, "")
    .replace(/\s+/g, "");
  return Uint8Array.from(atob(cuerpo), (c) => c.charCodeAt(0));
}

export type CuentaServicio = { client_email: string; private_key: string };

// El token dura una hora y el isolate puede reutilizarse entre llamadas:
// guardarlo evita una ida y vuelta a Google en cada petición. Se renueva un
// minuto antes de caducar.
let cache: { token: string; expira: number } | null = null;

export async function tokenDeGoogle(sa: CuentaServicio) {
  if (cache && Date.now() < cache.expira - 60_000) return cache.token;

  const ahora = Math.floor(Date.now() / 1000);
  const texto = new TextEncoder();
  const parte = (o: unknown) => base64url(texto.encode(JSON.stringify(o)));
  const sinFirmar =
    parte({ alg: "RS256", typ: "JWT" }) + "." +
    parte({
      iss: sa.client_email,
      scope: AMBITO,
      aud: "https://oauth2.googleapis.com/token",
      iat: ahora,
      exp: ahora + 3600,
    });

  const clave = await crypto.subtle.importKey(
    "pkcs8",
    pemABytes(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", clave, texto.encode(sinFirmar));
  const jwt = `${sinFirmar}.${base64url(new Uint8Array(firma))}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  const datos = await res.json();
  if (!res.ok) throw new Error(datos.error_description || datos.error || "Google rechazó la cuenta de servicio");

  cache = { token: datos.access_token, expira: Date.now() + datos.expires_in * 1000 };
  return cache.token;
}

// La credencial se acepta como JSON o como el mismo JSON en base64.
//
// El JSON trae 13 saltos de línea y 44 comillas dobles, y eso no sobrevive a
// cualquier camino hasta aquí: al ponerlo con la CLI desde Windows la línea de
// comandos se reinterpretó y llegó troceado ("credencial mal formada"). base64
// no tiene nada que interpretar por el camino.
export function leerCuenta(texto: string): CuentaServicio {
  const limpio = texto.trim();
  if (limpio.startsWith("{")) return JSON.parse(limpio);
  return JSON.parse(new TextDecoder().decode(
    Uint8Array.from(atob(limpio), (c) => c.charCodeAt(0)),
  ));
}

export type EventoGoogle = {
  id: string;
  summary?: string;
  description?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  organizer?: { responseStatus?: string };
};

// Eventos del calendario entre dos instantes ISO. Lanza con un mensaje legible.
export async function eventosDelCalendario(sa: CuentaServicio, desde: string, hasta: string): Promise<EventoGoogle[]> {
  const acceso = await tokenDeGoogle(sa);
  const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDARIO)}/events`);
  url.searchParams.set("timeMin", desde);
  url.searchParams.set("timeMax", hasta);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  // Sin esto Google pagina a 250 y un mes de este centro son más de 300.
  url.searchParams.set("maxResults", "2500");

  const res = await fetch(url, { headers: { Authorization: `Bearer ${acceso}` } });
  const datos = await res.json();
  if (!res.ok) {
    // 404 casi siempre es lo mismo: la cuenta existe pero nadie le compartió
    // el calendario. El "Not Found" crudo de Google no le sirve a nadie.
    throw new Error(res.status === 404
      ? `El calendario ${CALENDARIO} no está compartido con la cuenta de servicio (${sa.client_email}).`
      : datos?.error?.message || "Google no devolvió la agenda");
  }
  return datos.items ?? [];
}
