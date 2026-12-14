import { t } from "@lingui/core/macro";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { getPortalSession } from "@calibra-facil/auth/portal-client";
import { sanitizePortalRedirect } from "@/lib/auth-redirect";
import { portalShellApi } from "@/lib/portal-clients/shell";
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

async function activatePortalAccess(accessId: number) {
  try {
    await portalShellApi.setActiveAccess({ body: { accessId } });
  } catch {
    throw new Error(t`Não foi possível abrir o cliente selecionado.`);
  }
}

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context, location, preload }) => {
    if (preload) return { startup: null };

    const startup = await loadPortalStartup({
      queryClient: context.queryClient,
      readSession: readPortalSession,
      setActiveAccess: activatePortalAccess,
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
