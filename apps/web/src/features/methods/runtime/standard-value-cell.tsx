import { t } from '@lingui/core/macro'
import { type KeyboardEvent, useRef, useState } from 'react'
import { ChevronDownIcon } from 'lucide-react'

import {
  isPartialNumberInput,
  parseNumberInput,
} from '@calibra-facil/shared/number-input'
import { convertUnitValue } from '@calibra-facil/shared/units'

import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { cn } from '@calibra-facil/ui/utils'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'
import type { StandardCertifiedValueOption } from './standard-value-utils'
import {
  displayConversionActive,
  measurementDisplayText,
  parseCanonical,
  shownNumber,
} from './measurement-display'
import { numberFieldRefusal } from '@/lib/number-input'

interface StandardValueCellProps {
  /** Stored value in the column's canonical unit. */
  value: unknown
  /** Commits a manually-typed value back in the canonical unit (fallback). */
  onCommit: (value: number | null) => void
  /**
   * Fired when the operator picks a certified value. The renderer fills the
   * configured target columns (value / U / k / drift) from this option.
   */
  onPick: (option: StandardCertifiedValueOption) => void
  options: StandardCertifiedValueOption[]
  /** The column's canonical/storage unit. */
  columnUnit?: string | null
  /** The asset's display unit for entry/view. */
  displayUnit?: string | null
  disabled?: boolean
  className?: string
  title?: string
  /**
   * Esc while editing puts back the value the cell had when it took focus,
   * exactly as stored (no re-parse). Without it, Esc only resets the text.
   */
  onRestore?: (value: unknown) => void
  /**
   * `field`: a card field on a phone, 44 px controls below `sm` (a grid row
   * keeps its entry height and gets 44 px on touch only).
   */
  presentation?: 'cell' | 'field'
}

export function StandardValueCell({
  value,
  onCommit,
  onPick,
  options,
  columnUnit,
  displayUnit,
  disabled = false,
  className,
  title,
  onRestore,
  presentation = 'cell',
}: StandardValueCellProps) {
  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState('')
  // The text the field showed when it took focus. Blur commits only when the
  // draft moved off it: the shown text is rounded/converted, so committing it
  // unedited would overwrite the stored canonical value with a lossy copy.
  const [focusSeed, setFocusSeed] = useState('')
  const [open, setOpen] = useState(false)
  // The stored value when the field took focus, for Esc.
  const focusValue = useRef<unknown>(undefined)
  // The number the field showed at focus (display unit, rounded), or null.
  const focusShown = useRef<number | null>(null)
  // A text refused for its separators (a comma in en), kept on screen after
  // blur while the stored value stays empty, so it is fixed rather than lost.
  const [refusedText, setRefusedText] = useState<string | null>(null)

  const units = { columnUnit, displayUnit }
  const conversionActive = displayConversionActive(units)

  const toCanonical = (display: number): number => {
    if (!conversionActive) return display
    const converted = convertUnitValue(display, displayUnit, columnUnit)
    if (converted == null) return display
    return Number(converted.toPrecision(12))
  }

  const restingText =
    refusedText !== null && parseCanonical(value) === null
      ? refusedText
      : measurementDisplayText({ value, ...units })
  const inputValue = focused ? draft : restingText
  // Why the text cannot be read (a comma in en): marked, never guessed.
  const refusal = numberFieldRefusal(inputValue)

  // Puts back the exact stored value from focus time (no re-parse).
  const restoreFocusValue = () => {
    if (onRestore) onRestore(focusValue.current)
    else onCommit(parseCanonical(focusValue.current))
  }

  /**
   * Whether `parsed` is the number the field showed at focus. The shown text
   * is rounded (12 significant digits) or converted, so typing it back is not
   * a new value: the stored, more precise one stays.
   */
  const isShownNumber = (parsed: number | null) =>
    parsed !== null && parsed === focusShown.current

  const handleChange = (raw: string) => {
    if (raw !== '' && !isPartialNumberInput(raw)) return
    // The text stays as typed; `parseNumberInput` reads it.
    setDraft(raw)
    const parsed = parseNumberInput(raw)
    if (isShownNumber(parsed)) {
      restoreFocusValue()
      return
    }
    onCommit(parsed === null ? null : toCanonical(parsed))
  }

  const handleBlur = () => {
    setFocused(false)
    setRefusedText(numberFieldRefusal(draft) ? draft : null)
    if (draft === focusSeed) return
    const parsed = parseNumberInput(draft)
    // The number shown at focus: the stored value stays as it is.
    if (isShownNumber(parsed)) return
    onCommit(parsed === null ? null : toCanonical(parsed))
  }

  const handlePick = (option: StandardCertifiedValueOption) => {
    onPick(option)
    setOpen(false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape' || !focused) return
    // Nothing to cancel: the text and the stored value are as at focus.
    if (
      draft === focusSeed &&
      parseCanonical(value) === parseCanonical(focusValue.current)
    ) {
      return
    }
    // Cancel the edit: the text and the stored value go back to focus time.
    // `preventDefault` tells the grid the Esc was used up.
    event.preventDefault()
    setDraft(focusSeed)
    restoreFocusValue()
  }

  const renderInput = (inputClassName: string) => (
    <Input
      type="text"
      inputMode="decimal"
      value={inputValue}
      onFocus={() => {
        const seed = restingText
        const canonical = parseCanonical(value)
        setDraft(seed)
        setFocusSeed(seed)
        setFocused(true)
        focusValue.current = value
        focusShown.current =
          canonical == null ? null : shownNumber(canonical, units)
      }}
      onChange={(event) => handleChange(event.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      aria-invalid={refusal ? true : undefined}
      // A reading: right-aligned tabular mono, 44 px on touch (entry rows).
      className={cn(
        inputClassName,
        'text-end font-mono tabular-nums pointer-coarse:h-11',
        presentation === 'field' && 'max-sm:h-11',
      )}
      title={refusal ?? title}
    />
  )

  if (disabled || options.length === 0) {
    return renderInput(className ?? 'h-8 w-full')
  }

  const groupedOptions = options.reduce<
    Record<string, StandardCertifiedValueOption[]>
  >((acc, option) => {
    if (!acc[option.standardName]) acc[option.standardName] = []
    acc[option.standardName].push(option)
    return acc
  }, {})

  return (
    <div className="flex gap-1">
      {renderInput(cn(className ?? 'h-8', 'flex-1'))}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={(props) => (
            <Button
              {...props}
              variant="ghost"
              size="icon"
              aria-label={t`Preencher a partir do padrão`}
              disabled={disabled}
              className={cn(
                'h-8 w-8 shrink-0 pointer-coarse:size-11',
                presentation === 'field' && 'max-sm:size-11',
              )}
              title={t`Preencher a partir do padrão`}
            >
              <ChevronDownIcon className="h-4 w-4" />
            </Button>
          )}
        />
        <PopoverContent align="end" className="w-72 p-2">
          <div className="max-h-56 space-y-2 overflow-auto">
            {Object.entries(groupedOptions).map(([standardName, group]) => (
              <div key={standardName}>
                <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
                  {standardName}
                </p>
                {group.map((option) => (
                  <button
                    key={`${option.standardId}:${option.certifiedValueIndex}`}
                    type="button"
                    className="flex w-full flex-col gap-0.5 rounded px-2 py-1.5 text-left text-sm hover:bg-muted"
                    onClick={() => handlePick(option)}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-medium">
                        {option.nominal}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                        {Number(option.value.toPrecision(8))} {option.unit}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      U {Number(option.uncertainty.toPrecision(6))}{' '}
                      {option.unit} · k {option.coverageFactor}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
