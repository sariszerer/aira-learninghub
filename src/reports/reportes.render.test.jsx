// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'

// Los tres reportes se MONTAN de verdad.
//
// Hasta ahora todas las pruebas de este proyecto leían código o probaban
// funciones puras. Eso deja fuera una familia entera de fallos: el componente
// que compila, pasa el guardia de imports y revienta al pintarse. Ya van tres
// esta semana, y el único modo de verlos era abrir la aplicación.
//
// El caso que se prueba es el que falla en la clínica: un paciente SIN
// SESIONES. Asher Btesh tiene cero, y es justo donde se dijo que el reporte
// "sale en blanco".

vi.mock('../supabase.js', () => ({
  supabase: { auth: { getUser: async () => ({ data: { user: null } }) } },
  db: {},
}))

const { useDataStore } = await import('../store/dataStore.js')
const { useAuthStore } = await import('../store/authStore.js')
const ReporteEvolucion = (await import('./ReporteEvolucion.jsx')).default
const HistorialClinico = (await import('./HistorialClinico.jsx')).default
const ReporteFamilia = (await import('./ReporteFamilia.jsx')).default

const NINO = {
  id: 'c-asher', name: 'Asher', lastName: 'Btesh', tipo: 'nino',
  birthDate: '2020-02-10', admissionDate: null, specialties: ['Terapia Ocupacional'],
  assignedSpecialists: ['u-idaira'], parentContact: {}, status: 'activo',
}
const USUARIOS = [{ id: 'u-idaira', name: 'Idaira Castillo', specialty: 'Terapia Ocupacional' }]
const ACTUAL = { id: 'u-sarita', name: 'Sarita Szerer', permissions: new Set(), scope: 'todos' }

let contenedor
let raiz

beforeEach(() => {
  useAuthStore.setState({ currentUser: ACTUAL, authLoading: false })
  useDataStore.setState({ users: USUARIOS, children: [NINO] })
  contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  raiz = createRoot(contenedor)
})

afterEach(() => {
  act(() => raiz.unmount())
  contenedor.remove()
})

// Monta y devuelve el texto que se ve. Si el componente lanza, la excepción
// sale por aquí y la prueba lo dice con su mensaje.
function montar(elemento) {
  act(() => raiz.render(elemento))
  // El visor se monta con portal a <body>, así que el contenido no está dentro
  // del contenedor: se lee del documento entero.
  return document.body.textContent || ''
}

const COMUN = {
  child: NINO, sessions: [], objectives: [], users: USUARIOS,
  documents: [], meetings: [], parentReports: [], evolutionReports: [],
  currentUser: ACTUAL, onClose: () => {},
}

describe('los tres reportes se pintan con un paciente sin sesiones', () => {
  it('Reporte de evolución', () => {
    const texto = montar(<ReporteEvolucion {...COMUN} onGuardar={() => {}} />)
    expect(texto).toContain('Asher')
  })

  it('Historial clínico completo', () => {
    const texto = montar(<HistorialClinico {...COMUN} />)
    expect(texto).toContain('Asher')
  })

  it('Reporte para la familia', () => {
    const texto = montar(<ReporteFamilia {...COMUN} onGenerated={() => {}} />)
    expect(texto).toContain('Asher')
  })
})

describe('y con datos reales del expediente', () => {
  const sesiones = [
    { id: 's1', childId: 'c-asher', specialistId: 'u-idaira', specialty: 'Terapia Ocupacional',
      date: '2026-08-18', duration: 45, attendance: 'asistio', objectivesWorked: [],
      activities: ['Circuito motor'], observation: 'Buena disposición' },
  ]
  const objetivos = [
    { id: 'o1', childId: 'c-asher', name: 'Sostener el lápiz', area: 'Terapia Ocupacional',
      status: 'proceso', specialistId: 'u-idaira', createdDate: '2026-08-01' },
  ]

  it('Reporte de evolución', () => {
    const texto = montar(
      <ReporteEvolucion {...COMUN} sessions={sesiones} objectives={objetivos} onGuardar={() => {}} />
    )
    expect(texto).toContain('Asher')
    expect(texto).toContain('Sostener el lápiz')
  })

  it('Historial clínico completo', () => {
    const texto = montar(<HistorialClinico {...COMUN} sessions={sesiones} objectives={objetivos} />)
    expect(texto).toContain('Asher')
  })

  it('Reporte para la familia', () => {
    const texto = montar(
      <ReporteFamilia {...COMUN} sessions={sesiones} objectives={objetivos} onGenerated={() => {}} />
    )
    expect(texto).toContain('Asher')
  })
})

