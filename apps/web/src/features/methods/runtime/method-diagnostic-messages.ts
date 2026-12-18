import { t } from '@lingui/core/macro'
import {
  isAwaitingInput,
  rootCauseOf,
  type CalculationCause,
  type EngineFailure,
  type MethodDiagnostic,
} from '@calibra-facil/method-definition'

import {
  engineErrorText,
  isEngineErrorDetail,
  type EngineAudience,
} from './engine-messages'

const EXECUTION_DIAGNOSTIC_CODES = [
  'REQUIRED_PREVIEW_INPUT_MISSING',
  'PREVIEW_INPUT_NOT_DECIMAL',
  'PREVIEW_INPUT_BELOW_MIN',
  'PREVIEW_INPUT_ABOVE_MAX',
  'PREVIEW_INPUT_NOT_INTEGER',
  'PREVIEW_INPUT_NOT_ARRAY',
  'PREVIEW_OBSERVATION_COUNT_BELOW_MIN',
  'PREVIEW_OBSERVATION_COUNT_ABOVE_MAX',
  'PREVIEW_OBSERVATION_NOT_DECIMAL',
  'PREVIEW_SELECT_INPUT_NOT_TEXT',
  'PREVIEW_SELECT_INPUT_INVALID_OPTION',
  'PREVIEW_TABLE_NOT_ARRAY',
  'PREVIEW_TABLE_ROW_COUNT_BELOW_MIN',
  'PREVIEW_TABLE_ROW_COUNT_ABOVE_MAX',
  'PREVIEW_TABLE_ROW_INVALID',
  'PREVIEW_TABLE_CELL_MISSING',
  'PREVIEW_TABLE_CELL_NOT_DECIMAL',
  'FORMULA_PREVIEW_FAILED',
  'ROW_FORMULA_PREVIEW_FAILED',
  'ROW_FORMULA_TABLE_INPUT_MISSING',
  'MEASUREMENT_MODEL_PREVIEW_FAILED',
  'ROW_MEASUREMENT_MODEL_PREVIEW_FAILED',
  'ROW_MEASUREMENT_MODEL_TABLE_INPUT_MISSING',
  'ACCEPTANCE_CRITERION_PREVIEW_FAILED',
  'BLOCKING_ACCEPTANCE_CRITERION_FAILED',
  'ENGINE_CONTRACT_MISMATCH',
] as const

type ExecutionDiagnosticCode = (typeof EXECUTION_DIAGNOSTIC_CODES)[number]

function isExecutionDiagnosticCode(
  code: string,
): code is ExecutionDiagnosticCode {
  return EXECUTION_DIAGNOSTIC_CODES.some((known) => known === code)
}

const AWAITING_CODES: ReadonlySet<string> = new Set([
  'REQUIRED_PREVIEW_INPUT_MISSING',
  'PREVIEW_TABLE_CELL_MISSING',
  'ROW_FORMULA_TABLE_INPUT_MISSING',
  'ROW_MEASUREMENT_MODEL_TABLE_INPUT_MISSING',
])

export function isAwaitingDiagnostic(
  diagnostic: Pick<MethodDiagnostic, 'code' | 'engine' | 'cause'>,
): boolean {
  return AWAITING_CODES.has(diagnostic.code) || isAwaitingInput(diagnostic)
}

function causeText(cause: CalculationCause, audience: EngineAudience): string {
  if (cause.kind === 'missing') {
    const name = `“${cause.name}”`
    return t`Aguardando o valor de ${name}.`
  }
  return engineErrorText(cause.error, audience)
}

function detailText(diagnostic: MethodDiagnostic, key: string): string {
  const value = diagnostic.details?.[key]
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : ''
}

function fieldOf(path: string | undefined): string {
  if (!path) return ''
  const [, field = ''] = path.split('.')
  return `“${field}”`
}

