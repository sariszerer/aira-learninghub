// Quién ha llenado qué en los expedientes, en un periodo.
//
// Dirección pregunta "¿quién ha subido cosas de sus niños estos días?". La
// respuesta sale de lo que el expediente ya guarda: sesiones, documentos,
// objetivos nuevos, minutas y reportes. No hay tabla nueva ni IA de por medio:
// es contar filas con fecha, y por eso el número se puede comprobar a mano.
//
// La fecha de cada registro es la de la propia fila (la de la sesión, la del
// documento), no la hora en que se subió. Una sesión del lunes registrada el
// miércoles cuenta el lunes. Es la misma vara que usa el agente de
// cumplimiento, y es la que hace comparable el periodo con la agenda.
//
// Todo con fechas en texto "AAAA-MM-DD", como semana.js: construir un Date de
// "2026-12-07" en otro huso lo corre un día y el periodo se desplaza.

import { sumarDias } from "./semana.js";

export const TIPOS_REGISTRO = [
  { clave: "sesiones", etiqueta: "Sesiones", uno: "sesión" },
  { clave: "documentos", etiqueta: "Documentos", uno: "documento" },
  { clave: "objetivos", etiqueta: "Objetivos", uno: "objetivo" },
  { clave: "minutas", etiqueta: "Minutas", uno: "minuta" },
  { clave: "reportes", etiqueta: "Reportes", uno: "reporte" },
];

const vacio = () => Object.fromEntries(TIPOS_REGISTRO.map((t) => [t.clave, 0]));
const suma = (c) => TIPOS_REGISTRO.reduce((n, t) => n + c[t.clave], 0);
const dia = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

// El centro está en Panamá: "hoy" es el de allá aunque quien mira esté en otro huso.
export function hoyEnPanama(ahora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Panama" }).format(ahora);
}

// Los últimos `dias` días contando hoy: 7 días termina hoy y empieza hace seis.
export function rangoDe(dias, hoy) {
  return { desde: sumarDias(hoy, -(dias - 1)), hasta: hoy };
}

// Cada fila de cada tabla pasa a un hecho común: quién, sobre quién, qué y cuándo.
function hechos({ sessions = [], documents = [], objectives = [], meetings = [], evolutionReports = [], parentReports = [] }) {
  const out = [];
  const poner = (clave, childId, userId, fecha) => {
    const f = dia(fecha);
    if (childId && f) out.push({ clave, childId, userId: userId || null, fecha: f });
  };
  sessions.forEach((s) => poner("sesiones", s.childId, s.specialistId, s.date));
  documents.forEach((d) => poner("documentos", d.childId, d.authorId, d.date));
  objectives.forEach((o) => poner("objetivos", o.childId, o.specialistId, o.createdDate));
  meetings.forEach((m) => poner("minutas", m.childId, m.createdBy, m.date));
  evolutionReports.forEach((r) => poner("reportes", r.childId, r.generatedBy || r.specialistId, r.generatedDate));
  // El reporte para la familia no guarda quién lo hizo: cuenta para el niño, no para una persona.
  parentReports.forEach((r) => poner("reportes", r.childId, null, r.generatedDate));
  return out;
}

const nombreDe = (u) => (u ? u.name : "Sin identificar");
const nombreNino = (c) => `${c.name} ${c.lastName || ""}`.trim();

// datos: { children, users, sessions, documents, objectives, meetings, evolutionReports, parentReports }
// rango: { desde, hasta } inclusive.
export function calcularActividad(datos, { desde, hasta }) {
  const users = new Map((datos.users || []).map((u) => [u.id, u]));
  // Solo se vigila a quien sigue en tratamiento: un expediente inactivo sin
  // movimiento no es una falta.
  const ninos = (datos.children || []).filter((c) => c.status !== "inactivo");
  const ninoPorId = new Map(ninos.map((c) => [c.id, c]));

  const todos = hechos(datos).filter((h) => ninoPorId.has(h.childId) && h.fecha <= hasta);
  const enPeriodo = todos.filter((h) => h.fecha >= desde);

  // --- Por niño -----------------------------------------------------------
  const porNino = ninos.map((c) => {
    const suyos = enPeriodo.filter((h) => h.childId === c.id);
    const conteo = vacio();
    suyos.forEach((h) => { conteo[h.clave] += 1; });
    const fechas = todos.filter((h) => h.childId === c.id).map((h) => h.fecha).sort();
    const quienes = [...new Set(suyos.map((h) => h.userId).filter(Boolean))];
    return {
      id: c.id, nombre: nombreNino(c), tipo: c.tipo || "nino",
      asignados: c.assignedSpecialists || [],
      conteo, total: suma(conteo),
      ultima: fechas.length ? fechas[fechas.length - 1] : null,
      quienes: quienes.map((id) => nombreDe(users.get(id))),
    };
  });

  // --- Por especialista ---------------------------------------------------
  // Entra quien tiene niños asignados o dejó algún registro en el periodo.
  const ids = new Set();
  ninos.forEach((c) => (c.assignedSpecialists || []).forEach((id) => ids.add(id)));
  enPeriodo.forEach((h) => { if (h.userId) ids.add(h.userId); });

  const porEspecialista = [...ids].map((id) => {
    const asignados = ninos.filter((c) => (c.assignedSpecialists || []).includes(id));
    const suyos = enPeriodo.filter((h) => h.userId === id);
    const conteo = vacio();
    suyos.forEach((h) => { conteo[h.clave] += 1; });
    // "Sin registro" es por persona: un niño con cuatro terapeutas puede tener
    // movimiento de tres y estar en blanco para la cuarta.
    const conMovimiento = new Set(suyos.map((h) => h.childId));
    const sinRegistro = asignados.filter((c) => !conMovimiento.has(c.id)).map(nombreNino);
    const fechas = todos.filter((h) => h.userId === id).map((h) => h.fecha).sort();
    return {
      id, nombre: nombreDe(users.get(id)),
      conteo, total: suma(conteo),
      asignados: asignados.length, sinRegistro,
      ultima: fechas.length ? fechas[fechas.length - 1] : null,
    };
  });

  const totales = vacio();
  enPeriodo.forEach((h) => { totales[h.clave] += 1; });

  return {
    desde, hasta,
    porNino, porEspecialista,
    totales: { ...totales, todo: suma(totales) },
    ninosSinMovimiento: porNino.filter((n) => n.total === 0).length,
    ninosVigilados: porNino.length,
  };
}

// Texto plano para pegar en WhatsApp o en un correo. Sin nombres de niños: el
// reporte sale del sistema, y lo que dirección necesita saber es quién, no sobre quién.
export function resumenEnTexto(r) {
  const lineas = [`Actividad en expedientes · ${r.desde} al ${r.hasta}`, ""];
  const orden = [...r.porEspecialista].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
  orden.forEach((e) => {
    const partes = TIPOS_REGISTRO.filter((t) => e.conteo[t.clave] > 0)
      .map((t) => `${e.conteo[t.clave]} ${e.conteo[t.clave] === 1 ? t.uno : t.etiqueta.toLowerCase()}`);
    const detalle = partes.length ? partes.join(", ") : "sin registros";
    const falta = e.sinRegistro.length ? ` · ${e.sinRegistro.length} de ${e.asignados} niños sin registro` : "";
    lineas.push(`• ${e.nombre}: ${detalle}${falta}`);
  });
  lineas.push("", `${r.ninosSinMovimiento} de ${r.ninosVigilados} expedientes sin ningún movimiento en el periodo.`);
  return lineas.join("\n");
}
