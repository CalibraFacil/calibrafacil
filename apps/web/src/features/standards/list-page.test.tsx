// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const dashboard = vi.hoisted(
  (): {
    current: {
      activeOrganizationId: string | null
      isContextSwitching: boolean
    }
  } => ({ current: { activeOrganizationId: null, isContextSwitching: false } }),
)
const listMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    ...rest
  }: {
    children?: React.ReactNode
    to: string
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => dashboard.current,
}))

vi.mock('@/features/onboarding/step-hint', () => ({
  OnboardingStepHint: () => null,
}))

vi.mock('@/utils/api', () => ({
  calibraApi: { standards: { list: listMock } },
}))

import { StandardsListPage } from './list-page'

function renderPage(searchParams = '') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter searchParams={searchParams}>
        <StandardsListPage />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  )
}

function standard(id: number) {
  return {
    id,
    name: `Massa ${id}`,
    kind: 'mass',
    type: 'E2',
    serialNumber: `SN-${id}`,
    certificateNumber: `CERT-${id}`,
    calibratedBy: 'Laboratório X',
    nextCalibrationDate: '2030-01-01',
    calibrationDate: '2029-01-01',
    daysUntilExpiry: 400,
    isExpired: false,
    status: 'ACTIVE',
    certifiedValues: [],
    metrologyData: null,
    uncertainty: 0.1,
    uncertaintyUnit: 'g',
  }
}

describe('standards list page states', () => {
  beforeEach(() => {
    listMock.mockReset()
    dashboard.current = {
      activeOrganizationId: null,
      isContextSwitching: false,
    }
  })
  afterEach(cleanup)

  it('shows the loading skeleton, not the empty state, while the query is disabled', () => {
    // No organization resolved yet (or a context switch): the list query does
    // not run, so there is no answer to call "nothing registered".
    renderPage()

    expect(screen.queryByText('Nenhum padrão cadastrado')).toBeNull()
    expect(listMock).not.toHaveBeenCalled()
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('shows the empty state once the API answers that there are no standards', async () => {
    dashboard.current = {
      activeOrganizationId: 'org-1',
      isContextSwitching: false,
    }
    listMock.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    })
    renderPage()

    expect(await screen.findByText('Nenhum padrão cadastrado')).toBeTruthy()
  })

  it('offers "Limpar filtros" only when a filter hides everything', async () => {
    dashboard.current = {
      activeOrganizationId: 'org-1',
      isContextSwitching: false,
    }
    listMock.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    })
    renderPage('?query=zzz')

    expect(await screen.findByText('Nenhum resultado')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Limpar filtros' })).toBeTruthy()
    expect(screen.queryByText('Nenhum padrão cadastrado')).toBeNull()
  })

  it('names the phone list and keeps a focus ring on its row links', async () => {
    dashboard.current = {
      activeOrganizationId: 'org-1',
      isContextSwitching: false,
    }
    listMock.mockResolvedValue({
      data: [standard(1)],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    })
    renderPage()

    const list = await screen.findByRole('list', {
      name: 'Padrões de referência',
    })
    const link = list.querySelector('a')
    expect(link?.className).toContain('focus-visible:ring-2')
  })
})
