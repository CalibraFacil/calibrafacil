import type { ReportPeriod } from '@calibra-facil/contracts'

export type {
  ComparisonResponse,
  ReportPeriod,
  ReportUnitOption,
} from '@calibra-facil/contracts'

export type ReportsQueryInput = {
  organizationId: string | null | undefined
  period: ReportPeriod
  unitIds: string | undefined
}
