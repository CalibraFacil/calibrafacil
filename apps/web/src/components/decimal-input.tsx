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
  /** The parsed number on every keystroke; `null` while the text is empty or incomplete. */
  onValueChange: (value: number | null) => void
}

/**
 * A text field for a number typed in the UI's language: in pt-BR the comma or
 * a point, in en the point. The text stays as typed while the field is being
 * edited (so "23," survives the re-render) and the number reaches the parent
 * through the one shared reader; out of editing it shows the number with the
 * language's decimal separator. A text the reader refuses for its separators
 * (a comma in en) reaches the parent as `null`, stays on screen marked
 * invalid with the reason as its title, and is never guessed.
 */
export function DecimalInput({
  value,
  onValueChange,
  onBlur,
  title,
  ...props
}: DecimalInputProps) {
  const [draft, setDraft] = useState<string | null>(null)
  // A refused text kept on screen after blur, while the value stays empty.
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
