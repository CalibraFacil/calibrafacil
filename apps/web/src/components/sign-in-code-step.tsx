import { t } from '@lingui/core/macro'
import type { Ref } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ChevronLeftIcon, CircleCheckIcon, RefreshCwIcon } from 'lucide-react'

import { cn } from '@calibra-facil/ui/utils'
import { Button } from '@calibra-facil/ui/button'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
import { Spinner } from '@calibra-facil/ui/spinner'
import { OTP_CODE_LENGTH, OtpCodeField } from '@/components/otp-code-field'

export type SignInCodeStatus = 'idle' | 'validating' | 'verified'

interface SignInCodeStepProps {
  code: string
  onCodeChange: (code: string) => void
  onSubmit: () => void
  onResend: () => void
  onChangeEmail: () => void
  status: SignInCodeStatus
  error: string | null
  errorNonce: number
  resendSecondsLeft: number
  isResending: boolean
  inputRef: Ref<HTMLInputElement>
}

const STEP_ITEM = {
  hidden: { opacity: 0, transform: 'translateY(8px)', filter: 'blur(4px)' },
  visible: { opacity: 1, transform: 'translateY(0px)', filter: 'blur(0px)' },
}

const STEP_ITEM_REDUCED = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
}

export function SignInCodeStep({
  code,
  onCodeChange,
  onSubmit,
  onResend,
  onChangeEmail,
  status,
  error,
  errorNonce,
  resendSecondsLeft,
  isResending,
  inputRef,
}: SignInCodeStepProps) {
  const prefersReducedMotion = useReducedMotion()
  const item = prefersReducedMotion ? STEP_ITEM_REDUCED : STEP_ITEM

  const isValidating = status === 'validating'
  const isVerified = status === 'verified'
  const isLocked = isValidating || isVerified
  const canResend = resendSecondsLeft === 0 && !isResending && !isLocked
  const codeLength = OTP_CODE_LENGTH

  return (
    <motion.div
      className="flex flex-col gap-5"
      variants={{ visible: { transition: { staggerChildren: 0.06 } } }}
      initial="hidden"
      animate="visible"
      exit="hidden"
      transition={{ type: 'spring', duration: 0.45, bounce: 0 }}
    >
      <motion.div variants={item}>
        <Field data-invalid={error ? true : undefined}>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="sign-in-otp">{t`Código recebido`}</FieldLabel>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!canResend}
              onClick={onResend}
              className="text-muted-foreground hover:text-foreground -my-1 h-8 px-2 text-xs"
            >
              {isResending ? (
                <Spinner className="size-3.5" />
              ) : (
                <RefreshCwIcon className="size-3.5" />
              )}
              {resendSecondsLeft > 0 ? (
                <span className="tabular-nums">
                  {t`Reenviar em ${resendSecondsLeft}s`}
                </span>
              ) : (
                t`Reenviar código`
              )}
            </Button>
          </div>

          <div key={errorNonce} className={cn(error && 'otp-shake')}>
            <OtpCodeField
              ref={inputRef}
              id="sign-in-otp"
              value={code}
              onChange={onCodeChange}
              onComplete={onSubmit}
              disabled={isLocked}
              invalid={error ? true : undefined}
              success={isVerified}
              autoFocus
              aria-label={t`Código recebido`}
            />
          </div>

          <div
            aria-live="assertive"
            aria-atomic="true"
            className={cn(
              'min-h-5 text-center text-sm',
              error ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {error ??
              (isVerified
                ? t`Código verificado. Entrando...`
                : isValidating
                  ? t`Validando código...`
                  : null)}
          </div>

          <FieldDescription className="text-center">
            {t`O código tem ${codeLength} dígitos e expira em 10 minutos.`}
          </FieldDescription>
        </Field>
      </motion.div>

      <motion.div variants={item} className="flex flex-col gap-2">
        <Button
          type="button"
          disabled={isLocked || code.length < OTP_CODE_LENGTH}
          onClick={onSubmit}
        >
          {isValidating ? (
            <>
              <Spinner className="mr-2" />
              {t`Validando...`}
            </>
          ) : isVerified ? (
            <>
              <CircleCheckIcon className="mr-2 size-4" />
              {t`Código verificado`}
            </>
          ) : (
            t`Entrar com código`
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={isLocked}
          onClick={onChangeEmail}
        >
          <ChevronLeftIcon className="size-4" />
          {t`Usar outro email`}
        </Button>
      </motion.div>
    </motion.div>
  )
}
