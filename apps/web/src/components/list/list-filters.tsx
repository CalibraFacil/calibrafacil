import { plural, t } from '@lingui/core/macro'
import type { ReactNode } from 'react'
import { ChevronDownIcon, ListFilterIcon, PlusIcon, XIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Menu, MenuPopup, MenuTrigger } from '@calibra-facil/ui/menu'

export function ListFilterMenu({
  activeCount = 0,
  onOpenChange,
  compact = false,
  children,
}: {
  activeCount?: number
  onOpenChange?: (open: boolean) => void
  compact?: boolean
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

export type FilterChip = {
  id: string
  label: ReactNode
  text: string
  onRemove: () => void
}

export function FilterChips({
  chips,
  onClearAll,
  filterMenu,
}: {
  chips: ReadonlyArray<FilterChip>
  onClearAll?: () => void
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
