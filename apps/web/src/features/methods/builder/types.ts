import type { DegreesOfFreedomRule } from '@calibra-facil/shared'
import type { MethodCurveFit } from '@calibra-facil/schemas'
import { t } from '@lingui/core/macro'
import type { MethodStatus } from '@calibra-facil/schemas/machines'
import type { DecisionRuleKind } from '@calibra-facil/shared/decision-rule'

export type MethodDraftDecisionRule =
  | {
      kind: 'simple_acceptance'
      specification: string
      conformanceProbabilityOnCertificate: boolean
    }
  | {
      kind: Exclude<DecisionRuleKind, 'simple_acceptance'>
      guardBand: { basis: 'ilac_g8' | 'customer_agreed'; multiplier: string }
      specification: string
      conformanceProbabilityOnCertificate: boolean
    }
import {
  METHOD_QUANTITY_KINDS,
  type MethodTableRole,
  type METHOD_COLUMN_PHASES,
  type ECCENTRICITY_INDICATOR_VARIANTS,
  type ENVIRONMENT_FIELDS,
  type FORMULA_REPORTING_GROUPS,
  type FORMULA_REPORTING_ROLES,
  type MASS_COMPOSITION_OPTION_SOURCES,
  type MASS_COMPOSITION_QUANTITY_MODES,
  type MASS_COMPOSITION_REFERENCE_BASES,
  type MASS_COMPOSITION_UNCERTAINTY_MODES,
  type MASS_UNITS,
  type METHOD_INPUT_FIELD_SOURCES,
  type METHOD_INPUT_FIELD_TYPES,
  type METHOD_TABLE_COLUMN_ROLES,
  type METHOD_TABLE_COLUMN_TYPES,
  type METHOD_VALIDATION_OPERATORS,
  type METHOD_VALIDATION_SEVERITIES,
  type STANDARD_CHANNEL_PROPERTIES,
  type TABLE_STATISTICS,
  type UNCERTAINTY_DISTRIBUTIONS,
} from '@calibra-facil/shared'
import type {
  MethodMeasurementModel,
  MethodPooledRepeatability,
  MethodQuantity,
  MethodQuantityRelationship,
  MethodUncertainty,
  MethodValue,
  QuantitySource,
} from '@calibra-facil/method-definition'
type MethodDraftStatus = MethodStatus

export type MethodDraftInputType = (typeof METHOD_INPUT_FIELD_TYPES)[number]

export const methodDraftQuantityKinds = METHOD_QUANTITY_KINDS

export type MethodDraftQuantityKind = (typeof methodDraftQuantityKinds)[number]

export type MethodDraftTableColumn = {
  key: string
  label: string
  type: (typeof METHOD_TABLE_COLUMN_TYPES)[number]
  unit?: string
  role?: (typeof METHOD_TABLE_COLUMN_ROLES)[number]
  phase?: (typeof METHOD_COLUMN_PHASES)[number]
  quantityKind?: MethodDraftQuantityKind
  includeInCertificate?: boolean
  massComposition?: {
    targetUnit?: (typeof MASS_UNITS)[number]
    optionSource?: (typeof MASS_COMPOSITION_OPTION_SOURCES)[number]
    targetColumns?: {
      certifiedValue?: string
      compositionLabel?: string
      expandedUncertainty?: string
      standardUncertainty?: string
      maxError?: string
      drift?: string
      buoyancy?: string
    }
    uncertaintyMode?: (typeof MASS_COMPOSITION_UNCERTAINTY_MODES)[number]
    quantityMode?: (typeof MASS_COMPOSITION_QUANTITY_MODES)[number]
    referenceBasis?: (typeof MASS_COMPOSITION_REFERENCE_BASES)[number]
  }
}

interface MethodDraftEccentricityIndicatorConfig {
  enabled?: boolean
  variant?: (typeof ECCENTRICITY_INDICATOR_VARIANTS)[number]
}

interface MethodDraftWeighingRangeResolverConfig {
  enabled?: boolean
  assetSpecKey?: string
  pointUnit?: (typeof MASS_UNITS)[number]
  targetColumns?: {
    rangeLabel?: string
    rangeMin?: string
    rangeMax?: string
    rangeUnit?: string
    resolution?: string
    resolutionUnit?: string
  }
}

