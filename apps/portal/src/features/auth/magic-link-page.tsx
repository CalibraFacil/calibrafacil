import { t } from "@lingui/core/macro";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLinkIcon } from "lucide-react";
import {
  PublicShell,
  PublicStatusCard,
} from "@/features/branding/public-shell";
import { Avatar, AvatarFallback, AvatarImage } from "@calibra-facil/ui/avatar";
import { Button } from "@calibra-facil/ui/button";
import { Spinner } from "@calibra-facil/ui/spinner";
import {
  magicLinkPreviewResponseSchema,
  type MagicLinkPreviewResponse,
} from "@calibra-facil/contracts/portal-client";
import {
  fetchPortalResponse,
  getApiBaseUrl,
  readPortalJsonResult,
} from "@/lib/api-fetch";
import { sanitizePortalRedirect } from "@/lib/auth-redirect";
import { portalPublicKeys } from "@/lib/portal-keys";
import { initialsOf } from "@calibra-facil/shared/initials";

type MagicLinkPreview = MagicLinkPreviewResponse;

export function invitationIdOf(callbackURL: string | undefined): string | null {
  if (!callbackURL) return null;
  try {
    const url = new URL(callbackURL, "http://portal.invalid");
    return url.pathname === "/accept-invite"
      ? url.searchParams.get("token") || null
      : null;
  } catch {
    return null;
  }
}

async function fetchPreview(
  token: string,
  invitationId: string | null,
): Promise<MagicLinkPreview> {
  const params = new URLSearchParams({ surface: "portal", token });
  if (invitationId) params.set("invitation", invitationId);
  const response = await fetchPortalResponse(
    `/api/magic-link/preview?${params.toString()}`,
  );
  if (!response.ok) return { found: false };
  const parsed = await readPortalJsonResult(
    response,
    magicLinkPreviewResponseSchema,
  );
  return parsed.success ? parsed.data : { found: false };
}

function isFoundPreview(
  value: MagicLinkPreview | undefined,
): value is Extract<MagicLinkPreview, { found: true }> {
  return value?.found === true;
}

export function magicLinkVerifyUrl(
  token: string,
  callbackURL: string | undefined,
  origin: string,
): string {
  const verifyUrl = new URL(
    "/api/auth/portal/magic-link/verify",
    getApiBaseUrl(),
  );
  verifyUrl.searchParams.set("token", token);
  if (callbackURL) verifyUrl.searchParams.set("callbackURL", callbackURL);
  const errorUrl = new URL("/sign-in", origin);
  errorUrl.searchParams.set("error", "magic-link");
  const redirect = sanitizePortalRedirect(callbackURL);
  if (redirect !== "/") errorUrl.searchParams.set("redirect", redirect);
  verifyUrl.searchParams.set("errorCallbackURL", errorUrl.toString());
  return verifyUrl.toString();
}

export function MagicLinkPage({
  token,
  callbackURL,
}: {
  token?: string;
  callbackURL?: string;
}) {
  const [entering, setEntering] = useState(false);

  const invitationId = invitationIdOf(callbackURL);
  const previewQuery = useQuery({
    queryKey: portalPublicKeys.magicLinkPreview(token, invitationId),
    queryFn: () => fetchPreview(token ?? "", invitationId),
    enabled: Boolean(token),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

  function handleEnter() {
    if (!token) return;
    setEntering(true);
    window.location.href = magicLinkVerifyUrl(
      token,
      callbackURL,
      window.location.origin,
    );
  }

  if (!token) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={ExternalLinkIcon}
          title={t`Link inválido`}
          description={t`Este link de acesso está incompleto. Peça um novo link na tela de entrada.`}
        >
          <Button render={<a href="/sign-in" />}>{t`Ir para a entrada`}</Button>
        </PublicStatusCard>
      </PublicShell>
    );
  }

  const preview = isFoundPreview(previewQuery.data) ? previewQuery.data : null;
  const loading = previewQuery.isLoading;

  return (
    <PublicShell
      footer={t`Confirme que foi você para concluir o acesso. Este link é de uso único e expira em alguns minutos.`}
    >
      <section className="flex w-full flex-col items-center gap-5 rounded-2xl border bg-card p-6 text-center shadow-xs/5 sm:p-8">
        <Avatar className="size-16 rounded-2xl">
          {preview?.image ? (
            <AvatarImage src={preview.image} alt={preview.name} />
          ) : null}
          <AvatarFallback className="rounded-2xl bg-primary/10 text-lg font-semibold text-primary">
            {preview ? (
              initialsOf(preview.name)
            ) : (
              <Spinner className="size-5" />
            )}
          </AvatarFallback>
        </Avatar>
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">
            {t`Bem-vindo de volta`}
          </p>
          <h1 className="text-lg font-semibold tracking-tight text-balance">
            {loading
              ? t`Preparando seu acesso…`
              : (preview?.name ?? t`Entrar no portal`)}
          </h1>
          {preview ? (
            <p className="text-sm text-muted-foreground">{preview.email}</p>
          ) : null}
        </div>

        {preview?.organizationName ? (
          <div className="flex w-full items-center gap-3 rounded-xl border bg-background px-3 py-2.5 text-left">
            {preview.organizationLogo ? (
              <img
                src={preview.organizationLogo}
                alt=""
                className="size-9 shrink-0 rounded-md object-contain"
              />
            ) : (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-sm font-semibold text-primary">
                {initialsOf(preview.organizationName)}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{t`Empresa`}</p>
              <p className="truncate text-sm font-medium">
                {preview.organizationName}
              </p>
            </div>
          </div>
        ) : null}

        <Button
          className="w-full"
          size="lg"
          onClick={handleEnter}
          loading={entering}
        >
          {t`Entrar no portal`}
        </Button>
      </section>
    </PublicShell>
  );
}
