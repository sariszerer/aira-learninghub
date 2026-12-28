// Qué sesiones se dieron y no se registraron. Puro: sin red ni base. Lo usa la
// función recordatorios y lo prueba vitest (cumplimiento.test.ts). El navegador
// también lo importa (src/pagos/datos.js): no añadir APIs de Deno.
//
// La agenda del centro no tiene un campo de terapeuta ni de paciente: todo va
// en el título, "Niño - Terapeuta" ("Haim - Sarita", "Asher - Mavi"). Leerlo es
// frágil, así que la regla es PRECISIÓN ANTES QUE COBERTURA: si un título no se
// entiende sin dudas (terapeuta o niño ambiguos o desconocidos), no se le
// reclama nada a nadie; va a la lista "sin identificar" del panel, donde
// dirección lo ve y puede corregir el título o el apodo. Un recordatorio
// equivocado a una terapeuta que sí registró quema la confianza en el sistema
// mucho más rápido que uno que falta.
//
// estaCancelada/fechaDe/horaDe repiten la lógica de src/lib/agenda.js a
// propósito: las funciones edge no pueden importar del frontend (se despliegan
// solas). Si cambia una regla allí, cambia aquí.

export const ZONA = "America/Panama";

export type Evento = {
  id: string;
  summary?: string;
  description?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  organizer?: { responseStatus?: string };
};
export type Persona = { id: string; name: string; alias_agenda?: string[] | null };
export type Nino = { id: string; name: string; last_name?: string | null; assigned_specialists?: string[] | null };
export type Sesion = { child_id: string; specialist_id: string; con_especialista?: string | null; date: string };

export type Pendiente = {
  evento_id: string;
  fecha: string;          // AAAA-MM-DD, hora de Panamá
  hora: string;           // "3:00 PM"
  specialist_id: string;
  child_id: string;
  dias: number;           // días desde la sesión hasta hoy
};
export type SinIdentificar = { evento_id: string; fecha: string; titulo: string; motivo: string };

export function normalizar(s: string | null | undefined) {
  return String(s ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim();
}

export function estaCancelada(ev: Evento) {
  if (ev.status === "cancelled") return true;
  if (ev.organizer?.responseStatus === "declined") return true;
  return `${ev.summary ?? ""} ${ev.description ?? ""}`.toUpperCase().includes("CANCEL");
}

export function fechaDe(iso: string) {
  if (!iso.includes("T")) return iso.slice(0, 10);
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: ZONA });
}

export function horaDe(iso: string) {
  if (!iso.includes("T")) return "";
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: ZONA });
}

// Días de calendario entre dos fechas AAAA-MM-DD.
export function diasEntre(desde: string, hasta: string) {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000);
}

// "Haim - Sarita" → ["haim", "sarita"]. Acepta guion, raya y barra.
export function partesDelTitulo(titulo: string | undefined) {
  return String(titulo ?? "").split(/\s+[-–—/|]\s+|\s*[–—|]\s*/).map(normalizar).filter(Boolean);
}

// Las formas en que una persona puede aparecer: nombre de pila, nombre
// completo, nombre + primer apellido, y sus apodos.
function formasDe(p: Persona) {
  const n = normalizar(p.name).split(" ");
  const formas = new Set([n[0], n.join(" "), n.slice(0, 2).join(" ")]);
  for (const a of p.alias_agenda ?? []) formas.add(normalizar(a));
  formas.delete("");
  return formas;
}

// Quién da la cita. Se busca en las partes del título después de la primera
// (la primera es el niño). Gana la coincidencia más larga: "Ingrid Villa"
// distingue a una Ingrid de la otra aunque las dos encajen por el nombre de
// pila. Si aun así empatan dos personas, no se adivina.
export function identificarTerapeuta(partes: string[], equipo: Persona[]): string | null {
  let mejor = 0;
  let ganadores = new Set<string>();
  for (const parte of partes.slice(1)) {
    for (const p of equipo) {
      let largo = 0;
      for (const f of formasDe(p)) {
        if ((parte === f || parte.startsWith(f + " ")) && f.length > largo) largo = f.length;
      }
      if (!largo) continue;
      if (largo > mejor) { mejor = largo; ganadores = new Set([p.id]); }
      else if (largo === mejor) ganadores.add(p.id);
    }
  }
  return ganadores.size === 1 ? [...ganadores][0] : null;
}

// Qué niño. Primero entre los asignados a esa terapeuta; si no está ahí, entre
// todos. Nombre de pila, o nombre + apellido si el título lo trae.
export function identificarNino(parte: string, ninos: Nino[], terapeuta: string | null): string | null {
  if (!parte) return null;
  const encaja = (c: Nino) => {
    const nombre = normalizar(c.name);
    const completo = normalizar(`${c.name} ${c.last_name ?? ""}`);
    return parte === nombre || parte === completo || parte.startsWith(nombre + " ") && completo.startsWith(parte);
  };
  const suyos = ninos.filter((c) => terapeuta && (c.assigned_specialists ?? []).includes(terapeuta) && encaja(c));
  if (suyos.length === 1) return suyos[0].id;
  if (suyos.length > 1) return null;
  const todos = ninos.filter(encaja);
  return todos.length === 1 ? todos[0].id : null;
}

