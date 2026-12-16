import { useMutation, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'

import type { CountryModule } from '@calibra-facil/shared/country'
import { SettingRow, SettingsCard } from '@calibra-facil/ui/setting-rows'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Switch } from '@calibra-facil/ui/switch'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useIsLabManager } from '@/hooks/use-current-role'
import {
  readOrganizationCountry,
  useOrganizationProfileQuery,
} from '@/hooks/use-lab-country'
import { sessionKeys } from '@/lib/query-keys'
import { countryDisplayName } from '@/shared/country/country-options'
import {
  countryModuleDescription,
  countryModuleReason,
  countryModuleTitle,
} from '@/shared/country/module-labels'
import { calibraApi } from '@/utils/api'
import {
  labAuthClient,
  useActiveOrganization,
} from '@calibra-facil/auth/client'

import {
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsSection,
} from '../settings-page'
import { countryModuleRows, withModuleToggled } from './modules-model'

export function ModulesSettingsPage() {
  const canManage = useIsLabManager()
  const title = t`Módulos`
  const description = t`Alguns recursos só existem em um país. Os que não valem no país do laboratório ficam escondidos; ative aqui os que você usa mesmo assim. Nenhum dado é apagado.`

  if (!canManage) {
    return (
      <SettingsPage title={title} description={description}>
        <SettingsEmpty
          title={t`Só administradores mudam os módulos`}
          description={t`Peça a um administrador do laboratório para ativar ou desativar um módulo.`}
        />
      </SettingsPage>
    )
  }

  return (
    <SettingsPage title={title} description={description}>
      <ModulesSection />
    </SettingsPage>
  )
}

function ModulesSection() {
  const queryClient = useQueryClient()
  const { data: activeOrg } = useActiveOrganization()
  const profileQuery = useOrganizationProfileQuery()
  const mutation = useMutation({
    mutationFn: (enabledModules: CountryModule[]) =>
      calibraApi.organizationProfile.update({ body: { enabledModules } }),
    onSuccess: (profile) => {
      queryClient.setQueryData(
        sessionKeys.organizationProfile(activeOrg?.id),
        profile,
      )
      labAuthClient.$store.notify('$activeOrgSignal')
      toast.success(t`Módulos atualizados`)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao salvar os módulos`,
      )
    },
  })

  if (profileQuery.isError) {
    return (
      <SettingsLoadError
        error={profileQuery.error}
        what={t`os módulos`}
        onRetry={() => void profileQuery.refetch()}
        retrying={profileQuery.isRefetching}
      />
    )
  }

  if (!profileQuery.data) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    )
  }

  const fallback = readOrganizationCountry(activeOrg)
  const country = profileQuery.data.country ?? fallback.country
  const enabledModules = [...(profileQuery.data.enabledModules ?? [])]
  const countryName = country ? countryDisplayName(country) : t`Brasil`
  const rows = countryModuleRows(country, enabledModules)

  return (
    <SettingsSection
      id="modulos"
      title={t`Módulos por país`}
      description={t`País do laboratório: ${countryName}.`}
    >
      <SettingsCard>
        {rows.map((row) => {
          const moduleTitle = countryModuleTitle(row.module)
          return (
            <SettingRow
              key={row.module}
              label={
                <span className="flex flex-wrap items-center gap-2">
                  {moduleTitle}
                  {row.availableInCountry ? (
                    <StatusBadge tone="ok">{t`Disponível`}</StatusBadge>
                  ) : row.enabled ? (
                    <StatusBadge tone="info">{t`Ativado`}</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">{t`Escondido`}</StatusBadge>
                  )}
                </span>
              }
              help={
                <>
                  {countryModuleDescription(row.module)}
                  {row.availableInCountry ? null : (
                    <span
                      className="mt-1 block"
                      data-testid={`module-reason-${row.module}`}
                    >
                      {t`Indisponível no país (${countryName}):`}{' '}
                      {countryModuleReason(row.module)}
                    </span>
                  )}
                </>
              }
              control={({ labelId }) => (
                <Switch
                  aria-labelledby={labelId}
                  data-testid={`module-switch-${row.module}`}
                  checked={row.enabled}
                  disabled={row.availableInCountry || mutation.isPending}
                  onCheckedChange={(checked) =>
                    mutation.mutate(
                      withModuleToggled(enabledModules, row.module, checked),
                    )
                  }
                />
              )}
            />
          )
        })}
      </SettingsCard>
    </SettingsSection>
  )
}
