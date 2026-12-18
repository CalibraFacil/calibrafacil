import { plural, t } from '@lingui/core/macro'

import { formatCalibrationValue } from '@calibra-facil/shared/calibration-format'
import {
  decidePoint,
  isDecisionRuleKind,
  type DecisionRuleKind,
} from '@calibra-facil/shared/decision-rule'
import {
  formatCoverageFactor,
  formatNominalPoint,
  formatOnReportGrid,
  reportGrid,
  signOfDecimal,
  toExactDecimal,
  type ReportGrid,
} from '@calibra-facil/shared/decimal'
import { toRecordArray } from '@calibra-facil/shared/record'
import { pointColumnKeyOf } from '@calibra-facil/shared/measurement-report'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import type { FocusStep } from '@calibra-facil/ui/focus-shell'

import type {
  FormulaResult,
  MethodFormula,
  MethodInputField,
} from '@/features/methods/runtime/types'
import {
  DEFAULT_PHASE_MODE,
  isAwaitingInputResult,
  isBlockPhaseActive,
  phaseBlockKey,
  type CalibrationPhaseBlock,
  type CalibrationPhaseMode,
  type CalibrationPhaseSnapshot,
} from '@/features/jobs/execution'
import type { BenchActivePoint } from './active-point'

export type BenchPointGroup = {
  fieldKey: string
  label: string
  total: number
  complete: number
  firstIncompleteRow: number | null
  mode: CalibrationPhaseMode
  missingReason: boolean
  required: boolean
}

function hasValue(value: unknown) {
  return value !== undefined && value !== null && value !== ''
}

function rowInputColumns(field: MethodInputField, mode: CalibrationPhaseMode) {
  return (field.columns ?? []).filter((column) => {
    if (column.type !== 'number') return false
    const phase = column.phase
    if (phase !== 'before' && phase !== 'after') return true
    return isBlockPhaseActive(mode, phase)
  })
}

export function benchPointGroups({
  fields,
  formData,
  calibrationPhases,
  missingPhaseReasons,
}: {
  fields: readonly MethodInputField[]
  formData: Record<string, unknown>
  calibrationPhases: CalibrationPhaseSnapshot
  missingPhaseReasons: readonly CalibrationPhaseBlock[]
}): BenchPointGroup[] {
  const missing = new Set(missingPhaseReasons.map((block) => block.key))
  return fields
    .filter((field) => field.type === 'table' && field.source !== 'asset_spec')
    .map((field) => {
      const blockKey = phaseBlockKey(field)
      const mode = blockKey
        ? (calibrationPhases.blocks[blockKey]?.mode ?? DEFAULT_PHASE_MODE)
        : DEFAULT_PHASE_MODE
      const rows = toRecordArray(formData[field.key])
      const columns = rowInputColumns(field, mode)
      const completeRows = rows.map(
        (row) =>
          columns.length > 0 &&
          columns.every((column) => hasValue(row[column.key])),
      )
      const firstIncomplete = completeRows.indexOf(false)
      return {
        fieldKey: field.key,
        label: field.label,
        total: mode === 'not_performed' ? 0 : rows.length,
        complete:
          mode === 'not_performed' ? 0 : completeRows.filter(Boolean).length,
        firstIncompleteRow:
          mode === 'not_performed' || firstIncomplete < 0
            ? null
            : firstIncomplete,
        mode,
        missingReason: blockKey !== null && missing.has(blockKey),
        required: Boolean(field.required),
      }
    })
}

export const BENCH_STEP = {
  preparation: 'preparacao',
  environment: 'ambiente',
  readings: 'leituras',
  result: 'resultado',
  submit: 'envio',
} as const

export function readingsStepId(fieldKey: string) {
  return `${BENCH_STEP.readings}:${fieldKey}`
}

export function fieldKeyOfStep(stepId: string): string | null {
  const prefix = `${BENCH_STEP.readings}:`
  return stepId.startsWith(prefix) ? stepId.slice(prefix.length) : null
}

