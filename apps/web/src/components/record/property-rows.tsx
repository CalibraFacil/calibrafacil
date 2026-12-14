import { useId, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { CheckIcon } from 'lucide-react'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@calibra-facil/ui/command'
import { Kbd } from '@calibra-facil/ui/kbd'
import {
  Popover,
  PopoverPopup,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'
import {
  KeyboardShortcuts,
  ShortcutHint,
  TooltipLabel,
} from '@calibra-facil/ui/shortcuts'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'
import { cn } from '@calibra-facil/ui/utils'

export function PropertyRows({
  title,
  children,
  className,
}: {
  title?: string
  children: ReactNode
  className?: string
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex min-w-0 flex-col gap-1', className)}
      data-slot="property-rows"
    >
      <h2
        id={titleId}
        className="px-2 font-medium text-muted-foreground text-xs"
      >
        {title ?? t`Propriedades`}
      </h2>
      <ul className="flex min-w-0 flex-col">{children}</ul>
    </section>
  )
}

function toneText(tone: SignalTone | undefined): string {
  return tone && tone !== 'neutral'
    ? STATUS_TONE[tone].text
    : 'text-muted-foreground'
}

function RowBody({
  icon,
  label,
  children,
  sub,
  subTone,
  valueTone,
  unset,
}: {
  icon: ReactNode
  label: string
  children: ReactNode
  sub?: ReactNode
  subTone?: SignalTone
  valueTone?: SignalTone
  unset?: boolean
}) {
  return (
    <>
      <span
        aria-hidden
        className={cn(
          'mt-0.5 flex size-4 shrink-0 [&_svg]:size-4',
          valueTone && valueTone !== 'neutral'
            ? STATUS_TONE[valueTone].icon
            : 'text-muted-foreground',
        )}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-start">
        <span className="sr-only">{label}: </span>
        <span
          className={cn(
            'min-w-0 break-words text-sm',
            unset
              ? 'text-muted-foreground'
              : valueTone && valueTone !== 'neutral'
                ? STATUS_TONE[valueTone].text
                : 'text-foreground',
          )}
        >
          {children}
        </span>
        {sub ? (
          <span className={cn('text-xs', toneText(subTone))}>{sub}</span>
        ) : null}
      </span>
    </>
  )
}

export function PropertyRow({
  icon,
  label,
  children,
  sub,
  subTone,
  valueTone,
  unsetLabel,
}: {
  icon: ReactNode
  label: string
  children?: ReactNode
  sub?: ReactNode
  subTone?: SignalTone
  valueTone?: SignalTone
  unsetLabel?: string
}) {
  const hasValue =
    children !== null && children !== undefined && children !== ''
  if (!hasValue && !unsetLabel) return null
  return (
    <li
      className="flex min-h-9 min-w-0 items-start gap-2.5 px-2 py-1.5"
      data-slot="property-row"
    >
      <RowBody
        icon={icon}
        label={label}
        sub={sub}
        subTone={subTone}
        valueTone={valueTone}
        unset={!hasValue}
      >
        {hasValue ? children : unsetLabel}
      </RowBody>
    </li>
  )
}

export type PropertyOption = {
  value: string
  label: string
  detail?: string
  disabled?: boolean
  disabledReason?: string
  keywords?: readonly string[]
}

export type PropertyShortcut = {
  id: string
  key: string
  label: string
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

export function PickerPropertyRow({
  icon,
  label,
  value,
  children,
  sub,
  subTone,
  valueTone,
  unsetLabel,
  options,
  searchPlaceholder,
  shortcut,
  disabledReason,
  footer,
  onSelect,
  open: openProp,
  onOpenChange,
}: {
  icon: ReactNode
  label: string
  value: string | null
  children?: ReactNode
  sub?: ReactNode
  subTone?: SignalTone
  valueTone?: SignalTone
  unsetLabel: string
  options: ReadonlyArray<PropertyOption>
  searchPlaceholder: string
  shortcut?: PropertyShortcut
  disabledReason?: string
  footer?: ReactNode
  onSelect: (value: string) => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [ownOpen, setOwnOpen] = useState(false)
  const [search, setSearch] = useState('')
  const open = openProp ?? ownOpen
  const setOpen = (next: boolean) => {
    if (next && disabledReason) return
    if (!next) setSearch('')
    setOwnOpen(next)
    onOpenChange?.(next)
  }
  const hasValue =
    children !== null && children !== undefined && children !== ''
  const choose = (option: PropertyOption) => {
    if (option.disabled) return
    setOpen(false)
    if (option.value !== value) onSelect(option.value)
  }
  const selectable = options.filter((option) => !option.disabled)

  const trigger = (
    <PopoverTrigger
      className={cn(
        'flex min-h-9 w-full min-w-0 items-start gap-2.5 rounded-md px-2 py-1.5 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
        disabledReason
          ? 'cursor-default'
          : 'hover:bg-accent data-popup-open:bg-accent',
      )}
      aria-label={label}
      aria-keyshortcuts={shortcut?.key.toUpperCase()}
      data-slot="property-row-trigger"
    >
      <RowBody
        icon={icon}
        label={label}
        sub={sub}
        subTone={subTone}
        valueTone={valueTone}
        unset={!hasValue}
      >
        {hasValue ? children : unsetLabel}
      </RowBody>
      {shortcut && !disabledReason ? (
        <ShortcutHint
          id={shortcut.id}
          className="mt-0.5 opacity-0 transition-opacity group-hover/property:opacity-100"
        />
      ) : null}
    </PopoverTrigger>
  )

  return (
    <li className="group/property min-w-0" data-slot="property-row">
      {shortcut && !disabledReason ? (
        <KeyboardShortcuts
          shortcuts={[
            {
              id: shortcut.id,
              binding: { keys: [shortcut.key] },
              label: shortcut.label,
              group: t`Registro`,
              order: 10,
              run: () => {
                setOpen(true)
                return true
              },
            },
          ]}
        />
      ) : null}
      <Popover open={open} onOpenChange={setOpen}>
        {disabledReason ? (
          <Tooltip>
            <TooltipTrigger render={<span className="block" />}>
              {trigger}
            </TooltipTrigger>
            <TooltipPopup side="left">{disabledReason}</TooltipPopup>
          </Tooltip>
        ) : shortcut ? (
          <Tooltip>
            <TooltipTrigger render={<span className="block" />}>
              {trigger}
            </TooltipTrigger>
            <TooltipPopup side="left">
              <TooltipLabel label={shortcut.label} shortcutId={shortcut.id} />
            </TooltipPopup>
          </Tooltip>
        ) : (
          trigger
        )}
        <PopoverPopup
          align="start"
          side="bottom"
          className="w-72 p-0"
          aria-label={label}
        >
          <Command
            onKeyDown={(event) => {
              if (search !== '' || event.altKey || event.ctrlKey) return
              const index = DIGITS.indexOf(event.key)
              const option = index === -1 ? undefined : selectable[index]
              if (!option) return
              event.preventDefault()
              choose(option)
            }}
          >
            <CommandInput
              placeholder={searchPlaceholder}
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>{t`Nenhum resultado.`}</CommandEmpty>
              <CommandGroup>
                {options.map((option) => {
                  const digit =
                    search === ''
                      ? DIGITS[selectable.indexOf(option)]
                      : undefined
                  const current = option.value === value
                  return (
                    <CommandItem
                      key={option.value}
                      value={`${option.label} ${option.value}`}
                      keywords={option.keywords ? [...option.keywords] : []}
                      disabled={option.disabled}
                      onSelect={() => choose(option)}
                      data-current={current || undefined}
                    >
                      <CheckIcon
                        aria-hidden
                        className={cn(
                          'size-4',
                          current ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span
                          className={cn(
                            'truncate',
                            option.disabled && 'line-through',
                          )}
                        >
                          {option.label}
                        </span>
                        {option.detail || option.disabledReason ? (
                          <span
                            className={cn(
                              'truncate text-xs',
                              option.disabled
                                ? STATUS_TONE.critical.text
                                : 'text-muted-foreground',
                            )}
                          >
                            {option.disabledReason ?? option.detail}
                          </span>
                        ) : null}
                      </span>
                      {digit ? <Kbd className="ms-auto">{digit}</Kbd> : null}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>
            {footer ? (
              <div className="border-t px-3 py-2 text-muted-foreground text-xs">
                {footer}
              </div>
            ) : null}
          </Command>
        </PopoverPopup>
      </Popover>
    </li>
  )
}
