import {
  calendarDaysBetween,
  labDaysUntil,
} from '@calibra-facil/shared/calendar-date'
import { formatCalendarDate, pluralize } from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import type { AcceptanceItem, ReviewStandardSnapshot } from './types'

/** A standard expiring within this many days is flagged on an open job. */
const STANDARD_EXPIRY_WARNING_DAYS = 30

export type StandardValidity = {
  /** "válido até 13/08/2027", "vence em 21/12 (10 dias)", "vencido em …". */
  label: string
  tone: SignalTone
  /** Whether the standard was (or still is) valid at the date that matters. */
  valid: boolean
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * Whether a standard's calibration covers the calibration (ISO/IEC 17025
 * 6.4, 6.5): at the date it was performed when it was, else today, with a
 * warning when it expires soon on a job still being executed. A standard
 * with no expiry recorded is stated as such, never assumed valid.
 */
export function standardValidity(
  standard: Pick<ReviewStandardSnapshot, 'nextCalibrationDate'>,
  options: { performedAt?: string | null; now?: Date } = {},
): StandardValidity {
  const next = toDate(standard.nextCalibrationDate)
  if (!next) {
    return { label: 'sem validade registrada', tone: 'neutral', valid: false }
  }
  const until = formatCalendarDate(next)
  const performed = toDate(options.performedAt)
  if (performed) {
    const margin = calendarDaysBetween(performed, next)
    return margin >= 0
      ? { label: `válido até ${until}`, tone: 'neutral', valid: true }
      : {
          label: `vencido na data da execução (${until})`,
          tone: 'critical',
          valid: false,
        }
  }
  const left = labDaysUntil(next, options.now)
  if (left < 0) {
    return { label: `vencido em ${until}`, tone: 'critical', valid: false }
  }
  if (left <= STANDARD_EXPIRY_WARNING_DAYS) {
    const when = left === 0 ? 'hoje' : pluralize(left, 'dia', 'dias')
    return {
      label:
        left === 0 ? `vence hoje (${until})` : `vence em ${until} (${when})`,
      tone: 'warning',
      valid: true,
    }
  }
  return { label: `válido até ${until}`, tone: 'neutral', valid: true }
}

export type RecordCheck = {
  id: string
  label: string
  detail: string
  tone: SignalTone
}

/**
 * The checks the reviewer's decision rests on, as one summarized line in the
 * decision card ("✓ 4 verificações ok · Ver"): readings recorded, results
 * computed without engine diagnostics, every standard valid at the date
 * performed, the environment within the method's limits; plus the method's
 * acceptance criteria and the accredited-scope findings when there are any.
 * Derived from data the job already carries (UI only).
 */
export function buildRecordChecks(input: {
  hasData: boolean
  hasResults: boolean
  pointsCount: number
  formulasCount: number
  engineVersion: string | null | undefined
  diagnosticsCount: number
  standards: ReadonlyArray<ReviewStandardSnapshot>
  performedAt: string | null | undefined
  environment: 'within' | 'out' | 'unknown'
  environmentText: string | null
  acceptanceItems: ReadonlyArray<AcceptanceItem>
  scopeWarnings: ReadonlyArray<AcceptanceItem>
}): RecordCheck[] {
  const checks: RecordCheck[] = []
  checks.push({
    id: 'readings',
    label: input.hasData ? 'Leituras registradas' : 'Leituras faltando',
    detail: input.hasData
      ? input.pointsCount > 0
        ? pluralize(input.pointsCount, 'ponto', 'pontos')
        : 'Tabelas do método preenchidas'
      : 'Nenhuma leitura foi registrada.',
    tone: input.hasData ? 'ok' : 'critical',
  })
  const engine = input.engineVersion
    ? ` · Motor GUM ${input.engineVersion}`
    : ''
  checks.push({
    id: 'results',
    label: !input.hasResults
      ? 'Resultados faltando'
      : input.diagnosticsCount > 0
        ? 'Resultados com diagnósticos'
        : 'Resultados calculados',
    detail: input.hasResults
      ? `${pluralize(input.formulasCount, 'fórmula', 'fórmulas')}${engine} · ${
          input.diagnosticsCount > 0
            ? pluralize(input.diagnosticsCount, 'diagnóstico', 'diagnósticos')
            : 'sem diagnósticos'
        }`
      : 'Nenhum resultado foi armazenado.',
    tone: !input.hasResults
      ? 'critical'
      : input.diagnosticsCount > 0
        ? 'warning'
        : 'ok',
  })
  const validities = input.standards.map((standard) => ({
    standard,
    validity: standardValidity(standard, { performedAt: input.performedAt }),
  }))
  const invalid = validities.filter(({ validity }) => !validity.valid)
  checks.push({
    id: 'standards',
    label:
      input.standards.length === 0
        ? 'Nenhum padrão rastreável'
        : invalid.length > 0
          ? 'Padrão fora da validade'
          : input.standards.length === 1
            ? 'Padrão rastreável'
            : 'Padrões rastreáveis',
    detail:
      input.standards.length === 0
        ? 'A calibração não tem padrão vinculado.'
        : validities
            .map(
              ({ standard, validity }) =>
                `${standard.certificateNumber} · ${validity.label}`,
            )
            .join('; '),
    tone:
      input.standards.length === 0 || invalid.length > 0 ? 'critical' : 'ok',
  })
  checks.push({
    id: 'environment',
    label:
      input.environment === 'within'
        ? 'Ambiente dentro dos limites'
        : input.environment === 'out'
          ? 'Ambiente fora dos limites'
          : 'Ambiente não registrado',
    detail: input.environmentText ?? 'Sem leituras de ambiente.',
    tone:
      input.environment === 'within'
        ? 'ok'
        : input.environment === 'out'
          ? 'warning'
          : 'neutral',
  })
  if (input.acceptanceItems.length > 0) {
    const failed = input.acceptanceItems.filter(
      (item) => item.status === 'error',
    )
    const warned = input.acceptanceItems.filter(
      (item) => item.status === 'warning' || item.status === 'unknown',
    )
    checks.push({
      id: 'criteria',
      label:
        failed.length > 0
          ? 'Critério de aceitação reprovado'
          : warned.length > 0
            ? 'Critérios de aceitação com avisos'
            : 'Critérios de aceitação atendidos',
      detail: (failed.length > 0
        ? failed
        : warned.length > 0
          ? warned
          : input.acceptanceItems
      )
        .map((item) => item.message)
        .join(' · '),
      tone:
        failed.length > 0 ? 'critical' : warned.length > 0 ? 'warning' : 'ok',
    })
  }
  if (input.scopeWarnings.length > 0) {
    checks.push({
      id: 'scope',
      label: 'Escopo acreditado (CMC)',
      detail: input.scopeWarnings.map((item) => item.message).join(' · '),
      tone: 'warning',
    })
  }
  return checks
}

/** Where the engine stores its compiled run (diagnostics included) in the results. */
const COMPILED_EXECUTION_KEY = '__compiledExecution'

/** Engine diagnostics stored with the results (`__compiledExecution`). */
export function engineDiagnosticsCount(
  results: Record<string, unknown> | null | undefined,
): number {
  const compiled = results?.[COMPILED_EXECUTION_KEY]
  if (!compiled || typeof compiled !== 'object') return 0
  const diagnostics: unknown = Reflect.get(compiled, 'diagnostics')
  return Array.isArray(diagnostics) ? diagnostics.length : 0
}
