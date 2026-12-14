import { t } from "@lingui/core/macro";
import { createFileRoute, redirect } from "@tanstack/react-router";
import {
  getPortalSession,
  portalOrganization,
} from "@calibra-facil/auth/client";
import { sanitizePortalRedirect } from "@/lib/auth-redirect";
import { readSessionWithRetry } from "@calibra-facil/shared/session-retry";
import {
  loadPortalStartup,
  parsePortalSession,
} from "@/features/shell/portal-startup";
import { PortalLayout } from "@/features/shell/portal-layout";

async function readPortalSession() {
  const result = await readSessionWithRetry(getPortalSession);
  return { data: parsePortalSession(result.data) };
}

async function activatePortalOrganization(organizationId: string) {
  const result = await portalOrganization.setActive({ organizationId });
  if (result.error) {
    throw new Error(t`Falha ao ativar a organização`);
  }
}

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context, location, preload }) => {
    if (preload) return { startup: null };

    const startup = await loadPortalStartup({
      queryClient: context.queryClient,
      readSession: readPortalSession,
      setActiveOrganization: activatePortalOrganization,
    });

    if (startup.status === "signed-out") {
      throw redirect({
        to: "/sign-in",
        search: { redirect: sanitizePortalRedirect(location.href) },
      });
    }

    return { startup };
  },
  component: PortalLayoutRoute,
});

function PortalLayoutRoute() {
  const { startup } = Route.useRouteContext();

  return <PortalLayout startup={startup} />;
}