export type BenchStepInput = {
  isEditable: boolean
  performedAt: string
  performedAtField: 'performedAt' | 'backdateReason' | null
  locationDone: boolean
  selectedStandardCount: number
  standardProblemCount: number
  missingAssetSpecCount: number
  environment: {
    done: boolean
    warnings: readonly string[]
    summary: string | null
  }
  pointGroups: readonly BenchPointGroup[]
  scalarReadings: { done: number; total: number } | null
  result: {
    formulaCount: number
    awaitingCount: number
    alertCount: number
  }
  canSubmit: boolean
  blockedReason: string | null
  submitted: boolean
}

function sentence(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

type StepDraft = Omit<FocusStep, 'state'> & {
  state: Exclude<FocusStep['state'], 'current'>
}

function preparationStep(input: BenchStepInput): StepDraft {
  const base = { id: BENCH_STEP.preparation, label: t`Preparação` }
  if (input.missingAssetSpecCount > 0) {
    return {
      ...base,
      state: 'blocked',
      hint: t`Complete as especificações do instrumento`,
    }
  }
  if (input.standardProblemCount > 0) {
    return {
      ...base,
      state: 'blocked',
      hint: plural(
        { problemCount: input.standardProblemCount },
        {
          0: '0 padrões não estão válidos',
          one: 'Um padrão não está válido',
          other: '# padrões não estão válidos',
        },
      ),
    }
  }
  if (input.performedAt !== '' && input.performedAtField === 'performedAt') {
    return {
      ...base,
      state: 'blocked',
      hint: t`Corrija a data da calibração`,
    }
  }
  if (input.performedAtField === 'backdateReason') {
    return {
      ...base,
      state: 'blocked',
      hint: t`Explique o registro retroativo`,
    }
  }
  const missing = [
    input.performedAt === ''
      ? t({ message: 'data', context: 'missing item' })
      : null,
    input.locationDone
      ? null
      : t({ message: 'local', context: 'missing item' }),
    input.selectedStandardCount === 0
      ? t({ message: 'padrões', context: 'missing item' })
      : null,
  ].filter((item): item is string => item !== null)
  if (missing.length > 0) {
    const items = missing.join(', ')
    return { ...base, state: 'todo', hint: t`Falta: ${items}` }
  }
  return {
    ...base,
    state: 'done',
    hint: plural(
      { standardCount: input.selectedStandardCount },
      {
        0: '0 padrões · data e local registrados',
        one: '# padrão · data e local registrados',
        other: '# padrões · data e local registrados',
      },
    ),
  }
}

function environmentStep(input: BenchStepInput): StepDraft {
  const base = { id: BENCH_STEP.environment, label: t`Condições ambientais` }
  const { environment } = input
  if (environment.warnings.length > 0) {
    const summary = environment.summary
    return {
      ...base,
      state: 'todo',
      hint: summary ? t`Fora do limite · ${summary}` : t`Fora do limite`,
    }
  }
  if (environment.done) {
    return {
      ...base,
      state: 'done',
      hint: environment.summary ?? t`Registradas`,
    }
  }
  return {
    ...base,
    state: 'todo',
    hint: environment.summary ? t`Incompletas` : t`Não registradas`,
  }
}

function readingsSteps(input: BenchStepInput): StepDraft[] {
  if (input.pointGroups.length === 0) {
    const scalar = input.scalarReadings
    return [
      {
        id: BENCH_STEP.readings,
        label: t`Leituras`,
        state: scalar && scalar.done >= scalar.total ? 'done' : 'todo',
        hint: scalar
          ? readingsDoneText(scalar.done, scalar.total)
          : t`Sem leituras obrigatórias`,
      },
    ]
  }
  return input.pointGroups.map((group) => {
    const groupLabel = group.label
    const base = {
      id: readingsStepId(group.fieldKey),
      label: t`Leituras · ${groupLabel}`,
    }
    if (group.mode === 'not_performed') {
      return group.missingReason
        ? {
            ...base,
            state: 'blocked',
            hint: t`Não executado: falta o motivo`,
          }
        : { ...base, state: 'done', hint: t`Não executado (justificado)` }
    }
    if (group.missingReason) {
      return { ...base, state: 'blocked', hint: t`Falta o motivo da etapa` }
    }
    const done = group.total > 0 && group.complete >= group.total
    const complete = group.complete
    return {
      ...base,
      state: done ? 'done' : 'todo',
      hint:
        group.total === 0
          ? t`Nenhum ponto`
          : plural(
              { total: group.total },
              {
                0: `${complete} de 0 pontos completos`,
                one: `${complete} de # ponto completo`,
                other: `${complete} de # pontos completos`,
              },
            ),
    }
  })
}

function readingsDoneText(done: number, total: number) {
  return t`${done} de ${total} leituras obrigatórias`
}

function resultStep(input: BenchStepInput): StepDraft {
  const base = { id: BENCH_STEP.result, label: t`Resultado` }
  const { formulaCount, awaitingCount, alertCount } = input.result
  if (formulaCount === 0) {
    return { ...base, state: 'done', hint: t`Sem cálculos neste método` }
  }
  if (alertCount > 0) {
    return {
      ...base,
      state: 'todo',
      hint: plural(alertCount, {
        0: '0 alertas',
        one: '# alerta',
        other: '# alertas',
      }),
    }
  }
  if (awaitingCount > 0) {
    return { ...base, state: 'todo', hint: t`Aguardando leituras` }
  }
  return { ...base, state: 'done', hint: t`Calculado, sem alertas` }
}

function submitStep(input: BenchStepInput): StepDraft {
  const base = {
    id: BENCH_STEP.submit,
    label: t({ message: 'Envio', context: 'bench step' }),
  }
  if (input.submitted) {
    return { ...base, state: 'done', hint: t`Enviada para revisão` }
  }
  if (!input.isEditable) {
    return { ...base, state: 'todo', hint: t`Somente leitura neste status` }
  }
  if (input.canSubmit) {
    return { ...base, state: 'todo', hint: t`Pronto para enviar` }
  }
  return {
    ...base,
    state: 'blocked',
    hint: input.blockedReason
      ? sentence(input.blockedReason).replace(/\.$/, '')
      : t`Há itens pendentes`,
  }
}

export function buildBenchSteps(
  input: BenchStepInput,
  currentId: string | null,
): FocusStep[] {
  const drafts = [
    preparationStep(input),
    environmentStep(input),
    ...readingsSteps(input),
    resultStep(input),
    submitStep(input),
  ]
  const current =
    currentId !== null && drafts.some((step) => step.id === currentId)
      ? currentId
      : (drafts.find((step) => step.state === 'todo')?.id ?? null)
  return drafts.map((step) =>
    step.id === current && step.state === 'todo'
      ? { ...step, state: 'current' }
      : step,
  )
}

export type BenchCheck = 'ok' | 'warning' | 'missing'

export type BenchGateSummary = {
  progress: { label: 'Pontos' | 'Leituras'; done: number; total: number }
  environment: BenchCheck
  standards: BenchCheck
  alertCount: number
}

export function benchGateSummary({
  pointGroups,
  scalarReadings,
  environmentDone,
  environmentWarningCount,
  selectedStandardCount,
  standardProblemCount,
  alertCount,
}: {
  pointGroups: readonly BenchPointGroup[]
  scalarReadings: { done: number; total: number } | null
  environmentDone: boolean
  environmentWarningCount: number
  selectedStandardCount: number
  standardProblemCount: number
  alertCount: number
}): BenchGateSummary {
  const progress =
    pointGroups.length > 0
      ? {
          label: 'Pontos' as const,
          done: pointGroups.reduce((sum, group) => sum + group.complete, 0),
          total: pointGroups.reduce((sum, group) => sum + group.total, 0),
        }
      : {
          label: 'Leituras' as const,
          done: scalarReadings?.done ?? 0,
          total: scalarReadings?.total ?? 0,
        }
  return {
    progress,
    environment:
      environmentWarningCount > 0
        ? 'warning'
        : environmentDone
          ? 'ok'
          : 'missing',
    standards:
      standardProblemCount > 0
        ? 'warning'
        : selectedStandardCount > 0
          ? 'ok'
          : 'missing',
    alertCount,
  }
}

type BenchTarget =
  | { kind: 'step'; stepId: string; elementId: string }
  | { kind: 'point'; fieldKey: string; rowIndex: number | null }

export type BenchChecklistItem = {
  id: string
  label: string
  detail?: string
  target: BenchTarget
}

export const BENCH_ELEMENT = {
  assetSpecs: 'bench-asset-specs',
  date: 'bench-date',
  standards: 'bench-standards',
  location: 'bench-location',
  environment: 'bench-environment',
  result: 'bench-result',
} as const

export function benchSubmitChecklist({
  performedAt,
  performedAtField,
  missingAssetSpecLabels,
  locationDone,
  missingPhaseReasons,
  pointGroups,
  fields,
  formData,
  calibrationPhases,
}: {
  performedAt: string
  performedAtField: 'performedAt' | 'backdateReason' | null
  missingAssetSpecLabels: readonly string[]
  locationDone: boolean
  missingPhaseReasons: readonly CalibrationPhaseBlock[]
  pointGroups: readonly BenchPointGroup[]
  fields: readonly MethodInputField[]
  formData: Record<string, unknown>
  calibrationPhases: CalibrationPhaseSnapshot
}): BenchChecklistItem[] {
  const items: BenchChecklistItem[] = []
  const dateTarget: BenchTarget = {
    kind: 'step',
    stepId: BENCH_STEP.preparation,
    elementId: BENCH_ELEMENT.date,
  }
  if (performedAt === '') {
    items.push({
      id: 'date',
      label: t`Informe a data da calibração`,
      target: dateTarget,
    })
  } else if (performedAtField === 'performedAt') {
    items.push({
      id: 'date',
      label: t`Corrija a data da calibração`,
      target: dateTarget,
    })
  } else if (performedAtField === 'backdateReason') {
    items.push({
      id: 'date',
      label: t`Explique o registro retroativo`,
      detail: t`A data é anterior ao limite sem justificativa.`,
      target: dateTarget,
    })
  }
  if (missingAssetSpecLabels.length > 0) {
    items.push({
      id: 'asset-specs',
      label: t`Complete as especificações do instrumento`,
      detail: missingAssetSpecLabels.join(', '),
      target: {
        kind: 'step',
        stepId: BENCH_STEP.preparation,
        elementId: BENCH_ELEMENT.assetSpecs,
      },
    })
  }
  if (!locationDone) {
    items.push({
      id: 'location',
      label: t`Informe onde a calibração foi feita`,
      target: {
        kind: 'step',
        stepId: BENCH_STEP.preparation,
        elementId: BENCH_ELEMENT.location,
      },
    })
  }
  const fieldOfBlock = new Map<string, string>()
  for (const field of fields) {
    const key = phaseBlockKey(field)
    if (key && !fieldOfBlock.has(key)) fieldOfBlock.set(key, field.key)
  }
  for (const block of missingPhaseReasons) {
    const fieldKey = fieldOfBlock.get(block.key)
    const blockLabel = block.label
    items.push({
      id: `phase-reason-${block.key}`,
      label: t`Justifique a etapa não executada · ${blockLabel}`,
      target: fieldKey
        ? { kind: 'point', fieldKey, rowIndex: null }
        : {
            kind: 'step',
            stepId: BENCH_STEP.readings,
            elementId: BENCH_ELEMENT.result,
          },
    })
  }
  for (const group of pointGroups) {
    if (!group.required || group.mode === 'not_performed') continue
    const value = formData[group.fieldKey]
    const empty = toRecordArray(value).length === 0
    if (empty) {
      const groupLabel = group.label
      items.push({
        id: `readings-${group.fieldKey}`,
        label: t`Registre as leituras · ${groupLabel}`,
        target: { kind: 'point', fieldKey: group.fieldKey, rowIndex: null },
      })
    }
  }
  for (const field of fields) {
    if (
      !field.required ||
      field.type === 'table' ||
      field.source === 'asset_spec'
    ) {
      continue
    }
    const blockKey = phaseBlockKey(field)
    if (
      blockKey &&
      calibrationPhases.blocks[blockKey]?.mode === 'not_performed'
    ) {
      continue
    }
    if (hasValue(formData[field.key])) continue
    const fieldLabel = field.label
    items.push({
      id: `field-${field.key}`,
      label: t`Preencha ${fieldLabel}`,
      target: { kind: 'point', fieldKey: field.key, rowIndex: null },
    })
  }
  return items
}

export function benchIncompletePoints(
  pointGroups: readonly BenchPointGroup[],
): BenchChecklistItem[] {
  return pointGroups
    .filter(
      (group) =>
        group.mode !== 'not_performed' &&
        group.firstIncompleteRow !== null &&
        group.complete < group.total,
    )
    .map((group) => {
      const groupLabel = group.label
      const point = (group.firstIncompleteRow ?? 0) + 1
      return {
        id: `points-${group.fieldKey}`,
        label: plural(
          { incomplete: group.total - group.complete },
          {
            0: `${groupLabel}: 0 pontos incompletos`,
            one: `${groupLabel}: # ponto incompleto`,
            other: `${groupLabel}: # pontos incompletos`,
          },
        ),
        detail: t`Começa no ponto ${point}.`,
        target: {
          kind: 'point',
          fieldKey: group.fieldKey,
          rowIndex: group.firstIncompleteRow,
        },
      }
    })
}

type FormulaRole =
  | 'primary_result'
  | 'measured_value'
  | 'mean_indication'
  | 'expanded_uncertainty'
  | 'coverage_factor'
  | 'effective_degrees_of_freedom'
  | 'conformity_margin'
  | 'conformity_verdict'

function roleOf(formula: MethodFormula): string | undefined {
  return formula.reporting?.role
}

function phaseOf(formula: MethodFormula): 'before' | 'after' | null {
  const phase = formula.reporting?.phase ?? formula.metadata?.phase
  return phase === 'before' || phase === 'after' ? phase : null
}

function groupOf(formula: MethodFormula): string | undefined {
  return formula.reporting?.group
}

function isRowFormulaOf(formula: MethodFormula, fieldKey: string) {
  return (
    formula.scope?.kind === 'table_row' && formula.scope.tableKey === fieldKey
  )
}

function splitPerPoint(displayValue: string): string[] | null {
  const trimmed = displayValue.trim()
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null
  const inner = trimmed.slice(1, -1)
  return inner
    .split(inner.includes(';') ? ';' : ', ')
    .map((part) => part.trim())
}

export function pointValueText(
  result: FormulaResult | undefined,
  rowIndex: number,
): string | null {
  if (!result || result.error || isAwaitingInputResult(result)) return null
  if (result.displayValues) {
    const part = result.displayValues[rowIndex]
    return part !== undefined && part !== '' && part !== '-' ? part : null
  }
  const display = result.displayValue
  if (display) {
    const parts = splitPerPoint(display)
    if (parts) {
      const part = parts[rowIndex]
      return part !== undefined && part !== '' && part !== '-' ? part : null
    }
  }
  if (Array.isArray(result.value)) {
    const item = result.value[rowIndex]
    return item === undefined || item === ''
      ? null
      : formatCalibrationValue(item)
  }
  return null
}

function pointRawValue(
  result: FormulaResult | undefined,
  rowIndex: number,
): string | null {
  if (!result || result.error || isAwaitingInputResult(result)) return null
  if (!Array.isArray(result.value)) return null
  const item = result.value[rowIndex]
  return item === undefined || item === '' ? null : item
}

function withSign(text: string) {
  return /^\d/.test(text) && /[1-9]/.test(text) ? `+${text}` : text
}

function onGrid(value: unknown, grid: ReportGrid): string {
  return formatOnReportGrid(value, grid) ?? String(value)
}

function textOnGrid(
  text: string,
  raw: string | null,
  grid: ReportGrid | null,
): string {
  return grid && raw !== null ? onGrid(raw, grid) : text
}

function withUnit(text: string, unit: string | undefined) {
  return `${text}${unit ? ` ${unit}` : ''}`
}

function coverageFactorText(text: string, raw: string | null): string {
  return formatCoverageFactor(raw) ?? text
}

export type BenchDecision = {
  tone: SignalTone
  label: string
  detail?: string
  note?: string
  source: 'margin' | 'verdict'
}

type VerdictWord =
  | 'conforme'
  | 'nao_conforme'
  | 'indeterminado'
  | 'conforme_condicional'
  | 'nao_conforme_condicional'

const VERDICT_WORDS: Readonly<Record<string, VerdictWord>> = {
  conforme: 'conforme',
  aprovado: 'conforme',
  aprovada: 'conforme',
  'dentro da tolerancia': 'conforme',
  'nao conforme': 'nao_conforme',
  inconforme: 'nao_conforme',
  'nao aprovado': 'nao_conforme',
  'nao aprovada': 'nao_conforme',
  reprovado: 'nao_conforme',
  reprovada: 'nao_conforme',
  'fora da tolerancia': 'nao_conforme',
  indeterminado: 'indeterminado',
  indeterminada: 'indeterminado',
  'indeterminado (zona de guarda)': 'indeterminado',
  'zona de guarda': 'indeterminado',
  'na zona de guarda': 'indeterminado',
  'conforme condicional': 'conforme_condicional',
  'nao conforme condicional': 'nao_conforme_condicional',
}

export function normalizeVerdictText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[-_‐-―]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!]+$/, '')
    .trim()
}

