import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

const EVALUATION_LABELS: Readonly<Record<string, MessageDescriptor>> = {
  standard: msg`Incerteza-padrão`,
  typeA: msg`Tipo A`,
  normal: msg`Normal (U e k)`,
  rectangular: msg`Retangular`,
  triangular: msg`Triangular`,
  uShaped: msg`Em U`,
  trapezoidal: msg`Trapezoidal`,
  curvilinearTrapezoid: msg`Trapezoidal curvilínea`,
  custom: msg`Divisor informado`,
  influences: msg`Resultado anterior, pelas suas influências`,
}

export function budgetEvaluationLabel(kind: string | null): string | null {
  if (kind === null) return null
  const label = EVALUATION_LABELS[kind]
  return label ? i18n._(label) : null
}