export type MethodDraftInput = {
  key: string
  label: string
  type: MethodDraftInputType
  unit?: string
  quantityKind?: MethodDraftQuantityKind
  required?: boolean
  options?: Array<string>
  defaultValue?: string | number
  columns?: Array<MethodDraftTableColumn>
  source?: (typeof METHOD_INPUT_FIELD_SOURCES)[number]
  assetSpecKey?: string
  allowOverride?: boolean
  tableRole?: MethodTableRole
  pointColumn?: string
  phaseBlockKey?: string
  phaseBlockLabel?: string
  eccentricityIndicator?: MethodDraftEccentricityIndicatorConfig
  weighingRangeResolver?: MethodDraftWeighingRangeResolverConfig
}

export type MethodDraftVariableBinding =
  | {
      key: string
      label?: string
      source: 'data_field'
      fieldKey: string
    }
  | {
      key: string
      label?: string
      source: 'table_column'
      fieldKey: string
      columnKey: string
    }
  | {
      key: string
      label?: string
      source: 'table_statistic'
      fieldKey: string
      columnKey: string
      statistic: (typeof TABLE_STATISTICS)[number]
    }
  | {
      key: string
      label?: string
      source: 'environment'
      field: (typeof ENVIRONMENT_FIELDS)[number]
    }
  | {
      key: string
      label?: string
      source: 'standard'
      standardId?: number
      valueKey: string
    }
  | {
      key: string
      label?: string
      source: 'standard_channel'
      standardId?: number
      channelKey: string
      property: (typeof STANDARD_CHANNEL_PROPERTIES)[number]
    }

export type MethodDraftFormula = {
  outputKey: string
  expression: string
  scope?: { kind: 'scalar' } | { kind: 'table_row'; tableKey: string }
  label?: string
  unit?: string
  reporting?: {
    includeInCertificate?: boolean
    role?: (typeof FORMULA_REPORTING_ROLES)[number]
    group?: (typeof FORMULA_REPORTING_GROUPS)[number]
    phase?: 'before' | 'after'
  }
  metadata?: Record<string, string | number | boolean | null>
}

export type MethodDraftValidation = {
  leftExpression: string
  operator: (typeof METHOD_VALIDATION_OPERATORS)[number]
  rightExpression: string
  message: string
  severity: (typeof METHOD_VALIDATION_SEVERITIES)[number]
}

export type MethodDraftUncertaintyComponent = {
  name: string
  value: number
  distribution: (typeof UNCERTAINTY_DISTRIBUTIONS)[number]
  coverageFactor?: number
  divisor?: number
  degreesOfFreedom?: number
}

export type MethodDraftValue = MethodValue

export type MethodDraftMeasurementModelSource = QuantitySource

export type MethodDraftUncertainty = MethodUncertainty

export type MethodDraftMeasurementModelQuantity = MethodQuantity

export type MethodDraftRelationship = MethodQuantityRelationship

export type MethodDraftMeasurementModel = MethodMeasurementModel

export type MethodDraftPooledRepeatability = MethodPooledRepeatability

type MethodDraftCurveFitSource =
  | { kind: 'column'; columnKey: string }
  | { kind: 'formula'; key: string }
  | { kind: 'model'; key: string }

export type MethodDraftCurveFit = {
  key: string
  label: string
  tableKey: string
  x: MethodDraftCurveFitSource | null
  y: MethodDraftCurveFitSource | null
  uncertainty: 'stated' | 'residuals' | null
  degree: string
  intercept: boolean | null
  center: string
  evaluateAt: string
  coverageProbability: string
  degreesOfFreedomRule: DegreesOfFreedomRule
  sharedQuantities: string[]
  xUnit: string
  outputUnit: string
  includeInCertificate: boolean
}

export type MethodDraftCoverage =
  | {
      kind: 'probability'
      probability: string
      degreesOfFreedomRule?: DegreesOfFreedomRule
    }
  | { kind: 'factor'; factor: string; probability: string }

