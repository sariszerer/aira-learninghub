// Webhook de WhatsApp QR.
//
// El servidor de WhatsApp QR llama aquí por cada mensaje que entra al +507 6560-9158 y por cada
// cambio de conexión. Ese número es el WhatsApp del centro: lo usan también las
// familias. Por eso la regla central de esta función es DESCARTAR: solo se
// guarda lo que escribe alguien del equipo (su teléfono está en users y aceptó
// los avisos). Un mensaje de una madre no se guarda, ni crudo ni resumido —
// no es asunto de este sistema y es dato personal de un tercero.
//
// Va sin verify_jwt: el servidor de WhatsApp QR no tiene token de Supabase. La autenticidad la
// da la cabecera x-aira-token, que se configuró en la instancia "aira" y solo
// conocen el servidor y esta función. Sin ella cualquiera podría inventarse
// respuestas de las terapeutas.
//
// (Antes esta función era el webhook de la API oficial de Meta. Se reemplazó al
// pasar a WhatsApp QR: la app de Meta nunca llegó a verificar el webhook.)

import { clienteServicio } from "../_shared/http.ts";
import { numeroDelAviso, numeroWhatsApp, textoDelMensaje } from "../_shared/telefono.ts";

const TOKEN = Deno.env.get("WHATSAPP_QR_WEBHOOK_TOKEN") ?? "";

// Comparación en tiempo constante: un === sale en el primer byte distinto y
// ese tiempo se puede medir para adivinar el token.
function iguales(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const ok = (n = 0) => new Response(JSON.stringify({ guardados: n }), {
  headers: { "content-type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!TOKEN || !iguales(req.headers.get("x-aira-token") ?? "", TOKEN)) {
    return new Response("Forbidden", { status: 403 });
  }

  const aviso = await req.json().catch(() => null);
  if (!aviso) return new Response("Bad request", { status: 400 });

  const evento = String(aviso.event ?? "").toLowerCase().replace("_", ".");
  const sb = clienteServicio();

  // ── Conexión ────────────────────────────────────────────────────────────
  // Se guarda para que la pantalla de conexión y quien revise sepan cuándo se
  // cayó y por qué (p. ej. el teléfono cerró la sesión desde Dispositivos
  // vinculados).
  if (evento === "connection.update") {
    const { error } = await sb.from("whatsapp_eventos").insert({
      tipo: "conexion",
      texto: aviso.data?.state ?? null,
      crudo: { state: aviso.data?.state, statusReason: aviso.data?.statusReason },
    });
    if (error) console.error("No se pudo guardar el cambio de conexión:", error.message);
    return ok(error ? 0 : 1);
  }

  if (evento !== "messages.upsert") return ok();

  const data = aviso.data ?? {};
  // Lo que se envía desde el propio número (los avisos del sistema, o lo que el
  // centro escribe a mano desde el teléfono) también llega como upsert.
  if (data.key?.fromMe) return ok();

  const numero = numeroDelAviso(data);
  if (!numero) return ok();

  // ¿Es alguien del equipo? Se comparan números normalizados: en la ficha el
  // teléfono está escrito como cada quien lo escribió.
  const { data: equipo, error: errEquipo } = await sb
    .from("users")
    .select("id, telefono")
    .not("telefono", "is", null)
    .eq("whatsapp_opt_in", true);
  if (errEquipo) {
    console.error("No se pudo leer el equipo:", errEquipo.message);
    return ok();
  }
  const persona = (equipo ?? []).find((u) => numeroWhatsApp(u.telefono) === numero);
  if (!persona) return ok(); // familia u otro: se descarta sin guardar nada

  const texto = textoDelMensaje(data.message);
  const { error } = await sb.from("whatsapp_eventos").insert({
    tipo: "mensaje",
    wa_id: numero,
    user_id: persona.id,
    mensaje_id: data.key?.id ?? null,
    texto,
    // Solo el mensaje, no el aviso entero: el aviso trae datos de la instancia
    // que no hacen falta aquí.
    crudo: { key: data.key, messageType: data.messageType, messageTimestamp: data.messageTimestamp, message: data.message },
  });
  if (error) console.error("No se pudo guardar el mensaje:", error.message);

  // La respuesta queda junto a sus recordatorios de la última semana para que
  // dirección la lea en el panel ("ya lo subí", "el niño no vino"…). No frena
  // la escalada: lo que la frena es que la sesión aparezca registrada.
  await sb.from("recordatorios")
    .update({ respondido_at: new Date().toISOString(), respuesta: texto })
    .eq("specialist_id", persona.id)
    .is("respondido_at", null)
    .gte("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString());

  return ok(error ? 0 : 1);
});