export function verdictFromText(text: string): Omit<BenchDecision, 'source'> {
  const word = VERDICT_WORDS[normalizeVerdictText(text)]
  switch (word) {
    case 'conforme':
      return { tone: 'ok', label: t`Conforme` }
    case 'nao_conforme':
      return { tone: 'critical', label: t`Não conforme` }
    case 'nao_conforme_condicional':
      return {
        tone: 'critical',
        label: t`Não conforme condicional`,
        note: t`Fora da tolerância por menos de U (ILAC-G8).`,
      }
    case 'indeterminado':
      return { tone: 'warning', label: t`Indeterminado (zona de guarda)` }
    case 'conforme_condicional':
      return {
        tone: 'warning',
        label: t`Conforme condicional`,
        note: t`Dentro da tolerância por menos de U (ILAC-G8).`,
      }
    case undefined: {
      const verdict = text.trim()
      return {
        tone: 'warning',
        label: t`Indeterminado`,
        note: t`O método informou “${verdict}”, um veredito que a prévia não interpreta.`,
      }
    }
  }
}

function isNonNegative(value: unknown): boolean {
  const exact = toExactDecimal(value)
  return exact !== null && signOfDecimal(exact) >= 0
}

export function decisionFromMargin({
  margin,
  expandedUncertainty,
  rule,
}: {
  margin: string | number
  expandedUncertainty: string | number | null
  rule: DecisionRuleKind | null
}): Omit<BenchDecision, 'source' | 'detail'> {
  const undeclared =
    rule === null
      ? t`O método não declara a regra de decisão: vale a aceitação simples, como na aprovação.`
      : undefined
  const withNote = (
    decision: Omit<BenchDecision, 'source' | 'detail'>,
  ): Omit<BenchDecision, 'source' | 'detail'> => {
    const notes = [decision.note, undeclared].filter(
      (note): note is string => note !== undefined,
    )
    return notes.length > 0
      ? { ...decision, note: notes.join(' ') }
      : { tone: decision.tone, label: decision.label }
  }
  switch (
    decidePoint(rule ?? 'simple_acceptance', margin, expandedUncertainty)
  ) {
    case 'pass':
      return withNote({ tone: 'ok', label: t`Conforme` })
    case 'conditional_pass':
      return withNote({
        tone: 'warning',
        label: t`Conforme condicional`,
        note: t`Dentro da tolerância por menos de U (ILAC-G8).`,
      })
    case 'conditional_fail':
      return withNote({
        tone: 'critical',
        label: t`Não conforme condicional`,
        note: t`Fora da tolerância por menos de U (ILAC-G8).`,
      })
    case 'fail':
      return withNote(
        rule === 'guarded_acceptance' && isNonNegative(margin)
          ? {
              tone: 'critical',
              label: t`Não conforme`,
              note: t`Dentro da tolerância, mas a menos de U do limite: a banda de guarda rejeita (ILAC-G8).`,
            }
          : { tone: 'critical', label: t`Não conforme` },
      )
    case 'undetermined':
      return withNote({
        tone: 'warning',
        label: t`Indeterminado`,
        note: t`A regra usa banda de guarda e o ponto ainda não tem U.`,
      })
  }
}

