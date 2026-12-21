import { t } from '@lingui/core/macro'

import { isRecord } from '@calibra-facil/shared/record'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

export type MonteCarloVerdictKind =
  | 'validated'
  | 'notValidated'
  | 'inconclusive'
  | 'incomplete'

export type MonteCarloRunView = {
  key: string
  scenario: string
  model: string
  row: number | null
  kind: 'run' | 'unavailable' | 'refused'
  gum: { low: string; high: string } | null
  monteCarlo: { low: string; high: string } | null
  dLow: string | null
  dHigh: string | null
  delta: string | null
  trials: string | null
  stabilized: boolean | null
  verdict: 'validated' | 'notValidated' | 'inconclusive' | null
  secondOrderVerdict: 'validated' | 'notValidated' | 'inconclusive' | null
  problem: string | null
}

export type MonteCarloValidationView = {
  verdict: MonteCarloVerdictKind
  methodFingerprint: string
  ranAt: string
  engineVersion: string
  significantDigits: number
  runs: MonteCarloRunView[]
  failures: number
}

const RUN_VERDICTS = ['validated', 'notValidated', 'inconclusive'] as const
const RECORD_VERDICTS = [...RUN_VERDICTS, 'incomplete'] as const

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function runVerdict(value: unknown): MonteCarloRunView['verdict'] {
  return RUN_VERDICTS.find((verdict) => verdict === value) ?? null
}

function interval(value: unknown): { low: string; high: string } | null {
  if (!isRecord(value)) return null
  const low = text(value.low)
  const high = text(value.high)
  return low === null || high === null ? null : { low, high }
}

function problemOf(outcome: Record<string, unknown>): string | null {
  if (outcome.kind === 'unavailable') {
    switch (outcome.reason) {
      case 'precision':
        return t`O modelo não cabe na aritmética de ponto flutuante da simulação: o resultado GUM vale, sem verificação.`
      case 'overflow':
        return t`Um valor do modelo sai do alcance da aritmética de ponto flutuante da simulação.`
      case 'undefined':
        return t`O modelo fica indefinido em quase todos os ensaios.`
      default:
        return t`A simulação não pôde ser feita.`
    }
  }
  if (outcome.kind === 'refused') {
    const params = isRecord(outcome.params) ? outcome.params : {}
    const allowed = text(params.maximumTrials)
    return outcome.code === 'ERR_WORK_EXCEEDED'
      ? allowed
        ? t`O modelo é caro demais para a simulação: o limite de trabalho do motor permite ${allowed} ensaios.`
        : t`O modelo é caro demais para a simulação dentro do limite de trabalho do motor.`
      : t`O motor recusou a simulação (${String(outcome.code)}).`
  }
  return null
}

function runOf(value: unknown, index: number): MonteCarloRunView | null {
  if (!isRecord(value) || !isRecord(value.outcome)) return null
  const outcome = value.outcome
  const kind =
    outcome.kind === 'run' ||
    outcome.kind === 'unavailable' ||
    outcome.kind === 'refused'
      ? outcome.kind
      : null
  if (kind === null) return null
  const run = isRecord(outcome.monteCarlo) ? outcome.monteCarlo : {}
  const againstGum = isRecord(run.againstGum) ? run.againstGum : {}
  const againstSecondOrder = isRecord(run.againstSecondOrder)
    ? run.againstSecondOrder
    : {}
  return {
    key: `${index}`,
    scenario: text(value.scenarioLabel) ?? text(value.scenarioKey) ?? '',
    model: text(value.modelLabel) ?? text(value.modelKey) ?? '',
    row: typeof value.row === 'number' ? value.row : null,
    kind,
    gum: interval(outcome.gumInterval),
    monteCarlo: interval(run.symmetricInterval),
    dLow: text(againstGum.dLow),
    dHigh: text(againstGum.dHigh),
    delta: text(againstGum.delta),
    trials: text(run.trials),
    stabilized: typeof run.stabilized === 'boolean' ? run.stabilized : null,
    verdict: runVerdict(againstGum.verdict),
    secondOrderVerdict: runVerdict(againstSecondOrder.verdict),
    problem: problemOf(outcome),
  }
}

