import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { BuildingIcon, FingerprintPatternIcon } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { labAuthClient, signIn } from '@calibra-facil/auth/client'
import { translateAuthErrorMessage } from '@calibra-facil/auth/error-messages'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { useCountdown } from '@/hooks/use-countdown'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'
import { clearDesktopSignedOut } from '@/runtime/desktop-auth'
import { cn } from '@calibra-facil/ui/utils'
import { sanitizeLabRedirect } from '@/lib/auth-redirect'
import { startSsoSignIn } from '@/lib/sso-sign-in'
import {
  AuthStatusMessage,
  type AuthStatus,
} from '@/components/auth-status-message'
import { Button } from '@calibra-facil/ui/button'
import { Field, FieldGroup } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Separator } from '@calibra-facil/ui/separator'
import { OTP_CODE_LENGTH } from '@/components/otp-code-field'
import {
  SignInCodeStep,
  type SignInCodeStatus,
} from '@/components/sign-in-code-step'

/**
 * Matches the emailOTP rate limit (5 requests / 60s) with room to spare. The
 * access link uses the same pause: both send an email to the same inbox.
 */
const RESEND_COOLDOWN_SECONDS = 30

/** Rejections that retyping the same code cannot fix. */
const NEEDS_FRESH_CODE = new Set(['otp_expired', 'too_many_attempts'])

function needsFreshCode(message: string | null | undefined) {
  return NEEDS_FRESH_CODE.has(message?.trim().toLowerCase() ?? '')
}

/**
 * A beat between "code accepted" and the redirect, so the confirmation is seen
 * instead of the page vanishing mid-keystroke.
 */
const VERIFIED_HOLD_MS = 450

interface SignInFormProps extends React.ComponentProps<'form'> {
  redirect?: string
  /** Opens the SSO form (the laboratory's slug and an e-mail hint). */
  onSwitchToSso?: () => void
  /**
   * The instance's own identity provider, by name: one button that signs in
   * through it with no slug or e-mail (`SSO_DEFAULT_ORGANIZATION`).
   */
  instanceSsoProviderName?: string
  /** A message the page opens with (why the last SSO sign-in failed). */
  initialStatus?: AuthStatus
}

