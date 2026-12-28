/**
 * [INPUT]: depende de usePlanillaStore, dataStore (equipo y ninos), ./datos.js (enPlanilla) y atiendePacientes de permissions
 * [OUTPUT]: exporta AjustesPlanilla: tarifas, porcentaje, fecha de inicio, quien cobra por sesion y que ninos son individuales
 * [POS]: panel plegable de PlanillaPanel. Todo lo que en lib/planilla.js es un valor por defecto se cambia aqui.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import React, { useState } from "react";
import { T, inputStyle } from "../theme.js";
import { Btn, Card, Chip, Eyebrow } from "../ui/index.js";
import { usePlanillaStore } from "../store/planillaStore.js";
import { useDataStore } from "../store/dataStore.js";
import { atiendePacientes } from "../permissions.js";
import { avisar } from "../store/avisosStore.js";
import { enPlanilla } from "./datos.js";

export default function AjustesPlanilla() {
  const { config, personas, tiposDeNino, guardarConfig, guardarPersona, guardarTipoDeNino } = usePlanillaStore();
  const users = useDataStore((s) => s.users);
  const children = useDataStore((s) => s.children);
  const [v, setV] = useState({ porcentaje: config.porcentaje, ...config.tarifas, inicio: config.inicio });
  const [buscar, setBuscar] = useState("");

  const equipo = users.filter((u) => u.activo !== false && atiendePacientes(u));
  const individuales = new Set(tiposDeNino.filter((t) => t.tipoCobro === "individual").map((t) => t.childId));
  const texto = buscar.trim().toLowerCase();
  const ninos = children.filter((c) => c.status !== "inactivo" &&
    (individuales.has(c.id) || (texto && `${c.name} ${c.lastName}`.toLowerCase().includes(texto))));

  const guardar = () => {
    const n = (k) => Number(v[k]);
    if (![n("paquete"), n("individual"), n("evaluacion")].every((x) => x > 0) || !(n("porcentaje") > 0 && n("porcentaje") <= 100) || !v.inicio) {
      avisar.error("Revisa las cifras: precios mayores que cero, porcentaje entre 1 y 100 y una fecha de inicio.");
      return;
    }
    guardarConfig({
      porcentaje: n("porcentaje"), inicio: v.inicio,
      tarifas: { paquete: n("paquete"), individual: n("individual"), evaluacion: n("evaluacion") },
    });
  };

  const campo = (clave, titulo, type = "number") => (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: T.inkSoft, flex: "1 1 130px" }}>
      {titulo}
      <input type={type} value={v[clave]} onChange={(e) => setV((p) => ({ ...p, [clave]: e.target.value }))} style={inputStyle} />
    </label>
  );

  return (
    <Card style={{ marginBottom: 16 }}>
      <Eyebrow>Tarifas</Eyebrow>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        {campo("paquete", "Sesión de paquete ($)")}
        {campo("individual", "Sesión individual ($)")}
        {campo("evaluacion", "Evaluación ($)")}
        {campo("porcentaje", "Porcentaje para la terapeuta")}
        {campo("inicio", "La planilla cuenta desde", "date")}
        <Btn onClick={guardar}>Guardar</Btn>
      </div>

      <div style={{ marginTop: 18 }}>
        <Eyebrow>Quién cobra por sesión</Eyebrow>
        {equipo.map((u) => {
          const actual = personas.find((p) => p.userId === u.id);
          const dentro = enPlanilla(u, personas);
          return (
            <div key={u.id} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", padding: "5px 0", fontSize: 13.5 }}>
              <label style={{ display: "flex", gap: 7, alignItems: "center", flex: "1 1 200px" }}>
                <input type="checkbox" checked={dentro}
                  onChange={(e) => guardarPersona({ userId: u.id, enPlanilla: e.target.checked, porcentaje: actual?.porcentaje })} />
                {u.name}
              </label>
              {dentro && (
                <label style={{ fontSize: 12, color: T.inkSoft, display: "flex", gap: 6, alignItems: "center" }}>
                  % propio
                  <input type="number" defaultValue={actual?.porcentaje ?? ""} placeholder={String(config.porcentaje)}
                    onBlur={(e) => {
                      const p = e.target.value === "" ? null : Number(e.target.value);
                      if (p !== null && !(p >= 0 && p <= 100)) { avisar.error("El porcentaje va de 0 a 100."); return; }
                      if (p !== (actual?.porcentaje == null ? null : Number(actual.porcentaje))) guardarPersona({ userId: u.id, enPlanilla: true, porcentaje: p });
                    }}
                    style={{ ...inputStyle, width: 80, padding: "4px 8px" }} />
                </label>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ marginTop: 18 }}>
        <Eyebrow>Niños con sesión individual (el resto es paquete)</Eyebrow>
        <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar un niño para cambiarlo…"
          style={{ ...inputStyle, width: "100%", maxWidth: 340, boxSizing: "border-box", marginBottom: 8 }} />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {ninos.map((c) => (
            <Chip key={c.id} label={`${c.name} ${c.lastName}`} selected={individuales.has(c.id)}
              onClick={() => guardarTipoDeNino(c.id, individuales.has(c.id) ? "paquete" : "individual")} />
          ))}
        </div>
      </div>
    </Card>
  );
}
