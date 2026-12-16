import { t } from '@lingui/core/macro'
import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { labAuthClient, useSession } from '@calibra-facil/auth/client'
import { translateAuthErrorMessage } from '@calibra-facil/auth/error-messages'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { AuthShell } from '@/components/auth-shell'
import {
  AuthStatusMessage,
  type AuthStatus,
} from '@/components/auth-status-message'
import { Button } from '@calibra-facil/ui/button'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@calibra-facil/ui/card'
import { Field, FieldGroup, FieldLabel } from '@calibra-facil/ui/field'
import { OTP_CODE_LENGTH, OtpCodeField } from '@/components/otp-code-field'
import { Spinner } from '@calibra-facil/ui/spinner'
import { calibraApi } from '@/utils/api'
import { startDesktopInitialSync } from '@/components/sign-in-form'
import { cn } from '@calibra-facil/ui/utils'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'
import { authKeys } from '@/features/auth/keys'

type ClaimAccountPageProps = {
  token?: string
  error?: string
}

function isWebAuthnSupported() {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'PublicKeyCredential' in window
  )
}

function statusMessage(status: string | undefined) {
  if (status === 'expired') {
    return t`Este link de acesso expirou. Solicite um novo link ao responsável pelo convite.`
  }

  if (status === 'consumed') {
    return t`Este link de acesso já foi utilizado.`
  }

  if (status === 'superseded') {
    return t`Um link mais recente foi enviado para este email. Use o link do email mais recente.`
  }

  if (status === 'email_mismatch') {
    return t`Este link pertence a outro email. Solicite um novo link para a conta correta.`
  }

  if (status === 'invitation_invalid') {
    return t`Este convite não está mais disponível. Solicite um novo convite.`
  }

  if (status === 'membership_missing') {
    return t`Este acesso ainda não está vinculado ao laboratório. Solicite um novo link.`
  }

  if (status === 'user_invalid') {
    return t`Não foi possível validar os dados deste acesso. Solicite um novo link.`
  }

  return t`Este link de acesso é inválido.`
}

