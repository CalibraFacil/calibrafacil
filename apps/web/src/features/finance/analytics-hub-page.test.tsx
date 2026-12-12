// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => {
  const query: Record<string, string> = {}
  return { query }
})

vi.mock('nuqs', () => ({
  parseAsString: { withDefault: (value: string) => value },
  useQueryState: (key: string, parser: unknown) => [
    state.query[key] ?? (typeof parser === 'string' ? parser : null),
    vi.fn(),
  ],
}))
vi.mock('@/features/finance/cash-forecast-page', () => ({
  CashForecastContent: () => <p>conteúdo da previsão</p>,
}))
vi.mock('@/features/finance/operations-to-cash-page', () => ({
  OperationsToCashContent: () => <p>conteúdo da operação</p>,
}))
vi.mock('@/features/finance/margin-dashboards-page', () => ({
  MarginDashboardsContent: () => <p>conteúdo das margens</p>,
}))
vi.mock('@/features/finance/revenue-leakage-page', () => ({
  RevenueLeakageContent: ({ classFilter }: { classFilter?: string }) => (
    <p>conteúdo dos alertas {classFilter}</p>
  ),
}))

import { FinanceAnalyticsHubPage } from './analytics-hub-page'

afterEach(() => {
  cleanup()
  for (const key of Object.keys(state.query)) delete state.query[key]
})

describe('FinanceAnalyticsHubPage', () => {
  it('opens on the cash forecast without a ?tab=', () => {
    render(<FinanceAnalyticsHubPage />)

    expect(
      screen
        .getByRole('tab', { name: 'Previsão de caixa' })
        .getAttribute('aria-selected'),
    ).toBe('true')
    expect(screen.getByText('conteúdo da previsão')).toBeTruthy()
    expect(screen.queryByText('conteúdo das margens')).toBeNull()
  })

  it.each([
    ['previsao', 'Previsão de caixa', 'conteúdo da previsão'],
    ['operacao', 'Operação ao caixa', 'conteúdo da operação'],
    ['margens', 'Margens', 'conteúdo das margens'],
    ['alertas', 'Alertas de receita', 'conteúdo dos alertas'],
  ])('?tab=%s shows the %s tab and only its content', (tab, label, text) => {
    state.query.tab = tab
    render(<FinanceAnalyticsHubPage />)

    expect(
      screen.getByRole('tab', { name: label }).getAttribute('aria-selected'),
    ).toBe('true')
    expect(screen.getByText(text)).toBeTruthy()
    expect(screen.getAllByRole('tab')).toHaveLength(4)
  })

  it('falls back to the first tab for a tab it does not know', () => {
    state.query.tab = 'inexistente'
    render(<FinanceAnalyticsHubPage />)

    expect(screen.getByText('conteúdo da previsão')).toBeTruthy()
  })

  it('hands the class filter to the revenue alerts tab', () => {
    state.query.tab = 'alertas'
    state.query.class = 'STUCK_REVIEW'
    render(<FinanceAnalyticsHubPage />)

    expect(screen.getByText('conteúdo dos alertas STUCK_REVIEW')).toBeTruthy()
  })
})
