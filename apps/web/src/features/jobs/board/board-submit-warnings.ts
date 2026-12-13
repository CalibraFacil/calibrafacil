import { plural, t } from '@lingui/core/macro'

import {
  calendarDateFromKey,
  calendarDateKey,
  labCalendarDayKey,
} from '@calibra-facil/shared/calendar-date'

import type {
  FormulaResult,
  MethodFormula,
  ValidationResult,
} from '@/features/methods/runtime/types'
import {
  type ReferenceStandard,
  type StandardSnapshotItem,
} from '@/features/jobs/execution'
import { standardWarningItems } from '@/features/jobs/standard-warnings'
import {
  isAcceptanceAlert,
  isFormulaAlert,
} from '@/features/jobs/bench/bench-alerts'
import { isAwaitingInputResult } from '@/features/jobs/execution'

/**
 * What the bench would show the technician before "Enviar para revisão", for
 * a submit started from the board: the same environment, acceptance-criteria
 * and formula alerts the bench counts (`countExecutionIssues`), plus the
 * standards of the saved worksheet the submit would refuse.
 *
 * `blocksSubmit`: the server refuses the submit while it stands (a standard
 * that is no longer valid). Every other alert is one the bench lets the
 * technician send with, so the board allows it too, but never as the
 * one-click default.
 */
export type BenchWarning = {
  id: string
  kind: 'environment' | 'validation' | 'formula' | 'standard'
  message: string
  blocksSubmit: boolean
}

/**
 * The bench's own alerts, as lines: the environment out of the method's
 * limits (`buildEnvironmentWarnings`), and the criteria and formulas the one
 * shared alert rule (`bench/bench-alerts.ts`) names, the same rule the bench
 * counts with (`countExecutionIssues`): a criterion that could not be
 * evaluated, an error-severity criterion that failed, a formula in error (one
 * still waiting for readings is an empty worksheet, not an alert).
 */
export function benchWorksheetWarnings({
  envWarnings,
  validationResults,
  formulaResults,
  formulas,
}: {
  envWarnings: readonly string[]
  validationResults: readonly ValidationResult[]
  formulaResults: Readonly<Record<string, FormulaResult>>
  formulas: readonly Pick<MethodFormula, 'outputKey' | 'label'>[]
}): BenchWarning[] {
  const warnings: BenchWarning[] = envWarnings.map((message, index) => ({
    id: `environment-${index}`,
    kind: 'environment',
    message: `${message}.`,
    blocksSubmit: false,
  }))
  validationResults.forEach((result, index) => {
    if (!isAcceptanceAlert(result)) return
    const criterion = result.message
    if (result.error) {
      warnings.push({
        id: `validation-${index}`,
        kind: 'validation',
        message: t`Critério não avaliado: ${criterion}`,
        blocksSubmit: false,
      })
    } else {
      warnings.push({
        id: `validation-${index}`,
        kind: 'validation',
        message: t`Critério não atendido: ${criterion}`,
        blocksSubmit: false,
      })
    }
  })
  const labelOf = new Map(
    formulas.map((formula) => [
      formula.outputKey,
      formula.label || formula.outputKey,
    ]),
  )
  for (const [key, result] of Object.entries(formulaResults)) {
    if (!isFormulaAlert(result)) continue
    const formula = labelOf.get(key) ?? key
    const error = result.error ?? ''
    warnings.push({
      id: `formula-${key}`,
      kind: 'formula',
      message: t`Erro no cálculo de ${formula}: ${error}`,
      blocksSubmit: false,
    })
  }
  return warnings
}

/**
 * Whether a standard is valid on the laboratory day of `at`: through the day
 * its certificate names. `isStandardValidOn` (packages/schemas) on the same
 * calendar-day primitives; not imported, because anything taken from the
 * schemas barrel lands in the app's initial chunk.
 */
function standardValidOn(nextCalibrationDate: string, at: Date): boolean {
  const validThrough = /^\d{4}-\d{2}-\d{2}$/.test(nextCalibrationDate)
    ? calendarDateFromKey(nextCalibrationDate)
    : new Date(nextCalibrationDate)
  if (!validThrough || Number.isNaN(validThrough.getTime())) return false
  if (Number.isNaN(at.getTime())) return false
  return labCalendarDayKey(at) <= calendarDateKey(validThrough)
}

