import { t } from '@lingui/core/macro'
import type { FormulaReportingRole } from '@calibra-facil/shared'
import type { CompiledMethodSnapshot } from '@calibra-facil/contracts'
import type { MethodFormula } from '@/features/methods/runtime/types'
import {
  isModelDiagnostic,
  modelDiagnosticText,
} from '@/features/methods/runtime/engine-messages'

export const INFINITY = 'Infinity'

const SEPARATOR = ':'

type ModelField =
  | 'value'
  | 'expandedUncertainty'
  | 'coverageFactor'
  | 'effectiveDegreesOfFreedom'
  | 'combinedStandardUncertainty'

type ModelFieldEntry = {
  field: ModelField
  suffix: string | null
  role: FormulaReportingRole | null
  group: 'calibration_result' | 'uncertainty_budget'
  hasUnit: boolean
  label: (model: string) => string
}

const MODEL_FIELDS: readonly ModelFieldEntry[] = [
  {
    field: 'value',
    suffix: null,
    role: null,
    group: 'calibration_result',
    hasUnit: true,
    label: (model) => model,
  },
  {
    field: 'expandedUncertainty',
    suffix: 'U',
    role: 'expanded_uncertainty',
    group: 'calibration_result',
    hasUnit: true,
    label: (model) => t`${model} · incerteza expandida (U)`,
  },
  {
    field: 'coverageFactor',
    suffix: 'k',
    role: 'coverage_factor',
    group: 'calibration_result',
    hasUnit: false,
    label: (model) => t`${model} · fator de abrangência (k)`,
  },
  {
    field: 'effectiveDegreesOfFreedom',
    suffix: 'veff',
    role: 'effective_degrees_of_freedom',
    group: 'calibration_result',
    hasUnit: false,
    label: (model) => t`${model} · graus de liberdade efetivos (ν_eff)`,
  },
  {
    field: 'combinedStandardUncertainty',
    suffix: 'uc',
    role: 'combined_standard_uncertainty',
    group: 'uncertainty_budget',
    hasUnit: true,
    label: (model) => t`${model} · incerteza-padrão combinada (u_c)`,
  },
]

function entryKey(model: string, entry: ModelFieldEntry): string {
  return entry.suffix === null ? model : `${model}${SEPARATOR}${entry.suffix}`
}

type CompiledModel = NonNullable<
  CompiledMethodSnapshot['measurementModels']
>[number]

const MODEL_KEY = 'measurementModel'

export function modelKeyOf(formula: MethodFormula): string | null {
  const model = formula.metadata?.[MODEL_KEY]
  return typeof model === 'string' ? model : null
}

export function modelResultFormulas(
  models: ReadonlyArray<CompiledModel> | undefined,
): MethodFormula[] {
  return (models ?? []).flatMap((model) => {
    const declared = model.reporting?.role
    const valueRole =
      declared === 'primary_result' || declared === 'measured_value'
        ? declared
        : null
    const name = model.label || model.key
    return MODEL_FIELDS.map((entry): MethodFormula => {
      const role = entry.field === 'value' ? valueRole : entry.role
      return {
        outputKey: entryKey(model.key, entry),
        expression: '',
        scope: model.scope,
        label: entry.label(name),
        ...(entry.hasUnit && model.outputUnit
          ? { unit: model.outputUnit }
          : {}),
        reporting: {
          group: entry.group,
          ...(role ? { role } : {}),
          ...(model.reporting?.phase ? { phase: model.reporting.phase } : {}),
        },
        metadata: { ...model.metadata, [MODEL_KEY]: model.key },
      }
    })
  })
}

type ModelResultLike = {
  value?: unknown
  expandedUncertainty?: unknown
  coverageFactor?: unknown
  effectiveDegreesOfFreedom?: unknown
  combinedStandardUncertainty?: unknown
  diagnostics?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isModelResultList(
  value: unknown,
): value is ModelResultLike | ModelResultLike[] {
  return Array.isArray(value) ? value.every(isRecord) : isRecord(value)
}

function fieldText(result: ModelResultLike, field: ModelField): string | null {
  const value = result[field]
  return typeof value === 'string' ? value : null
}

function notesOf(result: ModelResultLike): string[] {
  const diagnostics = Array.isArray(result.diagnostics)
    ? result.diagnostics
    : []
  return diagnostics.filter(isModelDiagnostic).map(modelDiagnosticText)
}

export function modelResultValues(
  models: ReadonlyArray<{
    key: string
    result: ModelResultLike | readonly ModelResultLike[]
  }>,
): {
  outputs: Record<string, string | string[]>
  notes: Map<string, string[][]>
} {
  const outputs: Record<string, string | string[]> = {}
  const notes = new Map<string, string[][]>()
  for (const model of models) {
    const rows = Array.isArray(model.result) ? model.result : [model.result]
    const scalar = !Array.isArray(model.result)
    for (const entry of MODEL_FIELDS) {
      const values = rows.map((row) => fieldText(row, entry.field))
      if (values.some((value) => value === null)) continue
      const texts = values.flatMap((value) => (value === null ? [] : [value]))
      const [first] = texts
      outputs[entryKey(model.key, entry)] =
        scalar && first !== undefined ? first : texts
    }
    const rowNotes = rows.map(notesOf)
    if (rowNotes.some((row) => row.length > 0)) notes.set(model.key, rowNotes)
  }
  return { outputs, notes }
}
