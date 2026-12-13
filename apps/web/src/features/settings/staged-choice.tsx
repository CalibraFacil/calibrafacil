import { useState } from 'react'
import { t } from '@lingui/core/macro'

import { Button } from '@calibra-facil/ui/button'

import { keepFocusWhenDisabled } from './settings-page'
import { RadioOptionList, type RadioOption } from '@/shared/radio-option-list'

/**
 * A policy picker whose change has consequences (who sees a certificate, what
 * the issuance guard allows): moving the selection, with the mouse or the
 * arrow keys, only stages it. "Aplicar" hands the staged value to the page,
 * which confirms (or saves) it; "Descartar" goes back to what is saved.
 *
 * Both buttons stay mounted and just disable when nothing is staged, so focus
 * never drops out of the group when the last change is applied or discarded.
 */
export function StagedChoice<TValue extends string>({
  value,
  options,
  onApply,
  disabled,
  pending,
  'aria-label': ariaLabel,
}: {
  /** The saved value. */
  value: TValue
  options: ReadonlyArray<RadioOption<TValue>>
  /** Called with the staged value; the page confirms or saves it. */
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
