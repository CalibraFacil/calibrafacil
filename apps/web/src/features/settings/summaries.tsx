import { i18n } from '@lingui/core'
import { plural, t } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'
import { useTheme } from 'next-themes'
import type { ComponentType } from 'react'

import { useActiveOrganization } from '@calibra-facil/auth/client'
import { LOCALE_NAMES, isLocale } from '@calibra-facil/i18n/locales'
import { accreditationBodyName } from '@calibra-facil/shared/accreditation'

import type { SettingsNavRouteId } from '@/app/router/route-registry'
import { useSettings } from '@/contexts/settings-context'
import { useDashboardUnits } from '@/hooks/use-dashboard-units'
import { useLabCurrency } from '@/hooks/use-lab-currency'
import { useUserPasskeys } from '@/features/passkeys/queries'

import {
  MODE_LABEL,
  listPoliciesQueryOptions,
  listRulesQueryOptions,
} from './finance-policy-queries'
import { createOrganizationIsoDraft } from './organization-model'
import {
  useAccreditedScopeData,
  useCertificateNumberingProfileData,
  useEmailDomainData,
  useEnvironmentalLimitsData,
  useIntegrationsData,
  useMySignatureData,
  useNotificationPreferencesData,
  useOrganizationMembersData,
  useOrganizationUnitsData,
  usePortalDomainData,
  useSigningCertificatesData,
} from './queries'

export type SettingsSummary = ComponentType

function ProfileSummary() {
  const { user } = useSettings()
  return user?.name ?? null
}

function NotificationsSummary() {
  const { data } = useNotificationPreferencesData()
  if (!data) return null
  return data.emailEnabled ? t`No app e por email` : t`Só no app`
}

function AppearanceSummary() {
  const { theme } = useTheme()
  const themeLabel =
    theme === 'dark'
      ? t`Escuro`
      : theme === 'light'
        ? t`Claro`
        : t`Igual ao sistema`
  const language = isLocale(i18n.locale) ? LOCALE_NAMES[i18n.locale] : ''
  return language ? `${themeLabel} · ${language}` : themeLabel
}

function SecuritySummary() {
  const { sessions, sessionsLoading } = useSettings()
  if (sessionsLoading) return null
  const count = sessions.length
  return plural(count, {
    0: 'Nenhuma sessão ativa',
    one: '# sessão ativa',
    other: '# sessões ativas',
  })
}

function PasskeysSummary() {
  const { data } = useUserPasskeys()
  if (!data) return null
  const count = data.length
  return plural(count, {
    0: 'Nenhuma',
    one: '# passkey',
    other: '# passkeys',
  })
}

function OrganizationSummary() {
  const { data: activeOrg } = useActiveOrganization()
  const currency = useLabCurrency()
  if (!activeOrg) return null
  const iso = createOrganizationIsoDraft(activeOrg)
  const body =
    iso.accreditationActive && iso.accreditationNumber
      ? accreditationBodyName({
          accreditationBodyCode: iso.accreditationBodyCode || null,
          accreditationBody: iso.accreditationBody,
        })
      : null
  const seal = body ? t`Selo: ${body}` : t`Sem acreditação`
  return t`Moeda: ${currency} · ${seal}`
}

function UnitsSummary() {
  const { data: activeOrg } = useActiveOrganization()
  const { data } = useOrganizationUnitsData({
    organizationId: activeOrg?.id ?? '',
    enabled: Boolean(activeOrg?.id),
  })
  if (!data) return null
  const count = data.data.filter((unit) => !unit.archivedAt).length
  return plural(count, {
    0: 'Nenhuma unidade',
    one: '# unidade',
    other: '# unidades',
  })
}

function MembersSummary() {
  const { data: activeOrg } = useActiveOrganization()
  const { data } = useOrganizationMembersData({
    organizationId: activeOrg?.id ?? '',
    enabled: Boolean(activeOrg?.id),
  })
  if (!data) return null
  const members = data.length
  return plural(members, {
    0: 'Nenhum membro',
    one: '# membro',
    other: '# membros',
  })
}

function useSelectedUnitId() {
  const { selectedUnit } = useDashboardUnits()
  return typeof selectedUnit?.id === 'number' ? selectedUnit.id : null
}

function EnvironmentSummary() {
  const unitId = useSelectedUnitId()
  const { data } = useEnvironmentalLimitsData({
    unitId,
    enabled: unitId !== null,
  })
  if (!data) return null
  const exceptions = data.limits.filter((limit) => limit.assetTypeId !== null)
  const exceptionCount = exceptions.length
  return plural(exceptionCount, {
    0: 'Só os limites padrão',
    one: '# exceção por tipo',
    other: '# exceções por tipo',
  })
}

