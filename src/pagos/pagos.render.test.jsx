// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { MemoryRouter } from 'react-router-dom'

const db = vi.hoisted(() => ({
  planilla: null,
  getPlanilla: vi.fn(), guardarCobros: vi.fn(async () => {}), cerrarPlanilla: vi.fn(async () => {}),
  insertSession: vi.fn(async () => {}), updateSession: vi.fn(async () => {}),
}))
const invocar = vi.hoisted(() => vi.fn())

vi.mock('../supabase.js', () => ({ supabase: {}, db }))
vi.mock('../lib/funciones.js', () => ({ invocar }))
// El reloj es el de la prueba: cada bloque fija su "hoy" con setSystemTime.
vi.mock('../lib/actividad.js', () => ({ hoyEnPanama: () => new Date().toISOString().slice(0, 10) }))

const { useDataStore } = await import('../store/dataStore.js')
const { useAuthStore } = await import('../store/authStore.js')
const { usePlanillaStore } = await import('../store/planillaStore.js')
const MiQuincena = (await import('./MiQuincena.jsx')).default
const PlanillaPanel = (await import('./PlanillaPanel.jsx')).default
const DocumentsSection = (await import('../patient/DocumentsSection.jsx')).default

window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })

const ANA = { id: 'c1', name: 'Ana', lastName: 'Ruiz', status: 'activo', specialties: ['Terapia Ocupacional'], assignedSpecialists: ['t1'] }
const IDA = { id: 't1', name: 'Ida Mora', role: 'specialist', specialty: 'Terapia Ocupacional', aliasAgenda: [] }
const sesion = (o) => ({
  id: 's1', childId: 'c1', specialistId: 't1', specialty: 'Terapia Ocupacional', date: '2027-01-05',
  attendance: 'asistio', objectivesWorked: [{ objectiveId: 'o1', status: 'proceso' }],
  activities: ['Masilla'], observation: 'Bien', nextSteps: 'Practicar', ...o,
})
const evento = (id, dia) => ({
  id, summary: 'Ana - Ida', start: { dateTime: `${dia}T15:00:00-05:00` }, end: { dateTime: `${dia}T16:00:00-05:00` },
})
const VACIA = { config: null, personas: [], tiposDeNino: [], cobros: [], lineas: [], planillas: [] }

let raiz, caja

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-01-10T12:00:00-05:00'))
  db.getPlanilla.mockResolvedValue(VACIA)
  invocar.mockResolvedValue({ eventos: [evento('e1', '2027-01-05'), evento('e2', '2027-01-07'), evento('e3', '2027-01-13')] })
  usePlanillaStore.setState({ estado: 'sin_cargar', ...VACIA, config: { porcentaje: 35, tarifas: { paquete: 55, individual: 60, evaluacion: 100 }, inicio: '2027-01-01' } })
  useDataStore.setState({
    dataLoaded: true, children: [ANA], users: [IDA], sessions: [sesion()], documents: [],
    objectives: [{ id: 'o1', childId: 'c1', name: 'Sostener el lápiz', status: 'proceso' }],
  })
  useAuthStore.setState({ currentUser: { ...IDA, permissions: new Set(['session:create']) } })
  caja = document.createElement('div')
  document.body.appendChild(caja)
  raiz = createRoot(caja)
})

afterEach(() => {
  act(() => raiz.unmount())
  caja.remove()
  vi.useRealTimers()
  vi.clearAllMocks()
})

const montar = async (el) => {
  await act(async () => { raiz.render(<MemoryRouter>{el}</MemoryRouter>) })
  await act(async () => {})
}
const texto = () => document.body.textContent
const boton = (t) => [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === t)
const pulsar = async (el) => { await act(async () => { el.click() }) }

