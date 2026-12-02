// Vista previa del cuerpo de un artículo. REPITE las reglas de
// aira-sitio-web/src/lib/markdown.ts a propósito: lo que se ve aquí es lo que
// saldrá en el sitio. Si cambian allá, cambian aquí.
//
// HTML escrito a mano se escapa; enlaces e imágenes se filtran; los títulos
// empiezan en h3; "> **Título** texto" es un recuadro; un párrafo que abre con
// "Fuentes:" o "Sources:" es la nota de fuentes.

import { Marked } from "marked";

const escapar = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const urlSegura = (href, imagen) => {
  const h = String(href).trim();
  if (imagen) return /^https:\/\//i.test(h) || h.startsWith("/") ? h : null;
  return /^(https?:\/\/|mailto:|\/|#)/i.test(h) ? h : null;
};
const quitarParrafo = (html) => html.replace(/^<p>([\s\S]*)<\/p>\n?$/, "$1");

const marked = new Marked({ gfm: true, breaks: false });
marked.use({
  renderer: {
    html: ({ text }) => escapar(text),
    heading({ tokens }) { return `<h3>${this.parser.parseInline(tokens)}</h3>\n`; },
    paragraph({ tokens }) {
      const html = this.parser.parseInline(tokens);
      return /^(<em>|<strong>)?(Fuentes|Sources)\s*:/i.test(html) ? `<p class="source-note">${html}</p>\n` : `<p>${html}</p>\n`;
    },
    blockquote({ tokens }) { return `<div class="callout">${quitarParrafo(this.parser.parse(tokens)).trim()}</div>\n`; },
    link({ href, title, tokens }) {
      const seguro = urlSegura(href, false);
      const texto = this.parser.parseInline(tokens);
      if (!seguro) return texto;
      return `<a href="${escapar(seguro)}"${title ? ` title="${escapar(title)}"` : ""}${/^https?:\/\//i.test(seguro) ? ' rel="noopener"' : ""}>${texto}</a>`;
    },
    image({ href, title, text }) {
      const seguro = urlSegura(href, true);
      if (!seguro) return "";
      return `<figure><img src="${escapar(seguro)}" alt="${escapar(text)}" loading="lazy" decoding="async">${title ? `<figcaption>${escapar(title)}</figcaption>` : ""}</figure>`;
    },
  },
});

export function markdownAHtml(texto) {
  const html = marked.parse(texto ?? "", { async: false });
  return html.replace(/<p>(<figure>[\s\S]*?<\/figure>)<\/p>/g, "$1");
}

export const contarPalabras = (texto) => String(texto ?? "").replace(/[#>*_`!\[\]()-]/g, " ").split(/\s+/).filter(Boolean).length;
