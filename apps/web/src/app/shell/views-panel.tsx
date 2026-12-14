import { t } from '@lingui/core/macro'
import { useId, type ReactNode } from 'react'
import {
  ClockIcon,
  PanelLeftIcon,
  PinIcon,
  PinOffIcon,
  SearchIcon,
  type LucideIcon,
} from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Kbd } from '@calibra-facil/ui/kbd'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import type { NavCount } from './nav-counts'
import { NavAnchor } from './nav-anchor'

export type PanelItem = {
  id: string
  label: string
  href: string
  icon: LucideIcon
  active: boolean
  count?: NavCount
  unavailable?: boolean
  tourId?: string
}

export type PanelGroup = {
  label?: string
  items: readonly PanelItem[]
}

export type PanelRecord = {
  key: string
  label: string
  href: string
  active: boolean
  pinned: boolean
}

const ROW =
  'flex h-8 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-sm text-sidebar-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&>svg]:size-4 [&>svg]:shrink-0'

function countLabel(count: NavCount) {
  return count.value > 999 ? '999+' : String(count.value)
}

function PanelRow({
  item,
  onNavigate,
}: {
  item: PanelItem
  onNavigate: () => void
}) {
  return (
    <NavAnchor
      href={item.href}
      onNavigate={onNavigate}
      aria-current={item.active ? 'page' : undefined}
      aria-disabled={item.unavailable || undefined}
      title={item.unavailable ? t`Disponível online` : undefined}
      data-tour={item.tourId}
      className={cn(
        ROW,
        item.active &&
          'bg-brand/8 font-medium text-foreground hover:bg-brand/10 dark:bg-brand/14',
        item.unavailable && 'cursor-not-allowed opacity-64',
      )}
    >
      <item.icon aria-hidden />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.unavailable ? (
        <span className="sr-only">{t`(disponível online)`}</span>
      ) : null}
      {item.count ? (
        <span
          className={cn(
            'shrink-0 text-xs tabular-nums',
            item.count.tone === 'critical'
              ? cn('font-semibold', STATUS_TONE.critical.text)
              : item.count.tone === 'warning'
                ? STATUS_TONE.warning.text
                : item.active
                  ? 'text-foreground'
                  : 'text-muted-foreground',
          )}
        >
          <span className="sr-only">: </span>
          {countLabel(item.count)}
        </span>
      ) : null}
    </NavAnchor>
  )
}

function PanelSection({
  label,
  className,
  children,
}: {
  label?: string
  className?: string
  children: ReactNode
}) {
  const labelId = useId()
  return (
    <div className={className}>
      {label ? (
        <div
          id={labelId}
          className="flex h-7 items-center px-2 text-xs font-medium text-muted-foreground"
        >
          {label}
        </div>
      ) : null}
      <ul
        aria-labelledby={label ? labelId : undefined}
        className="flex flex-col gap-0.5"
      >
        {children}
      </ul>
    </div>
  )
}

function RecordRow({
  record,
  icon: Icon,
  onNavigate,
  onTogglePin,
}: {
  record: PanelRecord
  icon: LucideIcon
  onNavigate: () => void
  onTogglePin: () => void
}) {
  const label = record.label
  return (
    <li className="group/record relative">
      <NavAnchor
        href={record.href}
        onNavigate={onNavigate}
        aria-current={record.active ? 'page' : undefined}
        className={cn(ROW, 'pe-9', record.active && 'text-foreground')}
      >
        <Icon aria-hidden />
        <span className="min-w-0 flex-1 truncate">{record.label}</span>
      </NavAnchor>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={onTogglePin}
        aria-label={record.pinned ? t`Desafixar ${label}` : t`Fixar ${label}`}
        title={record.pinned ? t`Desafixar` : t`Fixar`}
        className="absolute end-1 top-1/2 -translate-y-1/2 text-muted-foreground opacity-0 transition-opacity group-hover/record:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
      >
        {record.pinned ? <PinOffIcon aria-hidden /> : <PinIcon aria-hidden />}
      </Button>
    </li>
  )
}

export function SearchButton({
  shortcut,
  onSearch,
  compact = false,
}: {
  shortcut: string
  onSearch: () => void
  compact?: boolean
}) {
  const keyshortcuts = shortcut === '⌘K' ? 'Meta+K' : 'Control+K'
  if (compact) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onSearch}
        aria-label={t`Buscar`}
        aria-keyshortcuts={keyshortcuts}
        title={t`Buscar (${shortcut})`}
        data-tour="search"
        className="text-sidebar-foreground"
      >
        <SearchIcon aria-hidden />
      </Button>
    )
  }
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onSearch}
      aria-keyshortcuts={keyshortcuts}
      data-tour="search"
      className="min-w-0 flex-1 justify-start text-muted-foreground"
    >
      <SearchIcon aria-hidden />
      <span className="flex-1 text-start">{t`Buscar`}</span>
      <Kbd aria-hidden>{shortcut}</Kbd>
    </Button>
  )
}

export function ViewsPanel({
  title,
  groups,
  pinned,
  recent,
  searchShortcut,
  onSearch,
  onCollapse,
  onNavigate,
  onTogglePin,
  createMenu,
  footer,
  collapsible = true,
  className,
}: {
  title: string
  groups: readonly PanelGroup[]
  pinned: readonly PanelRecord[]
  recent: readonly PanelRecord[]
  searchShortcut: string
  onSearch: () => void
  onCollapse?: () => void
  onNavigate: () => void
  onTogglePin: (key: string) => void
  createMenu?: ReactNode
  footer?: ReactNode
  collapsible?: boolean
  className?: string
}) {
  return (
    <nav
      aria-label={t`Visões: ${title}`}
      className={cn(
        'flex w-60 shrink-0 flex-col border-e border-sidebar-border bg-sidebar',
        className,
      )}
    >
      <div className="flex flex-col gap-2 px-3 pt-3 pb-2">
        <div className="flex h-7 items-center justify-between ps-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {title}
          </p>
          {collapsible && onCollapse ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={onCollapse}
              aria-label={t`Recolher painel`}
              aria-keyshortcuts="["
              title={t`Recolher painel ([)`}
              className="text-muted-foreground"
            >
              <PanelLeftIcon aria-hidden />
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <SearchButton shortcut={searchShortcut} onSearch={onSearch} />
          {createMenu}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-1 pb-2">
        {groups.map((group, index) =>
          group.items.length > 0 ? (
            <PanelSection
              key={group.label ?? `group-${index}`}
              {...(group.label ? { label: group.label } : {})}
            >
              {group.items.map((item) => (
                <li key={item.id}>
                  <PanelRow item={item} onNavigate={onNavigate} />
                </li>
              ))}
            </PanelSection>
          ) : null,
        )}
        {pinned.length > 0 ? (
          <PanelSection label={t`Fixados`}>
            {pinned.map((record) => (
              <RecordRow
                key={record.key}
                record={record}
                icon={PinIcon}
                onNavigate={onNavigate}
                onTogglePin={() => onTogglePin(record.key)}
              />
            ))}
          </PanelSection>
        ) : null}
        {recent.length > 0 ? (
          <PanelSection label={t`Recentes`}>
            {recent.map((record) => (
              <RecordRow
                key={record.key}
                record={record}
                icon={ClockIcon}
                onNavigate={onNavigate}
                onTogglePin={() => onTogglePin(record.key)}
              />
            ))}
          </PanelSection>
        ) : null}
      </div>

      {footer ? (
        <div className="flex flex-col gap-2 border-t border-sidebar-border px-2 py-2">
          {footer}
        </div>
      ) : null}
    </nav>
  )
}
