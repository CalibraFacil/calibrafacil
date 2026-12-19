import { t } from '@lingui/core/macro'
import { type KeyboardEvent, useId, useRef, useState } from 'react'
import { ChevronDownIcon } from 'lucide-react'

import {
  formatAtDecimalPlaces,
  isPartialDecimalInput,
  parseDecimalInput,
} from '@calibra-facil/shared/decimal'
import { unitKind } from '@calibra-facil/shared/units'

import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { cn } from '@calibra-facil/ui/utils'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'

import {
  canonicalDecimal,
  displayToColumn,
  measurementDisplayText,
  roundedToDecimals,
  sameDecimal,
  shownDecimal,
} from './measurement-display'
import { decimalFieldRefusalDetail } from '@/lib/number-input'
import { NumberRefusalNotice } from '@/components/number-refusal-notice'

export interface MeasurementPickerOption {
  label: string
  value: string
  uncertainty: string
  unit: string
  standardName: string
}

interface MeasurementNumberCellProps {
  value: unknown
  onCommit: (value: string | null) => void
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
  const focusShown = useRef<string | null>(null)
  const [refusedText, setRefusedText] = useState<string | null>(null)
  const noticeId = useId()

  const toColumn = (display: string, fromUnit?: string | null): string => {
    const sourceUnit = fromUnit ?? displayUnit
    if (unitKind(sourceUnit) == null) return display
    return displayToColumn(display, { columnUnit, displayUnit: sourceUnit })
  }

  const units = { columnUnit, displayUnit, maxDecimals }
  const restingText =
    refusedText !== null && canonicalDecimal(value) === null
      ? refusedText
      : measurementDisplayText({ value, ...units })
  const inputValue = focused ? draft : restingText
  const refusal = decimalFieldRefusalDetail(inputValue)

  const restoreFocusValue = () => {
    if (onRestore) onRestore(focusValue.current)
    else onCommit(canonicalDecimal(focusValue.current))
  }

  const isShownValue = (parsed: string | null) =>
    parsed !== null && sameDecimal(parsed, focusShown.current)

  const handleChange = (raw: string) => {
    if (raw !== '' && !isPartialDecimalInput(raw)) return

    if (maxDecimals != null && fractionalDigits(raw) > maxDecimals) {
      return
    }

    setDraft(raw)

    const parsed = parseDecimalInput(raw)
    if (isShownValue(parsed)) {
      restoreFocusValue()
      return
    }
    onCommit(parsed === null ? null : toColumn(parsed))
  }

  const handleBlur = () => {
    setFocused(false)
    setRefusedText(decimalFieldRefusalDetail(draft) ? draft : null)
    if (draft === focusSeed) return
    const parsed = parseDecimalInput(draft)
    if (parsed === null) {
      onCommit(null)
      return
    }
    const display = roundedToDecimals(parsed, maxDecimals)
    if (isShownValue(display)) return
    onCommit(toColumn(display))
  }

  const handleUseSuggestion = (suggestion: string) => {
    const parsed = parseDecimalInput(suggestion)
    if (parsed === null) return
    setRefusedText(null)
    setDraft(suggestion)
    onCommit(toColumn(roundedToDecimals(parsed, maxDecimals)))
  }

  const notice = (
    <NumberRefusalNotice
      id={noticeId}
      refusal={refusal}
      onUse={handleUseSuggestion}
    />
  )

  const handlePick = (option: MeasurementPickerOption) => {
    onCommit(toColumn(String(option.value), option.unit))
    setOpen(false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape' || !focused) return
    if (
      draft === focusSeed &&
      sameDecimal(canonicalDecimal(value), canonicalDecimal(focusValue.current))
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
        const canonical = canonicalDecimal(value)
        setDraft(seed)
        setFocusSeed(seed)
        setFocused(true)
        focusValue.current = value
        focusShown.current =
          canonical == null ? null : shownDecimal(canonical, units)
      }}
      onChange={(event) => handleChange(event.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      aria-invalid={refusal ? true : undefined}
      aria-describedby={noticeId}
      className={cn(
        inputClassName,
        'text-end font-mono tabular-nums pointer-coarse:h-11',
        presentation === 'field' && 'max-sm:h-11',
      )}
      title={title}
    />
  )

  if (!certifiedValueOptions || certifiedValueOptions.length === 0) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        {renderInput(className ?? 'h-8 w-full')}
        {notice}
      </div>
    )
  }

  const groupedOptions = certifiedValueOptions.reduce<
    Record<string, MeasurementPickerOption[]>
  >((acc, option) => {
    if (!acc[option.standardName]) acc[option.standardName] = []
    acc[option.standardName].push(option)
    return acc
  }, {})

  return (
    <div className="flex min-w-0 flex-col gap-1">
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
                        {formatAtDecimalPlaces(option.value, 5)} {option.unit}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>
      {notice}
    </div>
  )
}
