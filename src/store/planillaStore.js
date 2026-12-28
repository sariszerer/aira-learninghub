/**
 * [INPUT]: depende de db (planilla) de ../supabase.js, de CONFIG_INICIAL de ../lib/planilla.js y de avisar de ./avisosStore.js
 * [OUTPUT]: exporta usePlanillaStore: datos de planilla, cargar() y las escrituras de administracion
 * [POS]: aparte de dataStore porque la planilla se carga al abrir sus pantallas y puede fallar sola (base sin migrar)
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import { create } from "zustand";
import { db } from "../supabase.js";
import { CONFIG_INICIAL } from "../lib/planilla.js";
import { avisar } from "./avisosStore.js";

// Al reves que dataStore, aqui se escribe primero y se relee despues: en dinero
// la pantalla no puede adelantarse a la base.
export const usePlanillaStore = create((set, get) => {
  const escribir = async (que, fn) => {
    try { await fn(); await get().cargar(); return true; }
    catch (e) { avisar.error(que, e instanceof Error ? e : new Error(e?.message || String(e))); return false; }
  };

  return {
    config: CONFIG_INICIAL,
    personas: [], tiposDeNino: [], cobros: [], lineas: [], planillas: [],
    estado: "sin_cargar",   // sin_cargar | cargando | listo | error
    error: null,

    cargar: async () => {
      if (get().estado !== "listo") set({ estado: "cargando" });
      try {
        const d = await db.getPlanilla();
        set({
          ...d,
          config: { ...CONFIG_INICIAL, ...d.config, tarifas: { ...CONFIG_INICIAL.tarifas, ...d.config?.tarifas } },
          estado: "listo", error: null,
        });
      } catch (e) {
        set({ estado: "error", error: e?.message || "No se pudo cargar la planilla" });
      }
    },

    guardarConfig: (valor) => escribir("Guardar las tarifas", () => db.guardarConfigPlanilla(valor)),
    guardarPersona: (p) => escribir("Guardar la persona", () => db.guardarPersonaPlanilla(p)),
    guardarTipoDeNino: (childId, tipo) => escribir("Guardar el tipo de cobro", () => db.guardarTipoDeNino(childId, tipo)),
    guardarCobros: (cobros) => escribir("Guardar el cobro", () => db.guardarCobros(cobros)),
    cerrar: (desde, hasta, lineas) => escribir("Cerrar la planilla", () => db.cerrarPlanilla(desde, hasta, lineas)),
    reabrir: (id) => escribir("Reabrir la planilla", () => db.borrarPlanilla(id)),
  };
});
