// Agente de cumplimiento: recuerda a cada terapeuta las sesiones que dio y no
// registró, subiendo de canal con los días (ver migrations/2026-12-01-recordatorios.sql).
//
// Lo llaman dos:
//  - pg_cron, cada noche, con la cabecera x-aira-cron (AIRA_CRON_TOKEN).
//  - El panel de Cumplimiento, con la sesión de alguien con reminders:manage.
//    Desde el panel se puede "simular": calcula todo y no envía nada. Es lo que
//    hay que mirar antes de encender el agente.
//
// Va sin verify_jwt porque el cron no tiene sesión; la autorización la hace la
// propia función con una de las dos vías.
//
// Idempotente: la tabla recordatorios tiene unique(evento, nivel, canal) y
// antes de enviar se mira qué ya salió. Correrla dos veces la misma noche no
// manda dos veces el mismo aviso.

import { clienteServicio, ErrorHttp, esCron, exigirPermiso, json, servir } from "../_shared/http.ts";
import { eventosDelCalendario, leerCuenta } from "../_shared/google.ts";
import { enviarTexto, estadoWhatsApp, whatsappConfigurado } from "../_shared/whatsappQr.ts";
import { correoConfigurado, enviarCorreo, llamadaConfigurada, llamar } from "../_shared/canales.ts";
import { numeroWhatsApp } from "../_shared/telefono.ts";
import {
  mensajeDireccion, mensajeRecordatorio, nivelQueToca, sesionesPendientes, type Pendiente,
} from "../_shared/cumplimiento.ts";

type Config = { activo: boolean; dias: number[]; dias_atras: number; desde: string };
type Fila = {
  specialist_id: string; evento_id: string; child_id: string | null; fecha: string; hora: string;
  nivel: number; canal: string; estado: string; detalle: string | null;
};