export function ClaimAccountPage({ token, error }: ClaimAccountPageProps) {
  const navigate = useNavigate()
  const sessionQuery = useSession()
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(
    error
      ? {
          tone: 'error',
          title: translateUiText(
            translateAuthErrorMessage(error, t`Falha ao configurar acesso.`),
          ),
        }
      : null,
  )
  const [otp, setOtp] = useState('')
  const [otpRequested, setOtpRequested] = useState(false)
  const [isPasskeyLoading, setIsPasskeyLoading] = useState(false)
  const [isMagicLinkLoading, setIsMagicLinkLoading] = useState(false)
  const [isOtpRequesting, setIsOtpRequesting] = useState(false)
  const [isOtpSigningIn, setIsOtpSigningIn] = useState(false)

  const setupQuery = useQuery({
    queryKey: authKeys.labSetup(token),
    queryFn: () => calibraApi.labSetup.get({ params: { token: token ?? '' } }),
    enabled: Boolean(token),
    retry: false,
  })

  const metadata = setupQuery.data
  const webAuthnSupported = isWebAuthnSupported()
  const hasAuthenticatedSession = Boolean(sessionQuery.data?.user)
  const shouldCompleteAuthenticatedClaim =
    hasAuthenticatedSession && !isPasskeyLoading && !isOtpSigningIn

  const completion = useRef<Promise<void> | null>(null)

  async function completeClaim(claimToken: string) {
    const result = await calibraApi.labSetup.complete({
      params: { token: claimToken },
    })

    startDesktopInitialSync()

    if (result.needsOnboarding) {
      navigate({ to: '/onboarding/organization' })
      return
    }

    navigate({ to: '/dashboard' })
  }

  function finishClaim(): Promise<void> {
    if (!token) return Promise.resolve()
    completion.current ??= completeClaim(token).catch((err: unknown) => {
      completion.current = null
      throw err
    })
    return completion.current
  }

  async function handleCreatePasskey() {
    if (!token) return
    if (!webAuthnSupported) {
      setAuthStatus({
        tone: 'info',
        title: t`Passkey indisponível neste navegador`,
        description: t`Use link mágico ou código por email para concluir o acesso.`,
      })
      return
    }

    setAuthStatus(null)
    setIsPasskeyLoading(true)

    try {
      const registration = await labAuthClient.passkey.addPasskey({
        name: 'CalibraFácil',
        context: token,
      })

      if (registration.error) {
        setAuthStatus({
          tone: 'error',
          title: translateUiText(
            translateAuthErrorMessage(
              registration.error.message,
              t`Não foi possível criar a passkey.`,
            ),
          ),
        })
        return
      }

      const signIn = await labAuthClient.signIn.passkey()

      if (signIn.error) {
        setAuthStatus({
          tone: 'info',
          title: translateUiText(
            translateAuthErrorMessage(
              signIn.error.message,
              t`Passkey criada. Entre com a passkey para concluir o acesso.`,
            ),
          ),
        })
        return
      }

      await finishClaim()
    } catch (err) {
      setAuthStatus({
        tone: 'error',
        title:
          err instanceof Error
            ? err.message
            : t`Não foi possível criar a passkey.`,
      })
    } finally {
      setIsPasskeyLoading(false)
    }
  }

  async function handlePasskeySignIn() {
    if (!token) return
    setAuthStatus(null)
    setIsPasskeyLoading(true)

    try {
      const signIn = await labAuthClient.signIn.passkey()

      if (signIn.error) {
        setAuthStatus({
          tone: 'error',
          title: translateUiText(
            translateAuthErrorMessage(
              signIn.error.message,
              t`Não foi possível entrar com a passkey.`,
            ),
          ),
        })
        return
      }

      await finishClaim()
    } catch (err) {
      setAuthStatus({
        tone: 'error',
        title:
          err instanceof Error
            ? err.message
            : t`Não foi possível entrar com a passkey.`,
      })
    } finally {
      setIsPasskeyLoading(false)
    }
  }

  async function handleMagicLink() {
    if (!token) return
    setAuthStatus(null)
    setIsMagicLinkLoading(true)

    try {
      await calibraApi.labSetup.requestMagicLink({ params: { token: token } })
      setAuthStatus({
        tone: 'success',
        title: t`Link de acesso enviado`,
        description: t`Enviamos um link de acesso para o email provisionado.`,
      })
    } catch (err) {
      setAuthStatus({
        tone: 'error',
        title:
          err instanceof Error ? err.message : t`Falha ao enviar link mágico.`,
      })
    } finally {
      setIsMagicLinkLoading(false)
    }
  }

  async function handleRequestOtp() {
    if (!token) return
    setAuthStatus(null)
    setIsOtpRequesting(true)

    try {
      await calibraApi.labSetup.requestOtp({ params: { token: token } })
      setOtpRequested(true)
      setAuthStatus({
        tone: 'success',
        title: t`Código enviado`,
        description: t`Digite o código de 6 dígitos recebido no email provisionado.`,
      })
    } catch (err) {
      setAuthStatus({
        tone: 'error',
        title: err instanceof Error ? err.message : t`Falha ao enviar código.`,
      })
    } finally {
      setIsOtpRequesting(false)
    }
  }

  async function handleOtpSignIn(event?: React.FormEvent) {
    event?.preventDefault()
    if (!metadata?.email || isOtpSigningIn) return
    setAuthStatus(null)
    setIsOtpSigningIn(true)

    try {
      const result = await labAuthClient.signIn.emailOtp({
        email: metadata.email,
        otp,
      })

      if (result.error) {
        setAuthStatus({
          tone: 'error',
          title: translateUiText(
            translateAuthErrorMessage(
              result.error.message,
              t`Código inválido.`,
            ),
          ),
        })
        return
      }

      await finishClaim()
    } catch (err) {
      setAuthStatus({
        tone: 'error',
        title: err instanceof Error ? err.message : t`Falha ao validar código.`,
      })
    } finally {
      setIsOtpSigningIn(false)
    }
  }

  if (!token) {
    return <ClaimUnavailable message={t`Link de acesso não informado.`} />
  }

  if (setupQuery.isPending) {
    return (
      <ClaimShell>
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={1}>
              {t`Carregando acesso`}
            </CardTitle>
            <CardDescription>
              {t`Verificando o link de configuração.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Spinner />
          </CardContent>
        </Card>
      </ClaimShell>
    )
  }

  if (setupQuery.isError || metadata?.status !== 'ready') {
    return (
      <ClaimUnavailable
        message={statusMessage(metadata?.status)}
        detail={
          setupQuery.error instanceof Error ? setupQuery.error.message : null
        }
      />
    )
  }

  const organizationName = metadata.organizationName ?? ''
  const email = metadata.email ?? ''
  const passkeyEnrollmentOpen = metadata.passkeyEnrollmentOpen !== false

  return (
    <ClaimShell>
      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={1}>
            {t`Configurar acesso`}
          </CardTitle>
          <CardDescription>
            {t`${organizationName} preparou uma conta para ${email}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {authStatus ? <AuthStatusMessage status={authStatus} /> : null}

          {shouldCompleteAuthenticatedClaim ? (
            <AuthenticatedClaimCompletion
              onComplete={finishClaim}
              onError={(err) =>
                setAuthStatus({
                  tone: 'error',
                  title:
                    err instanceof Error
                      ? err.message
                      : t`Não foi possível concluir o acesso.`,
                })
              }
            />
          ) : null}

          {!webAuthnSupported ? (
            <div className="rounded-md border p-3 text-sm text-muted-foreground">
              {t`Este navegador não oferece passkeys neste contexto. Use um dos métodos por email abaixo.`}
            </div>
          ) : null}

          {!passkeyEnrollmentOpen ? (
            <div className="rounded-md border p-3 text-sm text-muted-foreground">
              {t`Esta conta já tem uma forma de entrar. Use a sua passkey ou receba um link por email para concluir o acesso.`}
            </div>
          ) : null}

          <FieldGroup>
            <Field>
              {passkeyEnrollmentOpen ? (
                <Button
                  type="button"
                  onClick={handleCreatePasskey}
                  disabled={isPasskeyLoading || !webAuthnSupported}
                >
                  {isPasskeyLoading ? (
                    <>
                      <Spinner className="mr-2" />
                      {t`Criando passkey...`}
                    </>
                  ) : (
                    t`Criar passkey e acessar`
                  )}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={handlePasskeySignIn}
                  disabled={isPasskeyLoading || !webAuthnSupported}
                >
                  {isPasskeyLoading ? (
                    <>
                      <Spinner className="mr-2" />
                      {t`Entrando...`}
                    </>
                  ) : (
                    t`Entrar com passkey`
                  )}
                </Button>
              )}
            </Field>

            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleMagicLink}
                disabled={isMagicLinkLoading}
              >
                {isMagicLinkLoading ? (
                  <>
                    <Spinner className="mr-2" />
                    {t`Enviando...`}
                  </>
                ) : (
                  t`Receber link de acesso`
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleRequestOtp}
                disabled={isOtpRequesting}
              >
                {isOtpRequesting ? (
                  <>
                    <Spinner className="mr-2" />
                    {t`Enviando...`}
                  </>
                ) : (
                  t`Receber código`
                )}
              </Button>
            </div>

            {otpRequested ? (
              <form className="flex flex-col gap-3" onSubmit={handleOtpSignIn}>
                <Field>
                  <FieldLabel htmlFor="claim-otp">{t`Código recebido`}</FieldLabel>
                  <OtpCodeField
                    id="claim-otp"
                    value={otp}
                    onChange={setOtp}
                    onComplete={() => void handleOtpSignIn()}
                    disabled={isOtpSigningIn}
                    autoFocus
                    aria-label={t`Código recebido`}
                  />
                </Field>
                <Button
                  type="submit"
                  disabled={isOtpSigningIn || otp.length < OTP_CODE_LENGTH}
                >
                  {isOtpSigningIn ? t`Validando...` : t`Entrar com código`}
                </Button>
              </form>
            ) : null}
          </FieldGroup>
        </CardContent>
      </Card>
    </ClaimShell>
  )
}

function AuthenticatedClaimCompletion({
  onComplete,
  onError,
}: {
  onComplete: () => Promise<void>
  onError: (err: unknown) => void
}) {
  const [isCompleting, setIsCompleting] = useState(true)

  useMountEffect(() => {
    let isActive = true

    onComplete()
      .catch((err: unknown) => {
        if (isActive) onError(err)
      })
      .finally(() => {
        if (isActive) setIsCompleting(false)
      })

    return () => {
      isActive = false
    }
  })

  if (!isCompleting) return null

  return (
    <div className="flex items-center gap-2 rounded-md border p-3 text-sm text-muted-foreground">
      <Spinner />
      {t`Concluindo acesso...`}
    </div>
  )
}

function ClaimUnavailable({
  message,
  detail,
}: {
  message: string
  detail?: string | null
}) {
  return (
    <ClaimShell>
      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={1}>
            {t`Acesso indisponível`}
          </CardTitle>
          <CardDescription>{message}</CardDescription>
        </CardHeader>
        {detail ? (
          <CardContent>
            <div className="rounded-md border p-3 text-sm text-muted-foreground">
              {detail}
            </div>
          </CardContent>
        ) : null}
        <CardFooter>
          <Link to="/sign-in" className={cn(buttonVariants(), 'w-full')}>
            {t`Ir para login`}
          </Link>
        </CardFooter>
      </Card>
    </ClaimShell>
  )
}

function ClaimShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthShell>
      <div className="w-full max-w-md">{children}</div>
    </AuthShell>
  )
}
