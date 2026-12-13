import { plural, t } from '@lingui/core/macro'
import type { ReactNode } from 'react'
import { ChevronDownIcon, ListFilterIcon, PlusIcon, XIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Menu, MenuPopup, MenuTrigger } from '@calibra-facil/ui/menu'

/**
 * The "Filtros" button of a list toolbar: a menu of the list's other filters
 * (due date, type, customer…). Each applied filter also shows as a removable
 * chip under the toolbar (`FilterChips`), so the button only says how many.
 * `compact` keeps the icon and the count (the name stays the accessible
 * label) for a toolbar whose view tabs need the row.
 */
export function ListFilterMenu({
  activeCount = 0,
  onOpenChange,
  compact = false,
  children,
}: {
  /** Filters applied from this menu (shown after the label). */
  activeCount?: number
  onOpenChange?: (open: boolean) => void
  compact?: boolean
  /** `MenuGroup`s of radio items. */
  children: ReactNode
}) {
  return (
    <Menu onOpenChange={onOpenChange}>
      <MenuTrigger
        render={
          !compact ? (
            <Button variant="outline" size="sm" />
          ) : activeCount === 0 ? (
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={t`Filtros`}
              title={t`Filtros`}
            />
          ) : (
            <Button
              variant="outline"
              size="sm"
              aria-label={plural(activeCount, {
                0: 'Filtros (0 aplicados)',
                one: 'Filtros (# aplicado)',
                other: 'Filtros (# aplicados)',
              })}
              title={t`Filtros`}
            />
          )
        }
      >
        <ListFilterIcon />
        {compact ? null : t`Filtros`}
        {activeCount > 0 ? (
          <span className="font-normal text-muted-foreground text-xs tabular-nums">
            {activeCount}
          </span>
        ) : null}
        {compact ? null : <ChevronDownIcon className="opacity-72" />}
      </MenuTrigger>
      <MenuPopup align="end" className="min-w-56">
        {children}
      </MenuPopup>
    </Menu>
  )
}

/** One applied filter, shown as a removable chip. */
export type FilterChip = {
  id: string
  /** What the filter keeps ("Atribuídas a mim", "Cliente: Usinagem Tupã"). */
  label: ReactNode
  /** Plain-text label for the remove button's accessible name. */
  text: string
  onRemove: () => void
}

/**
 * The row of applied filters under a list toolbar (spec L4). Each chip removes
 * its own filter; a ghost "+ Filtro" chip opens the same menu as the
 * toolbar's "Filtros" button; with two or more, "Limpar filtros" removes them
 * all. Renders nothing when no filter is applied, so the toolbar keeps one row.
 */
export function FilterChips({
  chips,
  onClearAll,
  filterMenu,
}: {
  chips: ReadonlyArray<FilterChip>
  onClearAll?: () => void
  /** The `ListFilterMenu` content (its `MenuGroup`s), offered from "+ Filtro". */
  filterMenu?: ReactNode
}) {
  if (chips.length === 0) return null
  return (
    <div
      data-slot="list-filter-chips"
      role="group"
      aria-label={t`Filtros aplicados`}
      className="flex flex-wrap items-center gap-1.5 px-1 pb-2 sm:px-1.5"
    >
      {chips.map((chip) => {
        const text = chip.text
        return (
          <Button
            key={chip.id}
            type="button"
            variant="outline"
            size="xs"
            className="rounded-full before:rounded-full"
            onClick={chip.onRemove}
            aria-label={t`${text}: remover filtro`}
            title={t`Remover filtro`}
            data-slot="filter-chip"
          >
            {chip.label}
            <XIcon aria-hidden />
          </Button>
        )
      })}
      {filterMenu ? (
        <Menu>
          <MenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="rounded-full text-muted-foreground before:rounded-full"
                data-slot="filter-chip-add"
              />
            }
          >
            <PlusIcon aria-hidden />
            {t`Filtro`}
          </MenuTrigger>
          <MenuPopup align="start" className="min-w-56">
            {filterMenu}
          </MenuPopup>
        </Menu>
      ) : null}
      {chips.length > 1 && onClearAll ? (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          onClick={onClearAll}
        >
          {t`Limpar filtros`}
        </Button>
      ) : null}
    </div>
  )
}
