import { useState, type ComponentProps } from 'react'
import { Input } from '@calibra-facil/ui/input'
import {
  formatNumberInput,
  isPartialNumberInput,
  parseNumberInput,
} from '@calibra-facil/shared/number-input'
import { numberFieldRefusal } from '@/lib/number-input'

type DecimalInputProps = Omit<
  ComponentProps<typeof Input>,
  'value' | 'onChange' | 'type' | 'inputMode'
> & {
  value: number | null
  onValueChange: (value: number | null) => void
}

export function DecimalInput({
  value,
  onValueChange,
  onBlur,
  title,
  ...props
}: DecimalInputProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const shown =
    draft ?? (value === null ? (refused ?? '') : formatNumberInput(value))
  const refusal = numberFieldRefusal(shown)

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
        if (!isPartialNumberInput(text)) return
        setDraft(text)
        setRefused(null)
        onValueChange(parseNumberInput(text))
      }}
      onBlur={(event) => {
        const text = draft ?? refused
        setRefused(text !== null && numberFieldRefusal(text) ? text : null)
        setDraft(null)
        onBlur?.(event)
      }}
    />
  )
}
