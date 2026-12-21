import type { ConformityPoint } from '@calibra-facil/shared/decision-rule'
import type {
  JobAllowedActions,
  JobCertificateLanguage,
} from '@calibra-facil/contracts'
import { type MeasurementUnit } from '@calibra-facil/shared/units'
import type { MethodInputType } from '@/features/methods/runtime/types'

import type { CertificateLifecycleStatus } from '@calibra-facil/schemas'

export type { JobStatus } from '@calibra-facil/schemas'

export type AsFoundConformity = 'CONFORMING' | 'NON_CONFORMING' | 'UNKNOWN'

export type ReviewMethodColumn = {
  key: string
  label: string
  type: 'text' | 'number'
  unit?: string | null
  phase?: string | null
  quantityKind?: string | null
  role?: string | null
}

export type ReviewMethodField = {
  key: string
  label: string
  type: MethodInputType
  unit?: string | null
  source?: string | null
  assetSpecKey?: string | null
  tableRole?: string | null
  pointColumn?: string | null
  weighingRangeResolver?: {
    enabled?: boolean
    assetSpecKey?: string
  } | null
  columns?: ReviewMethodColumn[] | null
}

export type ReviewFormula = {
  outputKey: string
  expression?: string
  label?: string | null
  unit?: string | null
  scope?: { kind?: string; tableKey?: string } | null
  reporting?: {
    role?: string | null
    group?: string | null
    phase?: string | null
    includeInCertificate?: boolean | null
  } | null
}

export type ReviewMethodSnapshot = {
  methodId?: number | null
  methodName?: string | null
  methodVersion?: number | null
  dataFields?: ReviewMethodField[] | null
  formulas?: ReviewFormula[] | null
  measurementModels?: unknown[] | null
  validations?: unknown[] | null
  accreditedScope?: boolean | null
}

export type ReviewStandardSnapshot = {
  id: number
  name: string
  type?: string | null
  certificateNumber: string
  calibrationDate: string
  nextCalibrationDate?: string | null
  uncertainty: number | null
  uncertaintyUnit: string | null
  coverageFactor: number
}

export type ReviewAssetSnapshot = {
  baseMeasurementUnit?: MeasurementUnit | null
  specifications?: Record<string, unknown> | null
}

export type ApprovedJobRecordData = {
  id: number
  publicId: string
  jobId: string
  status: string
  customerName: string | null
  assetName: string | null
  assetTag: string | null
  serviceName: string | null
  methodSnapshot: ReviewMethodSnapshot & {
    methodId: number
    methodName: string
    methodVersion: number
    dataFields: ReviewMethodField[]
    formulas: ReviewFormula[]
    validations: Array<unknown>
  }
  data: Record<string, unknown> | null
  results: Record<string, unknown> | null
  standardsSnapshot?: Array<
    ReviewStandardSnapshot & { drift: number | null }
  > | null
  assetSnapshot?: ReviewAssetSnapshot | null
  technicianName: string | null
  approvedBy: string | null
  approverName?: string | null
  approvedAt: string | null
  performedAt: string | null
  createdAt: string
  certificateUrl?: string | null
  certificateSigned?: boolean
  labelUrl?: string | null
  supersededById?: number | null
  supersedesId?: number | null
  amendmentNumber?: number | null
  amendmentReason?: string | null
  supersededAt?: string | null
  certificateLifecycle?: {
    status: CertificateLifecycleStatus
    changedAt: string | null
    reason: string | null
  } | null
  amendmentInProgress?: {
    id: number
    publicId: string
    jobId: string
    status: string
  } | null
  allowedActions?: JobAllowedActions
  asFoundConformity?: AsFoundConformity | null
  asFoundMargins?: number[] | null
  scopeOverrideJustification?: string | null
  accreditationSeal?: {
    accredited: boolean
    withheldReason: string | null
    evaluatedAt: string
    bodyCode?: string
  } | null
  certificateLanguage?: JobCertificateLanguage
}

export type ReviewValidation = {
  leftExpression: string
  operator: string
  rightExpression: string
  message: string
  severity: 'error' | 'warning'
}

export type AdjustmentSummaryRow = {
  key: string
  point: unknown
  beforeReadings: unknown[]
  afterReadings: unknown[]
  beforeError: unknown
  afterError: unknown
  beforeMargin: string | null
  afterMargin: string | null
  beforePoint: ConformityPoint | null
  afterPoint: ConformityPoint | null
  beforeUncertainty?: string | null
  afterUncertainty?: string | null
}

export type AcceptanceItem = {
  key: string
  message: string
  severity: 'error' | 'warning'
  status: 'ok' | 'error' | 'warning' | 'unknown'
}

export type ReviewJobDetailData = {
  methodSnapshot?: ReviewMethodSnapshot | null
  assetSnapshot?: ReviewAssetSnapshot | null
  standardsSnapshot?: ReviewStandardSnapshot[] | null
  data?: Record<string, unknown> | null
  results?: Record<string, unknown> | null
  environmentalSnapshot?: { withinLimits?: boolean | null } | null
  scopeComplianceStatus?: string | null
  scopeComplianceFindings?: ScopeComplianceFindingData[] | null
}

export type ScopeComplianceFindingData = {
  kind?: string | null
  message?: string | null
}

export type ReviewContextItem = {
  key: string
  label: string
  value: string
}
