// Agente de oportunidades de relaciones públicas para AIRA.
//
// Busca en la web (medios, eventos, premios, convocatorias, podcasts, alianzas
// con colegios y empresas en Panamá y la región) y deja cada hallazgo como
// 'propuesta' en la tabla oportunidades. Dirección las aprueba o descarta una
// por una desde el panel y sigue las aprobadas.
//
// La búsqueda tarda (varias consultas web con Claude), así que la función
// responde enseguida y sigue en segundo plano. El estado de la última pasada
// queda en agente_config['oportunidades_ultima'] para que el panel sepa cuándo
// terminó. La llaman el panel (opportunity:manage) o el cron semanal.

import { clienteServicio, enSegundoPlano, esCron, ErrorHttp, exigirPermiso, json, servir } from "../_shared/http.ts";
import { iaConfigurada, pedirResultado } from "../_shared/claude.ts";

const SISTEMA = `Eres la responsable de relaciones públicas de AIRA Learning Hub, un centro de terapias infantiles en Ciudad de Panamá dirigido por Sarita Szerer. AIRA ofrece terapia ocupacional, fonoaudiología, psicología, psicopedagogía, funciones ejecutivas, pautas de crianza con enfoque Conscious Discipline, y programas de acompañamiento en colegios (tutores sombra, preescolar).

Buscas oportunidades REALES y VIGENTES para que AIRA gane visibilidad y prestigio: entrevistas y notas en medios panameños, podcasts de crianza y educación, congresos y ferias, charlas en colegios y empresas, premios y reconocimientos, convocatorias, alianzas con colegios, pediatras y organizaciones, días internacionales relacionados (autismo, TDAH, salud mental infantil) para generar contenido.

Reglas:
- Usa la búsqueda web. Solo propone lo que encontraste con un enlace concreto que lo respalde; nada inventado.
- Prioriza Panamá; luego Latinoamérica si es remoto o muy relevante.
- Fechas límite y de evento futuras (hoy es la fecha indicada). Descarta lo vencido.
- No repitas oportunidades que ya están en la lista que recibes.
- Por cada una: por qué le conviene a AIRA y el primer paso concreto (a quién escribir, qué proponer).
- Español. Entre 4 y 8 oportunidades, las mejores primero.`;

const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["oportunidades"],
  properties: {
    oportunidades: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["titulo", "tipo", "organizacion", "descripcion", "por_que", "accion_sugerida", "enlace", "fecha_limite"],
        properties: {
          titulo: { type: "string" },
          tipo: { type: "string", enum: ["medio", "evento", "premio", "alianza", "podcast", "convocatoria", "otro"] },
          organizacion: { type: "string" },
          descripcion: { type: "string" },
          por_que: { type: "string" },
          accion_sugerida: { type: "string" },
          enlace: { type: "string" },
          fecha_limite: { type: "string", description: "AAAA-MM-DD, o cadena vacía si no hay" },
        },
      },
    },
  },
};

type Oportunidad = {
  titulo: string; tipo: string; organizacion: string; descripcion: string;
  por_que: string; accion_sugerida: string; enlace: string; fecha_limite: string;
};

const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

async function buscar(enfoque: string) {
  const sb = clienteServicio();
  const marcar = (valor: Record<string, unknown>) =>
    sb.from("agente_config").upsert({ clave: "oportunidades_ultima", valor, updated_at: new Date().toISOString() });
  const inicio = new Date().toISOString();
  await marcar({ estado: "buscando", inicio });

  try {
    const { data: existentes } = await sb.from("oportunidades").select("titulo, enlace, estado").order("created_at", { ascending: false }).limit(200);
    const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Panama" });
    const { oportunidades } = await pedirResultado<{ oportunidades: Oportunidad[] }>({
      sistema: SISTEMA,
      prompt: [
        `Hoy es ${hoy}.`,
        enfoque ? `Enfoque pedido por dirección: ${enfoque}` : "Sin enfoque particular: lo más valioso para AIRA ahora.",
        existentes?.length ? `YA EN LA LISTA (no repetir):\n${existentes.map((e) => `- ${e.titulo} · ${e.enlace ?? ""}`).join("\n")}` : "",
        "Busca y entrega las oportunidades con la herramienta guardar_oportunidades.",
      ].filter(Boolean).join("\n\n"),
      herramienta: { nombre: "guardar_oportunidades", descripcion: "Entrega las oportunidades encontradas.", esquema: ESQUEMA },
      esfuerzo: "medium",
      web: { busquedas: 8, leer: true },
    });

    // Doble control de repetidos: por enlace y por título normalizado.
    const vistos = new Set((existentes ?? []).flatMap((e) => [e.enlace ?? "", normal(e.titulo)]).filter(Boolean));
    const nuevas = (oportunidades ?? []).filter((o) => o.titulo && !vistos.has(o.enlace) && !vistos.has(normal(o.titulo)));
    if (nuevas.length) {
      const { error } = await sb.from("oportunidades").insert(nuevas.map((o) => ({
        titulo: o.titulo, tipo: o.tipo, organizacion: o.organizacion || null, descripcion: o.descripcion,
        por_que: o.por_que, accion_sugerida: o.accion_sugerida, enlace: o.enlace || null,
        fecha_limite: /^\d{4}-\d{2}-\d{2}$/.test(o.fecha_limite) ? o.fecha_limite : null,
      })));
      if (error) throw new Error(error.message);
    }
    await marcar({ estado: "listo", inicio, fin: new Date().toISOString(), nuevas: nuevas.length });
  } catch (e) {
    console.error("Búsqueda de oportunidades:", e);
    await marcar({ estado: "error", inicio, fin: new Date().toISOString(), error: (e as Error).message });
  }
}

servir(async (req, cuerpo) => {
  if (!esCron(req)) await exigirPermiso(req, "opportunity:manage");
  if (!iaConfigurada()) throw new ErrorHttp(503, "La IA no está configurada en el servidor (falta ANTHROPIC_API_KEY).");

  const { data: ultima } = await clienteServicio().from("agente_config").select("valor").eq("clave", "oportunidades_ultima").maybeSingle();
  const v = ultima?.valor as { estado?: string; inicio?: string } | undefined;
  // Una búsqueda en curso de hace menos de 10 minutos no se duplica.
  if (v?.estado === "buscando" && v.inicio && Date.now() - Date.parse(v.inicio) < 10 * 60_000) {
    return json({ iniciado: false, enCurso: true });
  }

  enSegundoPlano(buscar(String(cuerpo.enfoque ?? "").slice(0, 500)));
  return json({ iniciado: true });
});
