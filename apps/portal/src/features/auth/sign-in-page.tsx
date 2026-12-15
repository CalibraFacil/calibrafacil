import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Suspense, lazy, useState } from "react";
import { portalAuthClient } from "@calibra-facil/auth/portal-client";
import { translateAuthErrorMessage } from "@calibra-facil/auth/error-messages";
import { BrandLockup } from "@/features/branding/brand";
import { Button } from "@calibra-facil/ui/button";
import { Input } from "@calibra-facil/ui/input";
import { Label } from "@calibra-facil/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@calibra-facil/ui/alert";
import { useIsLargeScreen } from "@/hooks/use-large-screen";
import { sanitizePortalRedirect } from "@/lib/auth-redirect";
import { hasLegacyPortalSelection } from "@/lib/portal-access-storage";
import { LanguageSelect } from "./language-select";

const SignInShaderPanel = lazy(() =>
  import("@/components/sign-in-shader-panel").then((module) => ({
    default: module.SignInShaderPanel,
  })),
);

export function SignInPage({
  redirect,
  magicLinkError,
}: {
  redirect?: string;
  magicLinkError?: string;
}) {
  const isLargeScreen = useIsLargeScreen();

  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [signedOutByUpdate] = useState(hasLegacyPortalSelection);
  const safeRedirect = sanitizePortalRedirect(redirect);
  const showLinkNotice = Boolean(magicLinkError) && !error && !sentTo;
  const showUpdateNotice = signedOutByUpdate && !showLinkNotice && !sentTo;

  function getCallbackURL() {
    if (typeof window === "undefined") return safeRedirect;

    return new URL(safeRedirect, window.location.origin).toString();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    const normalizedEmail = email.trim().toLowerCase();
    const { error } = await portalAuthClient.signIn.magicLink({
      email: normalizedEmail,
      callbackURL: getCallbackURL(),
      errorCallbackURL:
        typeof window !== "undefined"
          ? `${window.location.origin}/sign-in?error=magic-link`
          : undefined,
    });

    setIsLoading(false);

    if (error) {
      setError(
        translateAuthErrorMessage(
          error.message,
          t`Falha ao enviar link de acesso`,
        ),
      );
      return;
    }

    setSentTo(normalizedEmail);
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex flex-1 items-center justify-center">
          <form
            onSubmit={handleSubmit}
            className="flex w-full max-w-sm flex-col gap-6"
          >
            <div className="flex flex-col items-center gap-4 text-center">
              <BrandLockup markClassName="h-10" textClassName="text-xl" />
              <div className="flex flex-col gap-1.5">
                <h1 className="text-xl font-semibold tracking-tight">
                  {t`Portal do cliente`}
                </h1>
                <p className="text-sm text-muted-foreground text-pretty">
                  {t`Certificados, vencimentos e solicitações dos seus instrumentos. Entre com o e‑mail cadastrado pelo laboratório.`}
                </p>
              </div>
            </div>

            {showLinkNotice ? (
              <Alert variant="warning">
                <AlertTitle>{t`Este link expirou ou já foi usado`}</AlertTitle>
                <AlertDescription>
                  {t`Informe seu e-mail abaixo para receber um novo link de acesso.`}
                </AlertDescription>
              </Alert>
            ) : null}

            {showUpdateNotice ? (
              <Alert variant="info">
                <AlertTitle>{t`Atualizamos o acesso ao portal`}</AlertTitle>
                <AlertDescription>
                  {t`Entre novamente com o seu e-mail; seus clientes e documentos continuam os mesmos.`}
                </AlertDescription>
              </Alert>
            ) : null}

            {error ? (
              <Alert variant="error">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            {sentTo ? (
              <Alert variant="success">
                <AlertTitle>{t`Confira seu e-mail`}</AlertTitle>
                <AlertDescription>
                  <p>
                    <Trans>
                      Enviamos um link de acesso para{" "}
                      <strong className="font-medium text-foreground">
                        {sentTo}
                      </strong>
                      . Ele expira em poucos minutos.
                    </Trans>
                  </p>
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-2">
              <Label htmlFor="email">{t`E-mail`}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder={t`voce@empresa.com.br`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="flex flex-col gap-2">
              <Button type="submit" loading={isLoading}>
                {sentTo ? t`Enviar novo link` : t`Receber link de acesso`}
              </Button>

              {sentTo ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSentTo(null);
                    setError(null);
                  }}
                >
                  {t`Usar outro e-mail`}
                </Button>
              ) : null}
            </div>

            <p className="text-center text-sm text-muted-foreground text-balance">
              {t`Ainda não tem acesso? Peça um convite ao laboratório que calibra seus instrumentos.`}
            </p>
          </form>
        </div>
        <footer className="flex flex-wrap items-center justify-center gap-4">
          <LanguageSelect />
          <a
            href="/privacy"
            className="text-muted-foreground text-sm underline-offset-4 hover:underline"
          >
            {t`Privacidade`}
          </a>
        </footer>
      </div>

      <div aria-hidden="true" className="hidden p-3 lg:block">
        {isLargeScreen ? (
          <Suspense
            fallback={
              <div className="size-full rounded-3xl bg-linear-to-br from-[#1447E6] via-[#2B6AF3] to-[#4F46E5]" />
            }
          >
            <SignInShaderPanel />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}