export type BenchPointReadout = {
  title: string
  waiting: boolean
  value?: { label: string; text: string; unit?: string }
  uncertainty?: {
    value: string
    unit?: string
    k?: string
    degreesOfFreedom?: string
  }
  decision?: BenchDecision
  notes: string[]
  budget: Array<{ key: string; label: string; text: string; unit?: string }>
}

type UnitFor = (unit?: string | null) => string | undefined

export function benchPointReadout({
  point,
  field,
  rows,
  formulas,
  results,
  displayUnitFor,
  decisionRule = null,
}: {
  point: BenchActivePoint
  field: MethodInputField | undefined
  rows: ReadonlyArray<Record<string, unknown>>
  formulas: readonly MethodFormula[]
  results: Readonly<Record<string, FormulaResult>>
  displayUnitFor: UnitFor
  decisionRule?: DecisionRuleKind | null
}): BenchPointReadout {
  const rowFormulas = formulas.filter((formula) =>
    isRowFormulaOf(formula, point.fieldKey),
  )
  const valueOf = (formula: MethodFormula) =>
    pointValueText(results[formula.outputKey], point.rowIndex)
  const rawOf = (formula: MethodFormula) =>
    pointRawValue(results[formula.outputKey], point.rowIndex)

  const phaseRank = (formula: MethodFormula) => {
    const phase = phaseOf(formula)
    return phase === 'after' ? 0 : phase === 'before' ? 1 : 2
  }
  const rank = (formula: MethodFormula) =>
    phaseRank(formula) * 2 + Number(groupOf(formula) === 'uncertainty_budget')
  const best = (candidates: MethodFormula[]) =>
    candidates.reduce<MethodFormula | undefined>(
      (chosen, formula) =>
        chosen === undefined || rank(formula) < rank(chosen) ? formula : chosen,
      undefined,
    )
  const byRole = (role: FormulaRole, phase?: 'before' | 'after' | null) =>
    best(
      rowFormulas
        .filter((formula) => roleOf(formula) === role)
        .filter((formula) => phase === undefined || phaseOf(formula) === phase)
        .filter((formula) => valueOf(formula) !== null),
    )

  const primary =
    byRole('primary_result') ??
    byRole('measured_value') ??
    byRole('mean_indication')
  const phase = primary ? phaseOf(primary) : undefined
  const pickSamePhase = (role: FormulaRole) =>
    (phase !== undefined ? byRole(role, phase) : undefined) ?? byRole(role)

  const expanded = pickSamePhase('expanded_uncertainty')
  const coverage = pickSamePhase('coverage_factor')
  const degrees = pickSamePhase('effective_degrees_of_freedom')
  const verdictFormula = pickSamePhase('conformity_verdict')
  const marginFormula = pickSamePhase('conformity_margin')

  const expandedText = expanded ? valueOf(expanded) : null
  const expandedUnit = expanded ? displayUnitFor(expanded.unit) : undefined
  const expandedValue = expanded ? rawOf(expanded) : null
  const grid = reportGrid(expandedValue)

  const nominal = nominalOf(field, rows[point.rowIndex], displayUnitFor, grid)
  const pointNumber = point.rowIndex + 1
  const title = nominal
    ? t`Ponto ${pointNumber} · ${nominal}`
    : t`Ponto ${pointNumber}`

  let decision: BenchDecision | undefined
  const verdictText = verdictFormula ? valueOf(verdictFormula) : null
  if (verdictText !== null && verdictText.trim() !== '') {
    decision = { ...verdictFromText(verdictText), source: 'verdict' }
  } else if (marginFormula) {
    const marginText = valueOf(marginFormula)
    const margin = rawOf(marginFormula)
    if (margin !== null && marginText !== null) {
      const marginUnit = displayUnitFor(marginFormula.unit)
      const sameUnit = expanded !== undefined && expandedUnit === marginUnit
      decision = {
        ...decisionFromMargin({
          margin,
          expandedUncertainty: sameUnit ? expandedValue : null,
          rule: decisionRule,
        }),
        detail: [
          marginDetail(
            withUnit(
              withSign(textOnGrid(marginText, margin, sameUnit ? grid : null)),
              marginUnit,
            ),
          ),
          sameUnit && grid
            ? `U ${withUnit(onGrid(grid.uncertainty, grid), expandedUnit)}`
            : null,
        ]
          .filter((part): part is string => part !== null)
          .join(' · '),
        source: 'margin',
      }
    }
  }

  const budget = rowFormulas
    .filter((formula) => groupOf(formula) === 'uncertainty_budget')
    .flatMap((formula) => {
      const text = valueOf(formula)
      if (text === null) return []
      return [
        {
          key: formula.outputKey,
          label: formula.label || formula.outputKey,
          text,
          unit: displayUnitFor(formula.unit),
        },
      ]
    })

  const primaryText = primary ? valueOf(primary) : null
  const primaryUnit = primary ? displayUnitFor(primary.unit) : undefined
  const valueGrid = primaryUnit === expandedUnit ? grid : null
  const coverageText = coverage ? valueOf(coverage) : null
  const degreesText = degrees ? valueOf(degrees) : null
  const notes = primary
    ? [...(results[primary.outputKey]?.rowNotes?.[point.rowIndex] ?? [])]
    : []
  return {
    title,
    waiting: primaryText === null && expandedText === null && !decision,
    value:
      primary && primaryText !== null
        ? {
            label: primary.label || primary.outputKey,
            text: withSign(textOnGrid(primaryText, rawOf(primary), valueGrid)),
            unit: primaryUnit,
          }
        : undefined,
    uncertainty:
      expanded && expandedText !== null
        ? {
            value: grid ? onGrid(grid.uncertainty, grid) : expandedText,
            unit: expandedUnit,
            k:
              coverageText === null
                ? undefined
                : coverageFactorText(
                    coverageText,
                    coverage ? rawOf(coverage) : null,
                  ),
            ...(degreesText === null ? {} : { degreesOfFreedom: degreesText }),
          }
        : undefined,
    decision,
    notes,
    budget,
  }
}

