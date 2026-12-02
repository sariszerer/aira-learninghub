import { describe, expect, it } from "vitest";
import { articuloVacio, filaParaGuardar, minutosDe, slugDe, slugValido, tieneIngles, validarParaPublicar } from "./blogArticulos.js";
import { markdownAHtml } from "./blogMarkdown.js";

const largo = "palabra ".repeat(40);
const completo = (extra = {}) => ({
  ...articuloVacio(), titulo_es: "Berrinches", slug_es: "berrinches", descripcion_es: "Qué hacer cuando tu hijo tiene un berrinche en público y cómo acompañarlo con calma.",
  categoria_es: "Crianza", cuerpo_es: largo, ...extra,
});

describe("slugDe", () => {
  it("quita tildes, signos y espacios", () => {
    expect(slugDe("El poder del «sí, te entiendo»: ¿cómo?")).toBe("el-poder-del-si-te-entiendo-como");
  });
  it("recorta lo larguísimo sin dejar guion al final", () => {
    const s = slugDe("a ".repeat(100));
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s.endsWith("-")).toBe(false);
  });
  it("devuelve vacío si no queda nada", () => { expect(slugDe("¿¡?!")).toBe(""); });
});

describe("slugValido", () => {
  it.each(["a", "mi-articulo", "abc-123"])("acepta %s", (s) => expect(slugValido(s)).toBe(true));
  it.each(["", "Mi-articulo", "mi_articulo", "-a", "a-", "a--b", "añ"])("rechaza %s", (s) => expect(slugValido(s)).toBe(false));
});

describe("validarParaPublicar", () => {
  it("un artículo completo en español pasa", () => { expect(validarParaPublicar(completo())).toEqual({}); });
  it("pide lo que falta en español", () => {
    const e = validarParaPublicar(articuloVacio());
    expect(Object.keys(e)).toEqual(expect.arrayContaining(["titulo_es", "slug_es", "descripcion_es", "cuerpo_es", "categoria_es"]));
  });
  it("la descripción tiene límites", () => {
    expect(validarParaPublicar(completo({ descripcion_es: "corta" })).descripcion_es).toMatch(/50 a 160/);
    expect(validarParaPublicar(completo({ descripcion_es: "x".repeat(161) })).descripcion_es).toMatch(/161/);
  });
  it("el inglés es todo o nada", () => {
    expect(tieneIngles(completo())).toBe(false);
    const e = validarParaPublicar(completo({ titulo_en: "Tantrums" }));
    expect(Object.keys(e)).toEqual(expect.arrayContaining(["slug_en", "descripcion_en", "cuerpo_en", "categoria_en"]));
  });
  it("una portada exige https y descripción", () => {
    expect(validarParaPublicar(completo({ imagen_url: "http://x.test/a.webp" })).imagen_url).toBeTruthy();
    expect(validarParaPublicar(completo({ imagen_url: "https://x.test/a.webp" })).imagen_alt_es).toBeTruthy();
    expect(validarParaPublicar(completo({ imagen_url: "https://x.test/a.webp", imagen_alt_es: "Niña jugando" }))).toEqual({});
  });
});

describe("filaParaGuardar", () => {
  it("convierte textos vacíos en NULL y quita lo que la base asigna", () => {
    const f = filaParaGuardar({ ...completo(), id: "x", created_by: "u", slug_en: "  ", minutos: "" });
    expect(f.slug_en).toBeNull();
    expect(f.minutos).toBeNull();
    expect(f).not.toHaveProperty("id");
    expect(f).not.toHaveProperty("created_by");
    expect(f.slug_es).toBe("berrinches");
  });
});

describe("minutosDe", () => {
  it("200 palabras por minuto, mínimo uno", () => {
    expect(minutosDe("hola")).toBe(1);
    expect(minutosDe("palabra ".repeat(1000))).toBe(5);
  });
});

describe("vista previa Markdown (mismas reglas que el sitio)", () => {
  it("no ejecuta HTML escrito a mano", () => {
    const h = markdownAHtml('hola <script>alert(1)</script>');
    expect(h).not.toContain("<script");
    expect(h).toContain("&lt;script&gt;");
  });
  it("recuadro, fuentes y figura", () => {
    expect(markdownAHtml("> **Ojo** texto")).toContain('<div class="callout"><strong>Ojo</strong> texto</div>');
    expect(markdownAHtml("Fuentes: Bailey (2000).")).toContain('class="source-note"');
    expect(markdownAHtml('![Niña](https://x.test/a.webp "Pie")').trim()).toBe('<figure><img src="https://x.test/a.webp" alt="Niña" loading="lazy" decoding="async"><figcaption>Pie</figcaption></figure>');
  });
  it("los títulos salen como h3", () => { expect(markdownAHtml("# Uno")).toContain("<h3>Uno</h3>"); });
});
