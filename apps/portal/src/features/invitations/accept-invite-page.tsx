import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { portalAuthClient, usePortalSession } from "@calibra-facil/auth/client";
import { translateAuthErrorMessage } from "@calibra-facil/auth/error-messages";
import { toast } from "@calibra-facil/ui/toast-facade";
import {
  CircleCheckIcon,
  ClockIcon,
  ExternalLinkIcon,
  MailIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@calibra-facil/ui/alert";
import {
  PublicShell,
  PublicStatusCard,
} from "@/features/branding/public-shell";
import { Button } from "@calibra-facil/ui/button";
import { Input } from "@calibra-facil/ui/input";
import { Label } from "@calibra-facil/ui/label";
import { Spinner } from "@calibra-facil/ui/spinner";
import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";
import { invitationLookupResponseSchema } from "@calibra-facil/contracts/portal-client";
import {
  PortalApiError,
  fetchPortalJson,
  retryUnlessClientError,
} from "@/lib/api-fetch";
import { portalPublicKeys } from "@/lib/portal-keys";

type InvitationData = {
  id: string;
  email: string;
  organizationName: string;
  organizationSlug: string;
  inviterEmail: string;
  status: string;
  expiresAt: Date;
};

function LoggedInInviteAcceptance({
  invitation,
}: {
  invitation: InvitationData;
}) {
  const organizationsQuery = useQuery({
    queryKey: portalPublicKeys.acceptInviteOrganization(
      invitation.organizationSlug,
    ),
    queryFn: async () => {
      const orgsResult = await portalAuthClient.organization.list();
      return orgsResult.data ?? [];
    },
  });

  if (organizationsQuery.isPending) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={MailIcon}
          title={t`Verificando o convite…`}
          description={t`Só um instante: estamos conferindo o seu acesso.`}
        >
          <Spinner className="mx-auto size-6" />
        </PublicStatusCard>
      </PublicShell>
    );
  }

  const isMember = (organizationsQuery.data ?? []).some(
    (org) => org.slug === invitation.organizationSlug,
  );

  if (isMember) {
    return <InviteMemberRedirectOnMount />;
  }

  return <InviteAutoAcceptOnMount invitation={invitation} />;
}

function InviteMemberRedirectOnMount() {
  const navigate = useNavigate();

  useMountEffect(() => {
    toast.success(t`Você já é membro desta organização!`);
    navigate({ to: "/" });
  });

  return (
    <PublicShell>
      <PublicStatusCard
        icon={CircleCheckIcon}
        tone="ok"
        title={t`Você já tem acesso`}
        description={t`Você já faz parte desta empresa no portal. Abrindo o painel…`}
      />
    </PublicShell>
  );
}

// React StrictMode mounts components twice in development. Share one accept
// request per invitation so the two mounts do not race each other into a
// duplicate membership insert. A failed request is dropped so a retry can run.
const acceptRequests = new Map<
  string,
  ReturnType<typeof portalAuthClient.organization.acceptInvitation>
>();

function acceptInvitationOnce(invitationId: string) {
  const pending = acceptRequests.get(invitationId);
  if (pending) return pending;

  const request = portalAuthClient.organization.acceptInvitation({
    invitationId,
  });
  acceptRequests.set(invitationId, request);
  void request.then(
    (result) => {
      if (result.error) acceptRequests.delete(invitationId);
    },
    () => acceptRequests.delete(invitationId),
  );
  return request;
}

function InviteAutoAcceptOnMount({
  invitation,
}: {
  invitation: InvitationData;
}) {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useMountEffect(() => {
    let cancelled = false;

    void (async () => {
      const result = await acceptInvitationOnce(invitation.id);

      if (cancelled) return;

      if (result.error) {
        if (
          result.error.message?.includes("already") ||
          result.error.code === "ALREADY_MEMBER" ||
          result.error.code === "INVITATION_NOT_FOUND"
        ) {
          toast.success(t`Você já é membro desta organização!`);
          navigate({ to: "/" });
          return;
        }

        const message = translateAuthErrorMessage(
          result.error.message,
          t`Erro ao aceitar convite`,
        );
        setError(message);
        toast.error(message);
        return;
      }

      toast.success(t`Convite aceito com sucesso!`);
      navigate({ to: "/" });
    })();

    return () => {
      cancelled = true;
    };
  });

  return (
    <PublicShell>
      <PublicStatusCard
        icon={error ? TriangleAlertIcon : MailIcon}
        tone={error ? "critical" : "neutral"}
        title={
          error
            ? t`Não foi possível aceitar o convite`
            : t`Aceitando o convite…`
        }
        description={
          error ?? t`Só um instante: estamos liberando o seu acesso.`
        }
      >
        {error ? (
          <Button render={<a href="/sign-in" />}>{t`Ir para a entrada`}</Button>
        ) : (
          <Spinner className="mx-auto size-6" />
        )}
      </PublicStatusCard>
    </PublicShell>
  );
}

/** The API says there is no such invitation. */
function isInviteNotFound(failure: unknown): boolean {
  return failure instanceof PortalApiError && failure.status === 404;
}

/** The API answered and refused (a 4xx other than 404): the link is bad or spent. */
function isInviteRejected(failure: unknown): boolean {
  return (
    failure instanceof PortalApiError &&
    failure.status >= 400 &&
    failure.status < 500
  );
}

