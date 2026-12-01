// Números de WhatsApp. Puro, sin Deno ni red: lo prueba vitest.
//
// En la ficha del especialista el teléfono se escribe como cada quien lo
// escribe: "+507 6560-9158", "6560 9158", "(507) 65609158". El servidor quiere
// solo dígitos con el código de país, y los avisos que llegan traen el número
// así o como "50765609158@s.whatsapp.net". Todo pasa por aquí para poder
// compararlos.

const PAIS = "507"; // Panamá: un número de 8 dígitos sin código es local.

export function numeroWhatsApp(telefono: string | null | undefined): string | null {
  if (!telefono) return null;
  const digitos = String(telefono).replace(/\D/g, "");
  if (!digitos) return null;
  // Celular panameño escrito sin código de país.
  if (digitos.length === 8) return PAIS + digitos;
  // Con prefijo internacional 00.
  if (digitos.startsWith("00")) return digitos.slice(2);
  // Menos de 10 dígitos con código no es un número móvil de ningún país.
  if (digitos.length < 10) return null;
  return digitos;
}

// Saca el número de un JID de WhatsApp. Un JID de persona termina en
// @s.whatsapp.net; los de grupo (@g.us), difusión o @lid no son un teléfono y
// devuelven null: con @lid WhatsApp esconde el número y hay que buscarlo en
// otro campo del aviso (ver numeroDelAviso).
export function numeroDeJid(jid: string | null | undefined): string | null {
  if (!jid || !jid.endsWith("@s.whatsapp.net")) return null;
  return numeroWhatsApp(jid.split("@")[0].split(":")[0]);
}

// El remitente de un mensaje entrante. WhatsApp está migrando a
// identificadores @lid que no llevan el teléfono; cuando el aviso viene así,
// el número aparece en remoteJidAlt o senderPn. Se prueban todos.
export function numeroDelAviso(data: Record<string, any> | null | undefined): string | null {
  const key = data?.key ?? {};
  for (const candidato of [key.remoteJid, key.remoteJidAlt, key.senderPn, data?.senderPn]) {
    const n = numeroDeJid(candidato);
    if (n) return n;
  }
  return null;
}

// El texto de un mensaje, venga como venga.
export function textoDelMensaje(mensaje: Record<string, any> | null | undefined): string | null {
  if (!mensaje) return null;
  return mensaje.conversation
    ?? mensaje.extendedTextMessage?.text
    ?? mensaje.imageMessage?.caption
    ?? mensaje.videoMessage?.caption
    ?? mensaje.buttonsResponseMessage?.selectedDisplayText
    ?? mensaje.listResponseMessage?.title
    ?? null;
}
