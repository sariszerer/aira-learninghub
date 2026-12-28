import { describe, it, expect, vi } from 'vitest'

// Una base de mentira que anota lo que se le pide.
const pedido = vi.hoisted(() => ({ update: null, filas: {} }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => {
      const q = {
        select: (columnas) => { q.columnas = columnas; return q },
        is: async () => ({ data: pedido.filas.sin, error: null }),
        not: async () => ({ data: q.columnas.includes('fields') ? null : pedido.filas.con, error: null }),
        update: (fila) => { pedido.update = fila; return { eq: () => ({ select: async () => ({ data: [{ id: 'x' }], error: null }) }) } },
      }
      return q
    },
  }),
}))

const { db } = await import('./supabase.js')
const { tienePdf } = await import('./lib/adjuntos.js')

describe('documentos sin arrastrar los PDF', () => {
  it('la lista marca cuáles tienen archivo sin traerlo', async () => {
    pedido.filas = {
      sin: [{ id: 'a', date: '2027-01-01', fields: { motivo: 'x' } }],
      con: [{ id: 'b', date: '2027-01-02', archivo_nombre: 'informe.pdf' }],
    }
    const docs = await db.getDocuments()
    expect(docs.map((d) => d.id)).toEqual(['b', 'a'])
    expect(docs[0].fields).toEqual({ archivoAparte: 'b', pdfName: 'informe.pdf' })
    expect(tienePdf(docs[0].fields)).toBe(true)
    expect(tienePdf(docs[1].fields)).toBe(false)
  })

  it('editar uno de esos no borra su PDF', async () => {
    await db.updateDocument({ id: 'b', date: '2027-01-02', notes: 'nueva', fields: { archivoAparte: 'b' } })
    expect(pedido.update).not.toHaveProperty('fields')
    await db.updateDocument({ id: 'a', date: '2027-01-01', fields: { motivo: 'y' } })
    expect(pedido.update.fields).toEqual({ motivo: 'y' })
  })
})
