/**
 * [INPUT]: depende de usePlanillaStore, dataStore (equipo y ninos), ./datos.js (enPlanilla) y atiendePacientes de permissions
 * [OUTPUT]: exporta AjustesPlanilla: tarifas y porcentaje generales y por persona, fecha de inicio, quien cobra por sesion y que ninos son individuales
 * [POS]: panel plegable de PlanillaPanel. Todo lo que en lib/planilla.js es un valor por defecto se cambia aqui.
 * [PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
 */
import React, { useState } from "react";
import { T, inputStyle } from "../theme.js";
import { Btn, Card, Chip, Eyebrow } from "../ui/index.js";
import { usePlanillaStore } from "../store/planillaStore.js";
import { useDataStore } from "../store/dataStore.js";
import { atiendePacientes } from "../permissions.js";
import { TIPOS_COBRO, CONFIG_INICIAL } from "../lib/planilla.js";
import { avisar } from "../store/avisosStore.js";
import { enPlanilla } from "./datos.js";

// Lo general lo tiene todo el mundo; lo propio puede sumar tipos (IS y TO).
const GENERALES = Object.keys(CONFIG_INICIAL.tarifas);
const PROPIOS = Object.keys(TIPOS_COBRO);
const vacioONumero = (texto) => (texto === "" ? null : Number(texto));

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
    if (!GENERALES.every((k) => n(k) > 0) || !(n("porcentaje") > 0 && n("porcentaje") <= 100) || !v.inicio) {
      avisar.error("Revisa las cifras: precios mayores que cero, porcentaje entre 1 y 100 y una fecha de inicio.");
      return;
    }
    guardarConfig({
      porcentaje: n("porcentaje"), inicio: v.inicio,
      tarifas: Object.fromEntries(GENERALES.map((k) => [k, n(k)])),
    });
  };

  // Lo propio de una persona. Vacio es "lo general": no se guarda nada.
  const guardarPropio = (userId, porcentaje, tarifas) =>
    guardarPersona({ userId, enPlanilla: true, porcentaje, tarifas: Object.keys(tarifas).length ? tarifas : null });

  const propio = (titulo, valor, general, valido, onGuardar) => (
    <label style={{ fontSize: 11.5, color: T.inkSoft, display: "flex", flexDirection: "column", gap: 2 }}>
      {titulo}
      <input type="number" defaultValue={valor ?? ""} placeholder={String(general ?? "no aplica")}
        onBlur={(e) => {
          const nuevo = vacioONumero(e.target.value);
          if (nuevo !== null && !valido(nuevo)) { avisar.error("Revisa la cifra: el porcentaje va de 0 a 100 y los precios son mayores que cero."); return; }
          if (nuevo !== vacioONumero(String(valor ?? ""))) onGuardar(nuevo);
        }}
        style={{ ...inputStyle, width: 92, padding: "4px 8px" }} />
    </label>
  );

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
        <Eyebrow>Quién cobra por sesión (deja en blanco lo que sea igual a lo general)</Eyebrow>
        {equipo.map((u) => {
          const actual = personas.find((p) => p.userId === u.id);
          const dentro = enPlanilla(u, personas);
          const porcentaje = actual?.porcentaje == null ? null : Number(actual.porcentaje);
          const tarifas = actual?.tarifas || {};
          return (
            <div key={u.id} style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", padding: "6px 0", borderTop: `1px solid ${T.borderSoft}`, fontSize: 13.5 }}>
              <label style={{ display: "flex", gap: 7, alignItems: "center", flex: "1 1 180px", paddingBottom: 4 }}>
                <input type="checkbox" checked={dentro}
                  onChange={(e) => guardarPersona({ userId: u.id, enPlanilla: e.target.checked, porcentaje, tarifas: actual?.tarifas })} />
                {u.name}
              </label>
              {dentro && propio("%", porcentaje, config.porcentaje, (x) => x >= 0 && x <= 100,
                (x) => guardarPropio(u.id, x, tarifas))}
              {dentro && PROPIOS.map((k) => (
                <React.Fragment key={k}>
                  {propio(`${TIPOS_COBRO[k]} $`, tarifas[k], config.tarifas[k], (x) => x > 0, (x) => {
                    const { [k]: _antes, ...resto } = tarifas;
                    guardarPropio(u.id, porcentaje, x === null ? resto : { ...resto, [k]: x });
                  })}
                </React.Fragment>
              ))}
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
