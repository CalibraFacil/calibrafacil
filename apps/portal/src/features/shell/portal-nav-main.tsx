import { Link, useLocation } from "@tanstack/react-router";
import { plural, t } from "@lingui/core/macro";

import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

import { cn } from "@calibra-facil/ui/utils";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { useOverview } from "@/features/dashboard/queries";
import {
  isNavItemActive,
  portalNavSections,
  type PortalNavBadge,
} from "@/lib/route-registry";
import { PORTAL_ICONS } from "@/components/portal-icons";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@calibra-facil/ui/sidebar";

/**
 * The two "needs you" signals of the nav, in the lab app's count language: a
 * tinted pill in the tone of the signal (overdue = critical, a quote waiting
 * for the customer's answer = warning). The numbers come from the same
 * overview the dashboard reads, so they cannot drift.
 */
const BADGE_TONE: Record<PortalNavBadge, SignalTone> = {
  overdue: "critical",
  awaitingQuote: "warning",
};

/** The count in words, for the tooltip and the screen reader. */
function badgeLabel(kind: PortalNavBadge, count: number): string {
  return kind === "overdue"
    ? t`${count} com calibração vencida`
    : plural(count, {
        0: "0 orçamentos aguardam sua resposta",
        one: "# orçamento aguarda sua resposta",
        other: "# orçamentos aguardam sua resposta",
      });
}

/** Same active-state language as the lab app: neutral fill, brand-blue icon. */
const NAV_ITEM_ACTIVE_CLASS =
  "relative [&>svg]:text-sidebar-foreground/80 data-[active=true]:[&>svg]:text-primary";

export function PortalNavMain() {
  const location = useLocation();
  const { data: overview } = useOverview();
  // Read at render: the titles follow the active language.
  const sections = portalNavSections();

  const badgeCounts: Record<PortalNavBadge, number> = {
    overdue: overview?.equipment.overdue ?? 0,
    awaitingQuote: overview?.serviceOrders.awaitingQuoteApproval ?? 0,
  };

  return (
    <>
      {sections.map((section) => (
        <SidebarGroup key={section.id} className="py-1.5">
          {section.label ? (
            <SidebarGroupLabel className="h-7 text-sidebar-foreground">
              {section.label}
            </SidebarGroupLabel>
          ) : null}
          <SidebarMenu className="gap-0.5">
            {section.items.map((item) => {
              const isActive = isNavItemActive(item, location.pathname);
              const count = item.badge ? badgeCounts[item.badge] : 0;
              const badgeTone =
                item.badge && count > 0 ? BADGE_TONE[item.badge] : null;
              const countLabel =
                item.badge && badgeTone ? badgeLabel(item.badge, count) : null;

              const Icon = PORTAL_ICONS[item.icon];
              return (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton
                    render={<Link to={item.to} />}
                    isActive={isActive}
                    tooltip={
                      countLabel ? `${item.title} · ${countLabel}` : item.title
                    }
                    className={NAV_ITEM_ACTIVE_CLASS}
                  >
                    <Icon />
                    <span className="min-w-0 flex-1 truncate">
                      {item.title}
                    </span>
                    {badgeTone ? (
                      <>
                        <span
                          title={countLabel ?? undefined}
                          data-slot="nav-count"
                          className={cn(
                            "ms-auto shrink-0 rounded-md px-1.5 text-xs leading-5 font-medium tabular-nums group-data-[collapsible=icon]:hidden",
                            STATUS_TONE[badgeTone].surface,
                          )}
                        >
                          <span aria-hidden>{count > 99 ? "99+" : count}</span>
                          <span className="sr-only">, {countLabel}</span>
                        </span>
                        <span
                          aria-hidden
                          className={cn(
                            "pointer-events-none absolute end-1 top-1 hidden size-2 rounded-full ring-2 ring-sidebar group-data-[collapsible=icon]:block",
                            STATUS_TONE[badgeTone].dot,
                          )}
                        />
                        <span className="sr-only hidden group-data-[collapsible=icon]:inline">
                          , {countLabel}
                        </span>
                      </>
                    ) : null}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  );
}
