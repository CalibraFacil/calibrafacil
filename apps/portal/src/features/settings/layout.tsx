import { t } from "@lingui/core/macro";
import { Outlet } from "@tanstack/react-router";

import { PageHeader } from "@calibra-facil/ui/page-header";
import { PortalPage } from "@/components/portal-page";
import { SettingsNav } from "@/components/settings-nav";

/**
 * Settings shell, mirroring the lab dashboard's settings layout: page header,
 * then a sticky vertical nav beside the active sub-page (native select on
 * mobile). Sub-pages are real routes under /settings/*.
 */
export function SettingsLayout() {
  return (
    <PortalPage>
      <PageHeader
        title={t`Configurações`}
        description={t`Sua conta, a aparência do portal e como você recebe os avisos do laboratório.`}
      />
      <div className="flex flex-col gap-6 md:flex-row md:items-start md:gap-8">
        <SettingsNav />
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
    </PortalPage>
  );
}
