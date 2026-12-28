// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'

const db = vi.hoisted(() => ({ getArchivoDeDocumento: vi.fn() }))
vi.mock('../supabase.js', () => ({ supabase: {}, db }))

const VisorPdf = (await import('./VisorPdf.jsx')).default

describe('VisorPdf con el archivo aparte', () => {
  it('lo pide al abrir y lo muestra', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    URL.createObjectURL = () => 'blob:pdf'
    URL.revokeObjectURL = () => {}
    db.getArchivoDeDocumento.mockResolvedValue({ pdfData: 'data:application/pdf;base64,JVBERg==' })
    const caja = document.body.appendChild(document.createElement('div'))
    const raiz = createRoot(caja)
    await act(async () => { raiz.render(<VisorPdf fields={{ archivoAparte: 'd1', pdfName: 'informe.pdf' }} onClose={() => {}} />) })
    await act(async () => {})
    expect(db.getArchivoDeDocumento).toHaveBeenCalledWith('d1')
    expect(document.body.querySelector('iframe').getAttribute('src')).toBe('blob:pdf')
    act(() => raiz.unmount())
  })
})
