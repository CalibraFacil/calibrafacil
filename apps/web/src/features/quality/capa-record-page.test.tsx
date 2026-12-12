// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CapaDetail } from '@calibra-facil/contracts'

const role = vi.hoisted(() => ({ current: 'admin' }))
const capaMock = vi.hoisted((): { current: unknown } => ({ current: null }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({
    to,
    params,
    children,
    ...props
  }: {
    to: string
    params?: Record<string, string>
    children?: ReactNode
  }) => (
    <a
      href={Object.entries(params ?? {}).reduce(
        (href, [key, value]) => href.replace(`$${key}`, value),
        to,
      )}
      {...props}
    >
      {children}
    </a>
  ),
}))

vi.mock('@/hooks/use-current-role', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-current-role')>()),
  useCurrentRole: () => role.current,
}))

vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'org-1',
    isContextSwitching: false,
  }),
}))

vi.mock('@/runtime/sync-status', () => ({
  useDesktopCloudOnlyUnavailable: () => false,
  CloudOnlyOfflineState: () => null,
}))

vi.mock('@/utils/api', () => ({ calibraApi: { capas: {} } }))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@/features/quality/queries', () => ({
  useCapaDetailData: () => ({
    data: capaMock.current,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useCapaAuditLogData: () => ({ data: { data: [] } }),
}))

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'

import { CAPADetailPage } from './capa-detail-page'

function capa(overrides: Partial<CapaDetail> = {}): CapaDetail {
  return {
    id: 7,
    capaNumber: 'CAPA-2026-007',
    organizationId: 'org-1',
    source: 'nc',
    sourceReference: 'AUD-2026-03',
    title: 'Revisar o procedimento de limpeza das massas',
    description: 'Massas F1 com contaminação recorrente.',
    detectionDate: '2026-11-20',
    type: 'corrective',
    severity: 'major',
    category: 'process',
    rootCauseAnalysis: 'Procedimento sem frequência definida.',
    rootCauseAnalysisMethod: '5_whys',
    actionPlan: 'Definir frequência semanal.',
    preventiveMeasures: null,
    responsibleId: 'u2',
    dueDate: '2026-12-20',
    implementationEvidence: 'POP-12 rev. 3 publicado.',
    implementedAt: '2026-12-05T10:00:00.000Z',
    investigationCompletedAt: '2026-11-25T10:00:00.000Z',
    verifiedAt: null,
    verifiedBy: null,
    verificationNotes: null,
    effectivenessConfirmed: null,
    verificationIndependence: null,
    verificationIndependenceJustification: null,
    status: 'IMPLEMENTATION',
    closedAt: null,
    closedBy: null,
    createdBy: 'u1',
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
    responsibleName: 'Ana Souza',
    verifiedByName: null,
    closedByName: null,
    createdByName: 'Bruno Lima',
    linkedNCs: [
      {
        id: 12,
        ncNumber: 'NC-2026-012',
        type: 'work',
        description: 'Massa F1 contaminada.',
        status: 'resolved',
        detectedAt: '2026-11-20T10:00:00.000Z',
      },
    ],
    ageDays: 21,
    isOverdue: false,
    ...overrides,
  }
}

function renderPage(fixture: CapaDetail) {
  capaMock.current = fixture
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <CAPADetailPage id="7" />
    </QueryClientProvider>,
  )
}

function card(): HTMLElement {
  const element = document.querySelector<HTMLElement>(
    '[data-slot="next-action-card"]',
  )
  if (!element) throw new Error('no next-action card')
  return element
}

