import { t } from '@lingui/core/macro'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  Building2Icon,
  ChevronsUpDownIcon,
  MapIcon,
  SettingsIcon,
} from 'lucide-react'

import {
  useActiveOrganization,
  useListOrganizations,
} from '@calibra-facil/auth/client'
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { Skeleton } from '@calibra-facil/ui/skeleton'

import { useDashboardUnits } from '@/hooks/use-dashboard-units'
import { setStoredDashboardActiveUnitIdForOrganization } from '@/lib/dashboard-scope-storage'
import { switchActiveOrganization, switchScope } from '@/lib/switch-scope'

function unitRoleLabel(role: string) {
  if (role === 'unit_admin') return t`Administrador da unidade`
  if (role === 'technician') return t`Técnico da unidade`
  return t`Escopo operacional`
}

/**
 * The laboratory and unit every list is scoped to, at the foot of the views
 * panel so the scope stays in sight (spec §2.1).
 */
export function UnitSwitcher() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: allOrganizations, isPending } = useListOrganizations()
  const { data: activeOrg } = useActiveOrganization()
  const {
    currentUnitLabel,
    currentUnitValue,
    data: unitsData,
    hasMultiUnit,
  } = useDashboardUnits()

  const organizations = (allOrganizations ?? []).filter(
    (org) => org.type !== 'CLIENT',
  )

  if (isPending) {
    return <Skeleton className="h-8 w-full rounded-md" />
  }

  const handleSetActiveUnit = async (value: string) => {
    const organizationId = activeOrg?.id
    if (!organizationId) return
    await switchScope(queryClient, () => {
      setStoredDashboardActiveUnitIdForOrganization(organizationId, value)
    })
  }

  const orgName = activeOrg?.name ?? t`Selecionar laboratório`

  return (
    <Menu>
      <MenuTrigger
        aria-label={t`Laboratório e unidade: ${orgName}, ${currentUnitLabel}`}
        className="flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-xs text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-sidebar-accent"
      >
        <Building2Icon aria-hidden className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">
          {orgName}
          <span aria-hidden> · </span>
          {currentUnitLabel}
        </span>
        <ChevronsUpDownIcon
          aria-hidden
          className="size-3.5 shrink-0 opacity-70"
        />
      </MenuTrigger>
      <MenuPopup className="min-w-64" align="start" side="top" sideOffset={6}>
        <MenuGroup>
          <MenuGroupLabel className="text-xs text-muted-foreground">
            {t`Laboratórios`}
          </MenuGroupLabel>
          <MenuRadioGroup
            value={activeOrg?.id ?? ''}
            onValueChange={(orgId) =>
              switchActiveOrganization(queryClient, orgId)
            }
          >
            {organizations.length > 0 ? (
              organizations.map((org) => (
                <MenuRadioItem key={org.id} value={org.id}>
                  <Building2Icon className="size-4" />
                  <div className="min-w-0">
                    <div className="truncate">{org.name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {org.slug}
                    </div>
                  </div>
                </MenuRadioItem>
              ))
            ) : (
              <MenuItem disabled>{t`Nenhum laboratório encontrado`}</MenuItem>
            )}
          </MenuRadioGroup>
        </MenuGroup>

        {activeOrg?.id && hasMultiUnit && unitsData ? (
          <>
            <MenuSeparator />
            <MenuGroup>
              <MenuGroupLabel className="text-xs text-muted-foreground">
                {t`Matrizes e unidades`}
              </MenuGroupLabel>
              <MenuRadioGroup
                value={currentUnitValue}
                onValueChange={handleSetActiveUnit}
              >
                {unitsData.canAccessAllUnits ? (
                  <MenuRadioItem value="all">
                    <MapIcon className="size-4" />
                    <div className="min-w-0">
                      <div className="truncate">{t`Todas as unidades`}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {t`Visão consolidada da organização`}
                      </div>
                    </div>
                  </MenuRadioItem>
                ) : null}
                {unitsData.data.map((unit) => (
                  <MenuRadioItem key={unit.id} value={String(unit.id)}>
                    <MapIcon className="size-4" />
                    <div className="min-w-0">
                      <div className="truncate">{unit.name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {unitRoleLabel(unit.role)}
                      </div>
                    </div>
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuGroup>
          </>
        ) : null}

        <MenuSeparator />
        <MenuItem
          onClick={() => navigate({ to: '/dashboard/settings/organization' })}
        >
          <SettingsIcon className="size-4" />
          {t`Gerenciar organização e unidades`}
        </MenuItem>
      </MenuPopup>
    </Menu>
  )
}
