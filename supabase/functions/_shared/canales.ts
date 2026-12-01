// Correo y llamada para el agente de cumplimiento. WhatsApp vive en
// whatsappQr.ts.
//
// Los dos son opcionales y se encienden solos al poner sus secretos:
//   correo  → RESEND_API_KEY + CORREO_REMITENTE ("AIRA <avisos@dominio>")
//   llamada → TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_NUMERO
// Sin ellos, el agente registra el recordatorio como "omitido" con el motivo,
// en vez de fallar: que falte un canal no debe frenar los demás.

export function correoConfigurado() {
  return !!(Deno.env.get("RESEND_API_KEY") && Deno.env.get("CORREO_REMITENTE"));
}

export function llamadaConfigurada() {
  return !!(Deno.env.get("TWILIO_ACCOUNT_SID") && Deno.env.get("TWILIO_AUTH_TOKEN") && Deno.env.get("TWILIO_NUMERO"));
}

export async function enviarCorreo(para: string, asunto: string, texto: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: Deno.env.get("CORREO_REMITENTE"), to: [para], subject: asunto, text: texto }),
  });
  if (!res.ok) throw new Error(`El correo falló (${res.status}): ${(await res.text()).slice(0, 200)}`);
}

// Llamada con voz sintética. El texto se lee una vez y se repite, porque la
// primera frase suele perderse mientras la persona se acerca el teléfono.
export async function llamar(numeroE164: string, texto: string) {
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID")!;
  const seguro = texto.replace(/[<>&]/g, " ");
  const twiml = `<Response><Say language="es-MX" voice="Polly.Mia">${seguro}</Say><Pause length="1"/><Say language="es-MX" voice="Polly.Mia">${seguro}</Say></Response>`;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(`${sid}:${Deno.env.get("TWILIO_AUTH_TOKEN")}`),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: numeroE164, From: Deno.env.get("TWILIO_NUMERO")!, Twiml: twiml }),
  });
  if (!res.ok) throw new Error(`La llamada falló (${res.status}): ${(await res.text()).slice(0, 200)}`);
}
