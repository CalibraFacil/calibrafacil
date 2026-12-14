import { useState } from 'react'
import { t } from '@lingui/core/macro'

import { Button } from '@calibra-facil/ui/button'

import { keepFocusWhenDisabled } from './settings-page'
import { RadioOptionList, type RadioOption } from '@/shared/radio-option-list'

export function StagedChoice<TValue extends string>({
  value,
  options,
  onApply,
  disabled,
  pending,
  'aria-label': ariaLabel,
}: {
  value: TValue
  options: ReadonlyArray<RadioOption<TValue>>
  onApply: (next: TValue) => void
  disabled?: boolean
  pending?: boolean
  'aria-label': string
}) {
  const [staged, setStaged] = useState<TValue | null>(null)
  const selected = staged ?? value
  const dirty = selected !== value

  return (
    <div className="flex flex-col gap-3">
      <RadioOptionList
        aria-label={ariaLabel}
        value={selected}
        options={options}
        disabled={disabled || pending}
        onValueChange={setStaged}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          loading={pending}
          onClick={() => onApply(selected)}
          {...keepFocusWhenDisabled(!dirty || Boolean(disabled), pending)}
        >
          {t`Aplicar`}
        </Button>
        <Button
          variant="ghost"
          onClick={() => setStaged(null)}
          {...keepFocusWhenDisabled(!dirty || Boolean(pending))}
        >
          {t`Descartar`}
        </Button>
        <span
          role="status"
          className="text-muted-foreground text-sm"
          aria-live="polite"
        >
          {dirty ? t`Escolha ainda não aplicada` : ''}
        </span>
      </div>
    </div>
  )
}
