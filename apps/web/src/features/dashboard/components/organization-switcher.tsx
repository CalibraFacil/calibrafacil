import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'

import {
  Building02Icon,
  MapsIcon,
  Settings05Icon,
  UnfoldMoreIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import {
  useActiveOrganization,
  useListOrganizations,
} from '@calibra-facil/auth/client'

import { useDashboardUnits } from '@/hooks/use-dashboard-units'
import {
  Menu,
  MenuPopup,
  MenuGroup,
  MenuItem,
  MenuGroupLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@calibra-facil/ui/sidebar'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { BrandMark } from '@/components/brand'
import { setStoredDashboardActiveUnitIdForOrganization } from '@/lib/dashboard-scope-storage'
import { switchActiveOrganization, switchScope } from '@/lib/switch-scope'

export function OrganizationSwitcher() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: allOrganizations, isPending: isLoadingOrgs } =
    useListOrganizations()
  const { data: activeOrg } = useActiveOrganization()
  const {
    currentUnitLabel,
    currentUnitValue,
    data: unitsData,
    hasMultiUnit,
  } = useDashboardUnits()

  const organizations = useMemo(() => {
    if (!allOrganizations) return []
    return allOrganizations.filter((org) => org.type !== 'CLIENT')
  }, [allOrganizations])

  const handleSetActiveOrganization = async (orgId: string) => {
    await switchActiveOrganization(queryClient, orgId)
  }

  const handleSetActiveUnit = async (value: string) => {
    const organizationId = activeOrg?.id
    if (!organizationId) return

    await switchScope(queryClient, () => {
      setStoredDashboardActiveUnitIdForOrganization(organizationId, value)
    })
  }

  if (isLoadingOrgs) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" className="h-11 px-1.5">
            <Skeleton className="size-7 rounded-lg" />
            <div className="grid flex-1 gap-1">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-20" />
            </div>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    )
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Menu>
          <MenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                tooltip={activeOrg?.name ?? 'Selecionar laboratório'}
                className="h-11 gap-2.5 px-1.5 data-popup-open:bg-sidebar-accent group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-0!"
              >
                <BrandMark
                  alt=""
                  aria-hidden="true"
                  className="size-7 group-data-[collapsible=icon]:size-8"
                />
                <span className="grid min-w-0 flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {activeOrg?.name ?? 'Selecionar laboratório'}
                  </span>
                  <span className="truncate text-xs text-sidebar-foreground">
                    {currentUnitLabel}
                  </span>
                </span>
                <HugeiconsIcon
                  icon={UnfoldMoreIcon}
                  aria-hidden
                  className="ms-auto size-4 text-sidebar-foreground/60"
                />
              </SidebarMenuButton>
            }
          />
          <MenuPopup
            className="w-(--anchor-width) min-w-64"
            align="start"
            side="bottom"
            sideOffset={6}
          >
            <MenuGroup>
              <MenuGroupLabel className="text-muted-foreground text-xs">
                Laboratórios
              </MenuGroupLabel>
              <MenuRadioGroup
                value={activeOrg?.id ?? ''}
                onValueChange={handleSetActiveOrganization}
              >
                {organizations.length > 0 ? (
                  organizations.map((org) => (
                    <MenuRadioItem key={org.id} value={org.id}>
                      <HugeiconsIcon icon={Building02Icon} className="size-4" />
                      <div className="min-w-0">
                        <div className="truncate">{org.name}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {org.slug}
                        </div>
                      </div>
                    </MenuRadioItem>
                  ))
                ) : (
                  <MenuItem disabled>Nenhum laboratório encontrado</MenuItem>
                )}
              </MenuRadioGroup>
            </MenuGroup>

            {activeOrg?.id && hasMultiUnit && unitsData ? (
              <>
                <MenuSeparator />
                <MenuGroup>
                  <MenuGroupLabel className="text-muted-foreground text-xs">
                    Matrizes e unidades
                  </MenuGroupLabel>
                  <MenuRadioGroup
                    value={currentUnitValue}
                    onValueChange={handleSetActiveUnit}
                  >
                    {unitsData.canAccessAllUnits ? (
                      <MenuRadioItem value="all">
                        <HugeiconsIcon icon={MapsIcon} className="size-4" />
                        <div className="min-w-0">
                          <div className="truncate">Todas as unidades</div>
                          <div className="truncate text-xs text-muted-foreground">
                            Visão consolidada da organização
                          </div>
                        </div>
                      </MenuRadioItem>
                    ) : null}

                    {unitsData.data.map((unit) => (
                      <MenuRadioItem key={unit.id} value={String(unit.id)}>
                        <HugeiconsIcon icon={MapsIcon} className="size-4" />
                        <div className="min-w-0">
                          <div className="truncate">{unit.name}</div>
                          <div className="truncate text-xs text-muted-foreground">
                            {unit.role === 'unit_admin'
                              ? 'Administrador da unidade'
                              : unit.role === 'technician'
                                ? 'Técnico da unidade'
                                : 'Escopo operacional'}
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
              onClick={() =>
                navigate({ to: '/dashboard/settings/organization' })
              }
            >
              <HugeiconsIcon icon={Settings05Icon} className="size-4" />
              Gerenciar organização e unidades
            </MenuItem>
          </MenuPopup>
        </Menu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
