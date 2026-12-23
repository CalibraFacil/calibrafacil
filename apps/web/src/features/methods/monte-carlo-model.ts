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
  | 'optimisticTypeA'
  | 'inconclusive'
  | 'notComparable'
  | 'incomplete'

type MonteCarloRunOutcomeKind = Exclude<MonteCarloVerdictKind, 'incomplete'>

export type MonteCarloEndpointView = {
  direction: 'wider' | 'shorter' | 'equal'
  difference: string
  state: 'within' | 'undecided' | 'beyond'
}

export type MonteCarloDeltaBasis = 'gum' | 'secondOrder' | 'monteCarlo'

export type TypeAQuantityView = {
  symbol: string
  readings: string
  degreesOfFreedom: string
  series: 'observations' | 'stated'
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
  deltaBasis: MonteCarloDeltaBasis | null
  typeA: TypeAQuantityView[] | null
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
  'optimisticTypeA',
  'inconclusive',
  'notComparable',
] as const
const RECORD_VERDICTS = [...RUN_OUTCOMES, 'incomplete'] as const
const DIRECTIONS = ['wider', 'shorter', 'equal'] as const
const STATES = ['within', 'undecided', 'beyond'] as const
const DELTA_BASES = ['gum', 'secondOrder', 'monteCarlo'] as const
const SERIES = ['observations', 'stated'] as const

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
  const state = STATES.find((item) => item === value.state)
  const difference = text(value.difference)
  if (direction === undefined || state === undefined || difference === null) {
    return null
  }
  return { direction, difference, state }
}

function typeAOf(value: unknown): TypeAQuantityView[] | null {
  if (!isRecord(value) || value.explains !== true) return null
  const quantities = Array.isArray(value.quantities) ? value.quantities : []
  return quantities.flatMap((quantity) => {
    if (!isRecord(quantity)) return []
    const symbol = text(quantity.symbol)
    const readings = text(quantity.readings)
    const degreesOfFreedom = text(quantity.degreesOfFreedom)
    const series = SERIES.find((item) => item === quantity.series)
    return symbol === null ||
      readings === null ||
      degreesOfFreedom === null ||
      series === undefined
      ? []
      : [{ symbol, readings, degreesOfFreedom, series }]
  })
}

function typeAQuantityText(quantity: TypeAQuantityView): string {
  const symbol = `“${quantity.symbol}”`
  const nu = quantity.degreesOfFreedom
  const readings = quantity.readings
  if (quantity.series === 'observations') {
    return t`${symbol} (${readings} leituras, ν = ${nu})`
  }
  return readings === '1'
    ? t`${symbol} (desvio-padrão de uma leitura, ν = ${nu})`
    : t`${symbol} (desvio-padrão com ν = ${nu}, na média de ${readings} leituras)`
}

