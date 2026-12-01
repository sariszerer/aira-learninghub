// Agente de contenido: lee material de Good Inside (y de Conscious Discipline),
// lo analiza y lo adapta al español con la voz de AIRA.
//
// Tres modos:
//   url   — una página pública. Si pide iniciar sesión (el área de miembros de
//           Good Inside), no se puede leer: hay que pegar el texto.
//   texto — lo que dirección pega de su membresía.
//   tema  — busca en goodinside.com y consciousdiscipline.com sobre un tema y
//           lo sintetiza.
//
// No entra al área privada de Good Inside con credenciales ni la recorre
// entera: sus condiciones no lo permiten y el material es suyo. Lo que produce
// es análisis y adaptación con palabras propias y la fuente citada, para uso
// interno y como base de material de AIRA; no una traducción para publicar.
//
// Igual que oportunidades: responde enseguida (la fila nace 'procesando') y
// termina en segundo plano.

import { clienteServicio, enSegundoPlano, ErrorHttp, exigirPermiso, json, servir } from "../_shared/http.ts";
import { iaConfigurada, pedirResultado } from "../_shared/claude.ts";

const DOMINIOS = ["goodinside.com", "consciousdiscipline.com"];

const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["titulo", "resumen", "ideas", "adaptacion", "conexion_cd", "fuentes"],
  properties: {
    titulo: { type: "string", description: "Título en español para el material de AIRA." },
    resumen: { type: "string", description: "Qué plantea la fuente, en 4-8 frases, con tus palabras." },
    ideas: { type: "array", items: { type: "string" }, description: "Ideas clave, una frase cada una." },
    adaptacion: { type: "string", description: "Texto para familias en la voz de AIRA (markdown sencillo, 300-700 palabras)." },
    conexion_cd: { type: "string", description: "Cómo se conecta con Conscious Discipline y qué habilidad o estado del cerebro trabaja." },
    fuentes: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["titulo", "url"],
        properties: { titulo: { type: "string" }, url: { type: "string" } },
      },
    },
  },
};

type Resultado = {
  titulo: string; resumen: string; ideas: string[]; adaptacion: string; conexion_cd: string;
  fuentes: { titulo: string; url: string }[];
};

function sistema(estilo: string) {
  return `Eres la editora de contenido de AIRA Learning Hub. Analizas material de Good Inside (Dr. Becky Kennedy) y de Conscious Discipline (Dr. Becky Bailey) y lo conviertes en material propio de AIRA para familias.

Guía de estilo de AIRA:
${estilo}

Reglas:
- Respeta los derechos de autor: resume y adapta con tus propias palabras. No copies ni traduzcas literalmente párrafos del original; como mucho, una frase corta citada y atribuida.
- Cita siempre la fuente (título y enlace) en "fuentes".
- El enfoque de AIRA es Conscious Discipline: conecta las ideas con él cuando encajen y señala con honestidad si alguna idea no encaja.
- Si no pudiste leer la fuente (por ejemplo, pide iniciar sesión), dilo en el resumen y no inventes su contenido.`;
}

async function procesar(id: string, modo: string, entrada: { url?: string; texto?: string; tema?: string }) {
  const sb = clienteServicio();
  try {
    const { data: cfg } = await sb.from("agente_config").select("valor").eq("clave", "contenido_estilo").maybeSingle();
    const estilo = (cfg?.valor as { texto?: string } | undefined)?.texto ?? "";

    const prompt =
      modo === "url" ? `Lee esta página con web_fetch y analízala: ${entrada.url}`
      : modo === "texto" ? `Analiza este material (pegado por dirección desde su membresía):\n\n<<<\n${entrada.texto}\n>>>`
      : `Busca en goodinside.com y consciousdiscipline.com contenido público sobre: "${entrada.tema}". Lee las 2-4 mejores páginas y sintetízalas.`;

    const r = await pedirResultado<Resultado>({
      sistema: sistema(estilo),
      prompt: `${prompt}\n\nEntrega el resultado con la herramienta guardar_contenido.`,
      herramienta: { nombre: "guardar_contenido", descripcion: "Entrega el análisis y la adaptación.", esquema: ESQUEMA },
      esfuerzo: "medium",
      web: modo === "texto" ? undefined
        : modo === "url" ? { busquedas: 1, leer: true }
        : { busquedas: 4, leer: true, dominios: DOMINIOS },
    });

    await sb.from("contenidos").update({
      titulo: r.titulo, resumen: r.resumen, ideas: r.ideas ?? [], adaptacion: r.adaptacion,
      conexion_cd: r.conexion_cd, fuentes: r.fuentes ?? [], estado: "listo", error: null,
      updated_at: new Date().toISOString(),
    }).eq("id", id);
  } catch (e) {
    await sb.from("contenidos").update({
      estado: "error", error: (e as Error).message, updated_at: new Date().toISOString(),
    }).eq("id", id);
  }
}

servir(async (req, cuerpo) => {
  const { perfil } = await exigirPermiso(req, "content:manage");
  if (!iaConfigurada()) throw new ErrorHttp(503, "La IA no está configurada en el servidor (falta ANTHROPIC_API_KEY).");

  const url = String(cuerpo.url ?? "").trim();
  const texto = String(cuerpo.texto ?? "").trim();
  const tema = String(cuerpo.tema ?? "").trim();
  const modo = url ? "url" : texto ? "texto" : tema ? "tema" : "";
  if (!modo) throw new ErrorHttp(400, "Pega un enlace, un texto o escribe un tema.");
  if (url && !/^https?:\/\//i.test(url)) throw new ErrorHttp(400, "El enlace tiene que empezar por http:// o https://");
  if (texto.length > 60_000) throw new ErrorHttp(400, "El texto es demasiado largo: pégalo por partes (máximo ~60.000 caracteres).");

  const { data, error } = await clienteServicio().from("contenidos").insert({
    modo, fuente_url: url || null, fuente_texto: texto || null, tema: tema || null,
    titulo: tema || url || texto.slice(0, 80), created_by: perfil.id,
  }).select("id").single();
  if (error) throw new ErrorHttp(500, error.message);

  enSegundoPlano(procesar(data.id, modo, { url, texto, tema }));
  return json({ id: data.id });
});
