import { plural, t } from '@lingui/core/macro'

import { roundToSignificantDigits } from '@calibra-facil/shared'
import { formatCalibrationValue } from '@calibra-facil/shared/calibration-format'
import {
  decidePoint,
  isDecisionRuleKind,
  type DecisionRuleKind,
} from '@calibra-facil/shared/decision-rule'
import { formatNumber } from '@calibra-facil/shared/format'
import { parseNumericValue } from '@calibra-facil/shared/units'
import { toRecordArray } from '@calibra-facil/shared/record'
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

// ---------------------------------------------------------------------------
// Points: the rows of each readings table
// ---------------------------------------------------------------------------

/** One readings table of the worksheet: a step of the rail. */
export type BenchPointGroup = {
  fieldKey: string
  label: string
  /** Rows (points) in the table. */
  total: number
  /** Rows whose every typed reading of an active phase holds a value. */
  complete: number
  /** Index of the first row still missing a reading, or null. */
  firstIncompleteRow: number | null
  mode: CalibrationPhaseMode
  /** "Não executado" and no reason yet: the submit refuses it. */
  missingReason: boolean
  required: boolean
}

function hasValue(value: unknown) {
  return value !== undefined && value !== null && value !== ''
}

/**
 * The columns a technician fills on a row in the given phase mode: numeric
 * readings and standard selections, of an active phase. Text columns are
 * notes and never make a point incomplete.
 */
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

// ---------------------------------------------------------------------------
// The step rail
// ---------------------------------------------------------------------------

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
  /** The date field the parsed date rejects, null when it is fine. */
  performedAt: string
  performedAtField: 'performedAt' | 'backdateReason' | null
  locationDone: boolean
  selectedStandardCount: number
  /** Selected standards the submit would refuse (expired, no longer valid). */
  standardProblemCount: number
  missingAssetSpecCount: number
  environment: {
    done: boolean
    warnings: readonly string[]
    /** "20,1 °C · 48 %UR" when something is recorded. */
    summary: string | null
  }
  pointGroups: readonly BenchPointGroup[]
  /** Required non-table readings: done/total, null when there are none. */
  scalarReadings: { done: number; total: number } | null
  result: {
    formulaCount: number
    awaitingCount: number
    alertCount: number
  }
  canSubmit: boolean
  /** `executionSubmitGate().blockedReason`, lower-case sentence. */
  blockedReason: string | null
  /** Status after submission (REVIEW, APPROVED...): the bench is read-only. */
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
    // Out of limits is an alert, not a blocker: the submit still runs.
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

/**
 * The bench steps from the worksheet's state: Preparação · Condições
 * ambientais · one Leituras step per readings table · Resultado · Envio.
 * `currentId` (the step in view) is shown as current unless it is done or
 * blocked, which say more. Without one, the first step not done is current.
 */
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

// ---------------------------------------------------------------------------
// Gating: the bottom bar and the submit checklist
// ---------------------------------------------------------------------------

export type BenchCheck = 'ok' | 'warning' | 'missing'

