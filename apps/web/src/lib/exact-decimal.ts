import { decimalSeparator } from '@calibra-facil/shared/format'

export type ExactDecimal = {
  readonly coefficient: bigint
  readonly exponent: number
}

const DECIMAL_TEXT = /^([+-]?)(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/
const LEADING_POINT = /^([+-]?)\.(\d+)(?:[eE]([+-]?\d+))?$/
const MAX_EXPONENT_DIGITS = 6

export function parseExactDecimal(text: string): ExactDecimal | null {
  const trimmed = text.trim()
  const match = DECIMAL_TEXT.exec(trimmed)
  const point = match ? null : LEADING_POINT.exec(trimmed)
  const sign = match?.[1] ?? point?.[1] ?? ''
  const whole = match ? (match[2] ?? '') : point ? '0' : null
  if (whole === null) return null
  const fraction = (match ? match[3] : point?.[2]) ?? ''
  const exponentText = (match ? match[4] : point?.[3]) ?? '0'
  if (exponentText.replace(/^[+-]/, '').length > MAX_EXPONENT_DIGITS) {
    return null
  }
  const magnitude = BigInt(`${whole}${fraction}`)
  return {
    coefficient: sign === '-' ? -magnitude : magnitude,
    exponent: Number(exponentText) - fraction.length,
  }
}

export function exactDecimalOf(value: unknown): ExactDecimal | null {
  if (typeof value === 'string') return parseExactDecimal(value)
  if (typeof value === 'number' && Number.isFinite(value)) {
    return parseExactDecimal(String(value))
  }
  return null
}

export function isDecimalValue(value: unknown): boolean {
  return exactDecimalOf(value) !== null
}

function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent)
}

function aligned(
  left: ExactDecimal,
  right: ExactDecimal,
): [bigint, bigint, number] {
  const exponent = Math.min(left.exponent, right.exponent)
  return [
    left.coefficient * pow10(left.exponent - exponent),
    right.coefficient * pow10(right.exponent - exponent),
    exponent,
  ]
}

export function addExact(
  left: ExactDecimal,
  right: ExactDecimal,
): ExactDecimal {
  const [a, b, exponent] = aligned(left, right)
  return { coefficient: a + b, exponent }
}

export function negateExact(value: ExactDecimal): ExactDecimal {
  return { coefficient: -value.coefficient, exponent: value.exponent }
}

export function multiplyExact(
  left: ExactDecimal,
  right: ExactDecimal,
): ExactDecimal {
  return {
    coefficient: left.coefficient * right.coefficient,
    exponent: left.exponent + right.exponent,
  }
}

function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left
  let b = right < 0n ? -right : right
  while (b !== 0n) {
    const rest = a % b
    a = b
    b = rest
  }
  return a
}

function powerOfTenScale(denominator: bigint): number | null {
  let rest = denominator
  let twos = 0
  let fives = 0
  while (rest % 2n === 0n) {
    rest /= 2n
    twos += 1
  }
  while (rest % 5n === 0n) {
    rest /= 5n
    fives += 1
  }
  return rest === 1n ? Math.max(twos, fives) : null
}

export function divideExact(
  dividend: ExactDecimal,
  divisor: ExactDecimal,
): ExactDecimal | null {
  if (divisor.coefficient === 0n) return null
  const common = gcd(dividend.coefficient, divisor.coefficient) || 1n
  let numerator = dividend.coefficient / common
  let denominator = divisor.coefficient / common
  if (denominator < 0n) {
    numerator = -numerator
    denominator = -denominator
  }
  const scale = powerOfTenScale(denominator)
  if (scale === null) return null
  return {
    coefficient: (numerator * pow10(scale)) / denominator,
    exponent: dividend.exponent - divisor.exponent - scale,
  }
}

function roundHalfEven(coefficient: bigint, shift: number): bigint {
  if (shift <= 0) return coefficient * pow10(-shift)
  const divisor = pow10(shift)
  const negative = coefficient < 0n
  const magnitude = negative ? -coefficient : coefficient
  const quotient = magnitude / divisor
  const twice = (magnitude % divisor) * 2n
  const rounded =
    twice > divisor || (twice === divisor && quotient % 2n === 1n)
      ? quotient + 1n
      : quotient
  return negative ? -rounded : rounded
}

export function roundToFractionDigits(
  value: ExactDecimal,
  fractionDigits: number,
): ExactDecimal {
  return {
    coefficient: roundHalfEven(value.coefficient, -fractionDigits - value.exponent),
    exponent: -fractionDigits,
  }
}

function leadingDigitExponent(value: ExactDecimal): number {
  const magnitude =
    value.coefficient < 0n ? -value.coefficient : value.coefficient
  return magnitude.toString().length - 1 + value.exponent
}

export function plainDecimalText(value: ExactDecimal): string {
  const negative = value.coefficient < 0n
  const digits = (negative ? -value.coefficient : value.coefficient).toString()
  let text: string
  if (value.exponent >= 0) {
    text = digits === '0' ? '0' : `${digits}${'0'.repeat(value.exponent)}`
  } else {
    const places = -value.exponent
    const padded = digits.padStart(places + 1, '0')
    const whole = padded.slice(0, padded.length - places)
    const fraction = padded.slice(padded.length - places).replace(/0+$/, '')
    text = fraction === '' ? whole : `${whole}.${fraction}`
  }
  return negative && /[1-9]/.test(text) ? `-${text}` : text
}

export type DecimalDisplayOptions = {
  maxFractionDigits?: number
  significantDigits?: number
  maxAdaptiveFractionDigits?: number
  decimalSeparator?: '.' | ','
  wrapArrays?: boolean
}

function separatorOf(options: DecimalDisplayOptions): '.' | ',' {
  return options.decimalSeparator ?? (decimalSeparator() === '.' ? '.' : ',')
}

function formatExactDecimal(
  value: ExactDecimal,
  options: DecimalDisplayOptions = {},
): string {
  if (value.coefficient === 0n) return '0'
  const maxFractionDigits = options.maxFractionDigits ?? 6
  const significantDigits = options.significantDigits ?? 6
  const maxAdaptiveFractionDigits = options.maxAdaptiveFractionDigits ?? 12
  const leading = leadingDigitExponent(value)
  const fractionDigits =
    leading < -maxFractionDigits
      ? Math.min(maxAdaptiveFractionDigits, -leading + significantDigits - 1)
      : maxFractionDigits
  const text = plainDecimalText(roundToFractionDigits(value, fractionDigits))
  return separatorOf(options) === ',' ? text.replace('.', ',') : text
}

export function formatDecimalValue(
  value: unknown,
  options: DecimalDisplayOptions = {},
): string {
  if (value === null || value === undefined || value === '') return '-'
  if (Array.isArray(value)) {
    const formatted = value
      .map((item) => formatDecimalValue(item, options))
      .join(separatorOf(options) === ',' ? '; ' : ', ')
    return options.wrapArrays ? `[${formatted}]` : formatted
  }
  const exact = exactDecimalOf(value)
  return exact === null ? String(value) : formatExactDecimal(exact, options)
}
