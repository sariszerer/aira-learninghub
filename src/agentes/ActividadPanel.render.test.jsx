// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import ActividadPanel from './ActividadPanel.jsx'
import { useDataStore } from '../store/dataStore.js'
import { hoyEnPanama } from '../lib/actividad.js'

// La pantalla de Actividad es de dirección: si revienta con datos, o con la
// base vacía, nadie ve quién ha llenado qué. Se monta las dos veces.

window.matchMedia = window.matchMedia || ((consulta) => ({
  matches: false, media: consulta,
  addEventListener() {}, removeEventListener() {},
  addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
}))

let raiz, contenedor
afterEach(() => { act(() => raiz?.unmount()); contenedor?.remove() })

const montar = () => {
  contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  raiz = createRoot(contenedor)
  act(() => raiz.render(<ActividadPanel />))
  return contenedor.textContent
}

describe('ActividadPanel', () => {
  it('muestra quién subió qué y quién no', () => {
    useDataStore.setState({
      dataLoaded: true,
      children: [{ id: 'c1', name: 'Ana', lastName: 'Pérez', status: 'activo', assignedSpecialists: ['u1', 'u2'] }],
      users: [{ id: 'u1', name: 'Ingrid' }, { id: 'u2', name: 'Laura' }],
      sessions: [{ childId: 'c1', specialistId: 'u1', date: hoyEnPanama() }],
      documents: [], objectives: [], meetings: [], evolutionReports: [], parentReports: [],
    })
    const t = montar()
    expect(t).toContain('Ingrid')
    expect(t).toContain('1 sesión')
    expect(t).toContain('Laura')
    expect(t).toContain('1 de 1')
  })

  it('mientras llegan los datos no pinta ceros', () => {
    useDataStore.setState({ dataLoaded: false, children: [], users: [] })
    const t = montar()
    expect(t).toContain('Cargando los datos')
    expect(t).not.toContain('registros del')
  })

  it('con la base vacía no revienta', () => {
    useDataStore.setState({
      dataLoaded: true,
      children: [], users: [], sessions: [], documents: [], objectives: [],
      meetings: [], evolutionReports: [], parentReports: [],
    })
    expect(montar()).toContain('Actividad')
  })
})