export function readMonteCarloValidation(
  value: unknown,
): MonteCarloValidationView | null {
  if (!isRecord(value) || !Array.isArray(value.runs)) return null
  const verdict = RECORD_VERDICTS.find((kind) => kind === value.verdict)
  const methodFingerprint = text(value.methodFingerprint)
  const ranAt = text(value.ranAt)
  const engine = isRecord(value.engine) ? value.engine : {}
  if (!verdict || methodFingerprint === null || ranAt === null) return null
  return {
    verdict,
    methodFingerprint,
    ranAt,
    engineVersion: text(engine.engineVersion) ?? '',
    significantDigits:
      typeof value.significantDigits === 'number' ? value.significantDigits : 2,
    runs: value.runs.flatMap((run, index) => {
      const view = runOf(run, index)
      return view === null ? [] : [view]
    }),
    failures: Array.isArray(value.failures) ? value.failures.length : 0,
  }
}

const DOUBT_CODES = new Set([
  'DIAG_SECOND_ORDER_SIGNIFICANT',
  'DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION',
])

export function firstOrderInDoubt(publicationEvidence: unknown): boolean {
  if (!isRecord(publicationEvidence)) return false
  const previews = Array.isArray(publicationEvidence.previewResults)
    ? publicationEvidence.previewResults
    : []
  return previews.some(
    (preview) =>
      isRecord(preview) &&
      Array.isArray(preview.measurementModelResults) &&
      preview.measurementModelResults.some((model) => {
        if (!isRecord(model)) return false
        const rows = Array.isArray(model.result) ? model.result : [model.result]
        return rows.some(
          (row) =>
            isRecord(row) &&
            Array.isArray(row.diagnostics) &&
            row.diagnostics.some(
              (diagnostic) =>
                isRecord(diagnostic) &&
                typeof diagnostic.code === 'string' &&
                DOUBT_CODES.has(diagnostic.code),
            ),
        )
      }),
  )
}

export function monteCarloVerdictPresentation(verdict: MonteCarloVerdictKind): {
  tone: SignalTone
  label: string
  meaning: string
} {
  switch (verdict) {
    case 'validated':
      return {
        tone: 'ok',
        label: t`Validado`,
        meaning: t`Os extremos do intervalo y ± U coincidem com os do intervalo de Monte Carlo dentro da tolerância δ em todos os pontos: o cálculo de primeira ordem vale para este método, nestes cenários e em problemas parecidos.`,
      }
    case 'notValidated':
      return {
        tone: 'critical',
        label: t`Não validado`,
        meaning: t`Em algum ponto, um extremo de y ± U se afasta do de Monte Carlo por mais de δ, além do que o sorteio explica: o intervalo de primeira ordem não vale para este modelo. Revise o modelo antes de aprovar: inclua os termos de ordem superior da não linearidade, tome k da distribuição da contribuição dominante, ou reescreva a equação; depois valide de novo. O método não pode ser aprovado com este resultado.`,
      }
    case 'inconclusive':
      return {
        tone: 'warning',
        label: t`Inconclusivo`,
        meaning: t`A diferença entre os extremos está a menos de dois erros-padrão de δ: o sorteio não decide se o intervalo de primeira ordem passa ou não. O método pode ser aprovado, e este resultado fica no registro para quem revisa; se o ponto pesa, reduza a incerteza da simulação revendo o modelo e valide de novo.`,
      }
    case 'incomplete':
      return {
        tone: 'warning',
        label: t`Incompleto`,
        meaning: t`Algum ponto não pôde ser simulado: veja o motivo na tabela. Sem todos os pontos, a validação não conta para a aprovação.`,
      }
  }
}

export function declaresMeasurementModels(compiledMethod: unknown): boolean {
  return (
    isRecord(compiledMethod) &&
    Array.isArray(compiledMethod.measurementModels) &&
    compiledMethod.measurementModels.length > 0
  )
}
