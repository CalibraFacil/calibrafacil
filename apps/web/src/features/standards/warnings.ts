import { t } from '@lingui/core/macro'

import { parseNumericValue } from '@calibra-facil/shared'
import {
  weightFitness,
  weightFitnessFigure,
} from '@calibra-facil/shared/oiml-r111'

import type { StandardFormData } from './forms'

export type StandardWarning = {
  field:
    | 'nextCalibrationDate'
    | 'calibrationDate'
    | 'coverageFactor'
    | 'uncertaintyUnit'
    | 'certifiedValues'
  message: string
}

function parseIsoDate(value: string): Date | null {
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null
  const parsed = new Date(`${trimmed}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function startOfToday(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export function describeStandardWarnings(
  data: Pick<
    StandardFormData,
    | 'calibrationDate'
    | 'nextCalibrationDate'
    | 'coverageFactor'
    | 'distribution'
    | 'uncertaintyUnit'
    | 'certifiedValues'
    | 'compositionProfiles'
  >,
  now: Date = new Date(),
): StandardWarning[] {
  const warnings: StandardWarning[] = []

  const calibrationDate = parseIsoDate(data.calibrationDate)
  const nextCalibrationDate = parseIsoDate(data.nextCalibrationDate)

  if (nextCalibrationDate && nextCalibrationDate < startOfToday(now)) {
    warnings.push({
      field: 'nextCalibrationDate',
      message: t`A validade do certificado já passou. Este padrão será recusado ao criar uma calibração.`,
    })
  }

  if (
    calibrationDate &&
    nextCalibrationDate &&
    nextCalibrationDate <= calibrationDate
  ) {
    warnings.push({
      field: 'calibrationDate',
      message: t`A data de validade não é posterior à data de calibração. Confira as duas no certificado.`,
    })
  }

  const coverageFactor = parseNumericValue(data.coverageFactor)
  if (
    data.distribution === 'rectangular' &&
    coverageFactor !== null &&
    Math.abs(coverageFactor - 2) < 1e-9
  ) {
    warnings.push({
      field: 'coverageFactor',
      message: t`Fator de abrangência 2 com distribuição retangular. Confira o que o certificado do padrão declara.`,
    })
  }

  const uncertaintyUnit = data.uncertaintyUnit.trim().toLowerCase()
  if (uncertaintyUnit) {
    const valueUnits = new Set(
      data.certifiedValues
        .map((value) => value.unit.trim().toLowerCase())
        .filter((unit) => unit !== ''),
    )

    if (valueUnits.size > 0 && !valueUnits.has(uncertaintyUnit)) {
      const declaredUnit = data.uncertaintyUnit.trim()
      const valueUnitList = [...valueUnits].join(', ')
      warnings.push({
        field: 'uncertaintyUnit',
        message: t`A incerteza está em ${declaredUnit} e os valores certificados em ${valueUnitList}. Confira as unidades.`,
      })
    }
  }

  const weights = [
    ...data.certifiedValues.map((value) => ({ ...value, profileClass: '' })),
    ...data.compositionProfiles,
  ]
  for (const weight of weights) {
    const fitness = weightFitness({
      nominal: weight.nominal,
      unit: weight.unit,
      uncertainty: weight.uncertainty,
      coverageFactor: weight.coverageFactor.trim() || data.coverageFactor,
      maxError: weight.maxError.trim() || null,
      weightClass: weight.profileClass,
    })
    if (fitness.kind !== 'exceeds') continue
    const nominal = weight.nominal
    const weightClass = fitness.weightClass ?? '—'
    const uncertainty = weightFitnessFigure(fitness.uncertaintyAtTwoMg)
    const limit = weightFitnessFigure(fitness.limitMg)
    warnings.push({
      field: 'certifiedValues',
      message: t`O peso ${nominal} (classe ${weightClass}) tem incerteza expandida ${uncertainty} mg para k = 2, acima de um terço do erro máximo admissível da classe (${limit} mg). Usado no valor nominal com o erro máximo como limite, esse limite não vale para ele; use o valor do certificado com a incerteza.`,
    })
  }

  return warnings
}