/**
 * The standards of the saved worksheet the submit would refuse, by the rules
 * of the one standards judgement the server runs (`judgeExecutionStandards`,
 * cloud mode, a submit: a parity test holds them together) over what the
 * client can see, the ACTIVE standards list:
 *  - missing from that list (inactive, deleted, out of scope): named only when
 *    the list is complete (`activeListComplete`), so a long list never raises
 *    a false alarm;
 *  - expired on the saved execution date (today when there is none);
 *  - valid on that date but expired today: the submit then needs a back-date
 *    reason, which the bench never persists.
 * The certificate history the server also reads is not available here: the
 * server stays the judge, this only names what it will say.
 */
export function savedStandardWarnings({
  selectedStandardIds,
  snapshot,
  activeStandards,
  activeListComplete,
  performedAt,
  now,
}: {
  selectedStandardIds: readonly number[]
  snapshot: readonly Pick<StandardSnapshotItem, 'id' | 'name'>[] | null
  activeStandards: readonly Pick<
    ReferenceStandard,
    'id' | 'name' | 'nextCalibrationDate'
  >[]
  activeListComplete: boolean
  /** The saved execution date (the submit judges the standards on it). */
  performedAt: Date | null
  now: Date
}): BenchWarning[] {
  const warnings: BenchWarning[] = []
  const judgedAt = performedAt ?? now
  for (const id of new Set(selectedStandardIds)) {
    const active = activeStandards.find((standard) => standard.id === id)
    const name =
      active?.name ?? snapshot?.find((item) => item.id === id)?.name ?? `#${id}`
    let message: string | null = null
    if (!active) {
      if (activeListComplete) {
        message = t`Padrão ${name} não está entre os padrões ativos; a submissão será bloqueada até substituí-lo.`
      }
    } else if (!standardValidOn(active.nextCalibrationDate, judgedAt)) {
      // The bench's own sentence for a stale standard.
      message =
        standardWarningItems(
          [
            {
              code: 'standard_no_longer_valid',
              reason: 'standard_expired',
              standardIds: [id],
              standardNames: [name],
            },
          ],
          [id],
        )[0]?.message ?? null
    } else if (!standardValidOn(active.nextCalibrationDate, now)) {
      message = t`Padrão ${name} venceu depois da data da calibração; o envio exige justificar o registro retroativo na bancada.`
    }
    if (message) {
      warnings.push({
        id: `standard-${id}`,
        kind: 'standard',
        message,
        blocksSubmit: true,
      })
    }
  }
  return warnings
}

/** One gate of the submit check, as the dialog lists it. */
export type SubmitCheck = {
  id: 'required' | 'standards' | 'environment' | 'criteria' | 'formulas'
  label: string
  /**
   * `blocked`: the submit cannot go (the bench's gate or the server refuses);
   * `warning`: the bench lets it go and the reviewer sees it; `neutral`:
   * nothing to judge (no limits declared, no standard linked).
   */
  state: 'ok' | 'warning' | 'blocked' | 'neutral'
  /** The short fact at the right ("5/7", "1 fora da faixa"). */
  fact: string
}

/**
 * The submit check as a checklist of the gates the bench and the server
 * apply, each resolved from what the dialog already computed (the bench's
 * gate and its alerts): the required items, the standards on the date, the
 * environment, the acceptance criteria and the formulas. The alerts' own
 * sentences stay in "Detalhes técnicos"; here each gate is one line.
 */
