import { t } from '@lingui/core/macro'
import { type KeyboardEvent, useId, useRef, useState } from 'react'
import { ChevronDownIcon } from 'lucide-react'

import {
  formatDecimalValue,
  isPartialDecimalInput,
  parseDecimalInput,
} from '@calibra-facil/shared/decimal'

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
  canonicalDecimal,
  displayToColumn,
  measurementDisplayText,
  sameDecimal,
  shownDecimal,
} from './measurement-display'
import { decimalFieldRefusalDetail } from '@/lib/number-input'
import { NumberRefusalNotice } from '@/components/number-refusal-notice'

interface StandardValueCellProps {
  value: unknown
  onCommit: (value: string | null) => void
  onPick: (option: StandardCertifiedValueOption) => void
  options: StandardCertifiedValueOption[]
  columnUnit?: string | null
  displayUnit?: string | null
  disabled?: boolean
  className?: string
  title?: string
  'aria-label'?: string
  onRestore?: (value: unknown) => void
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
  'aria-label': ariaLabel,
  onRestore,
  presentation = 'cell',
}: StandardValueCellProps) {
  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState('')
  const [focusSeed, setFocusSeed] = useState('')
  const [open, setOpen] = useState(false)
  const focusValue = useRef<unknown>(undefined)
  const focusShown = useRef<string | null>(null)
  const [refusedText, setRefusedText] = useState<string | null>(null)
  const noticeId = useId()

  const units = { columnUnit, displayUnit }

  const toColumn = (display: string): string => displayToColumn(display, units)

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
    if (isShownValue(parsed)) return
    onCommit(parsed === null ? null : toColumn(parsed))
  }

  const notice = (
    <NumberRefusalNotice
      id={noticeId}
      refusal={refusal}
      onUse={(suggestion) => {
        const parsed = parseDecimalInput(suggestion)
        if (parsed === null) return
        setRefusedText(null)
        setDraft(suggestion)
        onCommit(toColumn(parsed))
      }}
    />
  )

  const handlePick = (option: StandardCertifiedValueOption) => {
    onPick(option)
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

  if (disabled || options.length === 0) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        {renderInput(className ?? 'h-8 w-full')}
        {notice}
      </div>
    )
  }

  const groupedOptions = options.reduce<
    Record<string, StandardCertifiedValueOption[]>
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
                          {formatDecimalValue(option.value, {
                            significantDigits: 8,
                          })}{' '}
                          {option.unit}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        U {formatDecimalValue(option.uncertainty)} {option.unit}{' '}
                        · k {option.coverageFactor}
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
