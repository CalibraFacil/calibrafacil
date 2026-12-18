import { useState, type ComponentProps } from 'react'
import { Input } from '@calibra-facil/ui/input'
import {
  formatDecimalInput,
  isPartialDecimalInput,
  parseDecimalInput,
} from '@calibra-facil/shared/decimal'
import { decimalFieldRefusal } from '@/lib/number-input'

type DecimalTextInputProps = Omit<
  ComponentProps<typeof Input>,
  'value' | 'onChange' | 'type' | 'inputMode'
> & {
  value: string | null
  onValueChange: (value: string | null) => void
}

export function DecimalTextInput({
  value,
  onValueChange,
  onBlur,
  title,
  ...props
}: DecimalTextInputProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const shown =
    draft ?? (value === null ? (refused ?? '') : formatDecimalInput(value))
  const refusal = decimalFieldRefusal(shown)

  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      value={shown}
      aria-invalid={refusal ? true : props['aria-invalid']}
      title={refusal ?? title}
      onChange={(event) => {
        const text = event.target.value
        if (!isPartialDecimalInput(text)) return
        setDraft(text)
        setRefused(null)
        onValueChange(parseDecimalInput(text))
      }}
      onBlur={(event) => {
        const text = draft ?? refused
        setRefused(text !== null && decimalFieldRefusal(text) ? text : null)
        setDraft(null)
        onBlur?.(event)
      }}
    />
  )
}
