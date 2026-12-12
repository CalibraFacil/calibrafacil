import { describe, expect, it } from 'vitest'

import { certificatePdfLabel } from './job-certificate-panel'

describe('certificatePdfLabel', () => {
  it('says "assinado" only when the server says the PDF is signed', () => {
    expect(
      certificatePdfLabel({ certificateUrl: 'k', certificateSigned: true }),
    ).toBe('PDF assinado')
    expect(
      certificatePdfLabel({ certificateUrl: 'k', certificateSigned: false }),
    ).toBe('PDF sem assinatura digital')
    expect(certificatePdfLabel({ certificateUrl: 'k' })).toBe('PDF emitido')
    expect(
      certificatePdfLabel({ certificateUrl: null, certificateSigned: true }),
    ).toBe('PDF ainda não disponível')
  })
})
