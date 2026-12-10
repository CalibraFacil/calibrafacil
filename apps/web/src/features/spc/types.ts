import type {
  SpcChart as ContractSpcChart,
  SpcChartDetail as ContractSpcChartDetail,
} from '@calibra-facil/contracts'
import type { SpcStatus } from '@calibra-facil/schemas/machines'

const SPC_CHART_TYPES = ['i_mr', 'xbar_r', 'cusum', 'ewma'] as const

export type { SpcStatus }
export type SpcChartType = (typeof SPC_CHART_TYPES)[number]
export const SPC_CHART_TYPE_LABELS: Record<SpcChartType, string> = {
  i_mr: 'I-MR (individuais)',
  xbar_r: 'X̄-R (subgrupos)',
  cusum: 'CUSUM',
  ewma: 'EWMA',
}

/**
 * The evaluation engine's rule ids (`SpcRuleId` in @calibra-facil/interval-analysis,
 * which the web app does not depend on): keep both lists equal. A label map
 * typed by this union fails typecheck when an id here has no label.
 */
type SpcRuleId =
  | 'weco_1_beyond_3sigma'
  | 'weco_2_of_3_beyond_2sigma'
  | 'weco_4_of_5_beyond_1sigma'
  | 'weco_8_consecutive_same_side'
  | 'trend_6_monotonic'
  | 'trend_14_alternating'
  | 'cusum_signal'
  | 'ewma_beyond_limits'

/** The rule ids, as the lab reads them. */
const SPC_RULE_LABELS: Record<SpcRuleId, string> = {
  weco_1_beyond_3sigma: 'WECO · ponto além de 3σ',
  weco_2_of_3_beyond_2sigma: 'WECO · 2 de 3 além de 2σ',
  weco_4_of_5_beyond_1sigma: 'WECO · 4 de 5 além de 1σ',
  weco_8_consecutive_same_side: 'WECO · 8 do mesmo lado',
  trend_6_monotonic: 'Tendência de 6 pontos',
  trend_14_alternating: 'Alternância de 14 pontos',
  cusum_signal: 'Sinal de CUSUM',
  ewma_beyond_limits: 'EWMA além dos limites',
}

/** The rule's label; an id this build does not know is shown as it came. */
export function spcRuleLabel(rule: string): string {
  const known = Object.entries(SPC_RULE_LABELS).find(([id]) => id === rule)
  return known?.[1] ?? rule
}

// The SPC DTOs are the contract's (`@calibra-facil/contracts`,
// `endpoints/spc.ts`); the names below are the views the pages use.
export type SpcChart = ContractSpcChart
export type SpcChartDetail = ContractSpcChartDetail

export type SpcChartListQueryInput = {
  organizationId: string
  page: number
  standardId: number | undefined
  statusFilter: SpcStatus | ''
}

/** Minimal reference-standard option list for the create-chart form. */
type SpcStandardOption = {
  id: number
  name: string
  serialNumber: string
}

export type SpcStandardOptionsData = {
  data: SpcStandardOption[]
}
