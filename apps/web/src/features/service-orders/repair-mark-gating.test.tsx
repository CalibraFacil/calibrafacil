import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import {
  ServiceOrderIntakeDocumentHtml,
  type ServiceOrderDocumentData,
} from '@calibra-facil/documents'

function docData(
  metrologyRegime: 'INDUSTRIAL' | 'LEGAL' | 'UNKNOWN',
): ServiceOrderDocumentData {
  return {
    serviceOrderNumber: 'OS-2026-0001',
    openedAt: '2026-01-15T00:00:00.000Z',
    lab: { name: 'Laboratório Teste' },
    customer: { name: 'Cliente Teste' },
    asset: {
      name: 'Hidrômetro',
      serialNumber: 'SN-1',
      metrologyRegime,
    },
    intake: {
      claimedDefect: 'Não mede',
      intakeCondition: 'Recebido com avarias',
      removedSealingMarkNumber: 'LACRE-ANTIGO-1',
      affixedSealingMarkNumber: 'LACRE-NOVO-1',
      inmetroRepairMarkNumber: 'ETQ-REPARO-1',
    },
  }
}

describe('REQ-DROPBOOL-001: service-order repair-mark gating by metrology_regime', () => {
  it('renders the Marca de Reparo / marca de selagem fields for a LEGAL instrument', () => {
    const html = renderToStaticMarkup(
      <ServiceOrderIntakeDocumentHtml data={docData('LEGAL')} />,
    )

    expect(html).toContain('Marca de Reparo (nº)')
    expect(html).toContain('Marca de selagem retirada')
    expect(html).toContain('Marca de selagem aposta')
  })

  it('omits the Marca de Reparo / marca de selagem fields for a non-LEGAL instrument', () => {
    for (const regime of ['INDUSTRIAL', 'UNKNOWN'] as const) {
      const html = renderToStaticMarkup(
        <ServiceOrderIntakeDocumentHtml data={docData(regime)} />,
      )

      expect(html).not.toContain('Marca de Reparo (nº)')
      expect(html).not.toContain('Marca de selagem retirada')
      expect(html).not.toContain('Marca de selagem aposta')
    }
  })
})
