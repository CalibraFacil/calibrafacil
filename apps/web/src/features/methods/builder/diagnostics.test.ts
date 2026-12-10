import { describe, expect, it } from 'vitest'

import { describeDiagnostic } from './diagnostics'

describe('describeDiagnostic', () => {
  it('leaves an ordinary diagnostic as the server wrote it', () => {
    expect(
      describeDiagnostic({
        code: 'FORMULA_OK',
        message: 'Fórmula normalizada',
      }),
    ).toEqual({ message: 'Fórmula normalizada' })
  })

  it('summarises a raw schema-validation list in pt-BR and keeps the raw text', () => {
    const raw = JSON.stringify([
      { path: ['name'], message: 'Invalid input' },
      { path: ['inputs', 0, 'key'], message: 'Required' },
      { path: ['name'], message: 'Too short' },
    ])
    const view = describeDiagnostic({
      code: 'METHOD_SHAPE_INVALID',
      message: raw,
    })
    expect(view.message).toBe(
      'O rascunho tem 3 campos inválidos ou ausentes. Onde: Nome, Entradas › 1 › chave. Corrija e compile de novo.',
    )
    expect(view.detail).toBe(raw)
  })

  it('falls back to a generic sentence when the text is not an issue list', () => {
    const view = describeDiagnostic({
      code: 'METHOD_SHAPE_INVALID',
      message: 'Invalid method draft',
    })
    expect(view.message).toMatch(/incompleto/)
    expect(view.detail).toBe('Invalid method draft')
  })
})
