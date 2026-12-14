import { useId, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import {
  PropertyPicker,
  type PropertyOption,
} from '@calibra-facil/ui/property-pill'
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

export type PropertyShortcut = {
  id: string
  key: string
  label: string
}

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
  options: ReadonlyArray<PropertyOption<string>>
  shortcut?: PropertyShortcut
  disabledReason?: string
  footer?: ReactNode
  onSelect: (value: string) => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [ownOpen, setOwnOpen] = useState(false)
  const open = openProp ?? ownOpen
  const setOpen = (next: boolean) => {
    if (next && disabledReason) return
    setOwnOpen(next)
    onOpenChange?.(next)
  }
  const hasValue =
    children !== null && children !== undefined && children !== ''
  const enabled = !disabledReason

  const picker = (
    <PropertyPicker
      label={label}
      value={value}
      options={options}
      searchable
      disabled={!enabled}
      open={open}
      onOpenChange={setOpen}
      onValueChange={(next) => {
        if (next !== value) onSelect(next)
      }}
      trigger={
        <button
          type="button"
          aria-label={label}
          aria-keyshortcuts={shortcut?.key.toUpperCase()}
          className={cn(
            'flex min-h-9 w-full min-w-0 items-start gap-2.5 rounded-md px-2 py-1.5 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
            enabled
              ? 'hover:bg-accent data-popup-open:bg-accent'
              : 'cursor-default',
          )}
          data-slot="property-row-trigger"
        />
      }
      display={
        <>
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
          {shortcut && enabled ? (
            <ShortcutHint
              id={shortcut.id}
              className="mt-0.5 opacity-0 transition-opacity group-hover/property:opacity-100"
            />
          ) : null}
        </>
      }
    >
      {footer ? (
        <p className="text-muted-foreground text-xs">{footer}</p>
      ) : null}
    </PropertyPicker>
  )

  return (
    <li className="group/property min-w-0" data-slot="property-row">
      {shortcut && enabled ? (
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
      {disabledReason || shortcut ? (
        <Tooltip>
          <TooltipTrigger render={<span className="block" />}>
            {picker}
          </TooltipTrigger>
          <TooltipPopup side="left">
            {disabledReason ?? (
              <TooltipLabel
                label={shortcut?.label ?? label}
                shortcutId={shortcut?.id}
              />
            )}
          </TooltipPopup>
        </Tooltip>
      ) : (
        picker
      )}
    </li>
  )
}
