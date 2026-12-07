// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'

// El chat llama a la función `preguntar`; aquí se sustituye para comprobar que
// la pantalla manda la conversación entera y pinta la respuesta.
const preguntarAAira = vi.fn()
vi.mock('../lib/agentes.js', () => ({ preguntarAAira: (m) => preguntarAAira(m) }))

import PreguntaPanel from './PreguntaPanel.jsx'

window.matchMedia = window.matchMedia || ((consulta) => ({
  matches: false, media: consulta,
  addEventListener() {}, removeEventListener() {},
  addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
}))

let raiz, contenedor
afterEach(() => { act(() => raiz?.unmount()); contenedor?.remove(); preguntarAAira.mockReset() })

const montar = () => {
  contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  raiz = createRoot(contenedor)
  act(() => raiz.render(<PreguntaPanel />))
}

describe('PreguntaPanel', () => {
  it('ofrece preguntas de ejemplo al abrir', () => {
    montar()
    expect(contenedor.textContent).toContain('¿Quién no ha subido nada en los últimos 7 días?')
  })

  it('manda la pregunta y pinta la respuesta', async () => {
    preguntarAAira.mockResolvedValue('• Laura no registró nada.')
    montar()
    const boton = [...contenedor.querySelectorAll('button')].find((b) => b.textContent.startsWith('¿Quién no ha subido'))
    await act(async () => { boton.click() })
    expect(preguntarAAira).toHaveBeenCalledWith([{ role: 'user', content: '¿Quién no ha subido nada en los últimos 7 días?' }])
    expect(contenedor.textContent).toContain('Laura no registró nada.')
  })

  it('muestra el error si la función falla', async () => {
    preguntarAAira.mockRejectedValue(new Error('La IA está saturada.'))
    montar()
    const boton = [...contenedor.querySelectorAll('button')].find((b) => b.textContent.startsWith('¿Qué expedientes'))
    await act(async () => { boton.click() })
    expect(contenedor.textContent).toContain('La IA está saturada.')
  })
})
