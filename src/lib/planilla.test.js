import { describe, it, expect } from 'vitest'
import {
  CONFIG_INICIAL, quincenaDe, quincenaVecina, faltaEnSesion, faltaEnEvaluacion,
  pendientesDeExpediente, itemsDePlanilla, resumenPorTerapeuta, lineasParaCerrar, planillaEnCsv,
} from './planilla.js'

const CONFIG = { ...CONFIG_INICIAL, inicio: '2027-01-01' }
const ses = (o) => ({
  id: 's1', childId: 'c1', specialistId: 'u1', date: '2027-01-05', attendance: 'asistio',
  objectivesWorked: [{ objectiveId: 'o1' }], observation: 'Bien', ...o,
})
const datos = (o) => ({ children: [{ id: 'c1', name: 'Ana', lastName: 'Ruiz' }], sessions: [], documents: [], ...o })
const uno = (d, config = CONFIG) => itemsDePlanilla(datos(d), config)[0]

describe('quincenas', () => {
  it('parte el mes en 1–15 y 16–fin', () => {
    expect(quincenaDe('2027-02-15')).toEqual({ desde: '2027-02-01', hasta: '2027-02-15' })
    expect(quincenaDe('2027-02-16')).toEqual({ desde: '2027-02-16', hasta: '2027-02-28' })
    expect(quincenaDe('2028-02-29').hasta).toBe('2028-02-29')
  })
  it('avanza y retrocede cruzando el año', () => {
    expect(quincenaVecina(quincenaDe('2027-01-03'), -1)).toEqual({ desde: '2026-12-16', hasta: '2026-12-31' })
    expect(quincenaVecina(quincenaDe('2026-12-20'), 1)).toEqual({ desde: '2027-01-01', hasta: '2027-01-15' })
  })
})

describe('lo que se paga', () => {
  it('35 % de $55, $60 y $100', () => {
    expect(uno({ sessions: [ses()] }).monto).toBe(19.25)
    expect(uno({ sessions: [ses()], tiposDeNino: [{ childId: 'c1', tipoCobro: 'individual' }] }).monto).toBe(21)
    const doc = { id: 'd1', childId: 'c1', type: 'evaluacion', authorId: 'u1', date: '2027-01-05', notes: 'Informe' }
    const anam = { id: 'd2', childId: 'c1', type: 'anamnesis', fields: { isForm: true, motivoConsulta: 'x' } }
    expect(uno({ documents: [doc, anam] })).toMatchObject({ monto: 35, estado: 'por_cobrar' })
  })
  it('lo marcado en la sesión manda sobre el tipo del niño', () => {
    const i = uno({ sessions: [ses()], cobros: [{ ref: 'sesion:s1', tipoCobro: 'individual', cobrada: true }] })
    expect(i).toMatchObject({ tipoCobro: 'individual', monto: 21, estado: 'lista' })
  })
  it('una persona puede tener otro porcentaje', () => {
    expect(uno({ sessions: [ses()], personas: [{ userId: 'u1', porcentaje: 40 }] }).monto).toBe(22)
  })
  it('lo que no asistió no es un concepto', () => {
    expect(itemsDePlanilla(datos({ sessions: [ses({ attendance: 'no_show' })] }), CONFIG)).toEqual([])
  })
  it('nada anterior al inicio entra', () => {
    expect(itemsDePlanilla(datos({ sessions: [ses({ date: '2026-12-31' })] }), CONFIG)).toEqual([])
  })
})

describe('estados', () => {
  it('sin objetivos o sin nota está incompleta, aunque esté cobrada', () => {
    const i = uno({ sessions: [ses({ observation: '  ', objectivesWorked: [] })], cobros: [{ ref: 'sesion:s1', cobrada: true }] })
    expect(i.estado).toBe('incompleta')
    expect(i.falta).toEqual(['objetivos', 'nota'])
  })
  it('excluida por administración', () => {
    expect(uno({ sessions: [ses()], cobros: [{ ref: 'sesion:s1', excluida: true, cobrada: true }] }).estado).toBe('excluida')
  })
  it('lo pagado conserva el monto que se pagó', () => {
    const i = uno({ sessions: [ses()], lineas: [{ ref: 'sesion:s1', monto: '19.25' }] },
      { ...CONFIG, tarifas: { ...CONFIG.tarifas, paquete: 100 } })
    expect(i).toMatchObject({ estado: 'pagada', monto: 19.25 })
  })
  it('avisa de duplicadas y modalidad', () => {
    const items = itemsDePlanilla(datos({ sessions: [ses(), ses({ id: 's2', modalidad: 'Suplencia' })] }), CONFIG)
    expect(items[0].avisos).toEqual(['posible duplicada'])
    expect(items[1].avisos).toEqual(['posible duplicada', 'Suplencia'])
  })
})

describe('completitud', () => {
  it('la evaluación pide informe y anamnesis', () => {
    expect(faltaEnEvaluacion({ childId: 'c1', fields: {} }, [])).toEqual(['informe', 'anamnesis'])
    expect(faltaEnEvaluacion({ childId: 'c1', fields: { pdfData: 'data:x' } },
      [{ childId: 'c1', type: 'anamnesis', notes: 'ok' }])).toEqual([])
  })
  it('una anamnesis vacía no cuenta', () => {
    const vacia = [{ childId: 'c1', type: 'anamnesis', fields: { isForm: true, motivoConsulta: '' } }]
    expect(pendientesDeExpediente({ id: 'c1' }, vacia, [])).toEqual(['anamnesis', 'plan de trabajo', 'objetivos'])
  })
  it('una sesión completa no pide nada', () => {
    expect(faltaEnSesion(ses())).toEqual([])
  })
})

describe('resumen y cierre', () => {
  const items = itemsDePlanilla(datos({
    sessions: [
      ses({ id: 'a', date: '2027-01-02' }), ses({ id: 'b', date: '2027-01-20' }),
      ses({ id: 'c', date: '2027-02-02' }), ses({ id: 'd', date: '2027-01-03', observation: '' }),
      ses({ id: 'e', date: '2027-01-04', specialistId: 'u2' }),
    ],
    cobros: ['a', 'b', 'c', 'e'].map((id) => ({ ref: `sesion:${id}`, cobrada: true })),
  }), CONFIG)

  it('arrastra lo anterior sin pagar y deja fuera lo posterior', () => {
    const r = resumenPorTerapeuta(items, 'u1', '2027-01-31')
    expect(r.total.lista).toEqual({ n: 2, monto: 38.5 })
    expect(r.total.incompleta.n).toBe(1)
  })
  it('cierra solo lo listo, de las personas en planilla', () => {
    const lineas = lineasParaCerrar(items, ['u1'], '2027-01-31')
    expect(lineas.map((l) => l.ref)).toEqual(['sesion:a', 'sesion:b'])
    expect(lineas[0]).toMatchObject({ specialist_id: 'u1', monto: 19.25, concepto: 'Ana Ruiz · Paquete' })
  })
})

describe('CSV', () => {
  it('escapa comas y neutraliza fórmulas', () => {
    expect(planillaEnCsv([['=SUM(A1)', 'a,b', 'x"y']])).toBe(`'=SUM(A1),"a,b","x""y"`)
  })
})
