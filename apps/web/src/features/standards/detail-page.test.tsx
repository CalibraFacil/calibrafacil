// @vitest-environment jsdom

import React from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(
  (): { standard: unknown; recall: unknown; role: string } => ({
    standard: null,
    recall: null,
    role: 'admin',
  }),
)

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    render: renderProp,
  }: {
    children?: React.ReactNode
    to?: string
    render?: React.ReactNode
  }) => (renderProp ? <>{renderProp}</> : <a href={to}>{children}</a>),
  useNavigate: () => vi.fn(),
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

vi.mock('@/utils/api', () => ({ calibraApi: { standards: {} } }))

vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => state.role,
  useIsLabManager: () => true,
}))

vi.mock('@/runtime/use-operation-availability', () => ({
  useOperationAvailability: () => ({ available: true }),
}))

vi.mock('@/features/standards/queries', () => ({
  useStandardDetailData: () => ({
    data: state.standard,
    isLoading: false,
    error: null,
  }),
  useStandardAuditLogData: () => ({
    data: {
      data: [
        {
          id: 1,
          action: 'create',
          performedAt: '2026-01-02T12:00:00.000Z',
          performedByName: 'Ana',
        },
      ],
    },
  }),
  useStandardRecallData: () => ({ data: { data: state.recall } }),
  useStandardUsageData: () => ({
    data: { data: { inUse: [], inUseTotal: 0, issuedCount: 0 } },
  }),
}))
vi.mock('@/components/record/use-record-comments', () => ({
  useRecordComments: () => ({
    available: true,
    unavailableMessage: null,
    comments: [],
    isLoading: false,
    error: null,
    pending: false,
    publish: vi.fn(),
  }),
}))

vi.mock('@/features/standards/components/standard-recall-panel', () => ({
  StandardRecallPanel: ({ standardStatus }: { standardStatus: string }) =>
    standardStatus === 'OUT_OF_TOLERANCE' || state.recall ? (
      <section aria-label="Recall e impacto" />
    ) : null,
}))
vi.mock(
  '@/features/standards/components/standard-certificate-document-panel',
  () => ({
    StandardCertificateDocumentPanel: () => null,
    StandardCertificateDocumentRow: () => null,
  }),
)
vi.mock('@/features/spc/components/standard-spc-panel', () => ({
  StandardSpcPanel: () => null,
}))

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'
import { StandardDetailPage } from './detail-page'

function standard(status: string) {
  return {
    id: 4,
    name: 'Massa padrão 1 kg',
    kind: 'mass',
    type: 'E2',
    serialNumber: 'SN-0042',
    manufacturer: 'Mettler',
    model: 'XS',
    certificateNumber: 'LRM-2026-001',
    calibratedBy: 'Lab Ref',
    calibrationDate: '2026-01-10T00:00:00.000Z',
    nextCalibrationDate: '2027-01-10T00:00:00.000Z',
    referenceValue: 1,
    uncertainty: 0.05,
    uncertaintyUnit: 'mg',
    coverageFactor: 2,
    distribution: 'normal',
    drift: null,
    certifiedValues: null,
    metrologyData: null,
    status,
    isExpired: false,
    daysUntilExpiry: 200,
    createdAt: '2026-01-02T12:00:00.000Z',
    updatedAt: '2026-01-02T12:00:00.000Z',
  }
}

function renderPage(
  status: string,
  role = 'admin',
  recall: unknown = null,
  overrides: Record<string, unknown> = {},
) {
  state.standard = { ...standard(status), ...overrides }
  state.recall = recall
  state.role = role
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <StandardDetailPage id="massa-padrao-1-kg-4" />
    </QueryClientProvider>,
  )
}

