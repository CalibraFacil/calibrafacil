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
  value: unknown
  onCommit: (value: number | null) => void
  columnUnit?: string | null
  displayUnit?: string | null
  maxDecimals?: number | null
  disabled?: boolean
  className?: string
  title?: string
  'aria-label'?: string
  onRestore?: (value: unknown) => void
  presentation?: 'cell' | 'field'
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
  'aria-label': ariaLabel,
  onRestore,
  presentation = 'cell',
  certifiedValueOptions,
}: MeasurementNumberCellProps) {
  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState('')
  const [focusSeed, setFocusSeed] = useState('')
  const [open, setOpen] = useState(false)
  const focusValue = useRef<unknown>(undefined)
  const focusShown = useRef<number | null>(null)
  const [refusedText, setRefusedText] = useState<string | null>(null)

  const toCanonical = (display: number, fromUnit?: string | null): number => {
    const sourceUnit = fromUnit ?? displayUnit
    const sourceKind = unitKind(sourceUnit)
    if (sourceKind == null || unitKind(columnUnit) !== sourceKind)
      return display
    if (sourceUnit === columnUnit) return display
    const converted = convertUnitValue(display, sourceUnit, columnUnit)
    if (converted == null) return display
    return Number(converted.toPrecision(12))
  }

  const units = { columnUnit, displayUnit, maxDecimals }
  const restingText =
    refusedText !== null && parseCanonical(value) === null
      ? refusedText
      : measurementDisplayText({ value, ...units })
  const inputValue = focused ? draft : restingText
  const refusal = numberFieldRefusal(inputValue)

  const restoreFocusValue = () => {
    if (onRestore) onRestore(focusValue.current)
    else onCommit(parseCanonical(focusValue.current))
  }

  const isShownNumber = (parsed: number | null) =>
    parsed !== null && parsed === focusShown.current

  const handleChange = (raw: string) => {
    if (raw !== '' && !isPartialNumberInput(raw)) return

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
    if (isShownNumber(display)) return
    onCommit(toCanonical(display))
  }

  const handlePick = (option: MeasurementPickerOption) => {
    onCommit(toCanonical(option.value, option.unit))
    setOpen(false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape' || !focused) return
    if (
      draft === focusSeed &&
      parseCanonical(value) === parseCanonical(focusValue.current)
    ) {
      return
    }
    event.preventDefault()
    setDraft(focusSeed)
    restoreFocusValue()
  }

  const renderInput = (inputClassName: string) => (
    <Input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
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
