// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ServiceOrderQuote } from '../types'
import { QuoteManualApprovalDialog } from './quote-manual-approval-dialog'

const QUOTE: ServiceOrderQuote = {
  id: 10,
  status: 'sent',
  version: 1,
  totalCents: 42000,
  approvedOptionalItemIds: [],
  items: [
    {
      id: 1,
      type: 'service',
      description: 'Reparo da célula',
      quantity: 1,
      unit: 'un',
      unitPriceCents: 42000,
      totalPriceCents: 42000,
    },
    {
      id: 2,
      type: 'part',
      description: 'Capa protetora',
      quantity: 1,
      unit: 'un',
      unitPriceCents: 8000,
      totalPriceCents: 8000,
      optional: true,
    },
    {
      id: 3,
      type: 'service',
      description: 'Limpeza interna',
      quantity: 1,
      unit: 'un',
      unitPriceCents: 5000,
      totalPriceCents: 5000,
      optional: true,
    },
  ],
}

function text(node: HTMLElement | null) {
  return (node?.textContent ?? '').replaceAll(' ', ' ')
}

afterEach(() => cleanup())

describe('QuoteManualApprovalDialog', () => {
  it('starts without optionals and keeps a running approved total', () => {
    render(
      <QuoteManualApprovalDialog
        open
        onOpenChange={() => {}}
        quote={QUOTE}
        currency="BRL"
        onConfirm={() => {}}
      />,
    )

    expect(text(screen.getByRole('status'))).toBe(
      'Total aprovado: R$ 420,00 (sem opcionais)',
    )
    expect(
      screen.getByText(
        (content) =>
          content.replaceAll(' ', ' ') ===
          'Aprovar o orçamento de R$ 420,00, sem opcionais?',
      ),
    ).toBeTruthy()

    fireEvent.click(screen.getAllByRole('checkbox')[0]!)
    expect(text(screen.getByRole('status'))).toBe(
      'Total aprovado: R$ 500,00 (com 1 opcional)',
    )
    expect(
      screen.getByText(
        (content) =>
          content.replaceAll(' ', ' ') ===
          'Aprovar o orçamento de R$ 500,00, com o opcional Capa protetora?',
      ),
    ).toBeTruthy()

    fireEvent.click(screen.getAllByRole('checkbox')[1]!)
    expect(text(screen.getByRole('status'))).toBe(
      'Total aprovado: R$ 550,00 (com 2 opcionais)',
    )
  })

  it('sends who approved, the evidence and the chosen optionals', () => {
    const onConfirm = vi.fn()
    render(
      <QuoteManualApprovalDialog
        open
        onOpenChange={() => {}}
        quote={QUOTE}
        currency="BRL"
        onConfirm={onConfirm}
      />,
    )
    const submit = screen.getByRole('button', { name: 'Registrar aprovação' })
    expect(submit).toHaveProperty('disabled', true)

    fireEvent.change(screen.getByLabelText('Quem aprovou'), {
      target: { value: 'Ana Souza' },
    })
    fireEvent.change(screen.getByLabelText('Evidência'), {
      target: { value: 'Aprovado por telefone' },
    })
    fireEvent.click(screen.getAllByRole('checkbox')[1]!)
    fireEvent.click(submit)

    expect(onConfirm).toHaveBeenCalledWith({
      approvedByName: 'Ana Souza',
      manualApprovalEvidenceType: 'phone',
      manualApprovalEvidenceText: 'Aprovado por telefone',
      optionalItemIds: [3],
    })
  })
})
