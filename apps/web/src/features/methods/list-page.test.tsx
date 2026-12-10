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

vi.mock('@/runtime/use-operation-availability', () => ({
  useOperationAvailability: () => ({ available: true }),
}))

vi.mock('@/features/onboarding/step-hint', () => ({
  OnboardingStepHint: () => null,
}))

vi.mock('@/utils/api', () => ({
  calibraApi: { methods: { list: listMock } },
}))

import { MethodsListPage } from './list-page'

function renderPage(searchParams = '') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter searchParams={searchParams}>
        <MethodsListPage />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  )
}

function method(id: number) {
  return {
    id,
    name: `Erro de massa ${id}`,
    version: 1,
    status: 'PUBLISHED',
    description: null,
    assetTypeName: 'Balança',
    dataFields: [],
    formulas: [],
    methodEngine: null,
  }
}

describe('methods list page states', () => {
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

    expect(screen.queryByText('Nenhum método ainda')).toBeNull()
    expect(listMock).not.toHaveBeenCalled()
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('shows the empty state once the API answers that there are no methods', async () => {
    dashboard.current = {
      activeOrganizationId: 'org-1',
      isContextSwitching: false,
    }
    listMock.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    })
    renderPage()

    expect(await screen.findByText('Nenhum método ainda')).toBeTruthy()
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
    expect(screen.queryByText('Nenhum método ainda')).toBeNull()
  })

  it('names the phone list and keeps a focus ring on its row links', async () => {
    dashboard.current = {
      activeOrganizationId: 'org-1',
      isContextSwitching: false,
    }
    listMock.mockResolvedValue({
      data: [method(1)],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    })
    renderPage()

    const list = await screen.findByRole('list', {
      name: 'Métodos de calibração',
    })
    const link = list.querySelector('a')
    expect(link?.className).toContain('focus-visible:ring-2')
  })
})