export function typeAExplanation(
  quantities: readonly TypeAQuantityView[],
): string {
  const list = quantities.map(typeAQuantityText).join(', ')
  return t`Aquém só pela avaliação Tipo A de ${list}: com a mesma incerteza-padrão tomada como normal, o intervalo y ± U passa.`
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
    ? t`Nem o resultado GUM nem a simulação têm dispersão: não há tolerância contra a qual comparar.`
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
  const typeA = typeAOf(outcome.typeA)
  const assessed = RUN_OUTCOMES.find((item) => item === assessment.outcome)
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
    deltaBasis:
      DELTA_BASES.find((item) => item === assessment.deltaBasis) ?? null,
    typeA,
    trials: text(run.trials),
    stabilized: typeof run.stabilized === 'boolean' ? run.stabilized : null,
    outcome:
      assessed === 'optimistic' && typeA !== null
        ? 'optimisticTypeA'
        : (assessed ?? null),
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
            meaning: t`Em algum ponto, um extremo de y ± U fica aquém do de Monte Carlo por mais de δ, além do que o sorteio explica, e não só pela distribuição de uma avaliação Tipo A: o certificado declararia uma incerteza menor que a da medição. O método não pode ser aprovado com este resultado. Revise o modelo: com uma contribuição não normal dominante, tome k da distribuição t, que alarga o intervalo; com não linearidade, reescreva a equação para que a primeira ordem baste. Depois valide de novo.`,
          }
        : {
            tone: 'warning',
            label: t`Otimista`,
            meaning: t`Em algum ponto, um extremo de y ± U fica aquém do de Monte Carlo por mais de δ, além do que o sorteio explica: o certificado declararia uma incerteza um pouco menor que a que a propagação de distribuições dá, na medida que a tabela mostra. Os diagnósticos deste método não põem a primeira ordem em dúvida, então a aprovação não é recusada, mas o resultado não é ignorado: quem aprova confirma que o leu, e a confirmação fica no registro de validação. Se a diferença pesa, revise o modelo e valide de novo.`,
          }
    case 'optimisticTypeA':
      return {
        tone: 'warning',
        label: t`Otimista pelas poucas leituras`,
        meaning: required
          ? t`Em algum ponto, um extremo de y ± U fica aquém do de Monte Carlo além de δ, e só por uma avaliação Tipo A de poucos graus de liberdade: com a mesma incerteza-padrão tomada como normal, o intervalo passa. A propagação de distribuições dá à média de poucas leituras uma distribuição t de n − 1 graus de liberdade, de caudas muito mais largas que as da normal de desvio-padrão s/√n; o GUM e os guias de acreditação tomam u = s/√n e levam as poucas leituras pelos graus de liberdade efetivos e pelo fator de abrangência. Os dois documentos diferem aqui por concepção, e o certificado segue o GUM. A aprovação pede que quem aprova confirme que leu esta diferença, e a confirmação fica no registro. Para reduzi-la, faça mais leituras, ou declare uma repetibilidade combinada do histórico do método com mais graus de liberdade, e valide de novo.`
          : t`Em algum ponto, um extremo de y ± U fica aquém do de Monte Carlo além de δ, e só por uma avaliação Tipo A de poucos graus de liberdade: com a mesma incerteza-padrão tomada como normal, o intervalo passa. A propagação de distribuições dá à média de poucas leituras uma distribuição t de n − 1 graus de liberdade, de caudas muito mais largas que as da normal de desvio-padrão s/√n; o GUM e os guias de acreditação tomam u = s/√n e levam as poucas leituras pelos graus de liberdade efetivos e pelo fator de abrangência. Os dois documentos diferem aqui por concepção, e o certificado segue o GUM. Os diagnósticos deste método não põem a primeira ordem em dúvida, mas o resultado não é ignorado: a aprovação pede que quem aprova confirme que leu esta diferença, e a confirmação fica no registro. Para reduzir a diferença, faça mais leituras, ou declare uma repetibilidade combinada do histórico do método com mais graus de liberdade.`,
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
        meaning: t`Em algum ponto nem o resultado GUM nem a simulação têm dispersão, e não há tolerância contra a qual comparar. A aprovação não é recusada por isso.`,
      }
    case 'incomplete':
      return {
        tone: 'warning',
        label: t`Incompleto`,
        meaning: t`Algum ponto não pôde ser simulado: veja o motivo na tabela. Sem todos os pontos, a validação não conta para a aprovação.`,
      }
  }
}

export function monteCarloFindingToConfirm(
  validation: MonteCarloValidationView | null,
  methodFingerprint: string | null | undefined,
  required: boolean,
): 'optimistic' | 'optimisticTypeA' | null {
  if (
    validation === null ||
    validation.methodFingerprint !== methodFingerprint
  ) {
    return null
  }
  if (validation.verdict === 'optimisticTypeA') return 'optimisticTypeA'
  return validation.verdict === 'optimistic' && !required ? 'optimistic' : null
}

