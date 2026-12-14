import { t } from "@lingui/core/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@calibra-facil/ui/toast-facade";
import { Building2Icon, ChevronsUpDownIcon } from "lucide-react";

import {
  Menu,
  MenuPopup,
  MenuGroup,
  MenuItem,
  MenuGroupLabel,
  MenuShortcut,
  MenuTrigger,
} from "@calibra-facil/ui/menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@calibra-facil/ui/sidebar";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { shortcutLabel } from "@/lib/platform";
import { portalShellApi } from "@/lib/portal-clients/shell";
import { storeActiveAccessId } from "@/lib/portal-access-storage";
import { adoptActiveAccess } from "@/lib/portal-access-sync";
import { cancelPortalQueries } from "@/lib/portal-query-keys";

import { portalAccessesQueryOptions } from "./portal-startup";

export function PortalAccessSwitcher() {
  const { isMobile } = useSidebar();
  const queryClient = useQueryClient();
  const { data: accesses = [], isPending } = useQuery(
    portalAccessesQueryOptions(),
  );
  const activeAccess = accesses.find((access) => access.active);
  const spansLabs =
    new Set(accesses.map((access) => access.labOrganizationId)).size > 1;

  const handleSwitch = async (accessId: number) => {
    if (accessId === activeAccess?.id) return;
    await cancelPortalQueries(queryClient);
    try {
      await portalShellApi.setActiveAccess({ body: { accessId } });
    } catch {
      toast.error(t`Não foi possível trocar de cliente.`);
      return;
    }
    await adoptActiveAccess(queryClient, accessId);
    storeActiveAccessId(accessId);
  };

  if (isPending) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg">
            <Skeleton className="size-8 rounded-lg" />
            <div className="grid flex-1 gap-1">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Menu>
          <MenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
                  <Building2Icon className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">
                    {activeAccess?.name ?? t`Selecionar cliente`}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    {activeAccess?.labName ?? t`Portal do cliente`}
                  </span>
                </div>
                <ChevronsUpDownIcon className="ml-auto" />
              </SidebarMenuButton>
            }
          />
          <MenuPopup
            className="w-(--anchor-width) min-w-56 rounded-lg"
            align="start"
            side={isMobile ? "bottom" : "right"}
            sideOffset={4}
          >
            {accesses.length > 0 ? (
              <MenuGroup>
                <MenuGroupLabel className="text-muted-foreground text-xs">
                  {t`Clientes`}
                </MenuGroupLabel>
                {accesses.map((access, index) => (
                  <MenuItem
                    key={access.id}
                    onClick={() => void handleSwitch(access.id)}
                    className="gap-2 p-2"
                  >
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-md border">
                      <Building2Icon className="size-3.5 shrink-0" />
                    </div>
                    <div className="grid min-w-0 flex-1 leading-tight">
                      <span className="truncate">{access.name}</span>
                      {spansLabs ? (
                        <span className="text-muted-foreground truncate text-xs">
                          {access.labName}
                        </span>
                      ) : null}
                    </div>
                    {index < 9 && (
                      <MenuShortcut>
                        {shortcutLabel(String(index + 1))}
                      </MenuShortcut>
                    )}
                  </MenuItem>
                ))}
              </MenuGroup>
            ) : (
              <div className="px-2 py-1.5 text-sm text-muted-foreground">
                {t`Nenhum cliente disponível`}
              </div>
            )}
          </MenuPopup>
        </Menu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