export function submitChecklist({
  gate,
  warnings,
  standardsCount,
  hasEnvironmentLimits,
  criteriaCount,
  formulas: progress,
}: {
  gate: { canSubmit: boolean; done: number; total: number }
  warnings: readonly BenchWarning[]
  /** Standards selected on the saved worksheet. */
  standardsCount: number
  /** The method/unit declares environmental limits to judge against. */
  hasEnvironmentLimits: boolean
  /** Acceptance criteria the method declares for the performed phases. */
  criteriaCount: number
  /** The method's calculations and how many still have no result. */
  formulas: FormulaProgress
}): SubmitCheck[] {
  const of = (kind: BenchWarning['kind']) =>
    warnings.filter((warning) => warning.kind === kind).length
  const stale = of('standard')
  const environment = of('environment')
  const criteria = of('validation')
  const formulas = of('formula')
  return [
    {
      id: 'required',
      label: t`Itens obrigatórios`,
      state: gate.canSubmit ? 'ok' : 'blocked',
      fact: `${gate.done}/${gate.total}`,
    },
    {
      id: 'standards',
      label: t`Padrões válidos na data`,
      state: stale > 0 ? 'blocked' : standardsCount === 0 ? 'neutral' : 'ok',
      fact:
        stale > 0
          ? plural(stale, {
              0: '0 padrões não valem',
              one: '# padrão não vale',
              other: '# padrões não valem',
            })
          : standardsCount === 0
            ? t`nenhum vinculado`
            : plural(standardsCount, {
                0: '0 padrões',
                one: '# padrão',
                other: '# padrões',
              }),
    },
    {
      id: 'environment',
      label: t`Ambiente na faixa`,
      state:
        environment > 0 ? 'warning' : hasEnvironmentLimits ? 'ok' : 'neutral',
      fact:
        environment > 0
          ? plural(environment, {
              0: '0 fora da faixa',
              one: '# fora da faixa',
              other: '# fora da faixa',
            })
          : hasEnvironmentLimits
            ? t`dentro da faixa`
            : t`sem limites definidos`,
    },
    criteriaCheck(criteria, criteriaCount, progress),
    formulasCheck(formulas, progress),
  ]
}

/** The method's calculations: how many, and how many have no result yet. */
export type FormulaProgress = { total: number; awaiting: number }

/**
 * The calculations of `formulas` that have no result yet: none computed, or
 * still waiting for readings (`isAwaitingInputResult`, the bench's own rule
 * for its "Resultado" step). A formula in error has a result: the error.
 */
export function formulaProgress({
  formulas,
  formulaResults,
}: {
  formulas: readonly Pick<MethodFormula, 'outputKey'>[]
  formulaResults: Readonly<Record<string, FormulaResult>>
}): FormulaProgress {
  const awaiting = formulas.filter((formula) => {
    const result = formulaResults[formula.outputKey]
    return !result || isAwaitingInputResult(result)
  }).length
  return { total: formulas.length, awaiting }
}

/**
 * Acceptance criteria: a ✓ only when the method declares criteria and they
 * were judged on computed results. No criteria is a neutral fact, never an
 * "all clear"; criteria over results that do not exist yet are not judged.
 */
function criteriaCheck(
  alerts: number,
  criteriaCount: number,
  progress: FormulaProgress,
): SubmitCheck {
  const base: Pick<SubmitCheck, 'id' | 'label'> = {
    id: 'criteria',
    label: t`Critérios de aceitação`,
  }
  if (alerts > 0) {
    return {
      ...base,
      state: 'warning',
      fact: plural(alerts, {
        0: '0 alertas',
        one: '# alerta',
        other: '# alertas',
      }),
    }
  }
  if (criteriaCount === 0) {
    return { ...base, state: 'neutral', fact: t`sem critérios definidos` }
  }
  if (progress.total > 0 && progress.awaiting > 0) {
    return { ...base, state: 'neutral', fact: t`sem resultados ainda` }
  }
  return { ...base, state: 'ok', fact: t`sem alertas` }
}

/**
 * Calculations: "sem erros" with a ✓ only once every calculation has a
 * result; before that there is nothing to vouch for.
 */
function formulasCheck(errors: number, progress: FormulaProgress): SubmitCheck {
  const base: Pick<SubmitCheck, 'id' | 'label'> = {
    id: 'formulas',
    label: t`Cálculo sem erros`,
  }
  if (errors > 0) {
    return {
      ...base,
      state: 'warning',
      fact: plural(errors, {
        0: '0 com erro',
        one: '# com erro',
        other: '# com erro',
      }),
    }
  }
  if (progress.total === 0) {
    return { ...base, state: 'neutral', fact: t`sem cálculos neste método` }
  }
  const { awaiting, total } = progress
  if (awaiting > 0) {
    return {
      ...base,
      state: 'neutral',
      fact:
        awaiting === total
          ? t`sem resultados ainda`
          : t`${awaiting} de ${total} sem resultado`,
    }
  }
  return { ...base, state: 'ok', fact: t`sem erros` }
}
