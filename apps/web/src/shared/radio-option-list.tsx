import { useId } from 'react'

import { Radio, RadioGroup } from '@calibra-facil/ui/radio-group'
import { cn } from '@calibra-facil/ui/utils'

export type RadioOption<TValue extends string> = {
  value: TValue
  label: string
  hint?: string
  /** Not selectable (the hint says why); stays visible, and checked if it is the saved value. */
  disabled?: boolean
}

/**
 * A single choice among a few named options, each with a one-line explanation:
 * a plain list of radios (the whole row is the target), not a grid of
 * selectable cards. For classifications the form cannot guess (an NC's type, a
 * CAPA's severity), where the hint is what lets someone choose.
 */
export function RadioOptionList<TValue extends string>({
  value,
  onValueChange,
  options,
  'aria-label': ariaLabel,
  disabled,
  className,
}: {
  value: TValue
  onValueChange: (value: TValue) => void
  options: ReadonlyArray<RadioOption<TValue>>
  'aria-label': string
  disabled?: boolean
  className?: string
}) {
  const groupId = useId()
  return (
    <RadioGroup
      // Inside a `Fieldset` (FormSection) Base UI points the group's
      // `aria-labelledby` at the section legend, which outranks `aria-label`:
      // the group would be named after the section ("Política padrão") instead
      // of what the caller passed. An empty reference is ignored by the name
      // computation, so the caller's `aria-label` is the name.
      aria-labelledby=""
      value={value}
      onValueChange={(next) => {
        const match = options.find((option) => option.value === next)
        if (match) onValueChange(match.value)
      }}
      aria-label={ariaLabel}
      disabled={disabled}
      className={cn(
        'gap-0 divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5',
        className,
      )}
    >
      {options.map((option) => {
        const labelId = `${groupId}-${option.value}-label`
        const hintId = `${groupId}-${option.value}-hint`
        return (
          <label
            key={option.value}
            className={cn(
              'flex items-start gap-3 px-3.5 py-3 transition-colors has-data-checked:bg-accent/60 has-focus-visible:bg-accent/48',
              // Only the control and its label dim: the hint explains why the
              // option is off and must stay legible (4.5:1).
              option.disabled
                ? 'cursor-not-allowed *:data-[slot=radio]:opacity-64 [&_[data-option-label]]:opacity-64'
                : 'cursor-pointer hover:bg-accent/48',
            )}
          >
            <Radio
              value={option.value}
              disabled={option.disabled}
              aria-labelledby={labelId}
              aria-describedby={option.hint ? hintId : undefined}
              className="mt-0.5"
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span
                id={labelId}
                data-option-label
                className="font-medium text-sm"
              >
                {option.label}
              </span>
              {option.hint ? (
                <span
                  id={hintId}
                  className="text-pretty text-muted-foreground text-xs"
                >
                  {option.hint}
                </span>
              ) : null}
            </span>
          </label>
        )
      })}
    </RadioGroup>
  )
}