describe('standard record page', () => {
  afterEach(cleanup)

  it('names the standard in one title line, the certificate facts once in the properties', () => {
    renderPage('ACTIVE')

    const header = document.querySelector<HTMLElement>(
      '[data-slot="page-header"]',
    )
    if (!header) throw new Error('no record title')
    expect(
      within(header).getByRole('heading', { name: 'Massa padrão 1 kg' }),
    ).toBeTruthy()
    expect(
      document.querySelector('[data-slot="record-top-bar-code"]')?.textContent,
    ).toBe('SN-0042')
    expect(
      within(screen.getByRole('region', { name: 'Propriedades' })).getByText(
        'Ativo',
      ),
    ).toBeTruthy()
    expect(within(header).getByText('Mettler XS')).toBeTruthy()
    expect(within(header).queryByText('LRM-2026-001')).toBeNull()
    const properties = screen.getByRole('region', { name: 'Propriedades' })
    expect(within(properties).getByText('LRM-2026-001')).toBeTruthy()
    expect(screen.getAllByText('LRM-2026-001')).toHaveLength(1)
    const card = screen.getByRole('region', { name: 'Validade do certificado' })
    expect(card.textContent).toContain('Válido até 10/01/2027')
  })

  it('makes renewing the certificate the primary command of an active standard', () => {
    renderPage('ACTIVE')

    expect(
      screen.getByRole('link', { name: 'Renovar certificado' }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('region', { name: 'Recall e impacto' }),
    ).toBeNull()
  })

  it('promotes the recall review when the standard is out of tolerance', () => {
    renderPage('OUT_OF_TOLERANCE')

    expect(
      screen.getByRole('button', { name: 'Avaliar impacto e recall' }),
    ).toBeTruthy()
    const properties = screen.getByRole('region', { name: 'Propriedades' })
    expect(within(properties).getByText('Fora de tolerância')).toBeTruthy()
    expect(screen.queryByText('Recall a avaliar')).toBeNull()
    const recallPanel = screen.getByRole('region', { name: 'Recall e impacto' })
    const values = screen.getByRole('region', { name: 'Valores certificados' })
    expect(
      recallPanel.compareDocumentPosition(values) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('goes back to renewing once the recall has been sent', () => {
    renderPage('OUT_OF_TOLERANCE', 'admin', {
      status: 'SENT',
      ncId: 9,
      ncNumber: 'NC-0009',
      counts: { total: 3, acknowledged: 1 },
    })

    expect(
      screen.getByRole('link', { name: 'Renovar certificado' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('region', { name: 'Recall e impacto' }),
    ).toBeTruthy()
  })

  it('keeps the command and says why when the role cannot run it', () => {
    renderPage('ACTIVE', 'technician')

    const renew = screen.getByRole('button', { name: 'Renovar certificado' })
    expect(renew.getAttribute('aria-disabled')).toBe('true')
  })

  it('lists the audit log as the Atividade section, last, not a tab', () => {
    renderPage('ACTIVE')

    expect(screen.queryByRole('tab', { name: /Linha do tempo/ })).toBeNull()
    const activity = screen.getByRole('region', { name: 'Atividade' })
    expect(
      within(activity).getByRole('list', { name: 'Atividade do padrão' }),
    ).toBeTruthy()
    const sections = screen
      .getAllByRole('region')
      .filter((region) => region.closest('[data-slot="record-evidence"]'))
    expect(sections.at(-1)).toBe(activity)
  })

  it('keeps the record skeleton: one primary in the rail, Atividade last', () => {
    renderPage('ACTIVE')
    expectRecordSkeleton({ primary: 'Renovar certificado' })
    cleanup()
    renderPage('ACTIVE', 'technician')
    expectRecordSkeleton({ primary: 'Renovar certificado', blocked: true })
  })

  it('shows a channel under ONE heading, without the columns no point fills, units under the label', () => {
    renderPage('ACTIVE', 'admin', null, {
      metrologyData: {
        massValues: [],
        channels: [
          {
            key: 'forca',
            label: 'Força de compressão',
            quantity: 'force',
            unit: 'N',
            value: null,
            correction: null,
            uncertainty: null,
            coverageFactor: null,
            points: [
              {
                reference: 500,
                indication: 499.88,
                meanReading: null,
                correction: 0.12,
                uncertainty: 0.35,
                unit: 'N',
                coverageFactor: 2,
                degreesOfFreedom: null,
              },
            ],
          },
        ],
      },
    })
    const values = screen.getByRole('region', { name: 'Valores certificados' })
    expect(values.querySelectorAll('h2, h3, h4')).toHaveLength(1)
    expect(values.textContent).toContain(
      'Força de compressão · 1 ponto calibrado',
    )
    expect(
      within(values).queryByRole('table', { name: 'Canais metrológicos' }),
    ).toBeNull()
    const headers = within(values)
      .getAllByRole('columnheader')
      .map((cell) => cell.textContent)
    expect(headers.some((text) => text?.startsWith('Média'))).toBe(false)
    expect(headers).not.toContain('Graus de liberdade')
    expect(headers[0]).toBe('ReferênciaN')
    expect(headers.some((text) => text?.includes('('))).toBe(false)
  })
  it('lines the certified values up on the decimal comma, no zeros invented, with a true minus', () => {
    renderPage('ACTIVE', 'admin', null, {
      certifiedValues: [
        { nominal: '1 g', value: 1.0000001, uncertainty: 0.00004, unit: 'g' },
        {
          nominal: '20 g',
          value: 20.000002,
          uncertainty: 0.0000533,
          unit: 'g',
        },
        { nominal: '50 g', value: -0.5, uncertainty: 0.00004, unit: 'g' },
      ],
    })
    const values = screen.getByRole('table', { name: 'Valores certificados' })
    const rows = within(values).getAllByRole('row').slice(1)
    const cells = rows.map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent ?? ''),
    )
    expect(cells[0]?.[1]).toBe('1,0000001')
    expect(cells[1]?.[1]).toBe('20,000002')
    expect(cells[2]?.[1]?.startsWith('\u22120,5')).toBe(true)
    const fillers = values.querySelectorAll('[data-slot="decimal-filler"]')
    expect(fillers.length).toBeGreaterThan(0)
    for (const filler of fillers) {
      expect(filler.getAttribute('aria-hidden')).toBe('true')
      expect(filler.textContent).toBe('')
    }
  })
})
