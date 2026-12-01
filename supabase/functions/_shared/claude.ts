// Llamada a Claude para los agentes de AIRA.
//
// Un solo patrón para los tres agentes (sugerencias, oportunidades, contenido):
// Claude trabaja —con búsqueda y lectura web cuando hace falta— y entrega el
// resultado llamando a una herramienta con esquema estricto. Así lo que vuelve
// es siempre JSON válido y con la forma que la tabla espera.
//
// Claude Opus 5.5 con pensamiento adaptativo. Con fallbacks "default": si el
// modelo declina por sus filtros de seguridad (un texto clínico sobre un menor
// puede rozarlos), la API reintenta con el modelo de respaldo en la misma
// llamada en vez de devolver nada.

import Anthropic from "npm:@anthropic-ai/sdk@1.13.0";
import { ErrorHttp } from "./http.ts";

const MODELO = "claude-opus-5-5";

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
      type: "web_search_20260209", name: "web_search", max_uses: op.web.busquedas ?? 5, ...dominios,
      user_location: { type: "approximate", country: "PA", city: "Panama City", timezone: "America/Panama" },
    });
    if (op.web.leer) tools.push({ type: "web_fetch_20260209", name: "web_fetch", max_uses: 6, ...dominios });
  }

  // deno-lint-ignore no-explicit-any
  const messages: any[] = [{ role: "user", content: op.prompt }];

  for (let vuelta = 0; vuelta < 8; vuelta++) {
    let r;
    try {
      r = await client.beta.messages.create({
        model: MODELO,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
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
