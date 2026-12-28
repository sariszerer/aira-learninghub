/**
 * [INPUT]: depende de usePlanillaStore, useDataStore, invocar, sesionesPendientes (compartido con la funcion recordatorios) y lib/planilla.js
 * [OUTPUT]: exporta los hooks usePlanilla, usePendientesDeAgenda, enPlanilla y montoEstimado
 * [POS]: puente entre los datos y las dos pantallas de pagos. Ninguna de las dos calcula por su cuenta.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import { useEffect, useMemo, useState } from "react";
import { useDataStore } from "../store/dataStore.js";
import { usePlanillaStore } from "../store/planillaStore.js";
import { invocar } from "../lib/funciones.js";
import { itemsDePlanilla } from "../lib/planilla.js";
// La misma lectura de la agenda que usa el agente de cumplimiento: si las dos
// difirieran, la terapeuta veria una lista y recibiria otra por WhatsApp.
import { sesionesPendientes } from "../../supabase/functions/_shared/cumplimiento.ts";

// Entra en planilla quien administracion marco; sin marca, los especialistas.
export function enPlanilla(user, personas = []) {
  const p = personas.find((x) => x.userId === user.id);
  return p ? p.enPlanilla : user.role === "specialist";
}

export function usePlanilla() {
  const cargar = usePlanillaStore((s) => s.cargar);
  const planilla = usePlanillaStore();
  const sessions = useDataStore((s) => s.sessions);
  const documents = useDataStore((s) => s.documents);
  const children = useDataStore((s) => s.children);
  const dataLoaded = useDataStore((s) => s.dataLoaded);
  useEffect(() => { cargar(); }, [cargar]);

  const { config, cobros, lineas, personas, tiposDeNino } = planilla;
  const items = useMemo(
    () => itemsDePlanilla({ sessions, documents, children, cobros, lineas, personas, tiposDeNino }, config),
    [sessions, documents, children, cobros, lineas, personas, tiposDeNino, config],
  );
  return { ...planilla, items, listo: dataLoaded && planilla.estado === "listo" };
}

// Lo que dice la agenda entre dos fechas y no esta registrado.
//   atrasadas — ya pasaron: es lo que hay que registrar
//   agendadas — todavia no: lo que se puede ganar
export function separarAgenda({ eventos, equipo, ninos, sesiones, ahora, desde, hasta }) {
  const args = {
    eventos, desde,
    equipo: equipo.filter((u) => u.activo !== false).map((u) => ({ id: u.id, name: u.name, alias_agenda: u.aliasAgenda })),
    ninos: ninos.map((c) => ({ id: c.id, name: c.name, last_name: c.lastName, assigned_specialists: c.assignedSpecialists })),
    sesiones: sesiones.map((s) => ({ child_id: s.childId, specialist_id: s.specialistId, con_especialista: s.conEspecialista, date: s.date })),
  };
  const fin = new Date(`${hasta}T23:59:59-05:00`);
  const atrasadas = sesionesPendientes({ ...args, ahora: ahora < fin ? ahora : fin }).pendientes;
  const vistas = new Set(atrasadas.map((p) => p.evento_id));
  const agendadas = sesionesPendientes({ ...args, ahora: fin }).pendientes.filter((p) => !vistas.has(p.evento_id));
  return { atrasadas, agendadas };
}

export function usePendientesDeAgenda(desde, hasta) {
  const sessions = useDataStore((s) => s.sessions);
  const users = useDataStore((s) => s.users);
  const children = useDataStore((s) => s.children);
  const [{ eventos, error }, setAgenda] = useState({ eventos: null, error: null });

  useEffect(() => {
    let vigente = true;
    setAgenda({ eventos: null, error: null });
    invocar("calendario", { desde: `${desde}T00:00:00-05:00`, hasta: `${hasta}T23:59:59-05:00` })
      .then((d) => { if (vigente) setAgenda({ eventos: d?.eventos || [], error: null }); })
      .catch((e) => { if (vigente) setAgenda({ eventos: [], error: e.message }); });
    return () => { vigente = false; };
  }, [desde, hasta]);

  const separadas = useMemo(
    () => separarAgenda({ eventos: eventos || [], equipo: users, ninos: children, sesiones: sessions, ahora: new Date(), desde, hasta }),
    [eventos, users, children, sessions, desde, hasta],
  );
  return { ...separadas, cargando: eventos === null, error };
}

// Cuanto valdria una sesion que aun no existe.
export function montoEstimado(childId, specialistId, { config, personas, tiposDeNino }) {
  const tipo = tiposDeNino.find((t) => t.childId === childId)?.tipoCobro || "paquete";
  const pct = personas.find((p) => p.userId === specialistId)?.porcentaje ?? config.porcentaje;
  return Math.round(config.tarifas[tipo] * pct) / 100;
}
