import { t } from '@lingui/core/macro'

import { formatCnpj } from '@calibra-facil/shared/cnpj'
import type {
  IntegrationCompanyCheck,
  IntegrationUnitCoverage,
} from '@calibra-facil/contracts'
import type { IntegrationSummary } from '@/features/settings/types'

export const ALL_UNITS_VALUE = 'all'

export type UnitOption = { unitId: number; unitName: string }

export function unitScopeValue(unitId: number | null): string {
  return unitId === null ? ALL_UNITS_VALUE : String(unitId)
}

export function parseUnitScopeValue(
  value: unknown,
  units: readonly UnitOption[],
): number | null | undefined {
  if (value === ALL_UNITS_VALUE) return null
  if (typeof value !== 'string') return undefined
  const unitId = Number(value)
  return units.some((unit) => unit.unitId === unitId) ? unitId : undefined
}

export function unitScopeLabel(unitName: string | null): string {
  return unitName ?? t`Todas as unidades`
}

export function unitOptionsOf(
  coverage: readonly IntegrationUnitCoverage[],
): UnitOption[] {
  return coverage.map((unit) => ({
    unitId: unit.unitId,
    unitName: unit.unitName,
  }))
}

export function findScopeConflict(
  integrations: readonly Pick<
    IntegrationSummary,
    'id' | 'name' | 'status' | 'unitId' | 'unitName'
  >[],
  unitId: number | null,
  exceptIntegrationId: string | null,
) {
  return (
    integrations.find(
      (integration) =>
        integration.id !== exceptIntegrationId &&
        integration.status === 'ACTIVE' &&
        (unitId === null ||
          integration.unitId === null ||
          integration.unitId === unitId),
    ) ?? null
  )
}

export function scopeConflictMessage(
  conflict: Pick<IntegrationSummary, 'name' | 'unitName'>,
): string {
  const { name, unitName } = conflict
  return unitName
    ? t`${name} já envia as cobranças da unidade ${unitName}. Cada unidade manda as cobranças para um único ERP: desative ${name} ou escolha outra unidade.`
    : t`${name} já envia as cobranças de todas as unidades. Cada unidade manda as cobranças para um único ERP: desative ${name} ou limite-a a uma unidade.`
}

export function companyCheckWarning(
  check: IntegrationCompanyCheck,
): string | null {
  if (check.status !== 'mismatch') return null
  const units = check.units
    .filter((unit) => unit.matches === false)
    .map((unit) =>
      unit.cnpj ? `${unit.unitName} (${formatCnpj(unit.cnpj)})` : unit.unitName,
    )
    .join(', ')
  const account = check.accountCnpj ? formatCnpj(check.accountCnpj) : ''
  return t`A conta conectada é do CNPJ ${account}, diferente do CNPJ de ${units}. As cobranças dessas unidades seriam lançadas na empresa errada: conecte a conta da empresa certa ou limite esta integração à unidade desse CNPJ.`
}

export function companyCheckUnavailableNote(
  check: IntegrationCompanyCheck,
): string | null {
  if (check.status !== 'unavailable') return null
  const cnpjs = new Set(
    check.units.map((unit) => unit.cnpj).filter((cnpj) => cnpj !== null),
  )
  if (cnpjs.size < 2) return null
  return t`As unidades desta integração têm CNPJs diferentes e este ERP não informa o CNPJ da conta conectada. Confira que todas as cobranças devem ir para a mesma empresa, ou limite a integração a uma unidade.`
}

export function needsUnitScope(
  coverage: readonly IntegrationUnitCoverage[],
): boolean {
  return coverage.length > 1
}
