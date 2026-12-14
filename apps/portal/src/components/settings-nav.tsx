import { t } from "@lingui/core/macro";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";

import { useIsMobile } from "@calibra-facil/ui/use-mobile";
import {
  NativeSelect,
  NativeSelectOption,
} from "@calibra-facil/ui/native-select";
import { cn } from "@calibra-facil/ui/utils";
import { PORTAL_ICONS } from "@/components/portal-icons";
import { settingsNavRoutes } from "@/lib/route-registry";

export function SettingsNav() {
  const NAV_ITEMS = settingsNavRoutes();
  const isMobile = useIsMobile();
  const location = useLocation();
  const navigate = useNavigate();

  const currentTab =
    NAV_ITEMS.find((item) => location.pathname.startsWith(item.to))?.to ??
    "/settings/profile";

  if (isMobile) {
    return (
      <NativeSelect
        value={currentTab}
        onChange={(event) => {
          const item = NAV_ITEMS.find(
            (candidate) => candidate.to === event.target.value,
          );
          if (item) {
            void navigate({ to: item.to });
          }
        }}
        className="w-full"
      >
        {NAV_ITEMS.map((item) => (
          <NativeSelectOption key={item.to} value={item.to}>
            {item.title}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    );
  }

  return (
    <nav
      className="w-52 shrink-0 md:sticky md:top-20 md:self-start"
      aria-label={t`Configurações`}
    >
      <ul className="flex flex-col gap-0.5">
        {NAV_ITEMS.map((item) => {
          const isActive = location.pathname.startsWith(item.to);
          const Icon = PORTAL_ICONS[item.icon];
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "bg-accent font-medium text-foreground [&>svg]:text-primary"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground [&>svg]:opacity-80",
                )}
              >
                <Icon aria-hidden className="size-4" />
                {item.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
