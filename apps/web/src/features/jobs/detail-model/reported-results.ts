import {
  preferredResultSet,
  recordedResultSource,
  reportedModelsOf,
  reportedResultSets,
  reportedValues,
  type ReportedOutput,
  type ReportedPhase,
  type ReportedResultSet,
  type ResultRowRole,
} from '@calibra-facil/shared/measurement-report'

import type { ReviewMethodSnapshot } from './types'

export type RecordResults = {
  sets: readonly ReportedResultSet[]
  valuesOf: (output: ReportedOutput | null | undefined) => Array<string | null>
}

export function recordResults(
  method: Pick<ReviewMethodSnapshot, 'formulas' | 'measurementModels'>,
  displayResults: Record<string, unknown> | null | undefined,
): RecordResults {
  const sets = reportedResultSets({
    formulas: method.formulas ?? [],
    measurementModels: reportedModelsOf(method.measurementModels),
  }).filter((set) => set.ambiguous.length === 0)
  const source = recordedResultSource(displayResults)
  return {
    sets,
    valuesOf: (output) => (output ? reportedValues(output, source) : []),
  }
}

export function phaseOutput(
  record: RecordResults,
  role: ResultRowRole,
  phase: ReportedPhase,
): ReportedOutput | undefined {
  return record.sets.find(
    (set) => set.phase === phase && set.outputs[role] !== undefined,
  )?.outputs[role]
}

export const AS_LEFT_FIRST = ['after', null, 'before'] as const

export function reportedRowSet(
  record: RecordResults,
): ReportedResultSet | null {
  return preferredResultSet(
    record.sets,
    AS_LEFT_FIRST,
    (set) =>
      set.tableKey !== null &&
      set.outputs.expanded_uncertainty !== undefined &&
      record
        .valuesOf(set.outputs.expanded_uncertainty)
        .some((value) => value !== null),
  )
}