function marginDetail(margin: string) {
  return t`margem ${margin}`
}

function nominalOf(
  field: MethodInputField | undefined,
  row: Record<string, unknown> | undefined,
  displayUnitFor: UnitFor,
  grid: ReportGrid | null,
): string | null {
  if (!field || !row) return null
  const columns = field.columns ?? []
  const pointKey = pointColumnKeyOf(field)
  const column = columns.find((candidate) => candidate.key === pointKey)
  const value = column ? row[column.key] : undefined
  if (!column || !hasValue(value)) return null
  const resolutionColumn = columns.find(
    (candidate) => candidate.quantityKind === 'resolution',
  )
  const formatted =
    formatNominalPoint(value, {
      resolution: resolutionColumn ? row[resolutionColumn.key] : null,
      grid,
    }) ?? formatCalibrationValue(value)
  const unit = displayUnitFor(column.unit)
  return `${formatted}${unit ? ` ${unit}` : ''}`
}

export function decisionRuleStatementOf(methodSnapshot: object): string | null {
  const content =
    'certificateContent' in methodSnapshot
      ? methodSnapshot.certificateContent
      : null
  if (
    content &&
    typeof content === 'object' &&
    'decisionRuleStatement' in content &&
    typeof content.decisionRuleStatement === 'string'
  ) {
    return content.decisionRuleStatement.trim() || null
  }
  return null
}

export function decisionRuleKindOf(
  methodSnapshot: object,
): DecisionRuleKind | null {
  const content =
    'certificateContent' in methodSnapshot
      ? methodSnapshot.certificateContent
      : null
  if (
    content &&
    typeof content === 'object' &&
    'decisionRuleKind' in content &&
    isDecisionRuleKind(content.decisionRuleKind)
  ) {
    return content.decisionRuleKind
  }
  return null
}
