import { t } from '@lingui/core/macro'
import { type KeyboardEvent, useRef, useState } from 'react'
import { ChevronDownIcon } from 'lucide-react'

import {
  isPartialNumberInput,
  parseNumberInput,
} from '@calibra-facil/shared/number-input'
import { formatNumber } from '@calibra-facil/shared/format'
import { convertUnitValue, unitKind } from '@calibra-facil/shared/units'

import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { cn } from '@calibra-facil/ui/utils'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'

import {
  measurementDisplayText,
  parseCanonical,
  shownNumber,
} from './measurement-display'
import { numberFieldRefusal } from '@/lib/number-input'

export interface MeasurementPickerOption {
  label: string
  value: number
  uncertainty: number
  unit: string
  standardName: string
}

interface MeasurementNumberCellProps {
  /** Stored value in the column's canonical unit (e.g. grams). */
  value: unknown
  /** Commits the value back in the canonical unit. */
  onCommit: (value: number | null) => void
  /** The column's canonical/storage unit (e.g. "g"). */
  columnUnit?: string | null
  /** The asset's display unit for entry/view (e.g. "kg"). */
  displayUnit?: string | null
  /** Max fractional digits allowed in the display unit (from the resolution). */
  maxDecimals?: number | null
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
  /** When provided, renders a certified-value picker beside the input. */
  certifiedValueOptions?: MeasurementPickerOption[]
}

function fractionalDigits(text: string): number {
  const fractional = text.split(/[.,]/)[1]
  return fractional ? fractional.length : 0
}

export function MeasurementNumberCell({
  value,
  onCommit,
  columnUnit,
  displayUnit,
  maxDecimals = null,
  disabled = false,
  className,
  title,
  onRestore,
  presentation = 'cell',
  certifiedValueOptions,
}: MeasurementNumberCellProps) {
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

  const toCanonical = (display: number, fromUnit?: string | null): number => {
    const sourceUnit = fromUnit ?? displayUnit
    const sourceKind = unitKind(sourceUnit)
    if (sourceKind == null || unitKind(columnUnit) !== sourceKind)
      return display
    if (sourceUnit === columnUnit) return display
    const converted = convertUnitValue(display, sourceUnit, columnUnit)
    if (converted == null) return display
    // Strip floating-point noise introduced by the unit conversion so stored
    // execution values stay clean for downstream certificates.
    return Number(converted.toPrecision(12))
  }

  const units = { columnUnit, displayUnit, maxDecimals }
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
   * is rounded (the resolution) or converted, so typing it back (deleting a
   * digit and retyping it, "1.235" for "1,235") is not a new reading: the
   * stored, more precise value stays.
   */
  const isShownNumber = (parsed: number | null) =>
    parsed !== null && parsed === focusShown.current

  const handleChange = (raw: string) => {
    if (raw !== '' && !isPartialNumberInput(raw)) return

    // The text stays as typed; `parseNumberInput` reads it.
    if (maxDecimals != null && fractionalDigits(raw) > maxDecimals) {
      return
    }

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
    if (parsed === null) {
      onCommit(null)
      return
    }
    const display =
      maxDecimals != null ? Number(parsed.toFixed(maxDecimals)) : parsed
    // The number shown at focus: the stored value stays as it is.
    if (isShownNumber(display)) return
    onCommit(toCanonical(display))
  }

  const handlePick = (option: MeasurementPickerOption) => {
    onCommit(toCanonical(option.value, option.unit))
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

  if (!certifiedValueOptions || certifiedValueOptions.length === 0) {
    return renderInput(className ?? 'h-8 w-full')
  }

  const groupedOptions = certifiedValueOptions.reduce<
    Record<string, MeasurementPickerOption[]>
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
              aria-label={t`Inserir valor certificado`}
              disabled={disabled}
              className={cn(
                'h-8 w-8 shrink-0 pointer-coarse:size-11',
                presentation === 'field' && 'max-sm:size-11',
              )}
              title={t`Inserir valor certificado`}
            >
              <ChevronDownIcon className="h-4 w-4" />
            </Button>
          )}
        />
        <PopoverContent align="end" className="w-64 p-2">
          <div className="max-h-48 space-y-2 overflow-auto">
            {Object.entries(groupedOptions).map(([standardName, options]) => (
              <div key={standardName}>
                <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
                  {standardName}
                </p>
                {options.map((option) => (
                  <button
                    key={`${option.label}:${option.value}`}
                    type="button"
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-muted"
                    onClick={() => handlePick(option)}
                  >
                    <span>{option.label}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {formatNumber(option.value, {
                        decimals: 5,
                        grouping: false,
                      })}{' '}
                      {option.unit}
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
