// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// Humo del editor y de la lista: se pintan sin error y el flujo de publicar
// valida antes de tocar la base ni avisar al sitio.

const fila = {
  id: "a-1", slug_es: "berrinches", titulo_es: "Berrinches", descripcion_es: "x".repeat(60), categoria_es: "Crianza",
  cuerpo_es: "palabra ".repeat(60), estado: "borrador", icono: "📝", autor: "Aira Learning Hub",
};
const guardar = vi.fn();
const publicar = vi.fn();
vi.mock("../lib/blogArticulos.js", async (original) => ({
  ...(await original()),
  leerArticulo: vi.fn(async () => ({ ...fila, cuerpo_es: "corto" })),   // muy corto: no debe poder publicarse
  listarArticulos: vi.fn(async () => [{ ...fila, updated_at: "2026-12-02T10:00:00Z", cuerpo_en: "" }]),
  guardarArticulo: (...a) => guardar(...a),
  publicarSitio: (...a) => publicar(...a),
}));
vi.mock("../lib/imagenesBlog.js", () => ({
  listarImagenes: vi.fn(async () => [{ nombre: "a.webp", url: "https://x.test/a.webp" }]),
  subirImagen: vi.fn(),
}));
vi.mock("../store/authStore.js", () => ({ useAuthStore: (sel) => sel({ currentUser: { id: "u-1" } }) }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }));

const { default: EditorArticulo } = await import("./EditorArticulo.jsx");
const { default: ArticulosBlog } = await import("./ArticulosBlog.jsx");

let contenedor = null;
afterEach(() => { contenedor?.remove(); contenedor = null; guardar.mockReset(); publicar.mockReset(); });

async function pintar(ruta) {
  contenedor = document.createElement("div");
  document.body.appendChild(contenedor);
  await act(async () => {
    createRoot(contenedor).render(
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route path="/blog" element={<ArticulosBlog />} />
          <Route path="/blog/:id" element={<EditorArticulo />} />
        </Routes>
      </MemoryRouter>,
    );
  });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
const boton = (texto) => [...contenedor.querySelectorAll("button")].find((b) => b.textContent.includes(texto));

describe("blog en Aira", () => {
  it("la lista muestra el artículo y el botón de crear", async () => {
    await pintar("/blog");
    expect(contenedor.textContent).toContain("Berrinches");
    expect(contenedor.textContent).toContain("Borrador");
    expect(boton("Nuevo artículo")).toBeTruthy();
  });

  it("el editor se pinta con sus pestañas y botones", async () => {
    await pintar("/blog/a-1");
    expect(contenedor.querySelector("input").value).toBe("Berrinches");
    expect(boton("Guardar borrador")).toBeTruthy();
    expect(boton("Publicar")).toBeTruthy();
    expect(boton("Español")).toBeTruthy();
    expect(boton("English")).toBeTruthy();
  });

  it("publicar un texto incompleto muestra el error y no guarda ni avisa al sitio", async () => {
    await pintar("/blog/a-1");
    await act(async () => { boton("Publicar").click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(contenedor.textContent).toContain("Antes de publicar falta corregir");
    expect(contenedor.textContent).toContain("muy corto");
    expect(guardar).not.toHaveBeenCalled();
    expect(publicar).not.toHaveBeenCalled();
  });

  it("la vista previa convierte el Markdown", async () => {
    await pintar("/blog/a-1");
    await act(async () => { boton("Vista previa").click(); });
    expect(contenedor.querySelector(".previa-blog p")).toBeTruthy();
  });

  it("la portada ofrece subir una imagen o elegir una ya subida, sin pedir enlaces", async () => {
    await pintar("/blog/a-1");
    expect(contenedor.querySelector('input[placeholder="https://…"]')).toBeNull();
    await act(async () => { boton("Subir o elegir imagen").click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(boton("Subir imagen")).toBeTruthy();
    await act(async () => { contenedor.querySelector('img[alt="a.webp"]').click(); });
    expect(boton("Cambiar")).toBeTruthy();
    expect(contenedor.textContent).toContain("Descripción de la portada");
  });

  it("una imagen dentro del texto no se elige sin describirla", async () => {
    await pintar("/blog/a-1");
    await act(async () => { boton("Imagen").click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    await act(async () => { contenedor.querySelector('img[alt="a.webp"]').click(); });
    expect(contenedor.textContent).toContain("Escribe la descripción antes");
  });
});
