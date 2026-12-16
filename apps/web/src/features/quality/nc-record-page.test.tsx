// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const role = vi.hoisted(() => ({ current: 'admin' }))
const apiMocks = vi.hoisted(() => ({ setDisposition: vi.fn() }))
const toastMocks = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const ncOverride = vi.hoisted((): { current: Record<string, unknown> } => ({
  current: {},
}))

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
vi.mock('@/runtime/sync-status', () => ({
  useDesktopCloudOnlyUnavailable: () => false,
}))
vi.mock('@/runtime/sync-status-controls', () => ({
  CloudOnlyOfflineState: () => null,
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    nonConformances: { setDisposition: apiMocks.setDisposition },
  },
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast: toastMocks }))

vi.mock('@calibra-facil/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value?: string
    onValueChange?: (value: string) => void
    children: ReactNode
  }) => (
    <select
      aria-label="Disposição"
      value={value ?? ''}
      onChange={(event) => onValueChange?.(event.target.value)}
    >
      <option value="" />
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({
    value,
    disabled,
    children,
  }: {
    value: string
    disabled?: boolean
    children: ReactNode
  }) => (
    <option value={value} disabled={disabled}>
      {children}
    </option>
  ),
}))

const NC = {
  id: 12,
  ncNumber: 'NC-2026-012',
  organizationId: 'org-1',
  jobId: 41,
  type: 'work' as const,
  triggerSource: 'manual',
  description: 'Leitura do ponto 3 fora da faixa esperada.',
  detectedBy: 'u1',
  detectedAt: '2026-12-01T10:00:00.000Z',
  disposition: null,
  dispositionJustification: null,
  dispositionApprovedBy: null,
  dispositionApprovedAt: null,
  correctionTaken: null,
  resolvedAt: null,
  resolvedBy: null,
  status: 'open' as const,
  capaId: null,
  createdBy: 'u1',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  detectedByName: 'Ana Souza',
  dispositionApproverName: null,
  resolverName: null,
  capa: null,
  job: {
    id: 41,
    publicId: 'job-41',
    jobId: 'CAL-2026-0041',
    status: 'IN_PROGRESS',
  },
  ageDays: 9,
}

