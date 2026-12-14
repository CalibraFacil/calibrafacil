import { t } from "@lingui/core/macro";
import { Link, useLocation } from "@tanstack/react-router";
import { skipToken, useQuery } from "@tanstack/react-query";
import { Fragment, useMemo, useRef, useState } from "react";
import { SearchIcon } from "lucide-react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@calibra-facil/ui/breadcrumb";
import { Button } from "@calibra-facil/ui/button";
import { Kbd, KbdGroup } from "@calibra-facil/ui/kbd";
import { cn } from "@calibra-facil/ui/utils";
import { Separator } from "@calibra-facil/ui/separator";
import { SidebarTrigger } from "@calibra-facil/ui/sidebar";
import { CommandMenu } from "@/features/shell/command-menu";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";
import { isMacPlatform, shortcutKeys } from "@/lib/platform";
import { usePortalKeys } from "@/lib/portal-keys";
import { routeCrumbs } from "@/lib/route-registry";

export function PortalHeader() {
  const { pathname } = useLocation();
  const [commandOpen, setCommandOpen] = useState(false);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  function openCommand() {
    const active = document.activeElement;
    returnFocusRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    setCommandOpen(true);
  }

  const assetParam = /^\/assets\/([^/]+)/.exec(pathname)?.[1] ?? null;
  const keys = usePortalKeys();
  const assetCrumbQuery = useQuery<{ name?: string }>({
    queryKey: keys.asset(assetParam ?? "__none__"),
    queryFn: skipToken,
  });
  const assetName = assetParam ? assetCrumbQuery.data?.name : undefined;

  useMountEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.querySelector("[data-command-menu]")) {
          openCommand();
        } else {
          setCommandOpen(false);
        }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  const breadcrumbs = useMemo(
    () =>
      routeCrumbs(pathname).map((crumb) =>
        assetName && crumb.path === `/assets/${assetParam}`
          ? { ...crumb, title: assetName }
          : crumb,
      ),
    [pathname, assetName, assetParam],
  );

  return (
    <header className="bg-background/88 sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b px-3 backdrop-blur-sm md:px-4">
      <SidebarTrigger className="-ms-1 text-muted-foreground hover:text-foreground" />
      <Separator orientation="vertical" className="me-1 h-4 max-md:hidden" />
      <Breadcrumb className="min-w-0 flex-1">
        <BreadcrumbList className="flex-nowrap overflow-hidden">
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            const isFar = index < breadcrumbs.length - 2;
            return (
              <Fragment key={crumb.path}>
                <BreadcrumbItem
                  className={cn(
                    "min-w-0",
                    isFar && "max-md:hidden",
                    !isLast && "max-w-[45%] shrink md:max-w-64",
                  )}
                >
                  {isLast ? (
                    <BreadcrumbPage className="truncate font-medium">
                      {crumb.title}
                    </BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink
                      className="truncate"
                      render={<Link to={crumb.path} />}
                    >
                      {crumb.title}
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
                {!isLast && (
                  <BreadcrumbSeparator
                    className={cn(isFar && "max-md:hidden")}
                  />
                )}
              </Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex shrink-0 items-center gap-1 md:gap-1.5">
        <button
          type="button"
          onClick={openCommand}
          aria-keyshortcuts={isMacPlatform() ? "Meta+K" : "Control+K"}
          className="group hidden h-8 w-64 items-center gap-2 rounded-lg border border-input bg-background ps-2.5 pe-1.5 text-sm text-muted-foreground shadow-xs/5 outline-none transition-colors hover:bg-accent/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:flex lg:w-72 dark:bg-input/32"
        >
          <SearchIcon aria-hidden className="size-4 opacity-70" />
          <span className="min-w-0 flex-1 truncate text-left">{t`Buscar…`}</span>
          <KbdGroup aria-hidden>
            {shortcutKeys("K").map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
          </KbdGroup>
        </button>

        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label={t`Buscar`}
          onClick={openCommand}
        >
          <SearchIcon />
        </Button>

        <NotificationBell />
      </div>

      <CommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        returnFocusRef={returnFocusRef}
      />
    </header>
  );
}
