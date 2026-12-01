// Cliente del servidor de WhatsApp QR de AIRA (ionos2, /opt/aira-whatsapp).
//
// La llave que vive en Supabase es la de la INSTANCIA "aira", no la maestra del
// servidor: con ella se conecta, se consulta el estado y se envía, pero no se
// pueden crear ni ver otras instancias. Si se filtra, el daño se queda en el
// WhatsApp de AIRA. La maestra no sale de la máquina.

import { ErrorHttp } from "./http.ts";

const URL_WA = (Deno.env.get("WHATSAPP_QR_URL") ?? "https://wa-aira.74-208-69-191.sslip.io").replace(/\/$/, "");
const TOKEN = Deno.env.get("WHATSAPP_QR_TOKEN") ?? "";
const INSTANCIA = Deno.env.get("WHATSAPP_QR_INSTANCIA") ?? "aira";

export function whatsappConfigurado() {
  return !!TOKEN;
}

async function llamar(ruta: string, init: RequestInit = {}) {
  if (!TOKEN) throw new ErrorHttp(503, "WhatsApp no está configurado todavía en el servidor.");
  let res: Response;
  try {
    res = await fetch(`${URL_WA}${ruta}`, {
      ...init,
      headers: { apikey: TOKEN, "Content-Type": "application/json", ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ErrorHttp(502, "El servidor de WhatsApp no responde.");
  }
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detalle = datos?.response?.message;
    const texto = Array.isArray(detalle) ? detalle.join(" ") : detalle || datos?.error;
    throw new ErrorHttp(502, `WhatsApp respondió ${res.status}${texto ? `: ${texto}` : ""}`);
  }
  return datos;
}

export type EstadoWhatsApp = {
  estado: "open" | "connecting" | "close";
  numero: string | null;
  nombre: string | null;
};

export async function estadoWhatsApp(): Promise<EstadoWhatsApp> {
  const lista = await llamar(`/instance/fetchInstances?instanceName=${INSTANCIA}`);
  const inst = Array.isArray(lista) ? lista[0] : null;
  if (!inst) throw new ErrorHttp(502, "La instancia de WhatsApp de AIRA no existe en el servidor.");
  return {
    estado: inst.connectionStatus ?? "close",
    numero: inst.ownerJid ? String(inst.ownerJid).split("@")[0] : null,
    nombre: inst.profileName ?? null,
  };
}

// Pide un QR nuevo. Con número, además devuelve un código de 8 letras para
// vincular desde el teléfono sin escanear (Dispositivos vinculados → Vincular
// con número de teléfono).
export async function conectarWhatsApp(numero?: string | null) {
  const q = numero ? `?number=${encodeURIComponent(numero)}` : "";
  const r = await llamar(`/instance/connect/${INSTANCIA}${q}`);
  return { qr: r?.base64 ?? null, codigo: r?.pairingCode ?? null };
}

export async function desconectarWhatsApp() {
  await llamar(`/instance/logout/${INSTANCIA}`, { method: "DELETE" });
}

export async function enviarTexto(numero: string, texto: string): Promise<{ id: string | null }> {
  const r = await llamar(`/message/sendText/${INSTANCIA}`, {
    method: "POST",
    body: JSON.stringify({ number: numero, text: texto }),
  });
  return { id: r?.key?.id ?? null };
}