export function sesionesPendientes(args: {
  eventos: Evento[];
  equipo: Persona[];
  ninos: Nino[];
  sesiones: Sesion[];
  ahora: Date;
  desde: string;            // no se mira nada anterior (fecha de encendido)
}): { pendientes: Pendiente[]; sinIdentificar: SinIdentificar[] } {
  const hoy = args.ahora.toLocaleDateString("en-CA", { timeZone: ZONA });
  const pendientes: Pendiente[] = [];
  const sinIdentificar: SinIdentificar[] = [];

  for (const ev of args.eventos) {
    const ini = ev.start?.dateTime;
    const fin = ev.end?.dateTime ?? ini;
    // Los de día completo no son citas (feriados, cumpleaños, avisos).
    if (!ini || !fin || estaCancelada(ev)) continue;
    // Solo lo que ya terminó.
    if (Date.parse(fin) > args.ahora.getTime()) continue;
    const fecha = fechaDe(ini);
    if (fecha < args.desde) continue;

    const partes = partesDelTitulo(ev.summary);
    const base = { evento_id: ev.id, fecha, titulo: ev.summary ?? "" };
    if (partes.length < 2) { sinIdentificar.push({ ...base, motivo: "El título no tiene la forma «Niño - Terapeuta»" }); continue; }

    const terapeuta = identificarTerapeuta(partes, args.equipo);
    if (!terapeuta) { sinIdentificar.push({ ...base, motivo: "No se reconoce a la terapeuta (o coincide con más de una)" }); continue; }

    const nino = identificarNino(partes[0], args.ninos, terapeuta);
    if (!nino) { sinIdentificar.push({ ...base, motivo: "No se reconoce al niño (o coincide con más de uno)" }); continue; }

    const registrada = args.sesiones.some((s) =>
      s.child_id === nino && s.date === fecha &&
      (s.specialist_id === terapeuta || s.con_especialista === terapeuta));
    if (registrada) continue;

    pendientes.push({
      evento_id: ev.id, fecha, hora: horaDe(ini),
      specialist_id: terapeuta, child_id: nino, dias: diasEntre(fecha, hoy),
    });
  }
  return { pendientes, sinIdentificar };
}

// El nivel que corresponde a una sesión según los días que lleva sin
// registrar. dias = [0, 2, 4] → nivel 1 el mismo día, 2 desde el segundo,
// 3 desde el cuarto.
export function nivelQueToca(dias: number, umbrales: number[] = [0, 2, 4]): 1 | 2 | 3 | null {
  let nivel: 1 | 2 | 3 | null = null;
  umbrales.slice(0, 3).forEach((u, i) => { if (dias >= u) nivel = (i + 1) as 1 | 2 | 3; });
  return nivel;
}

// "martes 2 de diciembre"
export function fechaLarga(fecha: string) {
  return new Date(`${fecha}T12:00:00Z`).toLocaleDateString("es-PA", {
    weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
  });
}

// Texto del recordatorio. Sin nombres de niños: fecha y hora identifican la
// sesión para quien la dio.
export function mensajeRecordatorio(nivel: 1 | 2 | 3, nombre: string, sesiones: { fecha: string; hora: string }[]) {
  const pila = String(nombre).split(" ")[0];
  const lista = sesiones
    .slice().sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
    .map((s) => `• ${fechaLarga(s.fecha)}${s.hora ? `, ${s.hora}` : ""}`).join("\n");
  const una = sesiones.length === 1;
  const cuales = una ? "tu sesión" : `tus ${sesiones.length} sesiones`;
  if (nivel === 1) {
    return `Hola ${pila} 👋 Queda pendiente el registro de ${cuales} de hoy:\n${lista}\n\nPuedes completarlo en AIRA Learning Hub cuando puedas. ¡Gracias!`;
  }
  if (nivel === 2) {
    return `Hola ${pila}, te recordamos que ${una ? "esta sesión sigue" : "estas sesiones siguen"} sin registrar:\n${lista}\n\nEl expediente del paciente queda incompleto hasta que se cargue. Si hubo algún problema, respóndenos por aquí.`;
  }
  return `Hola ${pila}, ${una ? "esta sesión lleva" : "estas sesiones llevan"} varios días sin registrar y dirección ya está al tanto:\n${lista}\n\nPor favor regístra${una ? "la" : "las"} hoy en AIRA Learning Hub. Si algo te lo impide, cuéntanos por aquí.`;
}

// Resumen para dirección cuando una terapeuta llega al nivel 3.
export function mensajeDireccion(terapeuta: string, sesiones: { fecha: string; hora: string }[]) {
  const lista = sesiones.map((s) => `• ${fechaLarga(s.fecha)}${s.hora ? `, ${s.hora}` : ""}`).join("\n");
  return `AIRA · Cumplimiento: ${terapeuta} tiene ${sesiones.length} ${sesiones.length === 1 ? "sesión" : "sesiones"} sin registrar desde hace 4 días o más:\n${lista}\n\nYa recibió tres recordatorios. Detalle en el panel de Cumplimiento.`;
}
