// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DocumentCreditDto } from '@calibra-facil/contracts'

import { canVoidCreditNote } from './credit-note-display'
import { DocumentCreditSection } from './document-credit-section'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    params: _params,
    to: _to,
    ...rest
  }: React.PropsWithChildren<Record<string, unknown>>) => (
    <a {...rest}>{children}</a>
  ),
}))

afterEach(cleanup)

function credit(overrides: Partial<DocumentCreditDto>): DocumentCreditDto {
  return {
    documentId: 7,
    sellerCountry: 'FR',
    rule: {
      allowed: true,
      instrument: 'credit_note',
      series: 'AV',
      voidIssued: false,
    },
    creditable: true,
    block: null,
    fullAvailable: true,
    currency: 'EUR',
    totalCents: 60_000,
    creditedTotalCents: 0,
    pendingTotalCents: 0,
    remainingTotalCents: 60_000,
    items: [],
    creditNotes: [],
    ...overrides,
  }
}

const issuedNote: DocumentCreditDto['creditNotes'][number] = {
  id: 3,
  publicId: '7b0b1c9e-1d4e-4bb5-9a59-6f3d0d4f0a11',
  creditNoteNumber: 'AV-2026-0001',
  status: 'ISSUED',
  instrument: 'credit_note',
  scope: 'partial',
  reasonCode: 'price_correction',
  documentId: 7,
  documentPublicId: 'a8a35f2d-4f4f-4c55-9a0f-5b1d4a1f0c22',
  documentNumber: 'FIN-2026-0042',
  customerId: 1,
  customerName: 'Aéro Composants',
  unitId: 1,
  unitName: 'Paris',
  issueDate: '2026-12-14',
  currency: 'EUR',
  subtotalCents: 10_000,
  taxCents: 2_000,
  totalCents: 12_000,
  createdAt: '2026-12-14T10:00:00.000Z',
}

describe('credits on a billing document', { timeout: 30_000 }, () => {
  it('explains in plain words why a Brazilian document takes no credit note', () => {
    render(
      <DocumentCreditSection
        credit={credit({
          sellerCountry: 'BR',
          rule: { allowed: false, refusal: 'nfse_cancel_substitute' },
          creditable: false,
          block: 'country_refuses',
        })}
      />,
    )
    expect(
      screen.getByText('Nota de crédito não se aplica a este documento'),
    ).toBeTruthy()
    expect(screen.getByText(/ela é cancelada, ou substituída/)).toBeTruthy()
  })

  it('explains that Mexico credits with a CFDI de egreso', () => {
    render(
      <DocumentCreditSection
        credit={credit({
          sellerCountry: 'MX',
          rule: { allowed: false, refusal: 'cfdi_egreso' },
          creditable: false,
          block: 'country_refuses',
        })}
      />,
    )
    expect(screen.getByText(/CFDI de egreso/)).toBeTruthy()
  })

  it('shows nothing until the document has a credit note', () => {
    const { container } = render(<DocumentCreditSection credit={credit({})} />)
    expect(container.textContent).toBe('')
  })

  it('shows the credited balance and each credit note', () => {
    render(
      <DocumentCreditSection
        credit={credit({
          creditedTotalCents: 12_000,
          remainingTotalCents: 48_000,
          fullAvailable: false,
          creditNotes: [issuedNote],
        })}
      />,
    )
    expect(screen.getByText('AV-2026-0001')).toBeTruthy()
    expect(screen.getByText(/creditados de/)).toBeTruthy()
    expect(screen.getByText('Emitida')).toBeTruthy()
  })
})

describe('who may void a credit note', () => {
  it('discards any draft, voids an issued one only where the country allows it', () => {
    const france = {
      allowed: true,
      instrument: 'credit_note',
      series: 'AV',
      voidIssued: false,
    } as const
    const canada = { ...france, series: 'CN', voidIssued: true } as const
    expect(canVoidCreditNote({ status: 'DRAFT', rule: france })).toBe(true)
    expect(canVoidCreditNote({ status: 'ISSUED', rule: france })).toBe(false)
    expect(canVoidCreditNote({ status: 'ISSUED', rule: canada })).toBe(true)
    expect(canVoidCreditNote({ status: 'VOID', rule: canada })).toBe(false)
  })
})
