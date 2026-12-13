import { t } from "@lingui/core/macro";
import { Navigate, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  portalAuthClient,
  portalSignOut,
  usePortalActiveOrganization,
  usePortalSession,
} from "@calibra-facil/auth/client";
import { translateAuthErrorMessage } from "@calibra-facil/auth/error-messages";
import { toast } from "@calibra-facil/ui/toast-facade";
import { PortalSidebar } from "@/features/shell/portal-sidebar";
import { PortalHeader } from "@/features/shell/portal-header";
import { CrossTabOrgSync } from "@/features/shell/cross-tab-org-sync";
import { SidebarInset, SidebarProvider } from "@calibra-facil/ui/sidebar";
import { Spinner } from "@calibra-facil/ui/spinner";
import { getWebAppUrl } from "@/lib/runtime-env";
import { LockKeyholeIcon } from "lucide-react";
import {
  PublicShell,
  PublicStatusCard,
} from "@/features/branding/public-shell";
import { Button } from "@calibra-facil/ui/button";
import { Input } from "@calibra-facil/ui/input";
import { Label } from "@calibra-facil/ui/label";
import { sanitizePortalRedirect } from "@/lib/auth-redirect";
import { PortalOrgProvider } from "@/lib/portal-org-context";
import { applyPortalLabTimeZone } from "@/lib/lab-time-zone";
import {
  portalOrganizationsQueryOptions,
  type PortalStartup,
} from "@/features/shell/portal-startup";

function CompleteProfilePrompt() {
  const [name, setName] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (dismissed) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();

    if (!trimmedName) {
      toast.error(t`Informe seu nome para atualizar o perfil`);
      return;
    }

    setSubmitting(true);

    try {
      const result = await portalAuthClient.updateUser({ name: trimmedName });

      if (result.error) {
        throw new Error(
          translateAuthErrorMessage(
            result.error.message,
            t`Falha ao atualizar perfil`,
          ),
        );
      }

      toast.success(t`Perfil atualizado`);
      setDismissed(true);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao atualizar perfil`,
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="complete-profile-title"
      className="portal-shell mx-auto flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs/5 sm:flex-row sm:items-center sm:gap-6"
    >
      <div className="min-w-0 flex-1">
        <h2 id="complete-profile-title" className="text-sm font-semibold">
          {t`Complete seu perfil`}
        </h2>
        <p className="text-sm text-muted-foreground text-pretty">
          {t`Informe seu nome para o laboratório identificar suas aprovações e solicitações.`}
        </p>
      </div>
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2 sm:flex-row sm:items-center"
      >
        <Label htmlFor="portal-profile-name" className="sr-only">
          {t`Nome completo`}
        </Label>
        <Input
          id="portal-profile-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t`Seu nome completo`}
          autoComplete="name"
          className="sm:w-64"
        />
        <div className="flex gap-2">
          <Button type="submit" loading={submitting} className="max-sm:flex-1">
            {t`Salvar`}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setDismissed(true)}
            className="max-sm:flex-1"
          >
            {t`Agora não`}
          </Button>
        </div>
      </form>
    </section>
  );
}

/** What the route's `beforeLoad` hands the layout: a signed-out startup redirects. */
type ReadyPortalStartup = Extract<PortalStartup, { status: "ready" }>;

export function PortalLayout({
  startup,
}: {
  startup: ReadyPortalStartup | null;
}) {
  const navigate = useNavigate();
  const signInRedirect =
    typeof window === "undefined"
      ? "/"
      : sanitizePortalRedirect(
          `${window.location.pathname}${window.location.search}${window.location.hash}`,
        );
  const { data: liveSession, isPending: sessionPending } = usePortalSession();
  const { data: activeOrg } = usePortalActiveOrganization();

  // Primed by the route's beforeLoad, so this is a cache read on first paint;
  // it only fetches when that entry was invalidated (e.g. an accepted invite).
  const { data: clientOrganizations = [], isPending: orgsLoading } = useQuery(
    portalOrganizationsQueryOptions(),
  );

  // The startup snapshot carries the first paint; the live session takes over
  // as soon as it is known (and signals a session lost after load).
  const session = liveSession ?? startup?.session ?? null;

  if (!startup && sessionPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Spinner className="size-8" />
      </div>
    );
  }

  if (!session || (!sessionPending && liveSession === null)) {
    return <Navigate to="/sign-in" search={{ redirect: signInRedirect }} />;
  }

  if (orgsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Spinner className="size-8" />
      </div>
    );
  }

  if (clientOrganizations.length === 0) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={LockKeyholeIcon}
          title={t`Acesso não disponível`}
          description={t`Sua conta não está vinculada a nenhum cliente no portal. Se você trabalha no laboratório, use o painel do laboratório; se é cliente, peça um novo convite ao laboratório.`}
        >
          <Button
            onClick={() => {
              window.location.href = `${getWebAppUrl()}/dashboard`;
            }}
          >
            {t`Abrir o painel do laboratório`}
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              await portalSignOut();
              navigate({ to: "/sign-in" });
            }}
          >
            {t`Sair`}
          </Button>
        </PublicStatusCard>
      </PublicShell>
    );
  }

  const activeOrganizationId = activeOrg?.id ?? startup?.organizationId ?? null;
  // Dates are shown in the zone of the laboratory behind the active client
  // organization: set it before the pages under this layout render.
  const labZone = applyPortalLabTimeZone(
    clientOrganizations,
    activeOrganizationId,
  );

  return (
    // Every portal query key is scoped to this id (see portal-query-keys.ts),
    // so one client org's cached data can never be served to another. The
    // live active organization follows the sidebar switcher; until it loads,
    // the organization activated at startup is already the right one.
    <PortalOrgProvider organizationId={activeOrganizationId}>
      <CrossTabOrgSync />
      <SidebarProvider>
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-2 focus:ring-ring"
        >
          {t`Pular para o conteúdo`}
        </a>
        <PortalSidebar />
        <SidebarInset className="[--page-gutter:1rem] md:[--page-gutter:1.5rem] lg:[--page-gutter:2rem]">
          <PortalHeader />
          <main
            id="conteudo"
            tabIndex={-1}
            className="flex-1 space-y-6 px-(--page-gutter) pt-6 pb-10 outline-none lg:pt-8"
          >
            {session.user.name?.trim() ? null : <CompleteProfilePrompt />}
            {/* Remounted when the zone changes: nothing formatted in the
                previous laboratory's zone survives in a memo. */}
            <Outlet key={labZone} />
          </main>
        </SidebarInset>
      </SidebarProvider>
    </PortalOrgProvider>
  );
}
