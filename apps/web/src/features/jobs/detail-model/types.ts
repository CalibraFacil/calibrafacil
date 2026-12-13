import type { JobAllowedActions } from '@calibra-facil/contracts'
import { type MeasurementUnit } from '@calibra-facil/shared/units'
import type { MethodInputType } from '@/features/methods/runtime/types'

import type { CertificateLifecycleStatus } from '@calibra-facil/schemas'

export type { JobStatus } from '@calibra-facil/schemas'

/**
 * §7.10: as-found conformity computed from the pre-adjustment margins.
 * NON_CONFORMING means the instrument arrived out of tolerance and the
 * customer may need to be notified.
 */
export type AsFoundConformity = 'CONFORMING' | 'NON_CONFORMING' | 'UNKNOWN'

export type ReviewMethodColumn = {
  key: string
  label: string
  type: 'text' | 'number'
  unit?: string | null
  phase?: string | null
  /** What the column holds ("indication", "reference", "resolution"…). */
  quantityKind?: string | null
}

export type ReviewMethodField = {
  key: string
  label: string
  type: MethodInputType
  unit?: string | null
  source?: string | null
  assetSpecKey?: string | null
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
  /** The method's declared role (U, k, a budget component…), when it has one. */
  reporting?: { role?: string | null } | null
}

export type ReviewMethodSnapshot = {
  methodId?: number | null
  methodName?: string | null
  methodVersion?: number | null
  dataFields?: ReviewMethodField[] | null
  formulas?: ReviewFormula[] | null
  validations?: unknown[] | null
  accreditedScope?: boolean | null
}

export type ReviewStandardSnapshot = {
  id: number
  name: string
  type?: string | null
  certificateNumber: string
  calibrationDate: string
  /** When the standard's own calibration expires (its validity). */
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
  /**
   * Whether the certificate PDF carries an ICP-Brasil signature (false when it
   * was issued without an A1 certificate); absent when the source does not say
   * (the desktop local server).
   */
  certificateSigned?: boolean
  labelUrl?: string | null
  supersededById?: number | null
  supersedesId?: number | null
  amendmentNumber?: number | null
  amendmentReason?: string | null
  supersededAt?: string | null
  /**
   * The lifecycle of the issued certificate (ISO/IEC 17025 §7.8.8, §7.10),
   * from its status events: ISSUED, SUPERSEDED once an amendment was issued,
   * WITHDRAWN. Absent for a job read from the desktop local server.
   */
  certificateLifecycle?: {
    status: CertificateLifecycleStatus
    changedAt: string | null
    reason: string | null
  } | null
  /** The open amendment of this certificate: it stays valid until that one is issued. */
  amendmentInProgress?: { id: number; jobId: string; status: string } | null
  /** What the signed-in member may do; absent on the desktop. */
  allowedActions?: JobAllowedActions
  asFoundConformity?: AsFoundConformity | null
  asFoundMargins?: number[] | null
  scopeOverrideJustification?: string | null
  /** The seal decision frozen at approval; null/absent for records approved before it was frozen. */
  accreditationSeal?: {
    accredited: boolean
    withheldReason: string | null
    evaluatedAt: string
    /** The accrediting body frozen with the certificate (absent: Cgcre). */
    bodyCode?: string
  } | null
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
  beforeMargin: number | null
  afterMargin: number | null
  /** U of the same phase, when it shares the margin's unit (else null/absent). */
  beforeUncertainty?: number | null
  afterUncertainty?: number | null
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

/**
 * Accredited-scope (CMC) finding frozen on the job by the server-side guard
 * (ISO/IEC 17025 §7.6/§7.8.3). Mirrors `ScopeComplianceFinding` in
 * `@calibra-facil/shared`, tolerant of missing fields on older records.
 */
export type ScopeComplianceFindingData = {
  kind?: string | null
  message?: string | null
}

export type ReviewContextItem = {
  key: string
  label: string
  value: string
}
