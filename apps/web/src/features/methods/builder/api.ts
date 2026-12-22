import type { MethodCurveFit } from '@calibra-facil/schemas'
import { completeCurveFits } from './curve-fit-forms'
import { t } from '@lingui/core/macro'
import { calibraApi } from '@/utils/api'
import { glossaryNames } from '@/features/methods/runtime/method-names'
import { methodVariableGlossary } from '@/features/methods/variable-glossary'
import {
  methodDiagnosticText,
  readMethodDiagnostic,
} from '@/features/methods/runtime/method-diagnostic-messages'
import {
  measurementModelForSaving,
  pooledRepeatabilityForSaving,
  methodCoverageForSaving,
} from './measurement-model-forms'

import type {
  MethodCompileResult,
  MethodDiagnostic,
  MethodDiagnosticSeverity,
  MethodDraft,
  MethodNormalForm,
  MethodPreviewResult,
} from './types'

function normalizeDiagnosticSeverity(
  severity: unknown,
): MethodDiagnosticSeverity {
  switch (severity) {
    case 'warning':
    case 'info':
      return severity
    default:
      return 'error'
  }
}

function optionalString(value: unknown) {
  return typeof value === 'string' ? value : undefined
}

function normalizeFormulaScope(value: unknown): MethodNormalForm['scope'] {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined
  const record = Object.fromEntries(Object.entries(value))
  if (record.kind === 'table_row' && typeof record.tableKey === 'string') {
    return { kind: 'table_row', tableKey: record.tableKey }
  }
  if (record.kind === 'scalar') return { kind: 'scalar' }
  return undefined
}

const UNTRANSLATED_DIAGNOSTICS: ReadonlySet<string> = new Set([
  'METHOD_SHAPE_INVALID',
  'BLOCKING_ACCEPTANCE_CRITERION_FAILED',
])

function normalizeDiagnostics(
  value: unknown,
  draft: MethodDraft,
): Array<MethodDiagnostic> {
  const nameOf = glossaryNames(
    methodVariableGlossary({
      dataFields: draft.inputs,
      formulas: draft.formulas,
      measurementModels: draft.measurementModels,
    }),
  )
  if (!Array.isArray(value)) return []

  return value.map((item) => {
    if (typeof item === 'string') {
      return { severity: 'error', message: item }
    }

    const diagnostic =
      item && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(Object.entries(item))
        : {}
    const read = readMethodDiagnostic(item)
    const explanation =
      read && !UNTRANSLATED_DIAGNOSTICS.has(read.code)
        ? methodDiagnosticText(read, 'author', nameOf)
        : undefined
    return {
      code: optionalString(diagnostic.code),
      severity: normalizeDiagnosticSeverity(diagnostic.severity),
      message:
        optionalString(diagnostic.message) ?? t`Diagnóstico sem mensagem`,
      path: optionalString(diagnostic.path),
      ...(explanation ? { explanation } : {}),
    }
  })
}

function normalizeFormulaList(value: unknown): Array<MethodNormalForm> {
  if (Array.isArray(value)) {
    return value.map((formula) => {
      const item =
        formula && typeof formula === 'object' && !Array.isArray(formula)
          ? Object.fromEntries(Object.entries(formula))
          : {}
      return {
        outputKey: optionalString(item.outputKey) ?? '',
        expression: optionalString(item.expression) ?? '',
        normalForm:
          optionalString(item.normalForm) ??
          optionalString(item.expression) ??
          '',
        scope: normalizeFormulaScope(item.scope),
      }
    })
  }

  if (value && typeof value === 'object') {
    return Object.entries(value).map(([outputKey, expression]) => ({
      outputKey,
      expression: String(expression),
      normalForm: String(expression),
    }))
  }

  return []
}

function draftForServer(
  draft: MethodDraft,
): Omit<MethodDraft, 'curveFits'> & { curveFits: MethodCurveFit[] } {
  return {
    ...draft,
    measurementModels: draft.measurementModels.map(measurementModelForSaving),
    pooledRepeatabilities: draft.pooledRepeatabilities.map(
      pooledRepeatabilityForSaving,
    ),
    curveFits: completeCurveFits(draft.curveFits),
    ...(draft.coverage
      ? { coverage: methodCoverageForSaving(draft.coverage) }
      : {}),
  }
}

export async function compileMethodDraft(
  draft: MethodDraft,
): Promise<MethodCompileResult> {
  const result = await calibraApi.methods.compileDraft({
    body: { draft: draftForServer(draft) },
  })

  return {
    diagnostics: normalizeDiagnostics(result.diagnostics, draft),
    fingerprint: result.fingerprint ?? undefined,
    normalForms: normalizeFormulaList(result.normalForms),
    compiledMethod: result.compiledMethod,
  }
}

export async function previewMethodDraft(params: {
  draft: MethodDraft
  sampleData: Record<string, unknown>
}): Promise<MethodPreviewResult> {
  const result = await calibraApi.methods.previewDraft({
    body: { ...params, draft: draftForServer(params.draft) },
  })

  return {
    diagnostics: normalizeDiagnostics(result.diagnostics, params.draft),
    results: result.results ?? {},
  }
}

export async function publishMethodDraft(params: {
  methodId: number
  sampleData: Record<string, unknown>
  reasonForChange?: string
}): Promise<unknown> {
  return calibraApi.methods.publishDraft({
    params: { id: params.methodId },
    body: {
      sampleData: params.sampleData,
      reasonForChange: params.reasonForChange,
    },
  })
}

export async function requestMethodApproval(
  methodId: number,
  sampleData: Record<string, unknown>,
): Promise<unknown> {
  return calibraApi.methods.requestApproval({
    params: { id: methodId },
    body: { sampleData },
  })
}