export function deltaBasisText(basis: MonteCarloDeltaBasis): string {
  switch (basis) {
    case 'gum':
      return t`pela u_c do resultado GUM`
    case 'secondOrder':
      return t`pela u da avaliação de segunda ordem`
    case 'monteCarlo':
      return t`pela u(y) da simulação, porque u_c é nula`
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

export type MonteCarloJobView = {
  status: string
  slots: number | null
  slotsDone: number
  maximumSeconds: number | null
  failure: string | null
}

function durationText(seconds: number): string {
  if (seconds <= 60) return t`um minuto`
  const minutes = Math.ceil(seconds / 60)
  return t`${minutes} minutos`
}

export function monteCarloPriceText(
  run: Pick<MonteCarloJobView, 'slots' | 'maximumSeconds'>,
): string | null {
  if (run.slots === null || run.maximumSeconds === null) return null
  const results = run.slots
  const duration = durationText(run.maximumSeconds)
  return t`Resultados a simular: ${results}. Depois de começar, a validação leva no máximo cerca de ${duration}, e os certificados não esperam por ela.`
}

export function monteCarloRefusalText(error: unknown): string | null {
  const payload =
    isRecord(error) && isRecord(error.payload) ? error.payload : null
  if (payload === null) return null
  if (payload.code === 'method_monte_carlo_not_compiled') {
    return t`O método não compila com os cenários da validação: corrija o que a compilação aponta e peça de novo.`
  }
  if (payload.code !== 'method_monte_carlo_too_much_work') return null
  const details = isRecord(payload.details) ? payload.details : {}
  const count = typeof details.count === 'number' ? details.count : 0
  switch (details.kind) {
    case 'too_many_scenarios':
      return t`Há ${count} cenários, mais do que uma validação por Monte Carlo compara. Reduza os cenários e peça de novo.`
    case 'too_many_rows':
      return t`Uma tabela dos cenários tem ${count} linhas, mais do que uma validação por Monte Carlo aceita. Reduza as linhas e peça de novo.`
    case 'too_many_slots':
      return t`Os cenários dão ${count} resultados para simular, mais do que uma validação aceita. Reduza os cenários ou as linhas das tabelas e valide de novo.`
    case 'too_costly': {
      const model = text(details.model) ?? ''
      return t`O modelo “${model}” custa tanto por ensaio que a simulação não terminaria no tempo de uma validação. Simplifique a equação ou reduza os cenários.`
    }
    default:
      return null
  }
}

export function monteCarloJobActive(
  run: MonteCarloJobView | null | undefined,
): boolean {
  return run?.status === 'QUEUED' || run?.status === 'RUNNING'
}

function monteCarloFailureText(run: MonteCarloJobView): string {
  switch (run.failure) {
    case 'method_changed':
      return t`O método mudou durante a validação, e o resultado não foi registrado. Valide de novo.`
    case 'compile_failed':
      return t`O método não compilou no servidor com os cenários da validação, e nada foi simulado.`
    case 'no_scenarios':
      return t`A validação não tinha cenários para simular.`
    case 'too_many_slots':
      return run.slots === null
        ? t`Os cenários dão mais resultados para simular do que uma validação aceita. Reduza os cenários ou as linhas das tabelas e valide de novo.`
        : t`Os cenários dão ${run.slots} resultados para simular, mais do que uma validação aceita. Reduza os cenários ou as linhas das tabelas e valide de novo.`
    case 'too_costly':
      return t`Um modelo do método custa tanto por ensaio que a simulação não terminaria no tempo de uma validação, e nada foi simulado. Simplifique a equação ou reduza os cenários.`
    default:
      return t`A validação falhou no servidor, e nada foi registrado. Valide de novo.`
  }
}

export function monteCarloJobStatusText(
  run: MonteCarloJobView | null | undefined,
): { tone: SignalTone; text: string } | null {
  if (!run) return null
  switch (run.status) {
    case 'QUEUED':
      return {
        tone: 'info',
        text: [
          t`Na fila do servidor: a simulação começa quando as validações pedidas antes terminarem.`,
          monteCarloPriceText(run),
        ]
          .filter((part) => part !== null)
          .join(' '),
      }
    case 'RUNNING':
      return {
        tone: 'info',
        text:
          run.slots === null
            ? t`Simulando no servidor…`
            : t`Simulando no servidor: ${run.slotsDone} de ${run.slots} resultados.`,
      }
    case 'FAILED':
      return { tone: 'critical', text: monteCarloFailureText(run) }
    case 'TIMED_OUT':
      return {
        tone: 'warning',
        text: t`A validação não terminou no tempo que o servidor dá a cada uma, e nada foi registrado. Reduza os cenários e valide de novo.`,
      }
    case 'CANCELLED':
      return {
        tone: 'neutral',
        text: t`A última validação foi cancelada antes de terminar, e nada foi registrado.`,
      }
    default:
      return null
  }
}
