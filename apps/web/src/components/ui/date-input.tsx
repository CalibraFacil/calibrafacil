'use client'

import { t } from '@lingui/core/macro'
import { ComponentProps, useState } from 'react'
import { format, isValid, parse } from 'date-fns'
import { CalendarIcon } from 'lucide-react'

import { cn } from '@calibra-facil/ui/utils'
import { Button } from '@calibra-facil/ui/button'
import { Calendar } from '@calibra-facil/ui/calendar'
import type { DatePickerPreset } from '@calibra-facil/ui/date-picker'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@calibra-facil/ui/input-group'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'

interface DateInputProps {
  id?: string
  name?: string
  value?: Date
  onChange?: (date: Date | undefined) => void
  disabled?: boolean
  className?: string
  'aria-label'?: string
  max?: string
  presets?: readonly DatePickerPreset[]
  calendarProps?: Omit<
    ComponentProps<typeof Calendar>,
    'mode' | 'selected' | 'onSelect'
  >
}

function DateInput({
  id,
  name,
  value,
  onChange,
  disabled = false,
  className,
  'aria-label': ariaLabel,
  max,
  presets,
  calendarProps,
}: DateInputProps) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState<Date>(() => value ?? new Date())
  const hasPresets = Boolean(presets && presets.length > 0)

  const inputValue = value && isValid(value) ? format(value, 'yyyy-MM-dd') : ''

  function handleOpenChange(next: boolean) {
    if (next && value) {
      setMonth(value)
    }
    setOpen(next)
  }

  function handleInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const next = event.target.value
    if (!next) {
      onChange?.(undefined)
      return
    }
    const parsed = parse(next, 'yyyy-MM-dd', new Date())
    if (isValid(parsed)) {
      onChange?.(parsed)
      setMonth(parsed)
    }
  }

  function handleSelect(date: Date | undefined) {
    onChange?.(date)
    if (date) {
      setMonth(date)
    }
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <InputGroup className={cn(disabled && 'opacity-50', className)}>
        <InputGroupAddon align="inline-start">
          <PopoverTrigger
            disabled={disabled}
            aria-label={t`Abrir calendário`}
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t`Abrir calendário`}
                disabled={disabled}
              />
            }
          >
            <CalendarIcon className="size-4" />
          </PopoverTrigger>
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          name={name}
          type="date"
          value={inputValue}
          max={max}
          disabled={disabled}
          onChange={handleInputChange}
          aria-label={ariaLabel}
          className="[&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
        />
      </InputGroup>
      <PopoverContent className="w-auto p-0" align="start">
        <div className={cn('flex', hasPresets && 'max-sm:flex-col')}>
          {hasPresets ? (
            <div className="flex flex-col gap-1 p-2 max-sm:order-1 max-sm:border-t sm:border-e">
              {presets?.map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start font-normal"
                  onClick={() => {
                    const date = preset.getDate()
                    onChange?.(date)
                    setMonth(date)
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          ) : null}
          <Calendar
            mode="single"
            selected={value}
            month={month}
            onMonthChange={setMonth}
            onSelect={handleSelect}
            captionLayout="label"
            {...calendarProps}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}

export { DateInput }
