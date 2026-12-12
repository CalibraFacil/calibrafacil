// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildJobsList } from '@calibra-facil/contracts/fixtures'

const state = vi.hoisted(
  (): {
    jobs: unknown[]
    jobsTotal: number
    openJobsTotal: number | undefined
    audit: unknown[]
  } => ({
    jobs: [],
    jobsTotal: 0,
    openJobsTotal: undefined,
    audit: [],
  }),
)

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
}))

vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => 'admin',
}))

const page = (data: unknown[], total = data.length) => ({
  data: { data, pagination: { page: 1, limit: 10, total, totalPages: 1 } },
  isLoading: false,
})

vi.mock('@/features/customers/queries', () => ({
  customerAuditLogQueryOptions: () => ({
    queryKey: ['audit'],
    queryFn: async () => ({
      data: state.audit,
      pagination: { page: 1, limit: 50, total: state.audit.length },
    }),
  }),
  useCustomerDetailData: () => ({
    data: {
      id: 2,
      name: 'Metalúrgica',
      compliance: null,
      financialSummary: null,
    },
    isLoading: false,
  }),
  useCustomerAssetsData: () => ({ data: page([]).data }),
  useCustomerJobsData: () => page(state.jobs, state.jobsTotal),
  useCustomerServiceOrdersData: () => page([]),
  useCustomerRequestsData: () => page([]),
  useCustomerMembersData: () => ({ data: [] }),
  useCustomerInvitationsData: () => ({ data: [] }),
}))

vi.mock('@/features/assets/queries', () => ({
  useOpenJobsTotal: () => ({ total: state.openJobsTotal, isError: false }),
}))

import { ClientOverviewTab } from './overview-page'

afterEach(cleanup)

function job(id: number, status: string, createdAt: string) {
  const base = buildJobsList().data[0]
  if (!base) throw new Error('fixture has a row')
  return {
    ...base,
    id,
    jobId: `CAL-2026-0${id}`,
    status,
    createdAt,
    updatedAt: createdAt,
  }
}

function renderOverview() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ClientOverviewTab id="metalurgica" />
    </QueryClientProvider>,
  )
}

describe('ClientOverviewTab: open work and timeline honesty', () => {
  it('links a cut list of open calibrations into the tab (the counts are the rail card’s)', () => {
    state.jobs = [
      job(131, 'IN_PROGRESS', '2026-12-04T10:00:00Z'),
      job(128, 'REVIEW', '2026-12-03T10:00:00Z'),
      job(123, 'REVIEW', '2026-12-02T10:00:00Z'),
      job(122, 'REVIEW', '2026-12-01T10:00:00Z'),
    ]
    state.jobsTotal = 40
    state.openJobsTotal = 6
    renderOverview()

    const more = screen.getByRole('link', {
      name: 'Ver todas as calibrações',
    })
    expect(more.getAttribute('href')).toBe(
      '/dashboard/clients/$id/calibrations',
    )
    expect(screen.queryByText(/Nenhuma calibração, OS/)).toBeNull()
    // The rail card says "6 calibrações abertas"; the list says how many it
    // shows, so the two numbers reconcile.
    expect(screen.getByText(/Mostrando 3 de 6/)).toBeTruthy()
  })

  it('without the exact total, says the list is partial instead of "nothing open"', () => {
    state.jobs = [job(90, 'APPROVED', '2026-12-04T10:00:00Z')]
    state.jobsTotal = 40
    state.openJobsTotal = undefined
    renderOverview()

    expect(screen.queryByText(/Nenhuma calibração, OS/)).toBeNull()
    expect(
      screen.getByText(/Nada em andamento entre os 1 registros mais recentes/),
    ).toBeTruthy()
  })

  it('cuts the timeline where a paged source stops and points to the tabs', () => {
    state.jobs = [
      job(131, 'APPROVED', '2026-12-04T10:00:00Z'),
      job(120, 'APPROVED', '2026-11-20T10:00:00Z'),
    ]
    state.jobsTotal = 40
    state.openJobsTotal = 0
    renderOverview()

    expect(screen.getByText(/Eventos anteriores: veja as abas/)).toBeTruthy()
    expect(screen.getByText('20/11/2026')).toBeTruthy()
  })

  it('says "nothing open" only when every count is exact', () => {
    state.jobs = [job(131, 'APPROVED', '2026-12-04T10:00:00Z')]
    state.jobsTotal = 1
    state.openJobsTotal = 0
    renderOverview()

    expect(
      screen.getByText('Nenhuma calibração, OS ou solicitação em aberto.'),
    ).toBeTruthy()
    expect(screen.queryByText(/Eventos anteriores/)).toBeNull()
  })
})

describe('ClientOverviewTab: one home per fact', () => {
  it('lists an open calibration under "Em aberto" only, not again in the activity', () => {
    state.jobs = [
      job(132, 'DRAFT', '2026-12-09T10:00:00Z'),
      {
        ...job(72, 'APPROVED', '2026-11-27T10:00:00Z'),
        approvedAt: '2026-11-27T10:00:00Z',
      },
    ]
    state.jobsTotal = 2
    state.openJobsTotal = 1
    renderOverview()

    expect(screen.getAllByText(/CAL-2026-0132/)).toHaveLength(1)
    // A closed one is history: it stays in the activity.
    expect(screen.getByText(/CAL-2026-072 aprovada/)).toBeTruthy()
  })
})
