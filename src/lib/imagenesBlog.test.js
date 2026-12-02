import { describe, expect, it } from "vitest";
import { dimensionesFinales, fragmentoMarkdown, nombreSeguro } from "./imagenesBlog.js";

describe("nombreSeguro", () => {
  const ahora = new Date("2026-12-02T15:00:00Z");
  it("quita tildes, espacios y mayúsculas, y antepone la fecha", () => {
    expect(nombreSeguro("Foto Niños jugando.JPG", "webp", ahora)).toBe("20261202-foto-ninos-jugando.webp");
  });
  it("no deja caracteres peligrosos ni rutas", () => {
    expect(nombreSeguro("../../etc/pass wd?.png", "jpg", ahora)).toBe("20261202-etc-pass-wd.jpg");
  });
  it("usa 'imagen' cuando el nombre queda vacío", () => {
    expect(nombreSeguro("***.png", "webp", ahora)).toBe("20261202-imagen.webp");
  });
  it("recorta los nombres larguísimos", () => {
    expect(nombreSeguro("a".repeat(200) + ".png", "webp", ahora).length).toBeLessThan(80);
  });
});

describe("dimensionesFinales", () => {
  it("no agranda una imagen pequeña", () => {
    expect(dimensionesFinales(800, 600)).toEqual({ ancho: 800, alto: 600 });
  });
  it("reduce la horizontal conservando la proporción", () => {
    expect(dimensionesFinales(4000, 3000)).toEqual({ ancho: 1600, alto: 1200 });
  });
  it("reduce la vertical por su lado mayor", () => {
    expect(dimensionesFinales(3000, 4000)).toEqual({ ancho: 1200, alto: 1600 });
  });
});

describe("fragmentoMarkdown", () => {
  it("arma la imagen con descripción y pie", () => {
    expect(fragmentoMarkdown({ url: "https://x.test/a.webp", alt: "Niña armando un rompecabezas", pie: "Sesión de juego" }))
      .toBe('![Niña armando un rompecabezas](https://x.test/a.webp "Sesión de juego")');
  });
  it("omite el pie vacío", () => {
    expect(fragmentoMarkdown({ url: "u", alt: "a", pie: "  " })).toBe("![a](u)");
  });
  it("no deja que corchetes, saltos de línea o comillas rompan la sintaxis", () => {
    expect(fragmentoMarkdown({ url: "u", alt: "dice [hola]\ny", pie: 'con "comillas"' })).toBe(`![dice hola y](u "con 'comillas'")`);
  });
});
