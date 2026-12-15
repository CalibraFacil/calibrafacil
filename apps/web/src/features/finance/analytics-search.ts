export const ANALYTICS_TABS = {
  cashForecast: 'previsao',
  operationsToCash: 'operacao',
  margins: 'margens',
  revenueAlerts: 'alertas',
} as const

export type AnalyticsSearch = {
  tab?: string
  class?: string
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

const TAB_VALUES: ReadonlyArray<string> = Object.values(ANALYTICS_TABS)

function tabValue(value: unknown): string | undefined {
  const tab = text(value)
  return tab !== undefined && TAB_VALUES.includes(tab) ? tab : undefined
}

export function validateAnalyticsSearch(
  input: Record<string, unknown>,
): AnalyticsSearch {
  return {
    tab: tabValue(input.tab),
    class: text(input.class),
  }
}
