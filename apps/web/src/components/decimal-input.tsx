import { useId, useState, type ComponentProps } from 'react'
import { Input } from '@calibra-facil/ui/input'
import {
  formatNumberInput,
  isPartialNumberInput,
  parseNumberInput,
} from '@calibra-facil/shared/number-input'
import { numberFieldRefusalDetail } from '@/lib/number-input'
import { NumberRefusalNotice } from './number-refusal-notice'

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
  const refusal = numberFieldRefusalDetail(shown)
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
          if (!isPartialNumberInput(text)) return
          setDraft(text)
          setRefused(null)
          onValueChange(parseNumberInput(text))
        }}
        onBlur={(event) => {
          const text = draft ?? refused
          setRefused(
            text !== null && numberFieldRefusalDetail(text) ? text : null,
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
          onValueChange(parseNumberInput(suggestion))
        }}
      />
    </div>
  )
}
