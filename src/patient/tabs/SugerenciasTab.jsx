import React, { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { T } from "../../theme.js";
import { Btn, EmptyNote } from "../../ui/index.js";
import { can } from "../../permissions.js";
import { useAuthStore } from "../../store/authStore.js";
import { leerSugerencias, pedirSugerencias } from "../../lib/agentes.js";
import TarjetaSugerencia from "../../agentes/TarjetaSugerencia.jsx";
import { Aviso } from "../../agentes/piezas.jsx";

// Sugerencias de la IA para este paciente, a partir de sus sesiones.
// Primero las pendientes; las decididas quedan debajo, plegadas.
export default function SugerenciasTab({ child }) {
  const currentUser = useAuthStore((s) => s.currentUser);
  const [lista, setLista] = useState(null);
  const [pidiendo, setPidiendo] = useState(false);
  const [error, setError] = useState(null);

  const cargar = useCallback(async () => {
    try { setLista(await leerSugerencias({ childId: child.id })); }
    catch (e) { setError(e.message); }
  }, [child.id]);
  useEffect(() => { cargar(); }, [cargar]);

  const pedir = async () => {
    setPidiendo(true); setError(null);
    try { await pedirSugerencias(child.id); await cargar(); }
    catch (e) { setError(e.message); }
    finally { setPidiendo(false); }
  };

  const cambiar = (fila) => setLista((l) => l.map((x) => (x.id === fila.id ? fila : x)));
  const pendientes = (lista || []).filter((s) => s.estado === "pendiente");
  const decididas = (lista || []).filter((s) => s.estado !== "pendiente");

  return (
    <div style={{ paddingTop: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 240, fontSize: 13, color: T.inkSoft, lineHeight: 1.5 }}>
          La IA lee las sesiones y objetivos registrados (sin el nombre del niño) y propone. Nada entra
          al plan hasta que alguien del equipo lo incluye.
        </div>
        {can(currentUser, "suggestion:generate") && (
          <Btn icon={Sparkles} disabled={pidiendo} onClick={pedir}>
            {pidiendo ? "Analizando sesiones…" : "Pedir sugerencias"}
          </Btn>
        )}
      </div>

      {error && <Aviso tono="error">{error}</Aviso>}
      {lista && !lista.length && !pidiendo && <EmptyNote>Todavía no hay sugerencias para este paciente.</EmptyNote>}

      {pendientes.map((s) => <TarjetaSugerencia key={s.id} sugerencia={s} onCambio={cambiar} />)}

      {decididas.length > 0 && (
        <details style={{ marginTop: 8 }}>
          <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: T.inkSoft, marginBottom: 10 }}>
            Decididas ({decididas.length})
          </summary>
          {decididas.map((s) => <TarjetaSugerencia key={s.id} sugerencia={s} onCambio={cambiar} />)}
        </details>
      )}
    </div>
  );
}