export type BenchGateSummary = {
  /** "Pontos 9/11"; for a worksheet without tables, its required readings. */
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

/** Where a checklist item takes the technician. */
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

/**
 * What still blocks "Enviar para revisão", one line per gap, each pointing at
 * the cell or step that fills it. The same items `executionSubmitGate`
 * judges (date, instrument specifications, location, phase reasons, required
 * readings), itemised.
 */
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

/**
 * Points still missing readings: not a submit blocker on their own (the
 * method decides which tables are required), listed under the blockers so
 * the technician can jump to them.
 */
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

// ---------------------------------------------------------------------------
// The live result of the active point
// ---------------------------------------------------------------------------

type FormulaRole =
  | 'primary_result'
  | 'expanded_uncertainty'
  | 'coverage_factor'
  | 'conformity_margin'
  | 'conformity_verdict'

function roleOf(formula: MethodFormula): string | undefined {
  return formula.reporting?.role
}

function phaseOf(formula: MethodFormula): 'before' | 'after' | null {
  // Templates declare `reporting.phase`; the runtime type predates it.
  const reporting = formula.reporting
  const phase =
    reporting && 'phase' in reporting
      ? reporting.phase
      : formula.metadata?.phase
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

/**
 * "[200,002; 500,014]" as its per-point parts, the engine's own digits.
 */
function splitPerPoint(displayValue: string): string[] | null {
  const trimmed = displayValue.trim()
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null
  return trimmed
    .slice(1, -1)
    .split(';')
    .map((part) => part.trim())
}

/** The formatted value a per-point result holds at `rowIndex`, or null. */
export function pointValueText(
  result: FormulaResult | undefined,
  rowIndex: number,
): string | null {
  if (!result || result.error || isAwaitingInputResult(result)) return null
  const display = result.displayValue ?? result.valueText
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

function withSign(text: string) {
  const numeric = parseNumericValue(text)
  return numeric !== null && numeric > 0 && !/^[+-]/.test(text)
    ? `+${text}`
    : text
}

// ---------------------------------------------------------------------------
// Preview formatting: the certificate's reporting rule, read-only
// ---------------------------------------------------------------------------

/**
 * The decimal grid the certificate prints a point on (NIT-DICLA-021 A.6.3,
 * ILAC-P14): U at two significant figures, the value at U's last place. The
 * same arithmetic as `roundMeasurementForReport` in
 * `@calibra-facil/certificate-data` (not a web dependency), on the shared
 * `roundToSignificantDigits`. Null without a usable U: the engine's own
 * digits are kept.
 */
type ReportGrid = { exponent: number; decimals: number; uncertainty: number }

function reportGrid(uncertainty: number | null): ReportGrid | null {
  if (uncertainty === null || !Number.isFinite(uncertainty)) return null
  if (uncertainty === 0) return null
  const rounded = roundToSignificantDigits(Math.abs(uncertainty), 2)
  const exponent = Math.floor(Math.log10(rounded)) - 1
  return { exponent, decimals: Math.max(0, -exponent), uncertainty: rounded }
}

function onGrid(value: number, grid: ReportGrid): string {
  const step = 10 ** grid.exponent
  const rounded =
    grid.exponent > 0
      ? Math.round(value / step) * step
      : Math.round(value * 10 ** grid.decimals) / 10 ** grid.decimals
  // A value that rounds to zero prints "0,00", never "-0,00".
  return formatNumber(rounded === 0 ? 0 : rounded, {
    decimals: grid.decimals,
    grouping: false,
  })
}

/** A value on the grid, or the engine's text when either is not a number. */
function textOnGrid(text: string, grid: ReportGrid | null): string {
  const value = parseNumericValue(text)
  return grid && value !== null ? onGrid(value, grid) : text
}

function withUnit(text: string, unit: string | undefined) {
  return `${text}${unit ? ` ${unit}` : ''}`
}

/** k as the record and the certificate print it: two decimals ("2,00"). */
function coverageFactorText(text: string): string {
  const value = parseNumericValue(text)
  return value === null ? text : formatNumber(value, { decimals: 2 })
}

// ---------------------------------------------------------------------------
// The conformity preview: fails toward "Indeterminado"
// ---------------------------------------------------------------------------

export type BenchDecision = {
  tone: SignalTone
  label: string
  /** The comparison behind it, numbers only ("margem +0,004 g · U 0,012 g"). */
  detail?: string
  /** Why the preview is not definite, in words. */
  note?: string
  /** From the conformity margin (the record's rule) or the method's verdict. */
  source: 'margin' | 'verdict'
}

type VerdictWord =
  | 'conforme'
  | 'nao_conforme'
  | 'indeterminado'
  | 'conforme_condicional'
  | 'nao_conforme_condicional'

/**
 * The verdict texts a method's conformity-verdict formula is known to
 * produce, normalized (accents, case, hyphens and repeated spaces folded).
 * Anything else, a qualified text like "Conforme (fora da zona de guarda)"
 * included, is not guessed at: it reads as Indeterminado.
 */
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

/**
 * The method's own verdict text for a point, mapped explicitly. A text the
 * table does not know is shown as the method wrote it, under Indeterminado.
 */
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
        note: t`Fora da tolerância por menos de U (ILAC-G8 4.2.3).`,
      }
    case 'indeterminado':
      return { tone: 'warning', label: t`Indeterminado (zona de guarda)` }
    case 'conforme_condicional':
      return {
        tone: 'warning',
        label: t`Conforme condicional`,
        note: t`Dentro da tolerância por menos de U (ILAC-G8 4.2.3).`,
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

/**
 * The verdict a conformity margin m (tolerance minus |error|, ≥ 0 inside)
 * supports under the method's decision rule: exactly `decidePoint` from
 * `@calibra-facil/shared/decision-rule`, the function approval applies, so the
 * preview never disagrees with the official result. A method that declares no
 * rule is judged by simple acceptance, as approval does, and says so in a note.
 */
export function decisionFromMargin({
  margin,
  expandedUncertainty,
  rule,
}: {
  margin: number
  expandedUncertainty: number | null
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
        note: t`Dentro da tolerância por menos de U (ILAC-G8 4.2.3).`,
      })
    case 'conditional_fail':
      return withNote({
        tone: 'critical',
        label: t`Não conforme condicional`,
        note: t`Fora da tolerância por menos de U (ILAC-G8 4.2.3).`,
      })
    case 'fail':
      return withNote(
        rule === 'guarded_acceptance' && margin >= 0
          ? {
              tone: 'critical',
              label: t`Não conforme`,
              note: t`Dentro da tolerância, mas a menos de U do limite: a banda de guarda rejeita (ILAC-G8 4.2.2).`,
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
  /** "Ponto 3 de 11 · 2,000 g": names the point. */
  title: string
  /** The point has no computed value yet. */
  waiting: boolean
  value?: { label: string; text: string; unit?: string }
  uncertainty?: { value: string; unit?: string; k?: string }
  decision?: BenchDecision
  /** Uncertainty budget components for this point (formula label · value). */
  budget: Array<{ key: string; label: string; text: string; unit?: string }>
}

type UnitFor = (unit?: string | null) => string | undefined

/** The output keys the record and the portal read the margin from. */
const MARGIN_OUTPUT_KEYS = new Set([
  'margem_conformidade',
  'margem_conformidade_apos',
  'margem_conformidade_antes',
])

/**
 * The active point's result, read from the engine output the bench already
 * computes (`use-execution-calculation`): the point's error (primary result),
 * its expanded uncertainty and coverage factor, and a conformity preview from
 * the method's conformity-verdict formula (mapped explicitly) or its
 * conformity margin under the method's decision rule. Nothing is
 * recalculated; U, k and the error are only rounded as the certificate prints
 * them. The "after adjustment" phase wins over "before", as on the record.
 */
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
  /** The table's rows as typed (the nominal comes from them). */
  rows: ReadonlyArray<Record<string, unknown>>
  formulas: readonly MethodFormula[]
  results: Readonly<Record<string, FormulaResult>>
  displayUnitFor: UnitFor
  /** The method's declared rule (`decisionRuleKindOf`), null when absent. */
  decisionRule?: DecisionRuleKind | null
}): BenchPointReadout {
  const rowFormulas = formulas.filter((formula) =>
    isRowFormulaOf(formula, point.fieldKey),
  )
  const valueOf = (formula: MethodFormula) =>
    pointValueText(results[formula.outputKey], point.rowIndex)

  const phaseRank = (formula: MethodFormula) => {
    const phase = phaseOf(formula)
    return phase === 'after' ? 0 : phase === 'before' ? 1 : 2
  }
  // After adjustment before "before", then an uncertainty reported with the
  // result before one of the budget.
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

  const primary = byRole('primary_result')
  const phase = primary ? phaseOf(primary) : undefined
  const pickSamePhase = (role: FormulaRole) =>
    (phase !== undefined ? byRole(role, phase) : undefined) ?? byRole(role)

  const expanded = pickSamePhase('expanded_uncertainty')
  const coverage = pickSamePhase('coverage_factor')
  const verdictFormula = pickSamePhase('conformity_verdict')
  const marginFormula =
    pickSamePhase('conformity_margin') ??
    best(
      rowFormulas
        .filter((formula) => MARGIN_OUTPUT_KEYS.has(formula.outputKey))
        .filter((formula) => valueOf(formula) !== null),
    )

  const nominal = nominalOf(field, rows[point.rowIndex], displayUnitFor)
  const pointNumber = point.rowIndex + 1
  const title = nominal
    ? t`Ponto ${pointNumber} · ${nominal}`
    : t`Ponto ${pointNumber}`

  const expandedText = expanded ? valueOf(expanded) : null
  const expandedUnit = expanded ? displayUnitFor(expanded.unit) : undefined
  const expandedValue =
    expandedText === null ? null : parseNumericValue(expandedText)
  const grid = reportGrid(expandedValue)

  let decision: BenchDecision | undefined
  const verdictText = verdictFormula ? valueOf(verdictFormula) : null
  if (verdictText !== null && verdictText.trim() !== '') {
    decision = { ...verdictFromText(verdictText), source: 'verdict' }
  } else if (marginFormula) {
    const marginText = valueOf(marginFormula)
    const margin = marginText === null ? null : parseNumericValue(marginText)
    if (margin !== null && marginText !== null) {
      const marginUnit = displayUnitFor(marginFormula.unit)
      // U only guards the margin when both are in the same unit.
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
              withSign(textOnGrid(marginText, sameUnit ? grid : null)),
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
  // The value shares U's grid only when it is in U's unit.
  const valueGrid = primaryUnit === expandedUnit ? grid : null
  const coverageText = coverage ? valueOf(coverage) : null
  return {
    title,
    waiting: primaryText === null && expandedText === null && !decision,
    value:
      primary && primaryText !== null
        ? {
            label: primary.label || primary.outputKey,
            text: withSign(textOnGrid(primaryText, valueGrid)),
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
                : coverageFactorText(coverageText),
          }
        : undefined,
    decision,
    budget,
  }
}

function marginDetail(margin: string) {
  return t`margem ${margin}`
}

/**
 * The point's nominal: the standard value the row holds ("2,000 bar"), when
 * the table names one (a standard-value column or the conventional
 * `valor_padrao`/`nominal` keys).
 */
function nominalOf(
  field: MethodInputField | undefined,
  row: Record<string, unknown> | undefined,
  displayUnitFor: UnitFor,
): string | null {
  if (!field || !row) return null
  const column = (field.columns ?? []).find(
    (candidate) =>
      candidate.role === 'standard_value' ||
      /(^|_)(valor_padrao|nominal)$/.test(candidate.key),
  )
  const value = column ? row[column.key] : undefined
  if (!column || !hasValue(value)) return null
  const unit = displayUnitFor(column.unit)
  return `${formatCalibrationValue(value)}${unit ? ` ${unit}` : ''}`
}

/**
 * The method's decision-rule statement ("Aceitação simples…"), the text the
 * certificate prints, when the snapshot carries one.
 */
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

/**
 * The method's declared decision rule (`certificateContent.decisionRuleKind`,
 * the one the approval applies), or null when it declares none.
 */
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