servir(async (req, cuerpo) => {
  const desdeCron = esCron(req);
  if (!desdeCron) await exigirPermiso(req, "reminders:manage");
  const simular = !desdeCron && cuerpo.simular !== false;

  const sb = clienteServicio();
  const { data: cfgFila } = await sb.from("agente_config").select("valor").eq("clave", "recordatorios").single();
  const cfg = (cfgFila?.valor ?? {}) as Config;
  if (desdeCron && !cfg.activo) return json({ apagado: true });

  // ── Datos ───────────────────────────────────────────────────────────────
  const ahora = new Date();
  const atras = new Date(ahora.getTime() - (cfg.dias_atras ?? 14) * 86_400_000);
  const desde = [cfg.desde ?? "", atras.toLocaleDateString("en-CA", { timeZone: "America/Panama" })].sort()[1];

  const cuenta = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
  if (!cuenta) throw new ErrorHttp(503, "El calendario no está configurado en el servidor.");
  const eventos = await eventosDelCalendario(leerCuenta(cuenta), `${desde}T00:00:00-05:00`, ahora.toISOString());

  const [{ data: equipo }, { data: ninos }, { data: sesiones }, { data: yaEnviados }] = await Promise.all([
    sb.from("users").select("id, name, alias_agenda, telefono, whatsapp_opt_in, email, role, activo"),
    sb.from("children").select("id, name, last_name, assigned_specialists"),
    sb.from("sessions").select("child_id, specialist_id, con_especialista, date").gte("date", desde),
    sb.from("recordatorios").select("evento_id, nivel, canal, estado").gte("fecha", desde),
  ]);
  const activos = (equipo ?? []).filter((u) => u.activo !== false);

  const { pendientes, sinIdentificar } = sesionesPendientes({
    eventos, equipo: activos, ninos: ninos ?? [], sesiones: sesiones ?? [], ahora, desde,
  });

  // ── Qué toca enviar ─────────────────────────────────────────────────────
  // Solo cuenta lo que salió. Lo omitido (WhatsApp caído, canal sin configurar)
  // y lo fallido se vuelve a intentar la noche siguiente.
  const salio = new Set((yaEnviados ?? []).filter((r) => r.estado === "enviado")
    .map((r) => `${r.evento_id}|${r.nivel}|${r.canal}`));

  // Por terapeuta y nivel: un solo mensaje con todas sus sesiones de ese nivel.
  const grupos = new Map<string, { specialist_id: string; nivel: 1 | 2 | 3; items: Pendiente[] }>();
  for (const p of pendientes) {
    const nivel = nivelQueToca(p.dias, cfg.dias);
    if (!nivel) continue;
    const clave = `${p.specialist_id}|${nivel}`;
    if (!grupos.has(clave)) grupos.set(clave, { specialist_id: p.specialist_id, nivel, items: [] });
    grupos.get(clave)!.items.push(p);
  }

  const canalesDe = (nivel: number) =>
    ["whatsapp", ...(nivel >= 2 ? ["correo"] : []), ...(nivel >= 3 ? ["llamada", "direccion"] : [])];

  const plan = [...grupos.values()].map((g) => {
    const persona = activos.find((u) => u.id === g.specialist_id)!;
    return {
      ...g, persona,
      canales: canalesDe(g.nivel).map((canal) => ({
        canal, items: g.items.filter((i) => !salio.has(`${i.evento_id}|${g.nivel}|${canal}`)),
      })).filter((c) => c.items.length),
    };
  }).filter((g) => g.canales.length);

  const resumen = {
    pendientes: pendientes.length,
    sinIdentificar,
    plan: plan.map((g) => ({
      specialist_id: g.specialist_id, nombre: g.persona.name, nivel: g.nivel,
      sesiones: g.items.map((i) => ({ fecha: i.fecha, hora: i.hora, child_id: i.child_id, dias: i.dias })),
      canales: g.canales.map((c) => c.canal),
    })),
  };
  if (simular) return json({ simulado: true, activo: !!cfg.activo, ...resumen });

  // ── Envío ───────────────────────────────────────────────────────────────
  const waAbierto = whatsappConfigurado() && (await estadoWhatsApp().catch(() => null))?.estado === "open";
  const direccion = activos.filter((u) => u.role === "admin" && u.whatsapp_opt_in && numeroWhatsApp(u.telefono));
  const filas: Fila[] = [];

  for (const g of plan) {
    const p = g.persona;
    const wa = p.whatsapp_opt_in ? numeroWhatsApp(p.telefono) : null;
    for (const { canal, items } of g.canales) {
      const sesionesTxt = items.map((i) => ({ fecha: i.fecha, hora: i.hora }));
      let estado = "enviado";
      let detalle: string | null = null;
      try {
        if (canal === "whatsapp") {
          if (!wa) throw new Omitido("Sin teléfono o sin aceptar avisos por WhatsApp");
          if (!waAbierto) throw new Omitido("WhatsApp del centro desconectado");
          const texto = mensajeRecordatorio(g.nivel, p.name, sesionesTxt);
          const { id } = await enviarTexto(wa, texto);
          await sb.from("whatsapp_envios").insert({ user_id: p.id, numero: wa, motivo: "recordatorio", texto, mensaje_id: id });
        } else if (canal === "correo") {
          if (!correoConfigurado()) throw new Omitido("Correo no configurado en el servidor");
          if (!p.email) throw new Omitido("Sin correo en la ficha");
          await enviarCorreo(p.email, "Sesiones pendientes de registrar en AIRA", mensajeRecordatorio(g.nivel, p.name, sesionesTxt));
        } else if (canal === "llamada") {
          if (!llamadaConfigurada()) throw new Omitido("Llamadas no configuradas en el servidor");
          if (!wa) throw new Omitido("Sin teléfono en la ficha");
          await llamar(`+${wa}`, `Hola ${p.name.split(" ")[0]}. Te llamamos de AIRA Learning Hub. Tienes ${items.length === 1 ? "una sesión" : `${items.length} sesiones`} sin registrar desde hace varios días. Por favor regístralas hoy. Gracias.`);
        } else if (canal === "direccion") {
          if (!waAbierto) throw new Omitido("WhatsApp del centro desconectado");
          if (!direccion.length) throw new Omitido("Nadie de dirección con teléfono y avisos aceptados");
          const texto = mensajeDireccion(p.name, sesionesTxt);
          for (const d of direccion) {
            const n = numeroWhatsApp(d.telefono)!;
            const { id } = await enviarTexto(n, texto);
            await sb.from("whatsapp_envios").insert({ user_id: d.id, numero: n, motivo: "recordatorio", texto, mensaje_id: id });
          }
        }
      } catch (e) {
        estado = e instanceof Omitido ? "omitido" : "fallido";
        detalle = (e as Error).message;
      }
      for (const i of items) {
        filas.push({
          specialist_id: p.id, evento_id: i.evento_id, child_id: i.child_id, fecha: i.fecha, hora: i.hora,
          nivel: g.nivel, canal, estado, detalle,
        });
      }
    }
  }

  if (filas.length) {
    // Lo omitido o fallido que se reintenta sobrescribe su fila.
    const { error } = await sb.from("recordatorios").upsert(filas, { onConflict: "specialist_id,evento_id,nivel,canal" });
    if (error) console.error("No se pudieron guardar los recordatorios:", error.message);
  }

  return json({
    simulado: false, ...resumen,
    enviados: filas.filter((f) => f.estado === "enviado").length,
    omitidos: filas.filter((f) => f.estado === "omitido").length,
    fallidos: filas.filter((f) => f.estado === "fallido").length,
  });
});

class Omitido extends Error {}
