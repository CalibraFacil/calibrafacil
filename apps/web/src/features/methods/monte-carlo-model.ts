import { t } from '@lingui/core/macro'

import {
  ENGINE_WORKING_PRECISION,
  decimalOfRational,
  divideRationals,
  formatAtDecimalPlaces,
  formatSharePercent,
  isZeroDecimal,
  rationalOfDecimal,
  readReportValue,
  reportGrid,
} from '@calibra-facil/shared/decimal'
import { isRecord } from '@calibra-facil/shared/record'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

export type MonteCarloVerdictKind =
  | 'validated'
  | 'conservative'
  | 'optimistic'
  | 'inconclusive'
  | 'notComparable'
  | 'incomplete'

type MonteCarloRunOutcomeKind = Exclude<MonteCarloVerdictKind, 'incomplete'>

export type MonteCarloEndpointView = {
  direction: 'wider' | 'shorter' | 'equal' | 'unresolved'
  difference: string
  state: 'within' | 'undecided' | 'beyond' | null
}

export type MonteCarloRunView = {
  key: string
  scenario: string
  model: string
  unit: string | null
  row: number | null
  kind: 'run' | 'unavailable' | 'refused'
  expandedUncertainty: string | null
  gum: { low: string; high: string } | null
  monteCarlo: { low: string; high: string } | null
  low: MonteCarloEndpointView | null
  high: MonteCarloEndpointView | null
  delta: string | null
  trials: string | null
  stabilized: boolean | null
  outcome: MonteCarloRunOutcomeKind | null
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

const RUN_OUTCOMES = [
  'validated',
  'conservative',
  'optimistic',
  'inconclusive',
  'notComparable',
] as const
const RECORD_VERDICTS = [...RUN_OUTCOMES, 'incomplete'] as const
const DIRECTIONS = ['wider', 'shorter', 'equal', 'unresolved'] as const
const STATES = ['within', 'undecided', 'beyond'] as const

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function interval(value: unknown): { low: string; high: string } | null {
  if (!isRecord(value)) return null
  const low = text(value.low)
  const high = text(value.high)
  return low === null || high === null ? null : { low, high }
}

function endpoint(value: unknown): MonteCarloEndpointView | null {
  if (!isRecord(value)) return null
  const direction = DIRECTIONS.find((item) => item === value.direction)
  const difference = text(value.difference)
  if (direction === undefined || difference === null) return null
  return {
    direction,
    difference,
    state: STATES.find((item) => item === value.state) ?? null,
  }
}

function quotedList(list: readonly string[]): string {
  return list.map((name) => `“${name}”`).join(', ')
}

function notComparableText(assessment: Record<string, unknown>): string {
  const quantities = Array.isArray(assessment.quantities)
    ? assessment.quantities.filter((item) => typeof item === 'string')
    : []
  switch (assessment.reason) {
    case 'noStandardDeviation': {
      if (quantities.length === 0) {
        return t`Uma grandeza vem de menos de quatro leituras: na propagação de distribuições a saída não tem desvio-padrão, e sem ele a tolerância δ não existe. Com quatro leituras ou mais, ou tomando a repetibilidade combinada do histórico do método (seção Repetibilidade do editor do método, com mais de dois graus de liberdade), a comparação fica possível.`
      }
      const list = quotedList(quantities)
      return t`${list} vem de menos de quatro leituras: na propagação de distribuições a saída não tem desvio-padrão, e sem ele a tolerância δ não existe. Com quatro leituras ou mais, ou tomando a repetibilidade combinada do histórico do método (seção Repetibilidade do editor do método, com mais de dois graus de liberdade), a comparação fica possível.`
    }
    case 'zeroSpread':
      return t`A simulação não tem dispersão: não há tolerância contra a qual comparar.`
    case 'directionUnresolved':
      return t`Os extremos diferem além de δ, mas os algarismos gravados do intervalo de Monte Carlo não mostram para que lado: o sentido não pode ser lido deste registro.`
    default:
      return t`O motor não fez a comparação deste ponto.`
  }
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
  const assessment = isRecord(outcome.assessment) ? outcome.assessment : null
  return assessment?.outcome === 'notComparable'
    ? notComparableText(assessment)
    : null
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
  const assessment = isRecord(outcome.assessment) ? outcome.assessment : {}
  return {
    key: `${index}`,
    scenario: text(value.scenarioLabel) ?? text(value.scenarioKey) ?? '',
    model: text(value.modelLabel) ?? text(value.modelKey) ?? '',
    unit: text(value.unit),
    row: typeof value.row === 'number' ? value.row : null,
    kind,
    expandedUncertainty: text(outcome.expandedUncertainty),
    gum: interval(outcome.gumInterval),
    monteCarlo: interval(run.symmetricInterval),
    low: endpoint(assessment.low),
    high: endpoint(assessment.high),
    delta: text(againstGum.delta),
    trials: text(run.trials),
    stabilized: typeof run.stabilized === 'boolean' ? run.stabilized : null,
    outcome: RUN_OUTCOMES.find((item) => item === assessment.outcome) ?? null,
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

const FINER_THAN_REPORTED_U = 2

export function runFigure(run: MonteCarloRunView, value: string): string {
  const grid = reportGrid(run.expandedUncertainty)
  const decimals = grid
    ? grid.decimals + FINER_THAN_REPORTED_U
    : FINER_THAN_REPORTED_U
  return formatAtDecimalPlaces(value, decimals) ?? value
}

export function shareOfExpandedUncertainty(
  run: MonteCarloRunView,
  value: string,
): string | null {
  const part = readReportValue(value)
  const whole = readReportValue(run.expandedUncertainty)
  if (part === null || whole === null || isZeroDecimal(whole)) return null
  return formatSharePercent(
    decimalOfRational(
      divideRationals(rationalOfDecimal(part), rationalOfDecimal(whole)),
      ENGINE_WORKING_PRECISION,
    ),
  )
}

const DOUBT_CODES = new Set([
  'DIAG_SECOND_ORDER_SIGNIFICANT',
  'DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION',
])

const CORRELATED_INPUTS_CODE = 'DIAG_SECOND_ORDER_CORRELATED_INPUTS'

type PreviewRow = { key: string; row: Record<string, unknown> }

function previewRows(publicationEvidence: unknown): PreviewRow[] {
  if (!isRecord(publicationEvidence)) return []
  const previews = Array.isArray(publicationEvidence.previewResults)
    ? publicationEvidence.previewResults
    : []
  return previews.flatMap((preview) => {
    if (!isRecord(preview) || !Array.isArray(preview.measurementModelResults)) {
      return []
    }
    return preview.measurementModelResults.flatMap((model) => {
      if (!isRecord(model)) return []
      const key = text(model.key) ?? ''
      const rows = Array.isArray(model.result) ? model.result : [model.result]
      return rows.flatMap((row) => (isRecord(row) ? [{ key, row }] : []))
    })
  })
}

function codesOf(row: Record<string, unknown>): string[] {
  return Array.isArray(row.diagnostics)
    ? row.diagnostics.flatMap((diagnostic) =>
        isRecord(diagnostic) && typeof diagnostic.code === 'string'
          ? [diagnostic.code]
          : [],
      )
    : []
}

function secondOrderSpread(row: Record<string, unknown>): boolean {
  const secondOrder = isRecord(row.secondOrder) ? row.secondOrder : {}
  const variance = readReportValue(secondOrder.variance)
  return variance !== null && !variance.negative && !isZeroDecimal(variance)
}

export function firstOrderInDoubt(publicationEvidence: unknown): boolean {
  return previewRows(publicationEvidence).some(({ row }) => {
    const codes = codesOf(row)
    return (
      codes.some((code) => DOUBT_CODES.has(code)) ||
      (codes.includes('DIAG_ZERO_COMBINED_UNCERTAINTY') &&
        secondOrderSpread(row))
    )
  })
}

export type NormalTakenCorrelation = {
  key: string
  quantities: string[]
}

function normalTakenQuantities(row: Record<string, unknown>): string[] {
  const diagnostics = Array.isArray(row.diagnostics) ? row.diagnostics : []
  return diagnostics.flatMap((diagnostic) => {
    if (!isRecord(diagnostic) || diagnostic.code !== CORRELATED_INPUTS_CODE) {
      return []
    }
    const params = isRecord(diagnostic.params) ? diagnostic.params : {}
    return Array.isArray(params.quantities)
      ? params.quantities.filter((item) => typeof item === 'string')
      : []
  })
}

export function normalTakenCorrelations(
  publicationEvidence: unknown,
): NormalTakenCorrelation[] {
  const byModel = new Map<string, Set<string>>()
  for (const { key, row } of previewRows(publicationEvidence)) {
    const quantities = normalTakenQuantities(row)
    if (quantities.length === 0) continue
    const known = byModel.get(key) ?? new Set<string>()
    for (const quantity of quantities) known.add(quantity)
    byModel.set(key, known)
  }
  return [...byModel].map(([key, quantities]) => ({
    key,
    quantities: [...quantities],
  }))
}

export function monteCarloVerdictPresentation(
  verdict: MonteCarloVerdictKind,
  required: boolean,
): {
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
    case 'conservative':
      return {
        tone: 'info',
        label: t`Conservador`,
        meaning: t`Em algum ponto os extremos diferem além de δ, e o intervalo y ± U é o mais largo: contém o de Monte Carlo. O certificado vai declarar um U maior que o que a propagação de distribuições dá, na medida que a tabela mostra em cada extremo, como fração de U. Na JCGM 101 isto não é uma validação, mas não declara uma incerteza menor que a da medição: a aprovação não é recusada. Quem revisa decide se a folga é aceitável.`,
      }
    case 'optimistic':
      return required
        ? {
            tone: 'critical',
            label: t`Otimista`,
            meaning: t`Em algum ponto, um extremo de y ± U fica aquém do de Monte Carlo por mais de δ, além do que o sorteio explica: o certificado declararia uma incerteza menor que a da medição. O método não pode ser aprovado com este resultado. Revise o modelo: com uma contribuição não normal dominante, tome k da distribuição t, que alarga o intervalo; com uma repetibilidade de poucas leituras, aumente as leituras ou tome a repetibilidade combinada do histórico do método; com não linearidade, reescreva a equação para que a primeira ordem baste. Depois valide de novo.`,
          }
        : {
            tone: 'warning',
            label: t`Otimista`,
            meaning: t`Em algum ponto, um extremo de y ± U fica aquém do de Monte Carlo por mais de δ, além do que o sorteio explica: o certificado declararia uma incerteza um pouco menor que a que a propagação de distribuições dá, na medida que a tabela mostra. Os diagnósticos deste método não põem a primeira ordem em dúvida, então a aprovação não depende desta validação e não é recusada; o resultado fica no registro para quem revisa. Se a diferença pesa, aumente as leituras de uma repetibilidade de poucas leituras ou revise o modelo, e valide de novo.`,
          }
    case 'inconclusive':
      return {
        tone: 'warning',
        label: t`Inconclusivo`,
        meaning: t`A diferença entre os extremos está a menos de dois erros-padrão de δ: o sorteio não decide se o intervalo de primeira ordem passa ou não. O método pode ser aprovado, e este resultado fica no registro para quem revisa; se o ponto pesa, reduza a incerteza da simulação revendo o modelo e valide de novo.`,
      }
    case 'notComparable':
      return {
        tone: 'neutral',
        label: t`Sem comparação`,
        meaning: t`Em algum ponto a comparação com uma tolerância não pôde ser feita: a tabela diz por quê e o que a tornaria possível, e mostra a diferença medida em cada extremo, sem julgá-la. A aprovação não é recusada por isso.`,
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

export function measurementModelLabels(
  compiledMethod: unknown,
  keys: readonly string[],
): string[] {
  const models =
    isRecord(compiledMethod) && Array.isArray(compiledMethod.measurementModels)
      ? compiledMethod.measurementModels
      : []
  return keys.map((key) => {
    const model = models.find((item) => isRecord(item) && item.key === key)
    return isRecord(model) ? (text(model.label) ?? key) : key
  })
}