describe('la minuta como documento', () => {
  const MINUTA = {
    id: 'm1', childId: 'c-asher', date: '2026-09-14',
    type: ['Escuela', 'Familia'],
    participants: 'María López, Terapeuta Ocupacional\nMaestra guía\nMadre',
    summary: 'Se habló de la adaptación al aula.',
    agreements: 'Reforzar pautas en casa\nRevisar en un mes',
    createdBy: 'u-idaira',
  }

  it('se pinta con sus participantes en lista', async () => {
    const { default: Minuta } = await import('./MinutaDocumento.jsx')
    const texto = montar(
      <Minuta minuta={MINUTA} child={NINO} users={USUARIOS} onClose={() => {}} />
    )
    expect(texto).toContain('Asher')
    expect(texto).toContain('María López, Terapeuta Ocupacional')
    expect(texto).toContain('Maestra guía')
  })

  it('los dos tipos salen juntos, no solo el primero', async () => {
    const { default: Minuta } = await import('./MinutaDocumento.jsx')
    const texto = montar(
      <Minuta minuta={MINUTA} child={NINO} users={USUARIOS} onClose={() => {}} />
    )
    expect(texto).toContain('Escuela y Familia')
  })

  it('una minuta sin acuerdos no revienta', async () => {
    const { default: Minuta } = await import('./MinutaDocumento.jsx')
    const texto = montar(
      <Minuta minuta={{ ...MINUTA, agreements: '' }} child={NINO} users={USUARIOS} onClose={() => {}} />
    )
    expect(texto).toContain('Asher')
  })
})

describe('reporte para la familia con varias terapias (caso Haim)', () => {
  const sesiones = [
    { id: 's1', childId: 'c-asher', specialistId: 'u-idaira', specialty: 'Terapia Ocupacional',
      date: '2026-08-18', attendance: 'asistio', objectivesWorked: [{ objectiveId: 'o1', status: 'proceso' }] },
    { id: 's2', childId: 'c-asher', specialistId: 'u-ingrid', specialty: 'Fonoaudiología',
      date: '2026-08-19', attendance: 'asistio', objectivesWorked: [{ objectiveId: 'o2', status: 'proceso' }] },
    { id: 's3', childId: 'c-asher', specialistId: 'u-neyma', specialty: 'Psicología',
      date: '2026-08-20', attendance: 'asistio', objectivesWorked: [] },
  ]
  const objetivos = [
    { id: 'o1', childId: 'c-asher', name: 'Sostener el lápiz', area: 'Terapia Ocupacional', status: 'proceso', gasBaseline: -2, gasCurrent: -1 },
    { id: 'o2', childId: 'c-asher', name: 'Decir frases de tres palabras', area: 'Fonoaudiología', status: 'proceso' },
  ]
  const usuarios = [
    ...USUARIOS,
    { id: 'u-ingrid', name: 'Ingrid Villa' }, { id: 'u-neyma', name: 'Neyma Paniagua' },
  ]
  const props = () => ({
    child: NINO, sessions: sesiones, objectives: objetivos, users: usuarios,
    parentReports: [], currentUser: ACTUAL, onClose: () => {}, onGenerated: () => {},
  })

  it('muestra un bloque por cada terapia, con sus objetivos y su especialista', () => {
    const texto = montar(<ReporteFamilia {...props()} />)
    expect(texto).toContain('Terapia Ocupacional')
    expect(texto).toContain('Fonoaudiología')
    expect(texto).toContain('Psicología')
    expect(texto).toContain('Sostener el lápiz')
    expect(texto).toContain('Decir frases de tres palabras')
    expect(texto).toContain('Ingrid Villa')
  })

  it('muestra la evolución del objetivo cuando hay línea base', () => {
    const texto = montar(<ReporteFamilia {...props()} />)
    expect(texto).toContain('Evolución: Iniciando → En progreso')
  })

  it('el resumen de cada terapia arranca con un borrador y se puede editar', () => {
    montar(<ReporteFamilia {...props()} />)
    const area = document.body.querySelector('textarea[aria-label="Resumen de Fonoaudiología"]')
    expect(area.value).toContain('En Fonoaudiología tuvimos 1 sesión')
    const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set
    act(() => { set.call(area, 'Ya une dos palabras.'); area.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(document.body.querySelector('textarea[aria-label="Resumen de Fonoaudiología"]').value).toBe('Ya une dos palabras.')
    // El texto escrito es lo que se imprime y se envía.
    expect(document.body.textContent).toContain('Ya une dos palabras.')
  })

  it('cambiar el progreso de un objetivo cambia lo que dice el documento', () => {
    montar(<ReporteFamilia {...props()} />)
    const sel = document.body.querySelector('select[aria-label="Progreso de Decir frases de tres palabras"]')
    const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    act(() => { set.call(sel, 'Logrado'); sel.dispatchEvent(new Event('change', { bubbles: true })) })
    const fila = sel.closest('div[style]').parentElement
    expect(fila.textContent).toContain('Logrado')
  })

  it('un objetivo sin marcar sale de lo que se imprime y se envía', () => {
    montar(<ReporteFamilia {...props()} />)
    const caja = document.body.querySelector('input[type="checkbox"]')
    act(() => { caja.click() })
    const fila = caja.closest('.no-imprimir').parentElement
    expect(fila.className).toBe('no-imprimir')
  })

  it('se puede generar de una sola disciplina: las demás no salen', () => {
    montar(<ReporteFamilia {...props()} />)
    const chip = [...document.body.querySelectorAll('button')].find((b) => b.textContent === 'Fonoaudiología')
    act(() => { chip.click() })
    const texto = document.body.textContent
    expect(texto).toContain('Decir frases de tres palabras')
    expect(texto).not.toContain('Sostener el lápiz')
    expect(texto).not.toContain('Neyma Paniagua')
    expect(texto).not.toContain('Idaira Castillo')
    // Un solo bloque: solo hay un resumen que escribir.
    expect(document.body.querySelectorAll('textarea[aria-label^="Resumen de"]').length).toBe(1)
  })
})
