import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/**
 * What a formula's output is for on the certificate (the `reporting.role` enum
 * of the method definition), in the words a reviewer reads. Unknown keys from a
 * newer engine fall back to the raw key rather than disappearing.
 */
const REPORTING_ROLE_LABELS: Readonly<Record<string, MessageDescriptor>> = {
  primary_result: msg`Resultado principal`,
  mean_indication: msg`Indicação média`,
  reference_value: msg`Valor de referência`,
  expanded_uncertainty: msg`Incerteza expandida`,
  coverage_factor: msg`Fator de abrangência (k)`,
  conformity_margin: msg`Margem de conformidade`,
  conformity_verdict: msg`Veredito de conformidade`,
  uncertainty_component: msg`Componente de incerteza`,
  auxiliary: msg`Auxiliar`,
}

export function reportingRoleLabel(role: string): string {
  const label = REPORTING_ROLE_LABELS[role]
  return label ? i18n._(label) : role
}
