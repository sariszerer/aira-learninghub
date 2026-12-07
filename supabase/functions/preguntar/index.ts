// Chat de dirección: "Pregunta a AIRA".
//
// Dirección escribe una pregunta ("¿quién no ha subido nada esta semana?") y
// Claude la contesta consultando los datos con dos herramientas de SOLO
// LECTURA: la actividad por especialista y la ficha de un expediente. No puede
// escribir, y no ve el contenido clínico de las sesiones: solo conteos, fechas y
// quién hizo qué.
//
// La lectura va con la sesión de quien pregunta (RLS), así que cada persona solo
// consulta lo que ya veía en la app. Los niños viajan a la IA con claves
// [N01]… y vuelven con su nombre (seudonimo.ts → crearClaves).
//
// El cálculo es el mismo de la pantalla Actividad (src/lib/actividad.js): una
// sola definición de "quién ha llenado qué", así el chat y la pantalla no pueden
// contradecirse.
//
// Permiso: reminders:manage (el de Cumplimiento y Actividad).

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { ErrorHttp, exigirPermiso, json, servir } from "../_shared/http.ts";
import { conversar, iaConfigurada, type Herramienta } from "../_shared/claude.ts";
import { crearClaves } from "../_shared/seudonimo.ts";
// @ts-ignore: módulo JS compartido con el navegador
import { calcularActividad, hoyEnPanama, rangoDe } from "../../../src/lib/actividad.js";

const MAX_MENSAJES = 12;
const MAX_TEXTO = 2000;

