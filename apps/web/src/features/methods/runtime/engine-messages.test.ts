import { describe, expect, it } from 'vitest'

import {
  DIAGNOSTIC_CODES,
  ERROR_CODES,
  isDiagnosticCode,
  isErrorCode,
  type ErrorCode,
} from '@calibra-facil/math-engine'

import {
  AUTHOR_ERROR_REACH,
  OPERATOR_ERROR_REACH,
  authorEngineErrorText,
  engineErrorText,
  isEngineErrorDetail,
  isModelDiagnostic,
  modelDiagnosticText,
  operatorEngineErrorText,
} from './engine-messages'

function sample(spec: unknown): unknown {
  if (spec === 'text' || spec === 'text?') return 'x'
  if (spec === 'decimal' || spec === 'decimal?') return '2'
  if (spec === 'list' || spec === 'list?') return ['a', 'b']
  if (spec === 'boolean' || spec === 'boolean?') return true
  if (typeof spec === 'object' && spec !== null && 'oneOf' in spec) {
    const options = Reflect.get(spec, 'oneOf')
    return Array.isArray(options) ? options[0] : undefined
  }
  return undefined
}

function sampleParams(specs: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(specs).map(([name, spec]) => [name, sample(spec)]),
  )
}

function detailOf(code: ErrorCode) {
  const value = {
    code,
    path: 'input.formula',
    params: sampleParams(ERROR_CODES[code].params),
    message: `engine sentence for ${code}`,
  }
  if (!isEngineErrorDetail(value)) throw new Error(`no sample for ${code}`)
  return value
}

const ERROR_CODE_LIST = Object.keys(ERROR_CODES).filter(isErrorCode)
const DIAGNOSTIC_CODE_LIST =
  Object.keys(DIAGNOSTIC_CODES).filter(isDiagnosticCode)

describe('engine errors in the reader’s language', () => {
  it('knows every code of the protocol, for both audiences', () => {
    expect(Object.keys(OPERATOR_ERROR_REACH).sort()).toEqual(
      [...ERROR_CODE_LIST].sort(),
    )
    expect(Object.keys(AUTHOR_ERROR_REACH).sort()).toEqual(
      [...ERROR_CODE_LIST].sort(),
    )
  })

  it.each(ERROR_CODE_LIST)(
    '%s renders its own sentence exactly where an operator can reach it',
    (code) => {
      const text = operatorEngineErrorText(detailOf(code))
      if (OPERATOR_ERROR_REACH[code] === 'reachable') {
        expect(text).toEqual(expect.any(String))
        expect(text).not.toContain('engine sentence')
        expect(engineErrorText(detailOf(code), 'operator')).toBe(text)
      } else {
        expect(text).toBeNull()
        const shown = engineErrorText(detailOf(code), 'operator')
        expect(shown).not.toContain('engine sentence')
        expect(shown).not.toContain(code)
      }
    },
  )

  it.each(ERROR_CODE_LIST)(
    '%s renders its own sentence exactly where a method author can reach it',
    (code) => {
      const text = authorEngineErrorText(detailOf(code))
      if (AUTHOR_ERROR_REACH[code] === 'reachable') {
        expect(text).toEqual(expect.any(String))
        expect(text).not.toContain('engine sentence')
      } else {
        expect(text).toBeNull()
      }
    },
  )

  it('reads a stored refusal only when its parameters are the protocol’s', () => {
    expect(
      isEngineErrorDetail({
        code: 'ERR_DOMAIN',
        path: '',
        params: { function: 'sqrt', argument: '-2' },
      }),
    ).toBe(true)
    expect(
      isEngineErrorDetail({
        code: 'ERR_DOMAIN',
        path: '',
        params: { function: 'sqrt', argument: -2 },
      }),
    ).toBe(false)
    expect(
      isEngineErrorDetail({
        code: 'ERR_DOMAIN',
        path: '',
        params: { function: 'sqrt' },
      }),
    ).toBe(false)
    expect(
      isEngineErrorDetail({
        code: 'ERR_DOMAIN',
        path: '',
        params: { function: 'sqrt', argument: '-2', extra: 'x' },
      }),
    ).toBe(false)
    expect(
      isEngineErrorDetail({ code: 'ERR_NOT_A_CODE', path: '', params: {} }),
    ).toBe(false)
  })

  it('writes an engine number in the locale, exactly', () => {
    expect(
      operatorEngineErrorText({
        code: 'ERR_DOMAIN',
        path: '',
        params: { function: 'ln', argument: parseDecimal('-0.000125') },
      }),
    ).toBe('O valor -0,000125 está fora do domínio de ln; confira as leituras.')
  })
})

function parseDecimal(text: string) {
  const value = {
    code: 'ERR_DOMAIN',
    path: '',
    params: { function: 'ln', argument: text },
  }
  if (!isEngineErrorDetail(value) || value.code !== 'ERR_DOMAIN') {
    throw new Error(text)
  }
  return value.params.argument
}

describe('model diagnostics in the reader’s language', () => {
  it.each(DIAGNOSTIC_CODE_LIST)('%s has its own sentence', (code) => {
    const diagnostic = {
      code,
      severity: DIAGNOSTIC_CODES[code].severity,
      params: sampleParams(DIAGNOSTIC_CODES[code].params),
    }
    expect(isModelDiagnostic(diagnostic)).toBe(true)
    if (!isModelDiagnostic(diagnostic)) return
    const text = modelDiagnosticText(diagnostic)
    expect(text.length).toBeGreaterThan(10)
    expect(text).not.toContain(code)
  })
})