function AccreditedScopeSummary() {
  const unitId = useSelectedUnitId()
  const { data } = useAccreditedScopeData({
    unitId,
    enabled: unitId !== null,
  })
  if (!data) return null
  const count = data.lines.length
  const lines = plural(count, {
    0: 'Nenhuma linha de CMC',
    one: '# linha de CMC',
    other: '# linhas de CMC',
  })
  const guard = data.enforcementMode === 'enforce' ? t`Bloqueia` : t`Só avisa`
  return `${lines} · ${guard}`
}

function NumberingSummary() {
  const { data } = useCertificateNumberingProfileData()
  return data?.example.number ?? null
}

function SignatureSummary() {
  const { data } = useMySignatureData()
  if (!data) return null
  return data.hasSignature ? t`Imagem cadastrada` : t`Sem imagem`
}

function CertificatesSummary() {
  const unitId = useSelectedUnitId()
  const { data } = useSigningCertificatesData({
    unitId,
    enabled: unitId !== null,
  })
  if (!data) return null
  const valid = data.certificates.filter(
    (certificate) => certificate.status === 'valid',
  ).length
  return plural(valid, {
    0: 'Nenhum certificado válido',
    one: '# certificado válido',
    other: '# certificados válidos',
  })
}

function ReleaseSummary() {
  const { data } = useQuery(listPoliciesQueryOptions())
  if (!data) return null
  const active = data.data.filter((policy) => !policy.archivedAt)
  const fallback = active.find((policy) => policy.scope === 'organization')
  const exceptions = active.length - (fallback ? 1 : 0)
  const mode = fallback
    ? i18n._(MODE_LABEL[fallback.mode])
    : t`Sem política padrão`
  return exceptions === 0
    ? mode
    : `${mode} · ${plural(exceptions, { 0: 'Nenhuma exceção', one: '# exceção', other: '# exceções' })}`
}

function AutomaticSendSummary() {
  const { data } = useQuery(listRulesQueryOptions())
  if (!data) return null
  const active = data.data.filter((rule) => !rule.archivedAt)
  const rules = active.length
  return plural(rules, {
    0: 'Desligado',
    one: '# regra',
    other: '# regras',
  })
}

function PortalDomainSummary() {
  const { data } = usePortalDomainData()
  if (!data) return null
  if (!data.domain) return t`Endereço padrão`
  const hostname = data.domain.hostname
  return data.domain.isActive ? hostname : t`${hostname} (pendente)`
}

function EmailDomainSummary() {
  const { data } = useEmailDomainData()
  if (!data) return null
  if (!data.domain) return t`Remetente padrão`
  const hostname = data.domain.hostname
  return data.statusSummary.status === 'active'
    ? data.domain.fromAddress
    : t`${hostname} (pendente)`
}

function IntegrationsSummary() {
  const { data } = useIntegrationsData({ enabled: true })
  if (!data) return null
  const active = data.data.filter(
    (integration) => integration.status === 'ACTIVE',
  )
  const [only] = active
  if (active.length === 1 && only) {
    const name = only.name
    return t`${name} ativa`
  }
  const activeCount = active.length
  return plural(activeCount, {
    0: 'Nenhuma ativa',
    one: '# ativa',
    other: '# ativas',
  })
}

export const SETTINGS_SUMMARIES: Partial<
  Record<SettingsNavRouteId, SettingsSummary>
> = {
  '/dashboard/settings/profile': ProfileSummary,
  '/dashboard/settings/notifications': NotificationsSummary,
  '/dashboard/settings/appearance': AppearanceSummary,
  '/dashboard/settings/security': SecuritySummary,
  '/dashboard/settings/passkeys': PasskeysSummary,
  '/dashboard/settings/organization': OrganizationSummary,
  '/dashboard/settings/units': UnitsSummary,
  '/dashboard/settings/members': MembersSummary,
  '/dashboard/settings/environment': EnvironmentSummary,
  '/dashboard/settings/accredited-scope': AccreditedScopeSummary,
  '/dashboard/settings/certificate-numbering': NumberingSummary,
  '/dashboard/settings/signature': SignatureSummary,
  '/dashboard/settings/certificates': CertificatesSummary,
  '/dashboard/settings/certificate-release': ReleaseSummary,
  '/dashboard/settings/automatic-send': AutomaticSendSummary,
  '/dashboard/settings/portal-domain': PortalDomainSummary,
  '/dashboard/settings/email-domain': EmailDomainSummary,
  '/dashboard/settings/integrations': IntegrationsSummary,
}
