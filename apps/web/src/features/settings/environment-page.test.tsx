// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  limits: vi.fn(),
  types: vi.fn(),
}))

vi.mock('@/utils/api', () => ({ calibraApi: { environmentalLimits: {} } }))
vi.mock('@/hooks/use-dashboard-units', () => ({
  useDashboardUnits: () => ({
    isCheckingAccess: false,
    isConsolidated: false,
    selectedUnit: { id: 7, name: 'Matriz' },
  }),
}))
vi.mock('@/features/settings/queries', () => ({
  useEnvironmentalLimitsData: () => mocks.limits(),
  useSettingsAssetTypesData: () => mocks.types(),
}))

import { EnvironmentSettingsPage } from './environment-page'

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`)
  }
}

function state(overrides: Record<string, unknown>) {
  return {
    data: undefined,
    isLoading: false,
    error: null,
    isError: false,
    refetch: vi.fn(),
    isRefetching: false,
    ...overrides,
  }
}

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <EnvironmentSettingsPage />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('EnvironmentSettingsPage', () => {
  it('never claims "sem limites" when the limits could not be read', () => {
    mocks.limits.mockReturnValue(
      state({ error: new HttpError(500), isError: true }),
    )
    mocks.types.mockReturnValue(state({ data: { data: [] } }))
    renderPage()

    expect(
      screen.getByText('Não foi possível carregar os limites ambientais'),
    ).toBeTruthy()
    expect(screen.queryByText('Sem limites padrão')).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Configurar limites padrão' }),
    ).toBeNull()
  })

  it('shows a read-only notice on a 403', () => {
    mocks.limits.mockReturnValue(
      state({ error: new HttpError(403), isError: true }),
    )
    mocks.types.mockReturnValue(state({ data: { data: [] } }))
    renderPage()

    expect(screen.getByText('Sem acesso')).toBeTruthy()
    expect(screen.queryByText('Sem limites padrão')).toBeNull()
  })

  it('says why "Adicionar exceção" is unavailable when every type has one', () => {
    mocks.limits.mockReturnValue(
      state({
        data: {
          limits: [
            {
              id: 1,
              assetTypeId: 3,
              assetTypeName: 'Balança',
              temperatureMin: 18,
              temperatureMax: 25,
              humidityMin: null,
              humidityMax: null,
              pressureMin: null,
              pressureMax: null,
            },
          ],
        },
      }),
    )
    mocks.types.mockReturnValue(
      state({ data: { data: [{ id: 3, name: 'Balança' }] } }),
    )
    renderPage()

    expect(
      screen.getByText('Todos os tipos de equipamento já têm exceção.'),
    ).toBeTruthy()
    const add = screen.getByRole('button', { name: 'Adicionar exceção' })
    expect(add.getAttribute('aria-disabled')).toBe('true')
  })
})
