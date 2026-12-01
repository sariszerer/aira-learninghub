// Pantalla de conexión de WhatsApp: estado, QR, código de vinculación,
// desconectar y mensaje de prueba.
//
// Solo con whatsapp:manage. Vincular un teléfono a esta sesión equivale a
// darle al sistema el WhatsApp del centro, así que no es algo que pueda hacer
// cualquiera con cuenta.

import { clienteServicio, ErrorHttp, exigirPermiso, json, servir } from "../_shared/http.ts";
import {
  conectarWhatsApp, desconectarWhatsApp, enviarTexto, estadoWhatsApp, whatsappConfigurado,
} from "../_shared/whatsappQr.ts";
import { numeroWhatsApp } from "../_shared/telefono.ts";

servir(async (req, cuerpo) => {
  const { perfil } = await exigirPermiso(req, "whatsapp:manage");
  const accion = String(cuerpo.accion ?? "estado");

  if (!whatsappConfigurado()) {
    return json({ configurado: false, estado: "close", numero: null, nombre: null });
  }

  switch (accion) {
    case "estado":
      return json({ configurado: true, ...(await estadoWhatsApp()) });

    case "conectar": {
      const actual = await estadoWhatsApp();
      if (actual.estado === "open") return json({ configurado: true, ...actual });
      const numero = cuerpo.numero ? numeroWhatsApp(String(cuerpo.numero)) : null;
      const { qr, codigo } = await conectarWhatsApp(numero);
      return json({ configurado: true, estado: "connecting", qr, codigo });
    }

    case "desconectar":
      await desconectarWhatsApp();
      return json({ configurado: true, estado: "close", numero: null, nombre: null });

    case "probar": {
      // A sí misma: es la única forma de probar sin escribirle a otra persona
      // sin su permiso.
      const numero = numeroWhatsApp(perfil.telefono);
      if (!numero) {
        throw new ErrorHttp(400, "Pon tu teléfono en tu ficha de especialista para recibir la prueba.");
      }
      const texto = `Prueba de AIRA Learning Hub: la conexión de WhatsApp funciona. (${perfil.name})`;
      const { id } = await enviarTexto(numero, texto);
      await clienteServicio().from("whatsapp_envios").insert({
        user_id: perfil.id, numero, motivo: "prueba", texto, mensaje_id: id, ok: true,
      });
      return json({ enviado: true, numero });
    }

    default:
      throw new ErrorHttp(400, "Acción no reconocida");
  }
});
