import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Link, useLocation } from "@tanstack/react-router";
import { BookOpenIcon, SettingsIcon } from "lucide-react";

import { PortalAccessSwitcher } from "./portal-access-switcher";
import { PortalNavMain } from "./portal-nav-main";
import { PortalNavUser } from "./portal-nav-user";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@calibra-facil/ui/sidebar";

const navSecondary = [
  {
    title: msg`Configurações`,
    url: "/settings",
    icon: SettingsIcon,
  },
  {
    title: msg`Documentação`,
    url: "https://calibrafacil.com/docs",
    icon: BookOpenIcon,
  },
];

export function PortalSidebar() {
  const { pathname } = useLocation();
  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader>
        <PortalAccessSwitcher />
      </SidebarHeader>
      <SidebarContent>
        <PortalNavMain />
        <SidebarGroup className="mt-auto">
          <SidebarGroupContent>
            <SidebarMenu>
              {navSecondary.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton
                    render={
                      item.url.startsWith("http") ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      ) : (
                        <Link to={item.url} />
                      )
                    }
                    isActive={
                      !item.url.startsWith("http") &&
                      pathname.startsWith(item.url)
                    }
                    tooltip={i18n._(item.title)}
                    className="[&>svg]:text-sidebar-foreground/80 data-[active=true]:[&>svg]:text-primary"
                  >
                    <item.icon />
                    <span>{i18n._(item.title)}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarFooter>
          <PortalNavUser />
        </SidebarFooter>
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}
