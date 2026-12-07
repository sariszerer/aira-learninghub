import { describe, it, expect } from 'vitest'
import { calcularActividad, rangoDe, hoyEnPanama, resumenEnTexto } from './actividad.js'

const users = [
  { id: 'u1', name: 'Ingrid' },
  { id: 'u2', name: 'Laura' },
]
const ninos = [
  { id: 'c1', name: 'Ana', lastName: 'Pérez', status: 'activo', assignedSpecialists: ['u1', 'u2'] },
  { id: 'c2', name: 'Beto', lastName: 'Ríos', status: 'activo', assignedSpecialists: ['u1'] },
  { id: 'c3', name: 'Caro', lastName: 'Sosa', status: 'inactivo', assignedSpecialists: ['u1'] },
]
const hoy = '2026-12-07'
const rango = rangoDe(7, hoy)

describe('rangoDe', () => {
  it('7 días termina hoy y empieza hace seis', () => {
    expect(rango).toEqual({ desde: '2026-12-01', hasta: '2026-12-07' })
  })
  it('cruza el cambio de año', () => {
    expect(rangoDe(3, '2027-01-01')).toEqual({ desde: '2026-12-30', hasta: '2027-01-01' })
  })
})

describe('hoyEnPanama', () => {
  it('usa el día de Panamá aunque en UTC ya sea el siguiente', () => {
    // 03:00 UTC del día 8 son las 22:00 del día 7 en Panamá (UTC-5).
    expect(hoyEnPanama(new Date('2026-12-08T03:00:00Z'))).toBe('2026-12-07')
  })
})

describe('calcularActividad', () => {
  const datos = {
    children: ninos, users,
    sessions: [
      { childId: 'c1', specialistId: 'u1', date: '2026-12-03' },
      { childId: 'c1', specialistId: 'u1', date: '2026-12-05' },
      { childId: 'c1', specialistId: 'u2', date: '2026-11-20' }, // fuera del periodo
    ],
    documents: [{ childId: 'c2', authorId: 'u1', date: '2026-12-02' }],
    objectives: [], meetings: [], evolutionReports: [], parentReports: [],
  }
  const r = calcularActividad(datos, rango)

  it('cuenta por tipo y por persona dentro del periodo', () => {
    const u1 = r.porEspecialista.find((e) => e.id === 'u1')
    expect(u1.conteo.sesiones).toBe(2)
    expect(u1.conteo.documentos).toBe(1)
    expect(u1.total).toBe(3)
  })

  it('no vigila expedientes inactivos', () => {
    expect(r.porNino.map((n) => n.id)).toEqual(['c1', 'c2'])
    expect(r.ninosVigilados).toBe(2)
  })

  it('"sin registro" es por persona, no por niño', () => {
    const u2 = r.porEspecialista.find((e) => e.id === 'u2')
    // c1 tiene movimiento, pero no de Laura en este periodo.
    expect(u2.sinRegistro).toEqual(['Ana Pérez'])
    expect(u2.total).toBe(0)
    const u1 = r.porEspecialista.find((e) => e.id === 'u1')
    expect(u1.sinRegistro).toEqual([])
  })

  it('la última actividad mira todo el historial, no solo el periodo', () => {
    expect(r.porEspecialista.find((e) => e.id === 'u2').ultima).toBe('2026-11-20')
  })

  it('un niño sin nada en el periodo se marca sin movimiento', () => {
    const sin = calcularActividad({ ...datos, sessions: [], documents: [] }, rango)
    expect(sin.ninosSinMovimiento).toBe(2)
  })

  it('ignora lo posterior al fin del periodo', () => {
    const f = calcularActividad({ ...datos, sessions: [{ childId: 'c1', specialistId: 'u1', date: '2026-12-09' }], documents: [] }, rango)
    expect(f.totales.todo).toBe(0)
  })

  it('el reporte a la familia cuenta para el niño pero no para una persona', () => {
    const f = calcularActividad({ ...datos, sessions: [], documents: [], parentReports: [{ childId: 'c2', generatedDate: '2026-12-04' }] }, rango)
    expect(f.porNino.find((n) => n.id === 'c2').conteo.reportes).toBe(1)
    expect(f.porEspecialista.every((e) => e.conteo.reportes === 0)).toBe(true)
  })

  it('un autor desconocido se nombra "Sin identificar"', () => {
    const f = calcularActividad({ ...datos, sessions: [{ childId: 'c1', specialistId: 'zz', date: '2026-12-03' }], documents: [] }, rango)
    expect(f.porEspecialista.find((e) => e.id === 'zz').nombre).toBe('Sin identificar')
  })
})

describe('resumenEnTexto', () => {
  it('lista a cada persona y no nombra a ningún niño', () => {
    const r = calcularActividad({
      children: ninos, users,
      sessions: [{ childId: 'c1', specialistId: 'u1', date: '2026-12-03' }],
      documents: [], objectives: [], meetings: [], evolutionReports: [], parentReports: [],
    }, rango)
    const t = resumenEnTexto(r)
    expect(t).toContain('• Ingrid: 1 sesión')
    expect(t).toContain('• Laura: sin registros · 1 de 1 niños sin registro')
    expect(t).not.toMatch(/Ana|Beto|Pérez/)
  })
})
