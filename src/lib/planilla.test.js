import { describe, it, expect } from 'vitest'
import {
  CONFIG_INICIAL, quincenaDe, quincenaVecina, faltaEnSesion, faltaEnEvaluacion,
  diaDePago, quincenaAPagar, pendientesDeExpediente, reglaDe, tarifasQueAplican, itemsDePlanilla, resumenPorTerapeuta, lineasParaCerrar, planillaEnCsv,
} from './planilla.js'

const CONFIG = { ...CONFIG_INICIAL, inicio: '2027-01-01' }
const ses = (o) => ({
  id: 's1', childId: 'c1', specialistId: 'u1', date: '2027-01-05', attendance: 'asistio',
  objectivesWorked: [{ objectiveId: 'o1' }], activities: ['Masilla'], observation: 'Bien', nextSteps: 'Practicar', ...o,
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

describe('día de pago', () => {
  it('el 15 y el 30; en febrero el último', () => {
    expect(diaDePago(quincenaDe('2027-01-20'))).toBe('2027-01-30')
    expect(diaDePago(quincenaDe('2027-02-20'))).toBe('2027-02-28')
    expect(quincenaAPagar('2027-01-15').desde).toBe('2027-01-01')
    expect(quincenaAPagar('2027-01-30').desde).toBe('2027-01-16')
    expect(quincenaAPagar('2027-02-10').desde).toBe('2027-01-16')
  })
})

describe('lo que se paga', () => {
  it('35 % de $55, $60 y $100', () => {
    expect(uno({ sessions: [ses()] }).monto).toBe(19.25)
    expect(uno({ sessions: [ses()], tiposDeNino: [{ childId: 'c1', tipoCobro: 'individual' }] }).monto).toBe(21)
    const doc = { id: 'd1', childId: 'c1', type: 'evaluacion', authorId: 'u1', date: '2027-01-05', fields: { pdfData: 'data:x' } }
    expect(uno({ documents: [doc] })).toMatchObject({ monto: 35, estado: 'por_cobrar' })
  })
  it('lo marcado en la sesión manda sobre el tipo del niño', () => {
    const i = uno({ sessions: [ses()], cobros: [{ ref: 'sesion:s1', tipoCobro: 'individual', cobrada: true }] })
    expect(i).toMatchObject({ tipoCobro: 'individual', monto: 21, estado: 'lista' })
  })
  it('una persona puede tener otro porcentaje', () => {
    expect(uno({ sessions: [ses()], personas: [{ userId: 'u1', porcentaje: 40 }] }).monto).toBe(22)
  })
  it('psicología y fono: 50 %, con sus precios', () => {
    const psico = [{ userId: 'u1', porcentaje: '50.00', tarifas: { paquete: 80, individual: 80 } }]
    expect(uno({ sessions: [ses()], personas: psico }).monto).toBe(40)
    expect(uno({ sessions: [ses()], personas: psico, tiposDeNino: [{ childId: 'c1', tipoCobro: 'individual' }] }).monto).toBe(40)
    const fono = [{ userId: 'u1', porcentaje: 50, tarifas: null }]
    expect(uno({ sessions: [ses()], personas: fono }).monto).toBe(27.5)
    expect(uno({ sessions: [ses()], personas: fono, tiposDeNino: [{ childId: 'c1', tipoCobro: 'individual' }] }).monto).toBe(30)
  })
  it('a cada quien se le muestra solo lo que le aplica', () => {
    const ver = (p) => tarifasQueAplican(reglaDe('u1', CONFIG, p)).map((t) => `${t.nombre}=${t.monto}`)
    expect(ver([{ userId: 'u1', tarifas: { evaluacion_is: 250 } }])).toEqual(
      ['Sesión de paquete=19.25', 'Sesión individual=21', 'Evaluación=35', 'Evaluación de Integración Sensorial y TO=87.5'])
    expect(ver([{ userId: 'u1', porcentaje: 50, tarifas: { paquete: 80, individual: 80 } }])).toEqual(['Sesión=40', 'Evaluación=50'])
    expect(ver([{ userId: 'u1', porcentaje: 50 }])).toEqual(['Sesión de paquete=27.5', 'Sesión individual=30', 'Evaluación=50'])
  })
  it('la evaluación de integración sensorial y TO vale $250', () => {
    const doc = { id: 'd1', childId: 'c1', type: 'evaluacion', authorId: 'u1', date: '2027-01-05', fields: { pdfPath: 'd1/x.pdf', tipoEvaluacion: 'evaluacion_is' } }
    const personas = [{ userId: 'u1', tarifas: { evaluacion_is: 250 } }]
    expect(uno({ documents: [doc], personas })).toMatchObject({ tipoCobro: 'evaluacion_is', monto: 87.5 })
    expect(uno({ documents: [doc], personas, cobros: [{ ref: 'evaluacion:d1', tipoCobro: 'evaluacion' }] }).monto).toBe(35)
    // Sin ese precio se paga como evaluación corriente.
    expect(uno({ documents: [doc] })).toMatchObject({ tipoCobro: 'evaluacion', monto: 35 })
  })
  it('el no-show se cobra sin escribir nada', () => {
    const vacia = { attendance: 'no_show', objectivesWorked: [], activities: [], observation: '', nextSteps: '' }
    expect(uno({ sessions: [ses(vacia)] })).toMatchObject({ monto: 19.25, estado: 'por_cobrar', avisos: ['no asistió'] })
  })
  it('cancelada y reprogramada no son conceptos', () => {
    const sessions = [ses({ attendance: 'cancelo' }), ses({ id: 's2', attendance: 'reprogramada' })]
    expect(itemsDePlanilla(datos({ sessions }), CONFIG)).toEqual([])
  })
  it('nada anterior al inicio entra', () => {
    expect(itemsDePlanilla(datos({ sessions: [ses({ date: '2026-12-31' })] }), CONFIG)).toEqual([])
  })
})

describe('estados', () => {
  it('si falta una parte está incompleta, aunque esté cobrada', () => {
    const i = uno({ sessions: [ses({ observation: '  ', objectivesWorked: [], activities: [], nextSteps: '' })], cobros: [{ ref: 'sesion:s1', cobrada: true }] })
    expect(i.estado).toBe('incompleta')
    expect(i.falta).toEqual(['objetivos', 'actividades', 'nota', 'recomendaciones'])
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
  it('la evaluación pide su PDF, no basta el texto', () => {
    expect(faltaEnEvaluacion({ childId: 'c1', notes: 'Informe', fields: {} })).toEqual(['PDF'])
    expect(faltaEnEvaluacion({ childId: 'c1', fields: { pdfData: 'data:x' } })).toEqual([])
  })
  it('dos archivos de la misma evaluación avisan', () => {
    const doc = (id, date) => ({ id, childId: 'c1', type: 'evaluacion', authorId: 'u1', date, fields: { pdfData: 'data:x' } })
    const items = itemsDePlanilla(datos({ documents: [doc('d1', '2027-01-05'), doc('d2', '2027-01-09'), doc('d3', '2027-08-01')] }), CONFIG)
    expect(items.map((i) => i.avisos.length)).toEqual([1, 1, 0])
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
