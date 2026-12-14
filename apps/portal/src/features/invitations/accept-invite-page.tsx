import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  portalSignOut,
  usePortalSession,
} from "@calibra-facil/auth/portal-client";
import type { PortalInvitationSummary } from "@calibra-facil/contracts/portal-client";
import { toast } from "@calibra-facil/ui/toast-facade";
import {
  ExternalLinkIcon,
  MailIcon,
  TriangleAlertIcon,
  UserRoundXIcon,
} from "lucide-react";
import {
  PublicShell,
  PublicStatusCard,
} from "@/features/branding/public-shell";
import { Button } from "@calibra-facil/ui/button";
import { Spinner } from "@calibra-facil/ui/spinner";
import { PortalApiError, retryUnlessClientError } from "@/lib/api-fetch";
import { sanitizePortalRedirect } from "@/lib/auth-redirect";
import { portalInvitationsApi } from "@/lib/portal-clients/invitations";
import { storeActiveAccessId } from "@/lib/portal-access-storage";
import { portalPublicKeys } from "@/lib/portal-keys";
import { removePortalQueries } from "@/lib/portal-query-keys";

function isClientFailure(failure: unknown): boolean {
  return (
    failure instanceof PortalApiError &&
    failure.status >= 400 &&
    failure.status < 500
  );
}

function isWrongRecipient(failure: unknown): boolean {
  return failure instanceof PortalApiError && failure.status === 403;
}

function isOpenInvitation(invitation: PortalInvitationSummary): boolean {
  if (invitation.status !== "pending") return false;
  const expiresAt = Date.parse(invitation.expiresAt);
  return Number.isNaN(expiresAt) || expiresAt > Date.now();
}

function signInHref(token: string): string {
  const redirect = sanitizePortalRedirect(
    `/accept-invite?token=${encodeURIComponent(token)}`,
  );
  return `/sign-in?${new URLSearchParams({ redirect }).toString()}`;
}

function UnavailableInvitation({ signedIn }: { signedIn: boolean }) {
  return (
    <PublicShell>
      <PublicStatusCard
        icon={ExternalLinkIcon}
        title={t`Este convite não está mais disponível`}
        description={t`Ele pode ter expirado, sido cancelado ou já ter sido usado. Peça um novo convite ao laboratório.`}
      >
        {signedIn ? (
          <Button render={<a href="/" />}>{t`Abrir o portal`}</Button>
        ) : (
          <Button render={<a href="/sign-in" />}>{t`Ir para a entrada`}</Button>
        )}
      </PublicStatusCard>
    </PublicShell>
  );
}

function WrongRecipient({ token }: { token: string }) {
  const [signingOut, setSigningOut] = useState(false);

  async function handleSwitchAccount() {
    setSigningOut(true);
    try {
      await portalSignOut();
    } finally {
      window.location.href = signInHref(token);
    }
  }

  return (
    <PublicShell>
      <PublicStatusCard
        icon={UserRoundXIcon}
        tone="warning"
        title={t`Este convite foi enviado para outro e-mail`}
        description={t`Você entrou com um e-mail diferente do convidado. Saia e entre com o e-mail que recebeu o convite.`}
      >
        <Button loading={signingOut} onClick={() => void handleSwitchAccount()}>
          {t`Sair e trocar de e-mail`}
        </Button>
      </PublicStatusCard>
    </PublicShell>
  );
}

function InvitationCard({
  invitation,
  children,
}: {
  invitation: PortalInvitationSummary;
  children: ReactNode;
}) {
  const labName = invitation.labName;
  const targetName = invitation.targetName;
  return (
    <PublicShell>
      <section className="flex w-full flex-col gap-5 rounded-2xl border bg-card p-6 shadow-xs/5 sm:p-8">
        <div className="flex flex-col gap-1.5 text-center">
          <h1 className="text-lg font-semibold tracking-tight text-balance">{t`Você foi convidado para o portal`}</h1>
          <p className="text-sm text-muted-foreground text-pretty">
            <Trans>
              <strong className="font-medium text-foreground">{labName}</strong>{" "}
              convidou você para acompanhar os instrumentos e certificados de{" "}
              <strong className="font-medium text-foreground">
                {targetName}
              </strong>
              .
            </Trans>
          </p>
        </div>
        {children}
      </section>
    </PublicShell>
  );
}