export function SignInForm({
  className,
  redirect,
  onSwitchToSso,
  instanceSsoProviderName,
  initialStatus,
  ...props
}: SignInFormProps) {
  const navigate = useNavigate()
  const prefersReducedMotion = useReducedMotion()
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [linkSent, setLinkSent] = useState(false)
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(
    initialStatus ?? null,
  )
  const [isLoading, setIsLoading] = useState(false)
  const [isMagicLinkLoading, setIsMagicLinkLoading] = useState(false)
  const [isInstanceSsoLoading, setIsInstanceSsoLoading] = useState(false)
  const [isOtpRequesting, setIsOtpRequesting] = useState(false)
  const [otp, setOtp] = useState('')
  const [otpStatus, setOtpStatus] = useState<SignInCodeStatus>('idle')
  const [otpError, setOtpError] = useState<string | null>(null)
  const [otpErrorNonce, setOtpErrorNonce] = useState(0)
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null)

  const resendCooldown = useCountdown()
  const linkCooldown = useCountdown()
  const otpInputRef = useRef<HTMLInputElement>(null)
  const emailInputRef = useRef<HTMLInputElement>(null)
  const deferredRef = useRef<Array<ReturnType<typeof setTimeout>>>([])

  const isCodeStep = codeSentTo !== null
  const linkSeconds = linkCooldown.secondsLeft
  const safeRedirect = sanitizeLabRedirect(redirect)

  useMountEffect(() => () => {
    for (const handle of deferredRef.current) clearTimeout(handle)
    deferredRef.current = []
  })

  function defer(callback: () => void, delayMs: number) {
    deferredRef.current.push(setTimeout(callback, delayMs))
  }

  // Conditional-UI autofill: when the browser supports conditional mediation,
  // pre-arm a passkey request on mount so the email field (autoComplete
  // "username webauthn") surfaces saved passkeys / lets password managers fill.
  // This is what makes Apple, Google, 1Password and Bitwarden actually prompt on
  // page load. Best-effort: cancellations/absence of credentials are ignored.
  useMountEffect(() => {
    let isActive = true

    void (async () => {
      try {
        if (
          typeof window === 'undefined' ||
          !window.isSecureContext ||
          !window.PublicKeyCredential ||
          typeof window.PublicKeyCredential.isConditionalMediationAvailable !==
            'function'
        ) {
          return
        }

        const available =
          await window.PublicKeyCredential.isConditionalMediationAvailable()
        if (!isActive || !available) return

        const result = await labAuthClient.signIn.passkey({ autoFill: true })
        if (!isActive || !result || result.error) return

        clearDesktopSignedOut()
        startDesktopInitialSync()
        navigate({ to: safeRedirect })
      } catch {
        // Conditional UI is best-effort; ignore failures/cancellations.
      }
    })()

    return () => {
      isActive = false
    }
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    // Enter inside the code field must verify the code, not fire the passkey
    // prompt that owns this form's submit in the first step.
    if (isCodeStep) {
      await handleOtpSignIn(otp)
      return
    }

    // Enter in the email field takes the fast path: a code by email. The
    // passkey has its own button and the browser's autofill prompt.
    await handleRequestOtp()
  }

  /**
   * The email methods (code and link) need a valid address; say so on the
   * field instead of greying the buttons out. One check for both paths: the
   * form is `noValidate`, so Enter does not get the browser's bubble while
   * the link button gets this message.
   */
  function requireEmail(): boolean {
    const error = !email.trim()
      ? t`Informe seu email para receber o acesso.`
      : emailInputRef.current?.validity.typeMismatch
        ? t`Informe um email válido, como voce@laboratorio.com.br.`
        : null
    setEmailError(error)
    if (!error) return true
    setAuthStatus(null)
    emailInputRef.current?.focus()
    return false
  }

  async function handleInstanceSsoSignIn() {
    setAuthStatus(null)
    setIsInstanceSsoLoading(true)
    // On success the browser is leaving for the provider: keep the spinner.
    if (await startSsoSignIn({ redirect })) return

    setIsInstanceSsoLoading(false)
    setAuthStatus({
      tone: 'error',
      title: t`Falha ao iniciar login via SSO`,
    })
  }

  async function handlePasskeySignIn() {
    setAuthStatus(null)
    setIsLoading(true)

    try {
      const result = await labAuthClient.signIn.passkey()

      if (result.error) {
        setAuthStatus({
          tone: 'error',
          title: translateUiText(
            translateAuthErrorMessage(
              result.error.message,
              t`Não foi possível entrar com passkey.`,
            ),
          ),
        })
        return
      }

      clearDesktopSignedOut()
      startDesktopInitialSync()
      navigate({ to: safeRedirect })
    } catch {
      setAuthStatus({
        tone: 'error',
        title: t`Não foi possível entrar com passkey.`,
      })
    } finally {
      setIsLoading(false)
    }
  }

  async function handleMagicLinkSignIn() {
    if (!requireEmail()) return
    setAuthStatus(null)
    setIsMagicLinkLoading(true)

    try {
      const callbackURL = `${window.location.origin}${safeRedirect}`
      const { error: magicLinkError } = await signIn.magicLink({
        email,
        callbackURL,
        errorCallbackURL: `${window.location.origin}/sign-in`,
      })

      if (magicLinkError) {
        setAuthStatus({
          tone: 'error',
          title: translateUiText(
            translateAuthErrorMessage(
              magicLinkError.message,
              t`Não foi possível enviar o link mágico.`,
            ),
          ),
        })
        return
      }

      setAuthStatus({
        tone: 'success',
        title: t`Link de acesso solicitado`,
        description: t`Se o email tiver acesso ao laboratório, enviaremos o link em instantes.`,
      })
      setLinkSent(true)
      linkCooldown.start(RESEND_COOLDOWN_SECONDS)
    } catch {
      setAuthStatus({
        tone: 'error',
        title: t`Falha ao solicitar link mágico.`,
      })
    } finally {
      setIsMagicLinkLoading(false)
    }
  }

  async function handleRequestOtp() {
    if (!requireEmail()) return
    setAuthStatus(null)
    setIsOtpRequesting(true)

    try {
      const { error: otpRequestError } =
        await labAuthClient.emailOtp.sendVerificationOtp({
          email,
          type: 'sign-in',
        })

      if (otpRequestError) {
        setAuthStatus({
          tone: 'error',
          title: translateUiText(
            translateAuthErrorMessage(
              otpRequestError.message,
              t`Falha ao enviar código.`,
            ),
          ),
        })
        return
      }

      setOtp('')
      setOtpError(null)
      setOtpStatus('idle')
      setCodeSentTo(email)
      resendCooldown.start(RESEND_COOLDOWN_SECONDS)
    } catch {
      setAuthStatus({
        tone: 'error',
        title: t`Falha ao solicitar código.`,
      })
    } finally {
      setIsOtpRequesting(false)
    }
  }

  function handleChangeEmail() {
    setCodeSentTo(null)
    setOtp('')
    setOtpError(null)
    setOtpStatus('idle')
    setAuthStatus(null)
    resendCooldown.reset()
  }

  async function handleOtpSignIn(code: string) {
    // `onComplete` and the fallback button can both land on the same value;
    // one verification at a time.
    if (otpStatus !== 'idle' || code.length < OTP_CODE_LENGTH) return

    setAuthStatus(null)
    setOtpError(null)
    setOtpStatus('validating')

    try {
      const { error: otpSignInError } = await labAuthClient.signIn.emailOtp({
        email: codeSentTo ?? email,
        otp: code,
      })

      if (otpSignInError) {
        // "Solicite um novo código" must not point at a button still counting
        // down: when retrying this code is pointless, free the resend now.
        if (needsFreshCode(otpSignInError.message)) resendCooldown.reset()
        rejectOtp(
          translateUiText(
            translateAuthErrorMessage(
              otpSignInError.message,
              t`Código inválido.`,
            ),
          ),
        )
        return
      }

      setOtpStatus('verified')
      clearDesktopSignedOut()
      startDesktopInitialSync()
      defer(() => navigate({ to: safeRedirect }), VERIFIED_HOLD_MS)
    } catch {
      rejectOtp(t`Falha ao validar código.`)
    }
  }

  /**
   * A rejected code is cleared rather than left in place: retyping six digits is
   * faster than hunting for the wrong one, and it re-arms the auto-submit.
   */
  function rejectOtp(message: string) {
    setOtpStatus('idle')
    setOtp('')
    setOtpError(message)
    setOtpErrorNonce((nonce) => nonce + 1)
    // After the re-enable has been committed, not before it.
    defer(() => otpInputRef.current?.focus(), 0)
  }

  // Labelled Field: the error is tied to the input (aria-invalid,
  // aria-describedby) and announced.
  const emailField = (
    <Field label={t`Email`} error={emailError}>
      <Input
        ref={emailInputRef}
        id="email"
        type="email"
        inputMode="email"
        autoComplete="username webauthn"
        placeholder={t`voce@laboratorio.com.br`}
        size="lg"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value)
          if (emailError) setEmailError(null)
        }}
      />
    </Field>
  )

  return (
    <form
      className={cn('flex flex-col gap-6', className)}
      onSubmit={handleSubmit}
      noValidate
      {...props}
    >
      <FieldGroup>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-balance">
            {isCodeStep ? t`Verifique seu email` : t`Entrar no CalibraFácil`}
          </h1>
          <p className="text-muted-foreground text-sm text-pretty">
            {isCodeStep ? (
              <Trans>
                Se{' '}
                <span className="text-foreground font-medium break-all">
                  {codeSentTo}
                </span>{' '}
                tiver acesso ao laboratório, o código chega em instantes.
              </Trans>
            ) : (
              t`Sem senha: um código por email, um link de acesso ou a passkey deste dispositivo.`
            )}
          </p>
        </div>
        {authStatus ? <AuthStatusMessage status={authStatus} /> : null}
        <AnimatePresence mode="wait" initial={false}>
          {isCodeStep ? (
            <SignInCodeStep
              key="code"
              code={otp}
              onCodeChange={setOtp}
              onSubmit={() => void handleOtpSignIn(otp)}
              onResend={() => void handleRequestOtp()}
              onChangeEmail={handleChangeEmail}
              status={otpStatus}
              error={otpError}
              errorNonce={otpErrorNonce}
              resendSecondsLeft={resendCooldown.secondsLeft}
              isResending={isOtpRequesting}
              inputRef={otpInputRef}
            />
          ) : (
            <motion.div
              key="methods"
              className="flex flex-col gap-6"
              initial={false}
              animate={{
                opacity: 1,
                transform: 'translateY(0px)',
                filter: 'blur(0px)',
              }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : {
                      opacity: 0,
                      transform: 'translateY(-6px)',
                      filter: 'blur(3px)',
                    }
              }
              transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
            >
              <div className="flex flex-col gap-3">
                {emailField}
                <Button
                  type="submit"
                  size="lg"
                  loading={isOtpRequesting}
                  disabled={isMagicLinkLoading}
                >
                  {t`Receber código`}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  loading={isMagicLinkLoading}
                  disabled={isOtpRequesting || linkCooldown.secondsLeft > 0}
                  onClick={handleMagicLinkSignIn}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {linkCooldown.secondsLeft > 0 ? (
                    <span className="tabular-nums">
                      {t`Reenviar link em ${linkSeconds}s`}
                    </span>
                  ) : linkSent ? (
                    t`Reenviar link de acesso`
                  ) : (
                    t`Receber link de acesso`
                  )}
                </Button>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <Separator className="flex-1" />
                {t`ou`}
                <Separator className="flex-1" />
              </div>
              <div className="flex flex-col gap-2">
                {instanceSsoProviderName ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    loading={isInstanceSsoLoading}
                    onClick={() => void handleInstanceSsoSignIn()}
                  >
                    <BuildingIcon />
                    {t`Entrar com ${instanceSsoProviderName}`}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  loading={isLoading}
                  onClick={() => void handlePasskeySignIn()}
                >
                  <FingerprintPatternIcon />
                  {t`Entrar com passkey`}
                </Button>
                {onSwitchToSso ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={onSwitchToSso}
                  >
                    <BuildingIcon />
                    {t`Entrar com SSO corporativo`}
                  </Button>
                ) : null}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </FieldGroup>
    </form>
  )
}

export function startDesktopInitialSync() {
  if (typeof window === 'undefined' || !window.calibraBridge) return

  void window.calibraBridge.startSync().catch(() => {
    // The sync status banner surfaces failures after navigation.
  })
}