export type MethodDraftCertificateContent = {
  procedureCode?: string
  referenceStandards?: Array<string>
  certifiedValuesDisplay?: 'full' | 'hidden'
  massCompositionDisplay?: 'full' | 'hidden'
  uncertaintyBudgetDisplay?: 'full' | 'hidden'
  decisionRule?: MethodDraftDecisionRule
  sections?: Array<
    | {
        kind: 'paragraphs'
        title: string
        paragraphs: Array<string>
      }
    | {
        kind: 'definition_list'
        title: string
        items: Array<{ term: string; definition: string }>
      }
    | {
        kind: 'bullets'
        title?: string
        items: Array<string>
      }
  >
}

export interface MethodDraft {
  id?: number
  name: string
  description?: string
  assetTypeId?: number
  version: number
  status: MethodDraftStatus
  inputs: Array<MethodDraftInput>
  variables: Array<MethodDraftVariableBinding>
  formulas: Array<MethodDraftFormula>
  measurementModels: Array<MethodDraftMeasurementModel>
  pooledRepeatabilities: Array<MethodDraftPooledRepeatability>
  curveFits: Array<MethodDraftCurveFit>
  coverage?: MethodDraftCoverage
  validations: Array<MethodDraftValidation>
  uncertainty: Array<MethodDraftUncertaintyComponent>
  certificate: MethodDraftCertificateContent | null
}

export interface MethodRecordData {
  id?: number
  name: string
  description?: string | null
  assetTypeId?: number | null
  version?: number
  status?: MethodDraftStatus
  dataFields?: Array<MethodDraftInput>
  variableBindings?: Array<MethodDraftVariableBinding>
  formulas?: Array<MethodDraftFormula>
  measurementModels?: Array<MethodDraftMeasurementModel>
  pooledRepeatabilities?: Array<MethodDraftPooledRepeatability>
  curveFits?: Array<MethodCurveFit>
  coverage?: MethodDraftCoverage | null
  validations?: Array<MethodDraftValidation>
  uncertaintyParams?: Array<MethodDraftUncertaintyComponent>
  certificateContent?: MethodDraftCertificateContent | null
}

export interface MethodDraftSavePayload {
  name: string
  description?: string | null
  assetTypeId?: number | null
  dataFields: Array<MethodDraftInput>
  variableBindings: Array<MethodDraftVariableBinding>
  formulas: Array<MethodDraftFormula>
  measurementModels: Array<MethodDraftMeasurementModel>
  pooledRepeatabilities: Array<MethodDraftPooledRepeatability>
  curveFits: Array<MethodCurveFit>
  coverage: MethodDraftCoverage | null
  validations: Array<MethodDraftValidation>
  uncertaintyParams: Array<MethodDraftUncertaintyComponent>
  certificateContent: MethodDraftCertificateContent | null
}

export type MethodDiagnosticSeverity = 'error' | 'warning' | 'info'

export interface MethodDiagnostic {
  code?: string
  severity: MethodDiagnosticSeverity
  message: string
  path?: string
  explanation?: string
}

export interface MethodNormalForm {
  outputKey: string
  expression: string
  normalForm: string
  scope?: { kind: 'scalar' } | { kind: 'table_row'; tableKey: string }
}

export interface MethodCompileResult {
  diagnostics: Array<MethodDiagnostic>
  fingerprint?: string
  normalForms: Array<MethodNormalForm>
  compiledMethod?: unknown
}

export interface MethodPreviewResult {
  diagnostics: Array<MethodDiagnostic>
  results: Record<string, unknown>
  normalizedData?: Record<string, unknown>
}

export function emptyMethodDraft(): MethodDraft {
  return {
    name: '',
    description: '',
    version: 1,
    status: 'DRAFT',
    inputs: [
      {
        key: 'measurement',
        label: t`Medição`,
        type: 'number',
        unit: '',
        required: true,
      },
    ],
    variables: [],
    formulas: [],
    measurementModels: [],
    pooledRepeatabilities: [],
    curveFits: [],
    validations: [],
    uncertainty: [],
    certificate: {
      referenceStandards: [],
      sections: [],
    },
  }
}
