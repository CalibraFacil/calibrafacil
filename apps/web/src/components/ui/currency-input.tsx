import { ChangeEvent, ComponentProps, FocusEvent, useId, useState } from 'react'
import { FieldError } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { cn } from '@calibra-facil/ui/utils'
import { DEFAULT_LAB_CURRENCY } from '@calibra-facil/shared/currency'
import { currencySymbol } from '@calibra-facil/shared/format'
import {
  formatCentsForEditing,
  moneyParseFailureMessage,
  parseMoneyToCents,
} from '@calibra-facil/shared/money'

type CurrencyInputProps = Omit<
  ComponentProps<typeof Input>,
  'value' | 'defaultValue' | 'onChange' | 'type' | 'inputMode'
> & {
  valueCents: number
  onValueChange: (cents: number) => void
  onValidityChange?: (valid: boolean) => void
  currency?: string
}

export function CurrencyInput({
  valueCents,
  onValueChange,
  onValidityChange,
  currency = DEFAULT_LAB_CURRENCY,
  className,
  onBlur,
  ...props
}: CurrencyInputProps) {
  const errorId = useId()
  const [display, setDisplay] = useState(() =>
    formatCentsForEditing(valueCents),
  )
  const parsed = parseMoneyToCents(display, { currency })
  const failure = parsed.ok || parsed.reason === 'empty' ? null : parsed.reason

  function updateValueFromInput(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.value
    const result = parseMoneyToCents(next, { currency })
    setDisplay(next)
    if (result.ok) {
      onValueChange(result.cents)
      onValidityChange?.(true)
    } else if (result.reason === 'empty') {
      onValueChange(0)
      onValidityChange?.(true)
    } else {
      onValidityChange?.(false)
    }
  }

  function reformatOnBlur(event: FocusEvent<HTMLInputElement>) {
    if (parsed.ok) {
      setDisplay(formatCentsForEditing(parsed.cents))
      onValueChange(parsed.cents)
    } else if (parsed.reason === 'empty') {
      setDisplay(formatCentsForEditing(0))
      onValueChange(0)
    }
    onBlur?.(event)
  }

  const symbol = currencySymbol(currency)
  const describedBy = [props['aria-describedby'], failure ? errorId : undefined]
    .filter(Boolean)
    .join(' ')

  return (
    <div>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground">
          {symbol}
        </span>
        <Input
          {...props}
          type="text"
          inputMode="decimal"
          value={display}
          onChange={updateValueFromInput}
          onBlur={reformatOnBlur}
          aria-invalid={failure ? true : props['aria-invalid']}
          aria-describedby={describedBy || undefined}
          className={cn(
            symbol.length > 2 ? 'pl-12' : 'pl-10',
            'text-right font-mono tabular-nums',
            className,
          )}
        />
      </div>
      {failure ? (
        <FieldError id={errorId} className="mt-1">
          {moneyParseFailureMessage(failure)}
        </FieldError>
      ) : null}
    </div>
  )
}
