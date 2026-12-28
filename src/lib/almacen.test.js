import { describe, it, expect, vi } from 'vitest'
import { almacenDeArchivos } from './almacen.js'

// Devuelve en cada lectura la siguiente lista de rutas.
const base = (...lecturas) => {
  const remove = vi.fn(async () => ({ error: null }))
  const consulta = {
    select: () => consulta, not: () => consulta, order: () => consulta,
    range: async () => ({ data: lecturas.shift().map((ruta) => ({ ruta })), error: null }),
  }
  return { remove, cliente: { from: () => consulta, storage: { from: () => ({ remove }) } } }
}

describe('borrar con sus archivos', () => {
  it('quita solo los que dejaron de tener fila', async () => {
    const { cliente, remove } = base(['a/1.pdf', 'b/2.pdf'], ['b/2.pdf'])
    await almacenDeArchivos(cliente).borrandoCon(async () => {})
    expect(remove).toHaveBeenCalledWith(['a/1.pdf'])
  })
  it('si el borrado falla no toca ningún archivo', async () => {
    const { cliente, remove } = base(['a/1.pdf'])
    await expect(almacenDeArchivos(cliente).borrandoCon(async () => { throw new Error('no') })).rejects.toThrow('no')
    expect(remove).not.toHaveBeenCalled()
  })
})
