import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type {
  FormulaReportingRole,
  MeasurementModelReportingRole,
} from '@calibra-facil/shared'

const REPORTING_ROLE_LABELS: Readonly<
  Record<FormulaReportingRole, MessageDescriptor>
> = {
  primary_result: msg`Resultado principal (erro)`,
  measured_value: msg`Valor medido`,
  mean_indication: msg`Indicação média`,
  reference_value: msg`Valor de referência`,
  expanded_uncertainty: msg`Incerteza expandida (U)`,
  combined_standard_uncertainty: msg`Incerteza-padrão combinada (u_c)`,
  coverage_factor: msg`Fator de abrangência (k)`,
  effective_degrees_of_freedom: msg`Graus de liberdade efetivos (ν_eff)`,
  conformity_margin: msg`Margem de conformidade`,
  conformity_verdict: msg`Veredito de conformidade`,
  uncertainty_component: msg`Componente de incerteza`,
  auxiliary: msg`Auxiliar`,
}

const MODEL_REPORTING_ROLE_LABELS: Readonly<
  Record<MeasurementModelReportingRole, MessageDescriptor>
> = {
  primary_result: msg`Resultado principal (erro)`,
  measured_value: msg`Valor medido`,
  auxiliary: msg`Não relatado`,
}

function isFormulaRole(role: string): role is FormulaReportingRole {
  return Object.hasOwn(REPORTING_ROLE_LABELS, role)
}

export function reportingRoleLabel(role: string): string {
  return isFormulaRole(role) ? i18n._(REPORTING_ROLE_LABELS[role]) : role
}

export function modelReportingRoleLabel(
  role: MeasurementModelReportingRole,
): string {
  return i18n._(MODEL_REPORTING_ROLE_LABELS[role])
}
