/**
 * The search of `/dashboard/finance/analytics`: one page, four analyses behind
 * `?tab=`. The four standalone analysis routes, and the hub's earlier `?view=`
 * key, still resolve here through redirects, so every bookmark keeps working.
 */
export const ANALYTICS_TABS = {
  cashForecast: 'previsao',
  operationsToCash: 'operacao',
  margins: 'margens',
  revenueAlerts: 'alertas',
} as const

export type AnalyticsSearch = {
  tab?: string
  /** The hub's earlier name for `tab`; the route rewrites it to `tab`. */
  view?: string
  /** The revenue-alerts class filter (`?tab=alertas&class=…`). */
  class?: string
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

const TAB_VALUES: ReadonlyArray<string> = Object.values(ANALYTICS_TABS)

/** A known tab, or nothing: `?tab=bogus` falls back to the default tab and leaves the URL. */
function tabValue(value: unknown): string | undefined {
  const tab = text(value)
  return tab !== undefined && TAB_VALUES.includes(tab) ? tab : undefined
}

export function validateAnalyticsSearch(
  input: Record<string, unknown>,
): AnalyticsSearch {
  return {
    tab: tabValue(input.tab),
    view: text(input.view),
    class: text(input.class),
  }
}

/** The search the analytics page opens with when it is reached by `?view=`. */
export function canonicalAnalyticsSearch(
  search: AnalyticsSearch,
): AnalyticsSearch | undefined {
  if (search.view === undefined) return undefined
  return { tab: search.tab ?? tabValue(search.view), class: search.class }
}

/**
 * Finance ▸ Automação lived in the Financeiro module; both of its tabs are
 * settings pages that never moved. `?view=envio` was the second tab.
 */
export function automationRedirectTarget(
  view: string | undefined,
):
  | '/dashboard/settings/automatic-send'
  | '/dashboard/settings/certificate-release' {
  return view === 'envio'
    ? '/dashboard/settings/automatic-send'
    : '/dashboard/settings/certificate-release'
}

export function validateAutomationSearch(input: Record<string, unknown>): {
  view?: string
} {
  return { view: text(input.view) }
}
