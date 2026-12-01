// Sugerencias clínicas de IA para un paciente, a partir de sus sesiones y
// objetivos registrados.
//
// Quién: suggestion:generate, y además tiene que poder ver a ESE niño
// (can_see_child, la misma regla que RLS). Una especialista solo pide
// sugerencias de sus pacientes.
//
// Qué viaja a la IA: edad, especialidades, motivo de consulta, objetivos y las
// últimas sesiones, con el nombre del niño y de su familia sustituidos por
// "el niño" (seudonimo.ts). No viajan nombre, apellidos, fecha de nacimiento,
// colegio ni contactos.
//
// La IA propone y no decide: todo se guarda como 'pendiente' y entra al plan
// solo si alguien del equipo pulsa "Incluir" (ver sugerencias_clinicas).

import { clienteServicio, ErrorHttp, exigirPermiso, json, servir } from "../_shared/http.ts";
import { pedirResultado } from "../_shared/claude.ts";
import { seudonimizar } from "../_shared/seudonimo.ts";

const SISTEMA = `Eres una asesora clínica del equipo de AIRA Learning Hub, un centro de terapias infantiles en Ciudad de Panamá (terapia ocupacional, fonoaudiología, psicología, psicopedagogía, desarrollo, funciones ejecutivas y pautas de crianza con enfoque Conscious Discipline).

Recibes el expediente seudonimizado de un paciente: sus objetivos y las notas de sus últimas sesiones. Tu trabajo es proponer al equipo terapéutico sugerencias concretas y útiles:
- objetivos nuevos o reformulados (medibles, alcanzables en 8-12 semanas);
- estrategias o actividades para las próximas sesiones;
- pautas para la familia;
- evaluaciones que convendría hacer;
- derivaciones o trabajo interdisciplinario.

Reglas:
- Apóyate SOLO en lo registrado. Cada sugerencia indica en "fundamento" en qué sesiones u objetivos se basa (por fecha). Si los datos no alcanzan para algo, no lo inventes.
- No diagnostiques. Son propuestas para que un profesional las valore.
- No repitas objetivos que ya existen ni sugerencias ya descartadas.
- Escribe en español, claro y profesional, sin rodeos. De 3 a 6 sugerencias, ordenadas por importancia.`;

const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["sugerencias"],
  properties: {
    sugerencias: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["tipo", "area", "titulo", "detalle", "fundamento", "prioridad"],
        properties: {
          tipo: { type: "string", enum: ["objetivo", "estrategia", "familia", "evaluacion", "derivacion"] },
          area: { type: "string", description: "Área terapéutica, p. ej. Lenguaje, Motricidad fina, Regulación emocional" },
          titulo: { type: "string", description: "Una línea. Si es un objetivo, redactado como objetivo." },
          detalle: { type: "string", description: "Qué hacer y cómo, en 2-5 frases." },
          fundamento: { type: "string", description: "En qué sesiones u objetivos se apoya, con fechas." },
          prioridad: { type: "string", enum: ["alta", "media", "baja"] },
        },
      },
    },
  },
};

type Sugerencia = { tipo: string; area: string; titulo: string; detalle: string; fundamento: string; prioridad: string };