function AcceptInvitation({
  token,
  invitation,
}: {
  token: string;
  invitation: PortalInvitationSummary;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const acceptance = useMutation({
    mutationFn: () => portalInvitationsApi.accept({ params: { id: token } }),
    onSuccess: ({ accessId }) => {
      storeActiveAccessId(accessId);
      removePortalQueries(queryClient, String(accessId));
      queryClient.removeQueries({ queryKey: portalPublicKeys.accesses });
      toast.success(t`Convite aceito`);
      void navigate({ to: "/" });
    },
    onError: (failure) => {
      if (isClientFailure(failure)) return;
      toast.error(t`Não foi possível aceitar o convite. Tente de novo.`);
    },
  });

  if (isWrongRecipient(acceptance.error)) {
    return <WrongRecipient token={token} />;
  }
  if (isClientFailure(acceptance.error)) {
    return <UnavailableInvitation signedIn />;
  }

  return (
    <InvitationCard invitation={invitation}>
      <Button
        className="w-full"
        loading={acceptance.isPending || acceptance.isSuccess}
        onClick={() => acceptance.mutate()}
      >
        {t`Aceitar convite`}
      </Button>
    </InvitationCard>
  );
}

export function AcceptInvitePage({ token }: { token?: string }) {
  const { data: session, isPending: sessionLoading } = usePortalSession();
  const invitationQuery = useQuery({
    queryKey: portalPublicKeys.invitation(token),
    enabled: Boolean(token),
    retry: (failureCount, failure) =>
      retryUnlessClientError(failureCount, failure) && failureCount < 1,
    queryFn: () => portalInvitationsApi.get({ params: { id: token ?? "" } }),
  });
  const invitation = invitationQuery.data;
  const lookupFailure = invitationQuery.error;

  if (!token) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={ExternalLinkIcon}
          tone="critical"
          title={t`Link de convite incompleto`}
          description={t`O link não traz o código do convite. Abra o link do e-mail inteiro ou peça um novo convite ao laboratório.`}
        >
          <Button
            variant="outline"
            render={<a href="/sign-in" />}
          >{t`Ir para a entrada`}</Button>
        </PublicStatusCard>
      </PublicShell>
    );
  }

  if (invitationQuery.isPending || sessionLoading) {
    return (
      <PublicShell>
        <Spinner className="size-6" aria-label={t`Carregando o convite`} />
      </PublicShell>
    );
  }

  if (lookupFailure && !isClientFailure(lookupFailure)) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={TriangleAlertIcon}
          tone="warning"
          title={t`Não foi possível carregar o convite`}
          description={t`O serviço não respondeu. Isso não diz nada sobre o convite: tente de novo em instantes.`}
        >
          <Button
            variant="outline"
            loading={invitationQuery.isFetching}
            onClick={() => void invitationQuery.refetch()}
          >{t`Tentar novamente`}</Button>
        </PublicStatusCard>
      </PublicShell>
    );
  }

  if (!invitation || !isOpenInvitation(invitation)) {
    return <UnavailableInvitation signedIn={Boolean(session)} />;
  }

  if (session) {
    return <AcceptInvitation token={token} invitation={invitation} />;
  }

  return (
    <InvitationCard invitation={invitation}>
      <p className="text-center text-sm text-muted-foreground text-pretty">
        {t`Entre com o e-mail que recebeu o convite. Enviamos um link de acesso; não é preciso senha.`}
      </p>
      <Button className="w-full" render={<a href={signInHref(token)} />}>
        <MailIcon />
        {t`Entrar para aceitar`}
      </Button>
    </InvitationCard>
  );
}