describe('CAPA record (record direction B)', () => {
  beforeEach(() => {
    role.current = 'admin'
  })
  afterEach(cleanup)

  it('puts the verification in the rail for a manager, and the stage tabs carry the progress', () => {
    renderPage(capa())
    expect(
      within(card()).getByRole('button', { name: 'Verificar eficácia' }),
    ).toBeTruthy()
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      expect.stringContaining('Abertura'),
      expect.stringContaining('Investigação'),
      expect.stringContaining('Implementação'),
      expect.stringContaining('Verificação'),
      expect.stringContaining('Encerramento'),
    ])
    // Implemented: the work is the verification, so the page opens there,
    // the tab of the rail's command.
    expect(tabs[2]?.textContent).toContain('Concluída')
    expect(tabs[3]?.textContent).toContain('Aguardando verificação')
    expect(tabs[3]?.getAttribute('aria-selected')).toBe('true')
    expect(tabs[4]?.textContent).toContain('Após a verificação')
  })

  it('an open CAPA opens on its investigation (the rail command), with one next stage', () => {
    renderPage(
      capa({
        status: 'OPEN',
        rootCauseAnalysis: null,
        rootCauseAnalysisMethod: null,
        implementationEvidence: null,
        implementedAt: null,
        investigationCompletedAt: null,
      }),
    )
    expect(
      within(card()).getByRole('button', { name: 'Registrar investigação' }),
    ).toBeTruthy()
    const selected = screen.getByRole('tab', { selected: true })
    expect(selected.textContent).toContain('Investigação')
    expect(selected.textContent).toContain('Com Ana')
    const captions = screen
      .getAllByRole('tab')
      .map((tab) => tab.textContent ?? '')
    expect(captions.filter((caption) => caption.includes('Próxima'))).toEqual(
      [],
    )
    expectRecordSkeleton({ primary: 'Registrar investigação' })
  })

  it('an open CAPA whose analysis is already typed in says so: no "Investigue" over a filled analysis', () => {
    renderPage(
      capa({
        status: 'OPEN',
        implementationEvidence: null,
        implementedAt: null,
        investigationCompletedAt: null,
      }),
    )
    // The filled analysis is on the page ...
    expect(
      screen.getByText('Procedimento sem frequência definida.'),
    ).toBeTruthy()
    expect(screen.getByText('Definir frequência semanal.')).toBeTruthy()
    // ... so the rail asks to register it, and the panel calls it a draft.
    expect(card().textContent).not.toMatch(/Investigue a causa raiz/)
    expect(card().textContent).toMatch(/registre a investigação/)
    expect(
      screen.getByText('Rascunho da análise (ainda não registrada).'),
    ).toBeTruthy()
    expectRecordSkeleton({ primary: 'Registrar investigação' })
  })

  it('keeps the record skeleton (implemented, closed)', () => {
    renderPage(capa())
    expectRecordSkeleton({ primary: 'Verificar eficácia' })
    cleanup()
    renderPage(
      capa({
        status: 'CLOSED',
        verifiedAt: '2026-12-08T10:00:00.000Z',
        effectivenessConfirmed: true,
        closedAt: '2026-12-09T10:00:00.000Z',
        closedByName: 'Carla Dias',
      }),
    )
    expectRecordSkeleton({ primary: null })
  })

  it('says each fact once: the NC is a chain row without its description, the opener is the Atividade', () => {
    renderPage(
      capa({
        source: 'nc_detection',
        sourceReference: 'NC-2026-012',
        status: 'OPEN',
        implementedAt: null,
      }),
    )
    const chain = screen.getByRole('list', {
      name: 'Etapas da cadeia da qualidade',
    })
    // The origin IS the NC: one row, its code once on the page.
    expect(within(chain).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getAllByText('NC-2026-012')).toHaveLength(1)
    expect(screen.queryByText('Massa F1 contaminada.')).toBeNull()
    // The responsible person is the property; the opener is not repeated.
    expect(screen.queryByText(/aberta por/)).toBeNull()
  })

  it('keeps a manager-only step visible but blocked, with its reason on the page', () => {
    role.current = 'technician'
    renderPage(capa())
    const primary = within(card()).getByRole('button', {
      name: 'Verificar eficácia',
    })
    expect(primary.getAttribute('aria-disabled')).toBe('true')
    // Visible before any tap (no hover needed); a tap repeats it.
    expect(
      card().querySelector('[data-slot="record-command-note"]')?.textContent,
    ).toBe('Só um gerente técnico verifica a eficácia.')
    expectRecordSkeleton({ primary: 'Verificar eficácia', blocked: true })
    fireEvent.click(primary)
    expect(
      card().querySelector('[data-slot="record-command-live"]')?.textContent,
    ).toBe('Só um gerente técnico verifica a eficácia.')
  })

  it('says each fact once: the overdue deadline is the Prazo property, not a second header badge', () => {
    renderPage(capa({ isOverdue: true }))
    const header = document.querySelector<HTMLElement>(
      '[data-slot="page-header"]',
    )
    expect(header?.textContent).not.toContain('Atrasada')
    const rail = screen.getByRole('complementary', {
      name: 'Próximo passo e propriedades',
    })
    expect(within(rail).getByText('atrasada')).toBeTruthy()
    expect(within(rail).getByText('Ana Souza')).toBeTruthy()
    // The chain shows where it came from (origin, NC), not this CAPA's own
    // status or its effectiveness check (those are the stages).
    const chain = screen.getByRole('list', {
      name: 'Etapas da cadeia da qualidade',
    })
    expect(within(chain).getByText('AUD-2026-03')).toBeTruthy()
    expect(within(chain).queryByText('Eficácia')).toBeNull()
    expect(screen.getAllByText('AUD-2026-03')).toHaveLength(1)
    // The activity is the last section, not a tab.
    expect(screen.queryByRole('tab', { name: /Linha do tempo/ })).toBeNull()
    const evidence = document.querySelector('[data-slot="record-evidence"]')
    const sections = evidence?.querySelectorAll(':scope > section')
    expect(sections?.[sections.length - 1]?.textContent).toContain('Atividade')
  })

  it('a closed CAPA has no command, only where it rests', () => {
    renderPage(
      capa({
        status: 'CLOSED',
        verifiedAt: '2026-12-08T10:00:00.000Z',
        effectivenessConfirmed: true,
        closedAt: '2026-12-09T10:00:00.000Z',
        closedByName: 'Carla Dias',
      }),
    )
    expect(card().textContent).toContain('Registro fechado')
    expect(card().querySelector('button')).toBeNull()
    // Five checks, one caption: only the last tab says when it was closed.
    const captions = screen
      .getAllByRole('tab')
      .map((tab) => tab.textContent ?? '')
    expect(captions.filter((text) => text.includes('Concluída'))).toEqual([])
    expect(captions[4]).toContain('Encerrada em 09/12/2026')
  })
})