function codeText(
  code: ExecutionDiagnosticCode,
  diagnostic: MethodDiagnostic,
): string {
  const field = fieldOf(diagnostic.path)
  switch (code) {
    case 'REQUIRED_PREVIEW_INPUT_MISSING':
    case 'PREVIEW_TABLE_CELL_MISSING':
    case 'ROW_FORMULA_TABLE_INPUT_MISSING':
    case 'ROW_MEASUREMENT_MODEL_TABLE_INPUT_MISSING':
      return t`Aguardando o preenchimento de ${field}.`
    case 'PREVIEW_INPUT_NOT_DECIMAL':
    case 'PREVIEW_OBSERVATION_NOT_DECIMAL':
    case 'PREVIEW_TABLE_CELL_NOT_DECIMAL':
      return t`O valor de ${field} não é um número decimal que o motor aceite.`
    case 'PREVIEW_INPUT_BELOW_MIN':
      return t`O valor de ${field} está abaixo do mínimo do método.`
    case 'PREVIEW_INPUT_ABOVE_MAX':
      return t`O valor de ${field} está acima do máximo do método.`
    case 'PREVIEW_INPUT_NOT_INTEGER':
      return t`O valor de ${field} precisa ser um número inteiro.`
    case 'PREVIEW_INPUT_NOT_ARRAY':
    case 'PREVIEW_TABLE_NOT_ARRAY':
    case 'PREVIEW_TABLE_ROW_INVALID':
      return t`Os dados de ${field} estão num formato que o método não lê.`
    case 'PREVIEW_OBSERVATION_COUNT_BELOW_MIN':
      return t`${field} tem menos leituras do que o método pede.`
    case 'PREVIEW_OBSERVATION_COUNT_ABOVE_MAX':
      return t`${field} tem mais leituras do que o método aceita.`
    case 'PREVIEW_TABLE_ROW_COUNT_BELOW_MIN':
      return t`${field} tem menos linhas do que o método pede.`
    case 'PREVIEW_TABLE_ROW_COUNT_ABOVE_MAX':
      return t`${field} tem mais linhas do que o método aceita.`
    case 'PREVIEW_SELECT_INPUT_NOT_TEXT':
    case 'PREVIEW_SELECT_INPUT_INVALID_OPTION':
      return t`Escolha uma das opções do método em ${field}.`
    case 'FORMULA_PREVIEW_FAILED':
    case 'ROW_FORMULA_PREVIEW_FAILED':
    case 'MEASUREMENT_MODEL_PREVIEW_FAILED':
    case 'ROW_MEASUREMENT_MODEL_PREVIEW_FAILED':
    case 'ACCEPTANCE_CRITERION_PREVIEW_FAILED':
      return t`Não foi possível calcular ${field}.`
    case 'BLOCKING_ACCEPTANCE_CRITERION_FAILED':
      return diagnostic.message
    case 'ENGINE_CONTRACT_MISMATCH': {
      const compiled = detailText(diagnostic, 'compiledContractVersion')
      const running = detailText(diagnostic, 'runningContractVersion')
      return t`O método foi compilado para o contrato ${compiled} do motor, mas este motor fala o contrato ${running}. Recompile o método antes de executar.`
    }
    default: {
      const unhandled: never = code
      return unhandled
    }
  }
}

export function methodDiagnosticText(
  diagnostic: MethodDiagnostic,
  audience: EngineAudience,
): string {
  const cause = rootCauseOf(diagnostic)
  if (cause) return causeText(cause, audience)
  return isExecutionDiagnosticCode(diagnostic.code)
    ? codeText(diagnostic.code, diagnostic)
    : diagnostic.message
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readEngineFailure(value: unknown): EngineFailure | undefined {
  if (!isEngineErrorDetail(value)) return undefined
  return { ...value, message: value.message ?? value.code }
}

function readCause(value: unknown): CalculationCause | undefined {
  if (!isRecord(value)) return undefined
  if (value.kind === 'missing' && typeof value.name === 'string') {
    return { kind: 'missing', name: value.name }
  }
  const error = value.kind === 'engine' ? readEngineFailure(value.error) : undefined
  return error ? { kind: 'engine', error } : undefined
}

function readSeverity(value: unknown): MethodDiagnostic['severity'] {
  return value === 'info' || value === 'warning' ? value : 'error'
}

function readDetails(value: unknown): MethodDiagnostic['details'] {
  if (!isRecord(value)) return undefined
  const details: NonNullable<MethodDiagnostic['details']> = {}
  for (const [key, item] of Object.entries(value)) {
    if (
      item === null ||
      typeof item === 'string' ||
      typeof item === 'number' ||
      typeof item === 'boolean'
    ) {
      details[key] = item
    }
  }
  return details
}

export function readMethodDiagnostic(value: unknown): MethodDiagnostic | null {
  if (!isRecord(value) || typeof value.code !== 'string') return null
  const cause = readCause(value.cause)
  const engine = readEngineFailure(value.engine)
  const details = readDetails(value.details)
  return {
    code: value.code,
    severity: readSeverity(value.severity),
    message: typeof value.message === 'string' ? value.message : value.code,
    ...(typeof value.path === 'string' ? { path: value.path } : {}),
    ...(details ? { details } : {}),
    ...(engine ? { engine } : {}),
    ...(cause ? { cause } : {}),
  }
}
