import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { T } from "../theme.js";
import { EmptyNote } from "../ui/index.js";
import PageHeader from "../shell/PageHeader.jsx";
import { useEsMovil, paddingPagina } from "../lib/pantalla.js";
import { useDataStore } from "../store/dataStore.js";
import { leerSugerencias } from "../lib/agentes.js";
import TarjetaSugerencia from "./TarjetaSugerencia.jsx";
import { Aviso } from "./piezas.jsx";

// Tablero de sugerencias pendientes de todos los pacientes que la persona ve
// (RLS ya filtra: una especialista solo recibe las de sus pacientes).
// Agrupadas por paciente; el nombre lleva a su pestaña de sugerencias.
export default function SugerenciasPanel() {
  const esMovil = useEsMovil();
  const navigate = useNavigate();
  const children = useDataStore((s) => s.children);
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(null);

  const cargar = useCallback(async () => {
    try { setLista(await leerSugerencias({ estado: "pendiente" })); }
    catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const grupos = useMemo(() => {
    const m = new Map();
    for (const s of (lista || []).filter((x) => x.estado === "pendiente")) {
      if (!m.has(s.child_id)) m.set(s.child_id, []);
      m.get(s.child_id).push(s);
    }
    return [...m.entries()].map(([id, items]) => {
      const c = children.find((x) => x.id === id);
      return { id, nombre: c ? `${c.name} ${c.lastName || ""}`.trim() : id, items };
    }).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [lista, children]);

  const cambiar = (fila) => setLista((l) => l.map((x) => (x.id === fila.id ? fila : x)));
  const total = grupos.reduce((n, g) => n + g.items.length, 0);

  return (
    <>
      <PageHeader
        titulo="Sugerencias clínicas"
        subtitulo={`${total} pendientes de decidir · se piden desde la pestaña Sugerencias de cada paciente`}
      />
      <div style={{ padding: paddingPagina(esMovil), maxWidth: 900 }}>
        {error && <Aviso tono="error">{error}</Aviso>}
        {lista && !grupos.length && <EmptyNote>No hay sugerencias pendientes.</EmptyNote>}
        {grupos.map((g) => (
          <div key={g.id} style={{ marginBottom: 22 }}>
            <button
              onClick={() => navigate(`/paciente/${encodeURIComponent(g.id)}?tab=sugerencias`)}
              style={{
                background: "none", border: "none", padding: 0, cursor: "pointer",
                fontFamily: T.font, fontSize: 15, fontWeight: 700, color: T.brand, marginBottom: 10,
              }}
            >
              {g.nombre} · {g.items.length}
            </button>
            {g.items.map((s) => <TarjetaSugerencia key={s.id} sugerencia={s} onCambio={cambiar} />)}
          </div>
        ))}
      </div>
    </>
  );
}
