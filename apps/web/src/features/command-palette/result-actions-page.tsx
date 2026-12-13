import { t } from '@lingui/core/macro'
import { useState, type KeyboardEvent } from 'react'
import { ChevronLeftIcon } from 'lucide-react'
import type { PermissionCheck } from '@calibra-facil/auth/access'
import { Button } from '@calibra-facil/ui/button'
import {
  Command,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@calibra-facil/ui/command'
import { cn } from '@calibra-facil/ui/utils'

import {
  resultActions,
  type ResultEffect,
} from '@/features/search/result-actions'
import { SearchResultContent } from '@/features/search/search-result-content'
import type { SearchHit } from '@/features/search/types'

/**
 * The palette's second page for a result (Raycast-style): the actions legal on
 * the record the user was on, in the same dialog, under a title row that names
 * it. Nothing floats over the input, and there are no key hints. Esc (handled
 * by the dialog), Backspace on an empty filter and "Voltar" return to the
 * results; every effect is a navigation or a copy, and an action this role
 * cannot take stays listed, dimmed, with the reason.
 */
export function ResultActionsPage({
  hit,
  can,
  onBack,
  onClose,
  onApply,
}: {
  hit: SearchHit
  can: (permission: PermissionCheck) => boolean
  onBack: () => void
  onClose: () => void
  onApply: (effect: ResultEffect) => void
}) {
  const [filter, setFilter] = useState('')
  const specs = resultActions(hit, can)
  const title = hit.title

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Backspace' && filter === '') {
      event.preventDefault()
      onBack()
    }
  }

  return (
    <Command label={t`Ações de ${title}`} loop onKeyDown={handleKeyDown}>
      <div className="flex items-center gap-1 border-b py-1.5 ps-1.5 pe-3">
        <Button
          aria-label={t`Voltar aos resultados`}
          onClick={onBack}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <ChevronLeftIcon />
        </Button>
        <div
          className="flex min-w-0 flex-1 items-center gap-2.5 text-sm"
          data-slot="palette-actions-title"
        >
          <SearchResultContent hit={hit} showType />
        </div>
      </div>
      <CommandInput
        aria-label={t`Buscar ações`}
        autoFocus
        onValueChange={setFilter}
        placeholder={t`Buscar ações…`}
        value={filter}
      />
      <CommandList>
        <CommandEmpty>{t`Nenhuma ação encontrada.`}</CommandEmpty>
        <CommandGroup>
          {specs.map((spec) => {
            const unavailable = spec.disabledReason !== undefined
            return (
              <CommandItem
                className={cn(
                  'items-start',
                  unavailable &&
                    'cursor-not-allowed data-[selected=true]:bg-accent/64',
                )}
                data-unavailable={unavailable || undefined}
                key={spec.id}
                onSelect={() => {
                  if (unavailable) return
                  // The caller's `apply` closes the palette.
                  onApply(spec.effect)
                }}
                value={`${spec.id} ${spec.label}`}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn('truncate', unavailable && 'opacity-64')}>
                    {spec.label}
                  </span>
                  {unavailable ? (
                    <span className="text-muted-foreground text-xs leading-4">
                      <span className="sr-only">{t`Indisponível:`} </span>
                      {spec.disabledReason}
                    </span>
                  ) : null}
                </span>
              </CommandItem>
            )
          })}
        </CommandGroup>
      </CommandList>
      <CommandFooter>
        <Button onClick={onBack} size="sm" type="button" variant="ghost">
          {t`Voltar`}
        </Button>
        <Button
          className="ms-auto sm:hidden"
          onClick={onClose}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t`Fechar`}
        </Button>
      </CommandFooter>
    </Command>
  )
}
