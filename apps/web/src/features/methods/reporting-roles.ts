/**
 * What a formula's output is for on the certificate (the `reporting.role` enum
 * of the method definition), in the words a reviewer reads. Unknown keys from a
 * newer engine fall back to the raw key rather than disappearing.
 */
const REPORTING_ROLE_LABELS: Readonly<Record<string, string>> = {
  primary_result: 'Resultado principal',
  mean_indication: 'Indicação média',
  reference_value: 'Valor de referência',
  expanded_uncertainty: 'Incerteza expandida',
  coverage_factor: 'Fator de abrangência (k)',
  conformity_margin: 'Margem de conformidade',
  conformity_verdict: 'Veredito de conformidade',
  uncertainty_component: 'Componente de incerteza',
  auxiliary: 'Auxiliar',
}

export function reportingRoleLabel(role: string): string {
  return REPORTING_ROLE_LABELS[role] ?? role
}
