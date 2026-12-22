import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import type {
  FormulaReportingRole,
  MeasurementModelReportingRole,
  MethodTableColumnRole,
  MethodTableRole,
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
  tolerance_lower_limit: msg`Limite inferior de tolerância`,
  tolerance_upper_limit: msg`Limite superior de tolerância`,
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

function unknownRole(): string {
  return t`um papel que esta versão não reconhece`
}

export function reportingRoleLabel(role: FormulaReportingRole): string {
  return i18n._(REPORTING_ROLE_LABELS[role])
}

export function reportingRoleNamed(text: string): string {
  return isFormulaRole(text) ? reportingRoleLabel(text) : unknownRole()
}

export function modelReportingRoleLabel(
  role: MeasurementModelReportingRole,
): string {
  return i18n._(MODEL_REPORTING_ROLE_LABELS[role])
}

const TABLE_ROLE_LABELS: Readonly<Record<MethodTableRole, MessageDescriptor>> =
  {
    calibration_points: msg`Pontos de calibração`,
    repeatability: msg`Ensaio de repetibilidade`,
    eccentricity: msg`Ensaio de excentricidade`,
  }

const COLUMN_ROLE_LABELS: Readonly<
  Record<MethodTableColumnRole, MessageDescriptor>
> = {
  standard_value: msg`Valor do padrão`,
  mass_standard_composition: msg`Composição dos pesos padrão`,
  reading: msg`Leitura`,
  position: msg`Posição da carga`,
  condition: msg`Condição do ensaio`,
}

function isTableRole(role: string): role is MethodTableRole {
  return Object.hasOwn(TABLE_ROLE_LABELS, role)
}

function isColumnRole(role: string): role is MethodTableColumnRole {
  return Object.hasOwn(COLUMN_ROLE_LABELS, role)
}

export function tableRoleLabel(role: MethodTableRole): string {
  return i18n._(TABLE_ROLE_LABELS[role])
}

export function tableRoleNamed(text: string): string {
  return isTableRole(text) ? tableRoleLabel(text) : unknownRole()
}

export function columnRoleLabel(role: MethodTableColumnRole): string {
  return i18n._(COLUMN_ROLE_LABELS[role])
}

export function columnRoleNamed(text: string): string {
  return isColumnRole(text) ? columnRoleLabel(text) : unknownRole()
}
