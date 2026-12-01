// Lee la agenda del centro y se la devuelve a quien tenga permiso.
//
// Antes esto lo hacia el navegador: cada persona autorizaba su cuenta de Google
// y leia el calendario airalearninghub@gmail.com con su propio token. Eso tenia
// tres problemas, y el tercero es el que lo rompio:
//
//  1. El permiso duraba una hora. Habia que volver a pulsar "Conectar" a diario.
//  2. Quien podia ver la agenda lo decidia Google, no AIRA.
//  3. La app de Google esta en modo Testing, asi que solo entraban las cuentas
//     de la lista de probadores. Sarita no estaba y le salia 403 access_denied.
//
// El calendario es UNO y es del centro, no el de cada quien. Asi que lo lee el
// servidor con una cuenta de servicio a la que se le compartio ese calendario,
// y nadie tiene que autorizar nada. El permiso vuelve a decidirlo AIRA:
// calendar:view, que tienen direccion y especialistas pero no la tutora — su
// alcance es un solo nino y esta agenda lleva los titulos de las citas de todos
// los pacientes.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { eventosDelCalendario, leerCuenta, type CuentaServicio } from "../_shared/google.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

// El token de Google, la credencial y la lectura del calendario viven en
// _shared/google.ts: el agente de cumplimiento lee el mismo calendario.

// ── Petición ─────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const URL_SB = Deno.env.get("SUPABASE_URL")!;
  const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
  const CUENTA = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Falta el token de sesión" }, 401);

  const comoUsuario = createClient(URL_SB, ANON, {
    global: { headers: { Authorization: authHeader } },
  });

  // El token va explicito: getUser() sin argumento lee la sesion del
  // almacenamiento del cliente, y en una funcion edge no hay ninguno.
  const token = authHeader.slice("Bearer ".length);
  const { data: sesion, error: errSesion } = await comoUsuario.auth.getUser(token);
  if (errSesion || !sesion?.user) return json({ error: "Sesión inválida" }, 401);

  const { data: puede } = await comoUsuario.rpc("has_perm", { p: "calendar:view" });
  if (!puede) return json({ error: "No tienes permiso para ver la agenda" }, 403);

  // El estado de configuracion del servidor se comprueba DESPUES de la sesion y
  // el permiso: es informacion sobre la instalacion y no tiene por que llegarle
  // a quien todavia no ha demostrado quien es.
  if (!CUENTA) {
    return json({ error: "El calendario no está configurado todavía en el servidor." }, 503);
  }

  const { desde, hasta } = await req.json().catch(() => ({}));
  if (!desde || !hasta) return json({ error: "Faltan las fechas del rango" }, 400);

  let sa: CuentaServicio;
  try {
    sa = leerCuenta(CUENTA);
  } catch {
    return json({ error: "La credencial de Google del servidor está mal formada." }, 500);
  }

  try {
    const items = await eventosDelCalendario(sa, desde, hasta);

    // Se recorta a lo que la agenda usa. Google devuelve el evento entero —
    // asistentes, enlaces, recordatorios, metadatos de la serie — y en un mes de
    // este centro eso son 317 eventos y 528 KB para pintar una rejilla que
    // muestra el titulo y la hora. Recortado baja a una fraccion.
    const eventos = items.map((e) => ({
      id: e.id,
      summary: e.summary,
      description: e.description,
      status: e.status,
      start: e.start,
      end: e.end,
      organizer: e.organizer ? { responseStatus: e.organizer.responseStatus } : undefined,
    }));

    return json({ eventos });
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
});