async function leerTodo(sb: SupabaseClient, tabla: string, columnas: string) {
  // deno-lint-ignore no-explicit-any
  const filas: any[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.from(tabla).select(columnas).order("id").range(desde, desde + 999);
    if (error) throw new ErrorHttp(500, `No se pudo leer ${tabla}: ${error.message}`);
    filas.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return filas;
}

// Todo lo que las herramientas necesitan, leído una sola vez por pregunta y
// solo si alguna herramienta se usa.
async function cargar(sb: SupabaseClient) {
  const [children, users, sessions, documents, objectives, meetings, reports, parentReports] = await Promise.all([
    leerTodo(sb, "children", "id, name, last_name, status, tipo, assigned_specialists, admission_date"),
    leerTodo(sb, "users", "id, name"),
    leerTodo(sb, "sessions", "id, child_id, specialist_id, date, attendance"),
    leerTodo(sb, "documents", "id, child_id, author_id, date"),
    leerTodo(sb, "objectives", "id, child_id, specialist_id, created_date, status"),
    leerTodo(sb, "meetings", "id, child_id, created_by, date"),
    leerTodo(sb, "evolution_reports", "id, child_id, generated_by, specialist_id, generated_date"),
    leerTodo(sb, "parent_reports", "id, child_id, generated_date"),
  ]);
  return {
    children: children.map((c) => ({
      id: c.id, name: c.name, lastName: c.last_name, status: c.status, tipo: c.tipo || "nino",
      assignedSpecialists: c.assigned_specialists || [], admissionDate: c.admission_date,
    })),
    users: users.map((u) => ({ id: u.id, name: u.name })),
    sessions: sessions.map((s) => ({ childId: s.child_id, specialistId: s.specialist_id, date: s.date, attendance: s.attendance })),
    documents: documents.map((d) => ({ childId: d.child_id, authorId: d.author_id, date: d.date })),
    objectives: objectives.map((o) => ({ childId: o.child_id, specialistId: o.specialist_id, createdDate: o.created_date, status: o.status })),
    meetings: meetings.map((m) => ({ childId: m.child_id, createdBy: m.created_by, date: m.date })),
    evolutionReports: reports.map((r) => ({ childId: r.child_id, generatedBy: r.generated_by, specialistId: r.specialist_id, generatedDate: r.generated_date })),
    parentReports: parentReports.map((r) => ({ childId: r.child_id, generatedDate: r.generated_date })),
  };
}

const SISTEMA = (hoy: string) => `Eres el asistente de dirección de AIRA Learning Hub, un centro de terapias infantiles en Panamá. Hoy es ${hoy} (hora de Panamá).
Contestas preguntas sobre quién ha registrado qué en los expedientes. Para eso tienes dos herramientas de solo lectura; úsalas siempre que la pregunta dependa de datos, y no inventes cifras.
- actividad: registros (sesiones, documentos, objetivos, minutas, reportes) por especialista y por expediente en los últimos N días.
- expediente_de_nino: la ficha de un expediente por su clave.
Reglas:
- Los niños aparecen con claves como [N07]. Cítalas tal cual; el sistema las cambia por el nombre al mostrar tu respuesta. Si la persona nombra a un niño que no puedes identificar, pídele el nombre completo.
- Un registro cuenta en la fecha que lleva (la de la sesión, la del documento), no el día en que se subió. Dilo si importa.
- No ves el contenido clínico de las sesiones ni puedes modificar nada. Si te piden algo fuera de eso (la agenda, mensajes, cambios), di con una frase qué sí puedes hacer.
- Responde en español, breve y directo, con listas cortas usando "•". Sin tablas ni markdown.`;

servir(async (req, cuerpo) => {
  const { comoUsuario } = await exigirPermiso(req, "reminders:manage");
  if (!iaConfigurada()) throw new ErrorHttp(503, "La IA no está configurada en el servidor (falta ANTHROPIC_API_KEY).");

  const crudos = Array.isArray(cuerpo.mensajes) ? cuerpo.mensajes : [];
  const mensajes = crudos
    .filter((m: { role?: string; content?: unknown }) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_MENSAJES)
    .map((m: { role: "user" | "assistant"; content: string }) => ({ role: m.role, content: m.content.slice(0, MAX_TEXTO) }));
  if (!mensajes.length || mensajes[mensajes.length - 1].role !== "user") {
    throw new ErrorHttp(400, "Escribe una pregunta.");
  }

  let datos: Awaited<ReturnType<typeof cargar>> | null = null;
  const leer = async () => (datos ??= await cargar(comoUsuario));

  // Las claves se arman con los niños que esta persona puede ver.
  const { data: visibles, error } = await comoUsuario.from("children").select("id, name, last_name").order("id").range(0, 4999);
  if (error) throw new ErrorHttp(500, "No se pudo leer a los pacientes.");
  const claves = crearClaves((visibles ?? []).map((c) => ({ id: c.id, name: c.name, lastName: c.last_name })));

  const hoy = hoyEnPanama();
  const herramientas: Herramienta[] = [
    {
      nombre: "actividad",
      descripcion: "Registros por especialista y por expediente en los últimos N días (contando hoy). Incluye, por especialista, los niños asignados sin ningún registro suyo, y los expedientes sin movimiento.",
      esquema: {
        type: "object", additionalProperties: false, required: ["dias"],
        properties: { dias: { type: "integer", description: "Días hacia atrás, de 1 a 90. Una semana son 7." } },
      },
      ejecutar: async (entrada) => {
        const dias = Math.min(90, Math.max(1, Number(entrada.dias) || 7));
        const d = await leer();
        // El nombre del niño sale ya como su clave: la IA nunca lo ve.
        const r = calcularActividad(
          { ...d, children: d.children.map((c) => ({ ...c, name: claves.clave(c.id) ?? c.id, lastName: "" })) },
          rangoDe(dias, hoy),
        );
        return {
          desde: r.desde, hasta: r.hasta, totales: r.totales,
          expedientes_vigilados: r.ninosVigilados, expedientes_sin_movimiento: r.ninosSinMovimiento,
          especialistas: r.porEspecialista.map((e: { nombre: string; conteo: unknown; total: number; asignados: number; sinRegistro: string[]; ultima: string | null }) => ({
            nombre: e.nombre, registros: e.conteo, total: e.total, ninos_asignados: e.asignados,
            ninos_sin_registro_suyo: e.sinRegistro, ultimo_registro: e.ultima,
          })),
          expedientes: r.porNino.map((n: { nombre: string; total: number; ultima: string | null; quienes: string[]; tipo: string }) => ({
            clave: n.nombre, total: n.total, ultimo_registro: n.ultima, quienes: n.quienes, tipo: n.tipo,
          })),
        };
      },
    },
    {
      nombre: "expediente_de_nino",
      descripcion: "Ficha de un expediente: estado, especialistas asignados, cuántos registros de cada tipo y fecha del último, y las últimas sesiones (fecha, especialista y asistencia).",
      esquema: {
        type: "object", additionalProperties: false, required: ["clave"],
        properties: { clave: { type: "string", description: "La clave del niño, como [N07]." } },
      },
      ejecutar: async (entrada) => {
        const id = claves.idDe(String(entrada.clave ?? ""));
        if (!id) throw new Error("Esa clave no existe entre los expedientes que puedes ver.");
        const d = await leer();
        const c = d.children.find((x) => x.id === id);
        if (!c) throw new Error("Ese expediente no está disponible.");
        const quien = (uid: string | null) => d.users.find((u) => u.id === uid)?.name ?? "Sin identificar";
        const suyos = {
          sesiones: d.sessions.filter((x) => x.childId === id),
          documentos: d.documents.filter((x) => x.childId === id),
          objetivos: d.objectives.filter((x) => x.childId === id),
          minutas: d.meetings.filter((x) => x.childId === id),
          reportes: [...d.evolutionReports.filter((x) => x.childId === id), ...d.parentReports.filter((x) => x.childId === id)],
        };
        const fecha = (x: Record<string, string>) => String(x.date ?? x.createdDate ?? x.generatedDate ?? "").slice(0, 10);
        const ultima = (xs: Record<string, string>[]) => xs.map(fecha).filter(Boolean).sort().pop() ?? null;
        return {
          clave: claves.clave(id), estado: c.status, tipo: c.tipo, ingreso: c.admissionDate,
          especialistas: c.assignedSpecialists.map(quien),
          registros: Object.fromEntries((Object.keys(suyos) as (keyof typeof suyos)[]).map((t) => [
            t, { total: suyos[t].length, ultimo: ultima(suyos[t] as unknown as Record<string, string>[]) },
          ])),
          objetivos_activos: suyos.objetivos.filter((o) => o.status !== "logrado" && o.status !== "cerrado").length,
          ultimas_sesiones: [...suyos.sesiones].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5)
            .map((s) => ({ fecha: String(s.date).slice(0, 10), especialista: quien(s.specialistId), asistencia: s.attendance })),
        };
      },
    },
  ];

  const respuesta = await conversar({
    sistema: SISTEMA(hoy),
    mensajes: mensajes.map((m: { role: "user" | "assistant"; content: string }) => ({ role: m.role, content: claves.aClaves(m.content) })),
    herramientas,
  });
  return json({ respuesta: claves.aNombres(respuesta) });
});
