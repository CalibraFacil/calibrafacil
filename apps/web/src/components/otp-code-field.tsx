import type { Ref } from 'react'
import { REGEXP_ONLY_DIGITS } from 'input-otp'

import { cn } from '@calibra-facil/ui/utils'
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '@/components/ui/input-otp'

export const OTP_CODE_LENGTH = 6

const SLOT_INDEXES = Array.from(
  { length: OTP_CODE_LENGTH },
  (_, index) => index,
)

interface OtpCodeFieldProps {
  id?: string
  value: string
  onChange: (value: string) => void
  onComplete?: (value: string) => void
  disabled?: boolean
  invalid?: boolean
  success?: boolean
  autoFocus?: boolean
  className?: string
  ref?: Ref<HTMLInputElement>
  'aria-label'?: string
  'aria-describedby'?: string
}

export function OtpCodeField({
  id,
  value,
  onChange,
  onComplete,
  disabled,
  invalid,
  success,
  autoFocus,
  className,
  ref,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: OtpCodeFieldProps) {
  return (
    <InputOTP
      ref={ref}
      id={id}
      maxLength={OTP_CODE_LENGTH}
      pattern={REGEXP_ONLY_DIGITS}
      pasteTransformer={(pasted) =>
        pasted.replace(/\D/g, '').slice(0, OTP_CODE_LENGTH)
      }
      value={value}
      onChange={onChange}
      onComplete={onComplete}
      disabled={disabled}
      autoFocus={autoFocus}
      inputMode="numeric"
      autoComplete="one-time-code"
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-invalid={invalid ? true : undefined}
      containerClassName={cn(
        'justify-center',
        success && 'has-disabled:opacity-100',
        className,
      )}
      required
    >
      <InputOTPGroup>
        {SLOT_INDEXES.map((index) => (
          <InputOTPSlot
            key={index}
            index={index}
            aria-invalid={invalid ? true : undefined}
            data-success={success ? true : undefined}
          />
        ))}
      </InputOTPGroup>
    </InputOTP>
  )
}
