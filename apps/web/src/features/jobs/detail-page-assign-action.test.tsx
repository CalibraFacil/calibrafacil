// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildJobDetail } from '@calibra-facil/contracts/fixtures'
import { JobStatusSchema, type JobStatus } from '@calibra-facil/schemas'
import { allowedFrom } from '@calibra-facil/schemas/job-transitions'

const queryMocks = vi.hoisted(() => ({
  getJobCertificateDownloadUrl: vi.fn(),
  getJobLabelDownloadUrl: vi.fn(),
  useJobCertificateDownloadUrlData: vi.fn(),
  useJobDetailData: vi.fn(),
  useJobTechniciansData: vi.fn(),
}))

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

vi.mock('@/utils/api', () => ({ calibraApi: { jobs: {} } }))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

vi.mock('@/runtime/use-operation-availability', () => ({
  useOperationAvailability: () => ({
    status: 'available',
    allowed: true,
  }),
}))

import { JobDetailPage } from './detail-page'

// cmdk (the "⋯" action panel) measures items and scrolls the active one.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
// Base UI waits for a popup's exit animations; jsdom has none to wait for.
Element.prototype.getAnimations ??= () => []

/** The secondary commands live in the record's "⋯" panel: open it. */
function openActions() {
  const trigger = screen.queryByRole('button', { name: 'Ações da calibração' })
  if (trigger) fireEvent.click(trigger)
}

// "Trocar técnico" once someone is assigned (the fixture has a technician).
const ASSIGN_ACTION = /^(Atribuir|Trocar) técnico$/

function renderDetail(status: JobStatus) {
  queryMocks.useJobDetailData.mockReturnValue({
    data: buildJobDetail({ status }),
    error: null,
    isLoading: false,
  })
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <JobDetailPage id="CAL-0007" />
    </QueryClientProvider>,
  )
}

describe('JobDetailPage assign action', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    queryMocks.useJobTechniciansData.mockReturnValue({ data: { data: [] } })
    queryMocks.useJobCertificateDownloadUrlData.mockReturnValue({
      data: undefined,
    })
  })

  afterEach(cleanup)

  it('shows the assign action for a job under review, next to approve and reject', () => {
    renderDetail('REVIEW')

    // Approve is the one primary and the return its visible secondary, both
    // in the decision card; assign (and the return again) in the "⋯" panel.
    expect(screen.getByRole('button', { name: /Aprovar/ })).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Devolver para correção' }),
    ).toBeTruthy()
    openActions()
    expect(screen.getByRole('option', { name: ASSIGN_ACTION })).toBeTruthy()
    expect(
      screen.getByRole('option', { name: 'Devolver para correção' }),
    ).toBeTruthy()
  })

  it.each(JobStatusSchema.options)(
    'shows the assign action for %s exactly when the transition table allows assign',
    (status) => {
      renderDetail(status)
      openActions()

      const shown =
        screen.queryAllByRole('option', { name: ASSIGN_ACTION }).length > 0
      expect(shown).toBe(allowedFrom('assign').includes(status))
    },
  )
})
