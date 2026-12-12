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

import { buildJobDetail } from '@calibra-facil/contracts/fixtures'
import type { JobStatus } from '@calibra-facil/schemas'

// The calibration record in direction B ("evidência + trilho de decisão"):
// one header line, stage tabs that are only stages, the evidence, the
// activity last, and a rail with the next action and the properties.

const queryMocks = vi.hoisted(() => ({
  getJobCertificateDownloadUrl: vi.fn(),
  getJobLabelDownloadUrl: vi.fn(),
  useJobCertificateDownloadUrlData: vi.fn(),
  useJobDetailData: vi.fn(),
  useJobTechniciansData: vi.fn(),
}))
const apiMocks = vi.hoisted(() => ({ approve: vi.fn(), reject: vi.fn() }))

vi.mock('@/features/methods/runtime/math-runtime', () => ({
  normalizeMethodValidations: (validations: unknown) =>
    Array.isArray(validations) ? validations : [],
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children?: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
}))
vi.mock('@/features/jobs/queries', () => queryMocks)
vi.mock('@/utils/api', () => ({ calibraApi: { jobs: apiMocks } }))
vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock('@/runtime/use-operation-availability', () => ({
  useOperationAvailability: () => ({ status: 'available', available: true }),
}))
// A member who may execute and approve (the server still decides per job).
vi.mock('@/components/list/peek-access', () => ({
  usePeekCan: () => () => true,
}))

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'

import { JobDetailPage } from './detail-page'

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
Element.prototype.getAnimations ??= () => []

function renderJob(
  status: JobStatus,
  overrides: Parameters<typeof buildJobDetail>[0] = {},
) {
  queryMocks.useJobDetailData.mockReturnValue({
    data: buildJobDetail({ status, ...overrides }),
    error: null,
    isLoading: false,
  })
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <JobDetailPage id="CAL-0007" />
    </QueryClientProvider>,
  )
}

function decisionCard() {
  const rail = screen.getByRole('complementary', {
    name: 'Próximo passo e propriedades',
  })
  const card = rail.querySelector('[data-slot="next-action-card"]')
  if (!(card instanceof HTMLElement)) throw new Error('no next-action card')
  return card
}

describe('the calibration record (direction B)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    queryMocks.useJobTechniciansData.mockReturnValue({ data: { data: [] } })
    queryMocks.useJobCertificateDownloadUrlData.mockReturnValue({
      data: undefined,
    })
  })
  afterEach(cleanup)

  it('in review: the decision card holds approve and the visible return, the checks summarized in one line', () => {
    renderJob('REVIEW')
    const card = decisionCard()
    expect(within(card).getByRole('heading').textContent).toBe('Sua decisão')
    expect(
      within(card).getByRole('button', { name: 'Aprovar e assinar' }),
    ).toBeTruthy()
    expect(
      within(card).getByRole('button', { name: 'Devolver para correção' }),
    ).toBeTruthy()
    expect(card.textContent).toMatch(/verificaç(ão|ões)/)
    expect(card.textContent).toContain('Devolver exige motivo.')
    // Approving only opens the confirmation: nothing runs on a click.
    fireEvent.click(
      within(card).getByRole('button', { name: 'Aprovar e assinar' }),
    )
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(apiMocks.approve).not.toHaveBeenCalled()
  })

  it('the executor sees approve blocked with the reason, never hidden, and nothing runs', () => {
    renderJob('REVIEW', {
      allowedActions: {
        approve: { allowed: false, reason: 'self_approval' },
        reject: { allowed: true },
        cancel: { allowed: true },
        assign: { allowed: true },
        amend: { allowed: false, reason: 'status' },
        withdraw: { allowed: false, reason: 'status' },
        retry_render: { allowed: false, reason: 'status' },
      },
    })
    const card = decisionCard()
    expect(within(card).getByRole('heading').textContent).toBe(
      'Aguardando aprovação',
    )
    const approve = within(card).getByRole('button', {
      name: /Aprovar e assinar/,
    })
    expect(approve.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(approve)
    expect(
      card.querySelector('[data-slot="record-command-note"]')?.textContent,
    ).toContain('outro aprovador deve liberar o certificado')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(apiMocks.approve).not.toHaveBeenCalled()
  })

  it('the tabs are the three stages only; the history is the Atividade section', () => {
    renderJob('REVIEW')
    const tabs = within(
      screen.getByRole('tablist', { name: 'Etapas da calibração' }),
    ).getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      expect.stringContaining('Execução'),
      expect.stringContaining('Revisão'),
      expect.stringContaining('Certificado'),
    ])
    expect(screen.queryByRole('tab', { name: /Linha do tempo/ })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Atividade' })).toBeTruthy()
    // No "Próximo:" line, no "Detalhes" grid, no relations card.
    expect(screen.queryByText(/^Próximo:/)).toBeNull()
    expect(screen.queryByText('Detalhes')).toBeNull()
    expect(screen.queryByText('Relações')).toBeNull()
  })

  it('states each fact once: the identity line has at most three facts, the method one home', () => {
    const { container } = renderJob('REVIEW')
    const identity = container.querySelector(
      '[data-slot="record-header-identity"]',
    )
    expect(identity?.children.length).toBeLessThanOrEqual(3)
    const job = buildJobDetail({ status: 'REVIEW' })
    const methodName = job.methodSnapshot.methodName
    if (methodName) {
      expect(
        screen.getAllByText((_, element) =>
          Boolean(
            element?.tagName === 'A' &&
            element.textContent?.includes(methodName),
          ),
        ),
      ).toHaveLength(1)
    }
  })

  it('a draft: the next step is the bench, a link that runs nothing here', () => {
    renderJob('DRAFT')
    const card = decisionCard()
    expect(within(card).getByRole('heading').textContent).toBe('Próximo passo')
    const start = within(card).getByRole('link', { name: /execução/i })
    expect(start.getAttribute('href')).toBe('/dashboard/jobs/$id/execute')
    expect(
      screen.queryByRole('button', { name: 'Aprovar e assinar' }),
    ).toBeNull()
  })

  it('keeps the record skeleton in every open state', () => {
    renderJob('DRAFT')
    expectRecordSkeleton({ primary: /execução/i })
    cleanup()
    renderJob('REVIEW')
    expectRecordSkeleton({ primary: 'Aprovar e assinar' })
    cleanup()
    // Separation of duties: the approve stays, blocked, its reason visible
    // without a hover or a tap.
    renderJob('REVIEW', {
      allowedActions: {
        approve: { allowed: false, reason: 'self_approval' },
        reject: { allowed: true },
        cancel: { allowed: true },
        assign: { allowed: true },
        amend: { allowed: false, reason: 'status' },
        withdraw: { allowed: false, reason: 'status' },
        retry_render: { allowed: false, reason: 'status' },
      },
    })
    expectRecordSkeleton({ primary: 'Aprovar e assinar', blocked: true })
    expect(
      decisionCard().querySelector('[data-slot="record-command-note"]')
        ?.textContent,
    ).toContain('outro aprovador deve liberar o certificado')
  })

  it('says where the evidence is for the layout it is read in', () => {
    renderJob('REVIEW')
    const description = within(decisionCard()).getByText(
      /Aprovar congela a evidência/,
    )
    // Beside the rail from xl; below the card in one column.
    expect(within(description).getByText('ao lado').className).toContain(
      'max-xl:hidden',
    )
    expect(within(description).getByText('abaixo').className).toContain(
      'xl:hidden',
    )
  })
})