vi.mock('@/features/quality/queries', () => ({
  useNonConformanceDetailData: () => ({
    data: { ...NC, ...ncOverride.current },
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useNonConformanceAuditLogData: () => ({
    data: {
      data: [
        {
          id: 1,
          organizationId: 'org-1',
          ncId: 12,
          action: 'create',
          changes: null,
          performedBy: 'u1',
          performedAt: '2026-12-01T10:00:00.000Z',
          ipAddress: null,
          reason: null,
        },
      ],
    },
  }),
  useNonConformanceOotNotificationData: () => ({ data: undefined }),
  useNonConformanceImpactAssessmentData: () => ({
    data: undefined,
    isLoading: false,
  }),
}))

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'

import { NCDetailPage } from './nc-detail-page'

function railPrimary(name: string): HTMLElement {
  const card = document.querySelector<HTMLElement>(
    '[data-slot="next-action-card"]',
  )
  if (!card) throw new Error('no next-action card')
  return within(card).getByRole('button', { name })
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <NCDetailPage id="12" />
    </QueryClientProvider>,
  )
}

describe('NC record (spec §4, §3.7)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    role.current = 'admin'
    ncOverride.current = {}
  })
  afterEach(cleanup)

  it('shows the chain from its calibration and the disposition stage as current', () => {
    renderPage()
    const chain = screen.getByRole('list', {
      name: 'Etapas da cadeia da qualidade',
    })
    expect(
      within(chain)
        .getByRole('link', { name: 'CAL-2026-0041' })
        .getAttribute('href'),
    ).toBe('/dashboard/jobs/job-41')
    expect(within(chain).queryByText('este registro')).toBeNull()
    const rows = within(chain).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(
      within(rows[1] ?? chain).getByRole('button', {
        name: 'Escalar para CAPA',
      }),
    ).toBeTruthy()
    expect(screen.queryByText('Sem CAPA')).toBeNull()
    expect(screen.queryByText('Não se aplica')).toBeNull()
    expect(
      document.querySelector('[data-slot="quality-chain-absent"]')?.textContent,
    ).toBe('Avaliação de impacto não se aplica.')
    const current = screen
      .getAllByRole('tab')
      .find((tab) => tab.getAttribute('aria-current') === 'step')
    expect(current?.textContent).toContain('Disposição')
    const resolution = screen
      .getAllByRole('tab')
      .find((tab) => tab.textContent?.includes('Resolução'))
    expect(resolution?.getAttribute('aria-disabled')).toBe('true')
    expect(resolution?.textContent).toContain('Após a disposição')
  })

  it('follows the record skeleton: one header line, stages only, the activity last, each fact once', () => {
    renderPage()
    const header = document.querySelector<HTMLElement>(
      '[data-slot="page-header"]',
    )
    if (!header) throw new Error('no record header')
    expect(
      within(header).queryByRole('button', { name: /Definir disposição/ }),
    ).toBeNull()
    const topBar = document.querySelector<HTMLElement>(
      '[data-slot="record-top-bar"]',
    )
    if (!topBar) throw new Error('no top bar')
    expect(
      within(topBar).getByRole('button', { name: 'Ações da NC' }),
    ).toBeTruthy()
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      expect.stringContaining('Registro'),
      expect.stringContaining('Disposição'),
      expect.stringContaining('Resolução'),
    ])
    const evidence = document.querySelector('[data-slot="record-evidence"]')
    const sections = evidence?.querySelectorAll(':scope > section')
    expect(sections?.[sections.length - 1]?.textContent).toContain('Atividade')
    expect(
      topBar
        .querySelector('[data-slot="status-glyph"][role="img"]')
        ?.getAttribute('aria-label'),
    ).toBeTruthy()
    expect(document.querySelectorAll('[data-slot="badge"]')).toHaveLength(0)
    expect(
      screen.getAllByText('Leitura do ponto 3 fora da faixa esperada'),
    ).toHaveLength(1)
    const rail = screen.getByRole('complementary', {
      name: 'Próximo passo e propriedades',
    })
    expect(within(rail).getByText('Próximo passo')).toBeTruthy()
    expect(within(rail).getByText('Trabalho')).toBeTruthy()
  })

  it('runs the disposition from the primary: a concession needs a reason, success only after the server answers', async () => {
    let answer: (value: unknown) => void = () => {}
    apiMocks.setDisposition.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    renderPage()
    fireEvent.click(railPrimary('Definir disposição'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Disposição'), {
      target: { value: 'concession' },
    })
    const submit = within(dialog).getByRole('button', {
      name: 'Confirmar disposição',
    })
    fireEvent.click(submit)
    expect(apiMocks.setDisposition).not.toHaveBeenCalled()

    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Desvio dentro da tolerância do cliente.' },
    })
    fireEvent.click(submit)
    await waitFor(() =>
      expect(apiMocks.setDisposition).toHaveBeenCalledWith({
        params: { id: '12' },
        body: {
          disposition: 'concession',
          justification: 'Desvio dentro da tolerância do cliente.',
        },
      }),
    )
    expect(toastMocks.success).not.toHaveBeenCalled()
    answer({})
    await waitFor(() =>
      expect(toastMocks.success).toHaveBeenCalledWith('Disposição definida'),
    )
  })

  it('keeps the command visible but disabled, with the reason, for a role that cannot run it', () => {
    role.current = 'member'
    renderPage()
    const primary = railPrimary('Definir disposição')
    expect(
      primary.hasAttribute('disabled') ||
        primary.getAttribute('aria-disabled') === 'true',
    ).toBe(true)
    expectRecordSkeleton({ primary: 'Definir disposição', blocked: true })
  })

  it('keeps the record skeleton (open, resolved)', () => {
    renderPage()
    expectRecordSkeleton({ primary: 'Definir disposição' })
    cleanup()
    ncOverride.current = {
      status: 'resolved',
      disposition: 'rework',
      correctionTaken: 'Massa limpa e recalibrada.',
      resolvedAt: '2026-12-05T10:00:00.000Z',
      resolverName: 'Ana Souza',
    }
    renderPage()
    expectRecordSkeleton({ primary: null })
  })

  it('folds the impact assessment form until someone starts it, so the disposition stays the focus', () => {
    ncOverride.current = { type: 'out_of_tolerance' }
    renderPage()
    expect(
      screen.getByRole('heading', { name: 'Notificação ao cliente' }),
    ).toBeTruthy()
    expect(screen.queryByText('Natureza e magnitude do desvio')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar' }))
    expect(screen.getByText('Natureza e magnitude do desvio')).toBeTruthy()
  })
})
