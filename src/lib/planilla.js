/**
 * [INPUT]: depende de sumarDias de ./semana.js y de tienePdf de ./adjuntos.js
 * [OUTPUT]: exporta CONFIG_INICIAL, quincenaDe, quincenaVecina, faltaEnSesion, faltaEnEvaluacion,
 *           TIPOS_COBRO, TIPOS_DE_SESION, TIPOS_DE_EVALUACION, reglaDe, montoDe, tarifasQueAplican, diaDePago, quincenaAPagar, pendientesDeExpediente, itemsDePlanilla, resumenPorTerapeuta, lineasParaCerrar, dinero, planillaEnCsv
 * [POS]: unico sitio donde se decide que se paga y cuanto. MiQuincena y PlanillaPanel solo pintan lo que sale de aqui.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import { sumarDias } from "./semana.js";
import { tienePdf } from "./adjuntos.js";

// ── Reglas ──────────────────────────────────────────────────────────────────
// Cifras de Sarita (28/12/2026). Todas se editan desde la pantalla Planilla;
// esto es solo con lo que arranca. Quien tiene otro porcentaje u otros precios
// (psicologia, fonoaudiologia, Integracion Sensorial y TO) los lleva en su fila
// de planilla_personas. Un tipo sin precio no le aplica a esa persona.
export const CONFIG_INICIAL = {
  porcentaje: 35,
  tarifas: { paquete: 55, individual: 60, evaluacion: 100 },
  // Nada anterior a esta fecha entra: lo anterior ya se pago por fuera, y sin
  // este corte la primera planilla pagaria meses de historia otra vez.
  inicio: "2027-01-01",
};

export const TIPOS_COBRO = {
  paquete: "Paquete", individual: "Individual",
  evaluacion: "Evaluación", evaluacion_is: "Evaluación IS y TO",
};
export const TIPOS_DE_SESION = ["paquete", "individual"];
export const TIPOS_DE_EVALUACION = ["evaluacion", "evaluacion_is"];

// Lo general, con lo propio de cada persona encima.
export function reglaDe(specialistId, config, personas = []) {
  const p = personas.find((x) => x.userId === specialistId);
  return {
    porcentaje: Number(p?.porcentaje ?? config.porcentaje),
    tarifas: { ...config.tarifas, ...p?.tarifas },
  };
}

// ── Quincenas ───────────────────────────────────────────────────────────────
// 1–15 y 16–fin de mes. Todo en texto AAAA-MM-DD, como semana.js.
export function quincenaDe(fecha) {
  const [a, m, d] = fecha.split("-").map(Number);
  const mm = String(m).padStart(2, "0");
  if (d <= 15) return { desde: `${a}-${mm}-01`, hasta: `${a}-${mm}-15` };
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${a}-${mm}-16`, hasta: `${a}-${mm}-${ultimo}` };
}

export function quincenaVecina(q, paso) {
  return quincenaDe(paso < 0 ? sumarDias(q.desde, -1) : sumarDias(q.hasta, 1));
}

// Se paga el 15 y el 30. En febrero, el ultimo dia. Lo del 31 pasa a la siguiente.
export const diaDePago = (q) => q.hasta.replace(/-31$/, "-30");

// La quincena que administracion tiene que pagar hoy.
export function quincenaAPagar(hoy) {
  const q = quincenaDe(hoy);
  return hoy >= diaDePago(q) ? q : quincenaVecina(q, -1);
}

// ── Qué está completo ───────────────────────────────────────────────────────
// Una sesion dada esta completa con todas las partes del registro. Si el
// paciente no vino no hay nada que escribir: la asistencia basta, y se cobra.
const PARTES_DE_SESION = [
  ["objetivos", (s) => (s.objectivesWorked || []).length],
  ["actividades", (s) => (s.activities || []).some((a) => a.trim())],
  ["nota", (s) => (s.observation || "").trim()],
  ["recomendaciones", (s) => (s.nextSteps || "").trim()],
];

export function faltaEnSesion(s) {
  if (s.attendance === "no_show") return [];
  return PARTES_DE_SESION.filter(([, esta]) => !esta(s)).map(([nombre]) => nombre);
}

// Cancelada y reprogramada no se cobran.
const SE_COBRA = new Set(["asistio", "no_show"]);

const conContenido = (doc) =>
  !!(doc?.notes || "").trim() || tienePdf(doc?.fields) ||
  Object.entries(doc?.fields || {}).some(([k, v]) => k !== "isForm" && typeof v === "string" && v.trim());

export function tieneAnamnesis(childId, documents = []) {
  return documents.some((d) => d.childId === childId && d.type === "anamnesis" && conContenido(d));
}

// Una evaluacion esta completa cuando su PDF esta subido en Evaluaciones.
export function faltaEnEvaluacion(doc) {
  return tienePdf(doc.fields) ? [] : ["PDF"];
}

// Lo que se le debe al expediente y no es de una sesion. Se muestra, no se paga.
export function pendientesDeExpediente(child, documents = [], objectives = []) {
  const falta = [];
  if (!tieneAnamnesis(child.id, documents)) falta.push("anamnesis");
  if (!documents.some((d) => d.childId === child.id && d.type === "plan_trabajo")) falta.push("plan de trabajo");
  if (!objectives.some((o) => o.childId === child.id)) falta.push("objetivos");
  return falta;
}

// ── Los conceptos ───────────────────────────────────────────────────────────
const centavos = (n) => Math.round(n * 100) / 100;
export const montoDe = (base, porcentaje) => centavos((base * porcentaje) / 100);

// Lo que le aplica a una persona, con su parte. Paquete e individual al mismo
// precio son una sola sesion para quien lo lee.
export function tarifasQueAplican({ porcentaje, tarifas }) {
  const sesiones = tarifas.paquete === tarifas.individual
    ? [["Sesión", tarifas.paquete]]
    : [["Sesión de paquete", tarifas.paquete], ["Sesión individual", tarifas.individual]];
  return [...sesiones, ["Evaluación", tarifas.evaluacion], ["Evaluación de Integración Sensorial y TO", tarifas.evaluacion_is]]
    .filter(([, base]) => base != null)
    .map(([nombre, base]) => ({ nombre, base, monto: montoDe(base, porcentaje) }));
}
const nombreNino = (c) => (c ? `${c.name} ${c.lastName || ""}`.trim() : "Paciente borrado");

export const refDe = (tipo, id) => `${tipo}:${id}`;

// Cada sesion cobrable (asistida o no-show) y cada evaluacion desde `inicio`, con su monto y estado:
//   pagada      — ya salio en una planilla cerrada
//   excluida    — administracion dijo que no se paga
//   incompleta  — falta algo por registrar (la terapeuta)
//   por_cobrar  — completa; falta que administracion confirme el cobro
//   lista       — completa y cobrada: entra en la proxima planilla
export function itemsDePlanilla(datos, config = CONFIG_INICIAL) {
  const { sessions = [], documents = [], children = [], cobros = [], lineas = [], personas = [], tiposDeNino = [] } = datos;
  const nino = new Map(children.map((c) => [c.id, c]));
  const cobro = new Map(cobros.map((c) => [c.ref, c]));
  const pagada = new Map(lineas.map((l) => [l.ref, l]));
  const tipoDeNino = new Map(tiposDeNino.map((t) => [t.childId, t.tipoCobro]));

  const armar = ({ tipo, registro, specialistId, fecha, falta, avisos }) => {
    const ref = refDe(tipo, registro.id);
    const marca = cobro.get(ref) || {};
    const { porcentaje, tarifas } = reglaDe(specialistId, config, personas);
    const tipos = (tipo === "sesion" ? TIPOS_DE_SESION : TIPOS_DE_EVALUACION).filter((t) => tarifas[t] != null);
    // Manda lo que marco administracion; despues, lo que dice el registro. Un
    // tipo que a esta persona no le aplica cae en el primero.
    const elegido = marca.tipoCobro || (tipo === "sesion" ? tipoDeNino.get(registro.childId) : registro.fields?.tipoEvaluacion);
    const tipoCobro = tipos.includes(elegido) ? elegido : tipos[0];
    const yaPagada = pagada.get(ref);
    const base = tarifas[tipoCobro];
    const estado = yaPagada ? "pagada"
      : marca.excluida ? "excluida"
      : falta.length ? "incompleta"
      : marca.cobrada ? "lista" : "por_cobrar";
    return {
      ref, tipo, registro, specialistId, fecha, estado, falta, avisos,
      childId: registro.childId, nombreNino: nombreNino(nino.get(registro.childId)),
      tipoCobro, tipos, base, porcentaje,
      // Lo pagado muestra lo que se pago, aunque las tarifas cambien despues.
      monto: yaPagada ? Number(yaPagada.monto) : montoDe(base, porcentaje),
      cobrada: !!marca.cobrada, excluida: !!marca.excluida,
      // Lo que se eligio a mano para ESTE concepto. Se guarda aparte de
      // tipoCobro para que confirmar un cobro no congele el tipo del nino.
      tipoMarcado: marca.tipoCobro || null,
    };
  };

  const dadas = sessions.filter((s) =>
    s.specialistId && s.date >= config.inicio && SE_COBRA.has(s.attendance || "asistio"));
  // Dos registros del mismo nino, dia y persona casi siempre son un doble clic.
  const veces = new Map();
  for (const s of dadas) {
    const k = `${s.childId}|${s.date}|${s.specialistId}`;
    veces.set(k, (veces.get(k) || 0) + 1);
  }
  const evaluaciones = documents.filter((d) => d.type === "evaluacion" && d.authorId && d.date >= config.inicio);
  const diasDeEvaluacion = new Set(evaluaciones.map((d) => `${d.childId}|${d.date}|${d.authorId}`));

  const deSesiones = dadas.map((s) => {
    const k = `${s.childId}|${s.date}|${s.specialistId}`;
    const avisos = [];
    if (veces.get(k) > 1) avisos.push("posible duplicada");
    if (diasDeEvaluacion.has(k)) avisos.push("mismo día que una evaluación");
    if (s.attendance === "no_show") avisos.push("no asistió");
    if (s.modalidad) avisos.push(s.modalidad);
    return armar({ tipo: "sesion", registro: s, specialistId: s.specialistId, fecha: s.date, falta: faltaEnSesion(s), avisos });
  });
  // Varios archivos de una misma evaluacion no son varias evaluaciones.
  const cerca = (a, b) => a.id !== b.id && a.childId === b.childId && a.authorId === b.authorId &&
    a.date <= sumarDias(b.date, 30) && b.date <= sumarDias(a.date, 30);
  const deEvaluaciones = evaluaciones.map((d) => armar({
    tipo: "evaluacion", registro: d, specialistId: d.authorId, fecha: d.date, falta: faltaEnEvaluacion(d),
    avisos: evaluaciones.some((o) => cerca(d, o)) ? ["posible duplicada"] : [],
  }));

  return [...deSesiones, ...deEvaluaciones].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// ── Resumen ─────────────────────────────────────────────────────────────────
const suma = (items) => ({ n: items.length, monto: centavos(items.reduce((t, i) => t + i.monto, 0)) });

// Lo abierto de una persona hasta el fin de la quincena. Lo que quedo atras sin
// pagar entra tambien: registrar tarde atrasa el pago, no lo pierde.
export function resumenPorTerapeuta(items, specialistId, hasta) {
  const suyos = items.filter((i) => i.specialistId === specialistId && i.fecha <= hasta);
  const en = (estado) => suyos.filter((i) => i.estado === estado);
  const listas = en("lista"), porCobrar = en("por_cobrar"), incompletas = en("incompleta");
  return {
    listas, porCobrar, incompletas, excluidas: en("excluida"),
    total: { lista: suma(listas), porCobrar: suma(porCobrar), incompleta: suma(incompletas) },
  };
}

// Lo que se congela al cerrar: solo lo completo y cobrado.
export function lineasParaCerrar(items, specialistIds, hasta) {
  const quienes = new Set(specialistIds);
  return items
    .filter((i) => i.estado === "lista" && i.fecha <= hasta && quienes.has(i.specialistId))
    .map((i) => ({
      ref: i.ref, specialist_id: i.specialistId, tipo: i.tipo, child_id: i.childId,
      fecha: i.fecha, concepto: `${i.nombreNino} · ${TIPOS_COBRO[i.tipoCobro]}`,
      base: i.base, porcentaje: i.porcentaje, monto: i.monto,
    }));
}

export const dinero = (n) => `$${Number(n || 0).toFixed(2)}`;

// CSV para contabilidad. Un nombre que empiece por = + - @ se neutraliza: Excel
// lo ejecutaria como formula.
export function planillaEnCsv(filas) {
  const celda = (v) => {
    let t = String(v ?? "");
    if (/^[=+\-@]/.test(t)) t = `'${t}`;
    return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return filas.map((f) => f.map(celda).join(",")).join("\n");
}
