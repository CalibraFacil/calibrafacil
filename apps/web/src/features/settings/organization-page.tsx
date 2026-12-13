import { useIsLabManager } from '@/hooks/use-current-role'
import { Building2Icon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { useActiveOrganization } from '@calibra-facil/auth/client'
import {
  useOrganizationGovernanceMembersData,
  useOrganizationUnitsData,
} from '@/features/settings/queries'
import type { ActiveOrganization } from '@/features/settings/organization/shared'
import { OrganizationProfileSection } from '@/features/settings/organization/profile-section'
import { OrganizationCurrencySection } from '@/features/settings/organization/currency-section'
import { OrganizationUnitsSection } from '@/features/settings/organization/units-section'
import { OrganizationMembersSection } from '@/features/settings/organization/members-section'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  NoUnsavedChangesGate,
  type UnsavedChangesGate,
} from '@/lib/unsaved-changes-gate'

import { SettingsPage, SettingsEmpty } from './settings-page'

export type OrganizationSection = 'profile' | 'units' | 'members'

const SECTION_HEADER = (): Record<
  OrganizationSection,
  { title: string; description: string }
> => ({
  profile: {
    title: t`Organização`,
    description: t`A identidade do laboratório nos certificados: nome, logotipo, acreditação e contato.`,
  },
  units: {
    title: t`Unidades e governança`,
    description: t`Unidades operacionais e quem governa cada uma.`,
  },
  members: {
    title: t`Membros e convites`,
    description: t`Quem acessa o laboratório, com qual papel, e convites pendentes.`,
  },
})

export function OrganizationSettingsRoute({
  section = 'profile',
  UnsavedChangesGate = NoUnsavedChangesGate,
}: {
  section?: OrganizationSection
  /** Router-owned guard for the identity form (injected by the route). */
  UnsavedChangesGate?: UnsavedChangesGate
} = {}) {
  const { data: activeOrg, isPending: isLoadingOrg } = useActiveOrganization()

  if (isLoadingOrg) {
    return <OrganizationSkeleton section={section} />
  }

  if (!activeOrg) {
    return (
      <SettingsPage {...SECTION_HEADER()[section]}>
        <SettingsEmpty
          icon={Building2Icon}
          title={t`Nenhuma organização selecionada`}
          description={t`Selecione ou crie uma organização para gerenciar suas configurações.`}
        />
      </SettingsPage>
    )
  }

  return (
    <OrganizationSettingsPage
      key={activeOrg.id}
      activeOrg={activeOrg}
      section={section}
      UnsavedChangesGate={UnsavedChangesGate}
    />
  )
}

/**
 * Thin composition over the per-section modules in ./organization — the page
 * derives the shared permission flags (governance viewer)
 * and hands each route section to the component that owns its state.
 */
function OrganizationSettingsPage({
  activeOrg,
  section,
  UnsavedChangesGate,
}: {
  activeOrg: ActiveOrganization
  section: OrganizationSection
  UnsavedChangesGate: UnsavedChangesGate
}) {
  const canManageOrganizationSettings = useIsLabManager()

  const unitsQuery = useOrganizationUnitsData({
    organizationId: activeOrg.id,
    enabled: true,
  })
  const governanceMembersQuery = useOrganizationGovernanceMembersData({
    organizationId: activeOrg.id,
    enabled: true,
  })

  const governanceViewer =
    governanceMembersQuery.data?.viewer ?? unitsQuery.data?.viewer ?? null
  const canManageOrganizationUnits =
    governanceViewer?.canManageOrganizationUnits ??
    canManageOrganizationSettings
  const canManageAssignments = governanceViewer?.canManageAssignments ?? false
  const canManageGlobalRoles =
    governanceViewer?.canManageGlobalRoles ?? canManageOrganizationSettings
  const canViewGovernance = governanceViewer?.canViewGovernance ?? false

  return (
    <SettingsPage {...SECTION_HEADER()[section]}>
      {section === 'profile' && (
        <OrganizationProfileSection
          activeOrg={activeOrg}
          canManageOrganizationSettings={canManageOrganizationSettings}
          governanceViewer={governanceViewer}
          UnsavedChangesGate={UnsavedChangesGate}
        />
      )}

      {section === 'profile' && canManageOrganizationSettings ? (
        <OrganizationCurrencySection organizationId={activeOrg.id} />
      ) : null}

      {section === 'units' && (
        <OrganizationUnitsSection
          activeOrg={activeOrg}
          canManageOrganizationUnits={canManageOrganizationUnits}
          canManageAssignments={canManageAssignments}
          canViewGovernance={canViewGovernance}
          units={unitsQuery.data?.data ?? []}
          unitsLoading={unitsQuery.isPending}
          unitsError={unitsQuery.data ? null : unitsQuery.error}
          onRetryUnits={() => void unitsQuery.refetch()}
          governanceMembers={governanceMembersQuery.data?.data ?? []}
          governanceMembersLoading={governanceMembersQuery.isPending}
        />
      )}

      {section === 'members' && (
        <OrganizationMembersSection
          activeOrg={activeOrg}
          canManageOrganizationSettings={canManageOrganizationSettings}
          canManageGlobalRoles={canManageGlobalRoles}
        />
      )}
    </SettingsPage>
  )
}

function OrganizationSkeleton({ section }: { section: OrganizationSection }) {
  return (
    <SettingsPage {...SECTION_HEADER()[section]}>
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-9 w-full max-w-2xl" />
        <Skeleton className="h-9 w-full max-w-2xl" />
        <Skeleton className="h-32 w-full" />
      </div>
    </SettingsPage>
  )
}