export function AcceptInvitePage({ token }: { token?: string }) {
  const { data: session, isPending: sessionLoading } = usePortalSession();

  const [submitting, setSubmitting] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const invitationQuery = useQuery({
    queryKey: portalPublicKeys.invitation(token),
    // No token, nothing to ask: the page says so at once instead of
    // retrying a request that was never made.
    enabled: Boolean(token),
    // A 4xx answer will not change; a server failure gets one more try, not
    // seven seconds of spinner.
    retry: (failureCount, failure) =>
      retryUnlessClientError(failureCount, failure) && failureCount < 1,
    queryFn: async (): Promise<InvitationData> => {
      const data = await fetchPortalJson(
        `/api/invitations/${token}`,
        invitationLookupResponseSchema,
        { errorMessage: t`Convite inválido ou expirado.` },
      );
      return {
        id: data.id,
        email: data.email,
        organizationName: data.organizationName,
        organizationSlug: data.organizationSlug,
        inviterEmail: data.inviterEmail || "",
        status: data.status,
        expiresAt: new Date(data.expiresAt),
      };
    },
  });
  const invitation = invitationQuery.data;
  const lookupFailure = invitationQuery.error;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!invitation || !token) return;

    setSubmitting(true);

    try {
      const callbackURL =
        typeof window !== "undefined"
          ? new URL(
              `/accept-invite?token=${token}`,
              window.location.origin,
            ).toString()
          : `/accept-invite?token=${token}`;
      const result = await portalAuthClient.signIn.magicLink({
        email: invitation.email,
        callbackURL,
        newUserCallbackURL: callbackURL,
        errorCallbackURL:
          typeof window !== "undefined"
            ? `${window.location.origin}/sign-in?error=magic-link`
            : undefined,
      });

      if (result.error) {
        toast.error(
          translateAuthErrorMessage(
            result.error.message,
            t`Erro ao enviar link de acesso`,
          ),
        );
        setSubmitting(false);
        return;
      }

      setLinkSent(true);
      toast.success(t`Link de acesso enviado`);
    } catch {
      toast.error(t`Erro ao enviar link de acesso`);
    } finally {
      setSubmitting(false);
    }
  };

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

  if (lookupFailure && isInviteNotFound(lookupFailure)) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={ExternalLinkIcon}
          title={t`Convite não encontrado`}
          description={t`O convite que você tentou abrir não existe ou expirou. Peça um novo ao laboratório.`}
        />
      </PublicShell>
    );
  }

  // A server or network failure says nothing about the invitation: it is a
  // retry, never "inválido ou expirado".
  if (lookupFailure && !isInviteRejected(lookupFailure)) {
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

  if (lookupFailure) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={TriangleAlertIcon}
          tone="critical"
          title={t`Convite indisponível`}
          description={lookupFailure.message}
        >
          <Button
            variant="outline"
            render={<a href="/sign-in" />}
          >{t`Ir para a entrada`}</Button>
        </PublicStatusCard>
      </PublicShell>
    );
  }

  if (!invitation) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={ExternalLinkIcon}
          title={t`Convite não encontrado`}
          description={t`O convite que você tentou abrir não existe ou expirou. Peça um novo ao laboratório.`}
        />
      </PublicShell>
    );
  }

  if (invitation.status !== "pending") {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={CircleCheckIcon}
          title={t`Convite já utilizado`}
          description={t`Este convite já foi aceito ou cancelado. Se já tem acesso, entre com o seu e-mail.`}
        >
          <Button render={<a href="/sign-in" />}>{t`Ir para a entrada`}</Button>
        </PublicStatusCard>
      </PublicShell>
    );
  }

  if (new Date() > invitation.expiresAt) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={ClockIcon}
          tone="warning"
          title={t`Convite expirado`}
          description={t`Este convite expirou. Peça um novo convite ao laboratório.`}
        />
      </PublicShell>
    );
  }

  // If user is logged in with matching email, show accepting state
  if (session) {
    if (
      session.user.email.trim().toLowerCase() !==
      invitation.email.trim().toLowerCase()
    ) {
      return (
        <PublicShell>
          <PublicStatusCard
            icon={TriangleAlertIcon}
            tone="warning"
            title={t`Este convite é para outro e-mail`}
            description={t`O convite foi enviado para ${{ email: invitation.email }}, mas você entrou como ${{ sessionEmail: session.user.email }}. Saia e entre com o e-mail do convite.`}
          />
        </PublicShell>
      );
    }

    return <LoggedInInviteAcceptance invitation={invitation} />;
  }

  // New users receive a magic link, then return here authenticated.
  const organizationName = invitation.organizationName;
  return (
    <PublicShell>
      <section className="flex w-full flex-col gap-5 rounded-2xl border bg-card p-6 shadow-xs/5 sm:p-8">
        <div className="flex flex-col gap-1.5 text-center">
          <h1 className="text-lg font-semibold tracking-tight text-balance">{t`Você foi convidado para o portal`}</h1>
          <p className="text-sm text-muted-foreground text-pretty">
            <Trans>
              Acompanhe os instrumentos e certificados de{" "}
              <strong className="font-medium text-foreground">
                {organizationName}
              </strong>
              . Enviamos um link de acesso para o seu e-mail; não é preciso
              senha.
            </Trans>
          </p>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">{t`E-mail`}</Label>
            <Input id="email" type="email" value={invitation.email} disabled />
          </div>

          {linkSent ? (
            <Alert variant="success">
              <AlertTitle>{t`Confira seu e-mail`}</AlertTitle>
              <AlertDescription>{t`Abra o link que enviamos para concluir o convite.`}</AlertDescription>
            </Alert>
          ) : null}

          <Button type="submit" className="w-full" loading={submitting}>
            {linkSent ? t`Enviar novo link` : t`Receber link de acesso`}
          </Button>
        </form>
      </section>
    </PublicShell>
  );
}
