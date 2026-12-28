import { describe, it, expect, vi } from 'vitest'

// Una base de mentira que anota lo que se le pide.
const pedido = vi.hoisted(() => ({ update: null, filas: {} }))
const cubo = vi.hoisted(() => ({ upload: vi.fn(async () => ({ error: null })), download: vi.fn(async () => ({ data: 'blob', error: null })), remove: vi.fn(async () => ({ error: null })) }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    storage: { from: () => cubo },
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

const PDF = 'data:application/pdf;base64,JVBERg=='

describe('los PDF van a Storage', () => {
  it('a la fila va la ruta, no el archivo', async () => {
    await db.updateDocument({ id: 'd1', date: '2027-01-01', fields: { pdfData: PDF, pdfName: 'i.pdf' } })
    const ruta = cubo.upload.mock.calls.at(-1)[0]
    expect(ruta).toMatch(/^d1\/[0-9a-f]{24}\.pdf$/)
    expect(pedido.update.fields).toEqual({ pdfName: 'i.pdf', pdfPath: ruta })
    expect(tienePdf(pedido.update.fields)).toBe(true)
  })

  it('volver a guardar el mismo archivo no falla', async () => {
    cubo.upload.mockResolvedValueOnce({ error: { statusCode: '409', message: 'The resource already exists' } })
    await db.updateDocument({ id: 'd1', date: '2027-01-01', fields: { pdfData: PDF } })
    expect(pedido.update.fields.pdfPath).toBeTruthy()
  })

  it('si la subida falla no se escribe la fila', async () => {
    pedido.update = null
    cubo.upload.mockResolvedValueOnce({ error: { statusCode: '403', message: 'sin permiso' } })
    await expect(db.updateDocument({ id: 'd1', date: '2027-01-01', fields: { pdfData: PDF } }))
      .rejects.toMatchObject({ message: 'sin permiso' })
    expect(pedido.update).toBeNull()
  })

  it('al abrirlo se baja de Storage, y los de antes salen de la fila', async () => {
    expect(await db.getArchivo({ pdfPath: 'd1/x.pdf' })).toBe('blob')
    expect(await db.getArchivo({ pdfDatos: PDF })).toBe(PDF)
  })
})