servir(async (req, cuerpo) => {
  const { perfil, comoUsuario } = await exigirPermiso(req, "suggestion:generate");
  const childId = String(cuerpo.child_id ?? "");
  if (!childId) throw new ErrorHttp(400, "Falta el paciente");

  const { data: puedeVer } = await comoUsuario.rpc("can_see_child", { cid: childId });
  if (!puedeVer) throw new ErrorHttp(403, "No tienes acceso a este paciente");

  const sb = clienteServicio();
  const [{ data: nino }, { data: objetivos }, { data: sesiones }, { data: previas }, { data: equipo }] = await Promise.all([
    sb.from("children").select("name, last_name, birth_date, specialties, referral_reason, parent_contact, tipo").eq("id", childId).single(),
    sb.from("objectives").select("name, area, status, methodology, gas_baseline, gas_target, gas_current, created_date").eq("child_id", childId),
    sb.from("sessions").select("date, specialty, duration, attendance, activities, observation, next_steps, objectives_worked, specialist_id")
      .eq("child_id", childId).order("date", { ascending: false }).limit(30),
    sb.from("sugerencias_clinicas").select("titulo, estado").eq("child_id", childId).in("estado", ["pendiente", "descartada"]),
    sb.from("users").select("id, specialty"),
  ]);
  if (!nino) throw new ErrorHttp(404, "No se encontró el paciente");
  if (!sesiones?.length) throw new ErrorHttp(400, "Este paciente todavía no tiene sesiones registradas: no hay en qué basar sugerencias.");

  // Nombres que no deben salir: el niño y quien figure como contacto familiar.
  const contacto = (nino.parent_contact ?? {}) as Record<string, unknown>;
  const nombres = [nino.name, nino.last_name, ...Object.values(contacto).filter((v) => typeof v === "string") as string[]]
    .filter((v) => v && !/[@\d]/.test(v)); // fuera correos y teléfonos: no son nombres
  const limpio = (t: unknown) => seudonimizar(typeof t === "string" ? t : t ? JSON.stringify(t) : "", nombres);

  const edad = nino.birth_date
    ? Math.floor((Date.now() - Date.parse(nino.birth_date)) / (365.25 * 86_400_000))
    : null;
  const especialidadDe = new Map((equipo ?? []).map((u) => [u.id, u.specialty]));

  const expediente = [
    `PACIENTE: ${nino.tipo === "acudiente" ? "adulto acudiente" : "niño"}${edad != null ? `, ${edad} años` : ""}.`,
    `Especialidades que recibe: ${(nino.specialties ?? []).join(", ") || "sin indicar"}.`,
    `Motivo de consulta: ${limpio(nino.referral_reason) || "sin indicar"}.`,
    "",
    "OBJETIVOS ACTUALES:",
    ...(objetivos ?? []).map((o) =>
      `- [${o.status}] (${o.area || "General"}) ${limpio(o.name)}${o.methodology ? ` · Metodología: ${limpio(o.methodology)}` : ""}${o.gas_current != null ? ` · GAS actual ${o.gas_current} (meta ${o.gas_target ?? 0})` : ""}`),
    "",
    `ÚLTIMAS ${sesiones.length} SESIONES (más reciente primero):`,
    ...sesiones.map((s) => [
      `## ${s.date} · ${s.specialty || especialidadDe.get(s.specialist_id) || "sesión"} · ${s.duration ?? "?"} min · ${s.attendance === "asistio" ? "asistió" : s.attendance}`,
      s.activities?.length ? `Actividades: ${limpio(s.activities)}` : "",
      s.observation ? `Observación: ${limpio(s.observation)}` : "",
      s.next_steps ? `Próximos pasos: ${limpio(s.next_steps)}` : "",
    ].filter(Boolean).join("\n")),
    "",
    previas?.length ? `YA PROPUESTO (no repetir):\n${previas.map((p) => `- ${p.titulo} (${p.estado})`).join("\n")}` : "",
  ].join("\n");

  const { sugerencias } = await pedirResultado<{ sugerencias: Sugerencia[] }>({
    sistema: SISTEMA,
    prompt: `${expediente}\n\nPropón tus sugerencias y entrégalas con la herramienta guardar_sugerencias.`,
    herramienta: {
      nombre: "guardar_sugerencias",
      descripcion: "Entrega las sugerencias clínicas para el equipo.",
      esquema: ESQUEMA,
    },
    esfuerzo: "high",
  });

  const filas = (sugerencias ?? []).slice(0, 8).map((s) => ({
    child_id: childId,
    tipo: s.tipo, area: s.area, titulo: s.titulo, detalle: s.detalle, fundamento: s.fundamento,
    prioridad: ["alta", "media", "baja"].includes(s.prioridad) ? s.prioridad : "media",
    generado_por: perfil.id,
  }));
  if (!filas.length) return json({ sugerencias: [] });

  const { data, error } = await sb.from("sugerencias_clinicas").insert(filas).select("*");
  if (error) throw new ErrorHttp(500, "No se pudieron guardar las sugerencias: " + error.message);
  return json({ sugerencias: data });
});
