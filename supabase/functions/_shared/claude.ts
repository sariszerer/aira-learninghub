// Llamada a Claude para los agentes de AIRA.
//
// Un solo patrón para los tres agentes (sugerencias, oportunidades, contenido):
// Claude trabaja —con búsqueda y lectura web cuando hace falta— y entrega el
// resultado llamando a una herramienta con esquema estricto. Así lo que vuelve
// es siempre JSON válido y con la forma que la tabla espera.
//
// Claude Haiku 5.5 con pensamiento adaptativo: rápido y barato para tres tareas
// que Sarita revisa antes de usar. Haiku no tiene respaldo del lado del servidor
// (`fallbacks`): si sus filtros de seguridad declinan, la llamada termina en
// "refusal" y se avisa con un error 422, sin reintento.
// Las herramientas web son las básicas (`web_search_20250305`, `web_fetch_20250910`):
// las versiones con filtrado dinámico (`_20260209`) no incluyen a Haiku 5.5.
// La básica rechaza `user_location` con país PA ("Country code PA is not supported"),
// así que no se manda; los textos de cada agente ya nombran Panamá.

import Anthropic from "npm:@anthropic-ai/sdk@1.13.0";
import { ErrorHttp } from "./http.ts";

const MODELO = "claude-haiku-5-5";

export function iaConfigurada() {
  return !!Deno.env.get("ANTHROPIC_API_KEY");
}

type Esquema = Record<string, unknown>;

export async function pedirResultado<T>(op: {
  sistema: string;
  prompt: string;
  herramienta: { nombre: string; descripcion: string; esquema: Esquema };
  esfuerzo?: "low" | "medium" | "high";
  // Búsqueda y lectura web, opcionalmente limitadas a unos dominios.
  web?: { busquedas?: number; leer?: boolean; dominios?: string[] };
}): Promise<T> {
  if (!iaConfigurada()) throw new ErrorHttp(503, "La IA no está configurada en el servidor (falta ANTHROPIC_API_KEY).");
  const client = new Anthropic();

  const dominios = op.web?.dominios?.length ? { allowed_domains: op.web.dominios } : {};
  // deno-lint-ignore no-explicit-any
  const tools: any[] = [{
    name: op.herramienta.nombre,
    description: op.herramienta.descripcion,
    input_schema: op.herramienta.esquema,
    strict: true,
  }];
  if (op.web) {
    tools.push({
      type: "web_search_20250305", name: "web_search", max_uses: op.web.busquedas ?? 5, ...dominios,
    });
    if (op.web.leer) tools.push({ type: "web_fetch_20250910", name: "web_fetch", max_uses: 6, ...dominios });
  }

  // deno-lint-ignore no-explicit-any
  const messages: any[] = [{ role: "user", content: op.prompt }];

  for (let vuelta = 0; vuelta < 8; vuelta++) {
    let r;
    try {
      r = await client.messages.create({
        model: MODELO,
        max_tokens: 16000,
        thinking: { type: "adaptive" },
        output_config: { effort: op.esfuerzo ?? "medium" },
        system: op.sistema,
        tools,
        messages,
      // deno-lint-ignore no-explicit-any
      } as any);
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) throw new ErrorHttp(429, "La IA está saturada. Prueba en un minuto.");
      if (e instanceof Anthropic.AuthenticationError) throw new ErrorHttp(503, "La llave de la IA no es válida.");
      if (e instanceof Anthropic.APIError) throw new ErrorHttp(502, `La IA respondió ${e.status}: ${e.message}`);
      throw e;
    }

    if (r.stop_reason === "refusal") throw new ErrorHttp(422, "La IA no quiso responder a esta petición.");

    // deno-lint-ignore no-explicit-any
    const entrega = r.content.find((b: any) => b.type === "tool_use" && b.name === op.herramienta.nombre);
    if (entrega) return (entrega as { input: T }).input;

    messages.push({ role: "assistant", content: r.content });
    // Una búsqueda larga puede pausar el turno: se reenvía tal cual y sigue.
    if (r.stop_reason === "pause_turn") continue;
    messages.push({ role: "user", content: `Entrega ahora el resultado llamando a la herramienta ${op.herramienta.nombre}.` });
  }
  throw new ErrorHttp(502, "La IA no entregó un resultado.");
}
