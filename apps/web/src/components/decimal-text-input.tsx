import { useId, useState, type ComponentProps } from 'react'
import { Input } from '@calibra-facil/ui/input'
import {
  formatDecimalInput,
  isPartialDecimalInput,
  parseDecimalInput,
} from '@calibra-facil/shared/decimal'
import { decimalFieldRefusalDetail } from '@/lib/number-input'
import { NumberRefusalNotice } from './number-refusal-notice'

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
  const refusal = decimalFieldRefusalDetail(shown)
  const generatedId = useId()
  const noticeId = `${generatedId}-refusal`

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        value={shown}
        aria-invalid={refusal ? true : props['aria-invalid']}
        aria-describedby={[props['aria-describedby'], noticeId]
          .filter(Boolean)
          .join(' ')}
        title={title}
        onChange={(event) => {
          const text = event.target.value
          if (!isPartialDecimalInput(text)) return
          setDraft(text)
          setRefused(null)
          onValueChange(parseDecimalInput(text))
        }}
        onBlur={(event) => {
          const text = draft ?? refused
          setRefused(
            text !== null && decimalFieldRefusalDetail(text) ? text : null,
          )
          setDraft(null)
          onBlur?.(event)
        }}
      />
      <NumberRefusalNotice
        id={noticeId}
        refusal={refusal}
        onUse={(suggestion) => {
          setDraft(null)
          setRefused(null)
          onValueChange(parseDecimalInput(suggestion))
        }}
      />
    </div>
  )
}