describe('Mi quincena', () => {
  it('suma lo registrado, lo que falta de la agenda y lo agendado', async () => {
    await montar(<MiQuincena />)
    // 1 registrada + 1 sin registrar + 1 que viene, a $19.25
    expect(texto()).toContain('$57.75')
    expect(texto()).toContain('Te falta · 1 cosa')
    expect(texto()).toContain('Sin registrar')
    expect(texto()).toContain('Ana Ruiz')
  })

  it('el pendiente se registra con todas sus partes y cuenta', async () => {
    await montar(<MiQuincena />)
    await pulsar(boton('Registrar'))
    // Los objetivos de la última vez ya vienen marcados: faltan los tres textos.
    const campos = document.body.querySelectorAll('textarea')
    const escribir = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set
    for (const [i, t] of ['Masilla', 'Trabajó muy bien', 'Practicar'].entries()) {
      await act(async () => { escribir.call(campos[i], t); campos[i].dispatchEvent(new Event('input', { bubbles: true })) })
    }
    await pulsar(boton('Guardar'))
    expect(db.insertSession).toHaveBeenCalledWith(expect.objectContaining({
      childId: 'c1', specialistId: 't1', date: '2027-01-07', observation: 'Trabajó muy bien',
      activities: ['Masilla'], nextSteps: 'Practicar',
      objectivesWorked: [{ objectiveId: 'o1', status: 'proceso' }],
    }))
    expect(texto()).toContain('Estás al día')
  })

  it('sin todas las partes no guarda', async () => {
    await montar(<MiQuincena />)
    await pulsar(boton('Registrar'))
    await pulsar(boton('Guardar'))
    expect(db.insertSession).not.toHaveBeenCalled()
  })

  it('si la base no está migrada lo dice, sin reventar', async () => {
    db.getPlanilla.mockRejectedValue(new Error('relation "planilla_config" does not exist'))
    await montar(<MiQuincena />)
    expect(texto()).toContain('todavía no está disponible')
  })
})

describe('Planilla', () => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2027-01-17T12:00:00-05:00'))
    useAuthStore.setState({ currentUser: { id: 'adm', name: 'Admin', permissions: new Set(['planilla:manage']) } })
  })

  it('confirma cobros y cierra la quincena con lo completo y cobrado', async () => {
    db.getPlanilla.mockResolvedValue({ ...VACIA, cobros: [{ ref: 'sesion:s1', specialistId: 't1', cobrada: true }] })
    await montar(<PlanillaPanel />)
    expect(texto()).toContain('Ida Mora')
    expect(texto()).toContain('$19.25')
    await pulsar(boton('Cerrar quincena'))
    await pulsar(boton('Sí, cerrar'))
    expect(db.cerrarPlanilla).toHaveBeenCalledWith('2027-01-01', '2027-01-15', [
      expect.objectContaining({ ref: 'sesion:s1', specialist_id: 't1', monto: 19.25 }),
    ])
  })

  it('sin cobro confirmado no hay nada que cerrar, y se puede confirmar', async () => {
    await montar(<PlanillaPanel />)
    expect(boton('Cerrar quincena')).toBeUndefined()
    const fila = [...document.body.querySelectorAll('b')].find((b) => b.textContent === 'Ida Mora')
    await pulsar(fila)
    await pulsar(boton('Marcar 1 como cobradas'))
    // Sin tipo fijado: cambiar el niño a individual más tarde sigue aplicando.
    expect(db.guardarCobros).toHaveBeenCalledWith([expect.objectContaining({ ref: 'sesion:s1', cobrada: true, tipoCobro: null })])
  })

  it('las posibles duplicadas no se confirman en bloque', async () => {
    useDataStore.setState({ sessions: [sesion(), sesion({ id: 's2' })] })
    await montar(<PlanillaPanel />)
    await pulsar([...document.body.querySelectorAll('b')].find((b) => b.textContent === 'Ida Mora'))
    expect(texto()).toContain('posible duplicada')
    expect(texto()).not.toContain('como cobradas')
  })
})

describe('Evaluación escrita como texto', () => {
  it('se completa adjuntando el PDF al mismo documento', async () => {
    const guardar = vi.fn()
    const doc = { id: 'd1', childId: 'c1', type: 'evaluacion', authorId: 't1', date: '2027-01-05', title: 'Evaluación', notes: 'texto', fields: {} }
    useAuthStore.setState({ currentUser: { ...IDA, permissions: new Set(['document:edit:own']) } })
    await montar(<DocumentsSection type="evaluacion" documents={[doc]} users={[IDA]} currentUser={useAuthStore.getState().currentUser} onUpdateDocument={guardar} />)
    const campo = document.body.querySelector('input[type="file"]')
    Object.defineProperty(campo, 'files', { value: [new File(['%PDF'], 'informe.pdf', { type: 'application/pdf' })] })
    await act(async () => { campo.dispatchEvent(new Event('change', { bubbles: true })) })
    await vi.waitFor(() => expect(guardar).toHaveBeenCalledWith(expect.objectContaining({
      id: 'd1', fields: expect.objectContaining({ pdfName: 'informe.pdf' }),
    })))
  })
})
