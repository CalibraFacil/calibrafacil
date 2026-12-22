import type { MethodCurveFit } from '@calibra-facil/schemas'

import type { MethodDraftCurveFit, MethodDraftInput } from './types'

type CurveFitSource = NonNullable<MethodDraftCurveFit['x']>

export type CurveFitSourceOption = {
  source: CurveFitSource
  label: string
}

export function curveFitSourceKey(source: CurveFitSource): string {
  return source.kind === 'column'
    ? `column:${source.columnKey}`
    : `${source.kind}:${source.key}`
}

export function curveFitSourceOf(
  key: string | null,
  options: readonly CurveFitSourceOption[],
): CurveFitSource | null {
  return (
    options.find((option) => curveFitSourceKey(option.source) === key)
      ?.source ?? null
  )
}

function freeKey(fits: readonly MethodDraftCurveFit[]): string {
  const taken = new Set(fits.map((fit) => fit.key))
  let index = fits.length + 1
  while (taken.has(`curva_${index}`)) index += 1
  return `curva_${index}`
}

export function newCurveFit(
  fits: readonly MethodDraftCurveFit[],
  tables: readonly MethodDraftInput[],
): MethodDraftCurveFit {
  return {
    key: freeKey(fits),
    label: '',
    tableKey: tables[0]?.key ?? '',
    x: null,
    y: null,
    uncertainty: null,
    degree: '',
    intercept: null,
    center: '',
    evaluateAt: '',
    coverageProbability: '0.9545',
    degreesOfFreedomRule: 'truncated',
    sharedQuantities: [],
    xUnit: '',
    outputUnit: '',
    includeInCertificate: true,
  }
}

function text(value: string | number | undefined): string {
  return value === undefined ? '' : String(value)
}

export function curveFitForEditing(fit: MethodCurveFit): MethodDraftCurveFit {
  return {
    key: fit.key,
    label: fit.label,
    tableKey: fit.tableKey,
    x: fit.x,
    y: fit.y,
    uncertainty: fit.uncertainty,
    degree: String(fit.degree),
    intercept: fit.intercept,
    center: text(fit.center),
    evaluateAt: (fit.evaluateAt ?? []).map(String).join('; '),
    coverageProbability: text(fit.coverageProbability),
    degreesOfFreedomRule: fit.degreesOfFreedomRule,
    sharedQuantities: fit.sharedQuantities ?? [],
    xUnit: fit.xUnit ?? '',
    outputUnit: fit.outputUnit ?? '',
    includeInCertificate: fit.reporting?.includeInCertificate ?? false,
  }
}

export function completeCurveFit(
  fit: MethodDraftCurveFit,
): MethodCurveFit | null {
  const degree = fit.degree.trim()
  if (
    fit.x === null ||
    fit.y === null ||
    fit.uncertainty === null ||
    fit.intercept === null ||
    !/^[0-9]+$/.test(degree)
  ) {
    return null
  }
  const evaluateAt = fit.evaluateAt
    .split(';')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
  return {
    key: fit.key.trim(),
    label: fit.label.trim(),
    tableKey: fit.tableKey,
    x: fit.x,
    y: fit.y,
    uncertainty: fit.uncertainty,
    degree: Number(degree),
    intercept: fit.intercept,
    ...(fit.center.trim() ? { center: fit.center.trim() } : {}),
    ...(evaluateAt.length > 0 ? { evaluateAt } : {}),
    coverageProbability: fit.coverageProbability.trim(),
    degreesOfFreedomRule: fit.degreesOfFreedomRule,
    ...(fit.sharedQuantities.length > 0
      ? { sharedQuantities: fit.sharedQuantities }
      : {}),
    ...(fit.xUnit.trim() ? { xUnit: fit.xUnit.trim() } : {}),
    ...(fit.outputUnit.trim() ? { outputUnit: fit.outputUnit.trim() } : {}),
    reporting: { includeInCertificate: fit.includeInCertificate },
  }
}

export function completeCurveFits(
  fits: readonly MethodDraftCurveFit[],
): MethodCurveFit[] {
  return fits.flatMap((fit) => {
    const complete = completeCurveFit(fit)
    return complete ? [complete] : []
  })
}
