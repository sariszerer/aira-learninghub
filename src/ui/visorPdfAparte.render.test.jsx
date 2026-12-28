// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'

const db = vi.hoisted(() => ({ getArchivo: vi.fn() }))
vi.mock('../supabase.js', () => ({ supabase: {}, db }))

const VisorPdf = (await import('./VisorPdf.jsx')).default

describe('VisorPdf con el archivo aparte', () => {
  it('lo pide al abrir y lo muestra', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    URL.createObjectURL = () => 'blob:pdf'
    URL.revokeObjectURL = () => {}
    db.getArchivo.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }))
    const caja = document.body.appendChild(document.createElement('div'))
    const raiz = createRoot(caja)
    await act(async () => { raiz.render(<VisorPdf fields={{ pdfPath: 'd1/x.pdf', pdfName: 'informe.pdf' }} onClose={() => {}} />) })
    await act(async () => {})
    expect(db.getArchivo).toHaveBeenCalledWith(expect.objectContaining({ pdfPath: 'd1/x.pdf' }))
    expect(document.body.querySelector('iframe').getAttribute('src')).toBe('blob:pdf')
    act(() => raiz.unmount())
  })
})
