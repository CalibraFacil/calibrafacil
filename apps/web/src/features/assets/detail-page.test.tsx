// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'
import { buildJobsList } from '@calibra-facil/contracts/fixtures'
import type { AssetDetail } from '@/features/assets/types'

// The instrument record as a whole page (direction B): one primary in the
// rail that matches its card's sentence, the specifications in pt-BR, the
// activity last.

const assetMock = vi.hoisted((): { current: unknown } => ({ current: null }))
const jobsMock = vi.hoisted((): { current: unknown[] } => ({ current: [] }))

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    children?: React.ReactNode
    to: string
    className?: string
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))
vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock('@/hooks/use-current-role', () => ({ useCurrentRole: () => 'admin' }))
const page = { data: [], pagination: { total: 0, page: 1, limit: 10 } }
vi.mock('@/features/assets/queries', () => ({
  ASSET_HISTORY_LIMIT: 10,
  useAssetDetailData: () => ({
    data: assetMock.current,
    isLoading: false,
    error: null,
  }),
  useAssetAuditLogData: () => ({
    data: {
      data: [
        {
          id: 1,
          action: 'create',
          performedAt: '2026-01-15T12:49:00.000Z',
          performedByName: 'Ana',
        },
      ],
    },
  }),
  useAssetJobsData: () => ({
    data: {
      data: jobsMock.current,
      pagination: { total: jobsMock.current.length, page: 1, limit: 10 },
    },
    isLoading: false,
    error: null,
  }),
  useAssetServiceOrdersData: () => ({
    data: page,
    isLoading: false,
    error: null,
  }),
  useAssetCustomerOotEventsData: () => ({
    data: { data: [] },
    isError: false,
    refetch: vi.fn(),
  }),
}))

import { AssetDetailPage } from './detail-page'

function asset(overrides: Partial<AssetDetail> = {}): AssetDetail {
  return {
    id: 7,
    customerId: 2,
    assetTypeId: 1,
    name: 'Balança de Precisão Marte AD3300',
    manufacturer: 'Marte',
    model: 'AD3300',
    serialNumber: 'F2R9M89FX',
    tag: 'CPS-BAL-004',
    status: 'ACTIVE',
    baseMeasurementUnit: 'g',
    specifications: { capacidade: 3200, resolucao: 0.01 },
    lastCalibrationDate: '2026-08-25',
    nextCalibrationDate: '2020-01-10',
    comments: null,
    metrologyRegime: 'INDUSTRIAL',
    createdAt: '2025-10-13T12:49:00.000Z',
    updatedAt: '2026-12-09T12:50:00.000Z',
    customerName: 'Cooperativa Agroindustrial Planalto Sereno',
    customerTaxId: '08.573.926/0001-88',
    assetTypeName: 'Balança Digital',
    assetTypeSlug: 'balanca-digital',
    assetTypeDefinition: [
      {
        key: 'capacidade',
        label: 'Capacidade Máxima',
        type: 'number',
        unit: 'g',
      },
      { key: 'resolucao', label: 'Resolução (d)', type: 'number', unit: 'g' },
    ],
    installedAt: null,
    regulatedInterval: null,
    nextLegalVerificationDate: null,
    ...overrides,
  }
}

function renderPage(record = asset()) {
  assetMock.current = record
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AssetDetailPage id="cps-bal-004" />
    </QueryClientProvider>,
  )
}

describe('instrument record page', () => {
  afterEach(() => {
    cleanup()
    jobsMock.current = []
  })

  it('keeps the record skeleton: one primary in the rail, Atividade last', () => {
    renderPage()
    expectRecordSkeleton({ primary: 'Nova calibração' })
  })

  it('makes the primary the command its card asks for: an overdue instrument starts a recalibration', () => {
    renderPage()
    const card = document.querySelector<HTMLElement>(
      '[data-slot="next-action-card"]',
    )
    expect(card?.textContent).toContain('Recalibração necessária')
    const commands = card?.querySelectorAll(
      '[data-slot="next-action-commands"] a',
    )
    expect(commands?.[0]?.textContent).toContain('Nova calibração')
    // The counter's way in stays visible, as the secondary.
    expect(commands?.[1]?.textContent).toContain('Nova OS')
  })

  it('never contradicts the rail: an overdue instrument carries the critical due badge, not a green "Ativo"', () => {
    renderPage()
    const header = document.querySelector('[data-slot="record-header"]')
    expect(header?.textContent).toContain('Calibração vencida')
    expect(header?.textContent).not.toContain('Ativo')
    // A calibration due in the next days is a warning, not "Ativo" either.
    cleanup()
    const soon = new Date(Date.now() + 5 * 86_400_000)
    renderPage(asset({ nextCalibrationDate: soon.toISOString().slice(0, 10) }))
    expect(
      document.querySelector('[data-slot="record-header"]')?.textContent,
    ).toContain('Vence em breve')
    // In date: the quiet lifecycle badge; a retired one keeps its own status.
    cleanup()
    const later = new Date(Date.now() + 200 * 86_400_000)
    renderPage(asset({ nextCalibrationDate: later.toISOString().slice(0, 10) }))
    expect(
      document.querySelector('[data-slot="record-header"]')?.textContent,
    ).toContain('Ativo')
    cleanup()
    renderPage(asset({ status: 'SCRAPPED' }))
    const retired = document.querySelector('[data-slot="record-header"]')
    expect(retired?.textContent).not.toContain('Calibração vencida')
  })

  it('has no empty sections: what is not there is one quiet line', () => {
    renderPage()
    expect(
      screen.queryByRole('region', { name: 'Fora de tolerância' }),
    ).toBeNull()
    expect(
      screen.queryByRole('region', { name: 'Ordens de serviço' }),
    ).toBeNull()
    expect(screen.queryByText(/Nenhum evento de fora de tolerância/)).toBeNull()
    const notes = document.querySelectorAll('[data-slot="record-empty-note"]')
    expect(notes).toHaveLength(1)
    expect(notes[0]?.textContent).toBe(
      'Sem eventos fora de tolerância · sem ordens de serviço abertas.',
    )
    expectRecordSkeleton({ primary: 'Nova calibração' })
  })

  it('reads the specifications in pt-BR: decimal comma, sentence-case labels', () => {
    renderPage()
    const specs = screen.getByRole('region', {
      name: 'Especificações técnicas',
    })
    expect(within(specs).getByText('0,01 g')).toBeTruthy()
    expect(within(specs).getByText('3.200 g')).toBeTruthy()
    expect(within(specs).getByText('Capacidade máxima')).toBeTruthy()
    expect(specs.textContent).not.toContain('0.01')
  })

  it('continues the calibration already under way instead of opening a second one', () => {
    const base = buildJobsList().data[0]
    if (!base) throw new Error('fixture has a row')
    jobsMock.current = [
      {
        ...base,
        jobId: 'CAL-2026-0124',
        status: 'DRAFT',
        createdAt: '2026-12-07T11:19:00.000Z',
      },
    ]
    renderPage()
    expectRecordSkeleton({ primary: 'Abrir calibração' })
    const card = document.querySelector<HTMLElement>(
      '[data-slot="next-action-card"]',
    )
    expect(card?.textContent).toContain('já está aberta (rascunho)')
    expect(card?.textContent).not.toContain('Nova calibração')
  })
})
