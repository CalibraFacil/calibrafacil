import { t } from '@lingui/core/macro'
import { KeyboardEvent, useCallback, useState } from 'react'
import type { SearchHit } from '@/features/search/types'
import { useCommandPalette } from './command-context'
import { OrganizationGroup } from './groups/organization-group'
import { PaletteRoot } from './palette-root'
import {
  Command,
  CommandDialog,
  CommandFooter,
  CommandInput,
  CommandList,
} from '@calibra-facil/ui/command'
import { Button } from '@calibra-facil/ui/button'

export function CommandPalette() {
  const { open, setOpen, activePage } = useCommandPalette()
  const [actionsHit, setActionsHit] = useState<SearchHit | null>(null)
  if (!open && actionsHit !== null) setActionsHit(null)

  return (
    <CommandDialog
      description={t`Busque registros em todos os módulos, vá para uma página ou crie algo.`}
      onOpenChange={(next, details) => {
        if (!next && actionsHit !== null && details.reason === 'escape-key') {
          details.cancel()
          setActionsHit(null)
          return
        }
        setOpen(next)
      }}
      open={open}
      title={t`Paleta de comandos`}
    >
      {activePage === 'organizations' ? (
        <OrganizationsPage key="organizations" />
      ) : (
        <PaletteRoot
          actionsHit={actionsHit}
          key="root"
          onActionsHitChange={setActionsHit}
        />
      )}
    </CommandDialog>
  )
}

function OrganizationsPage() {
  const { setOpen, setPages, searchValue, setSearchValue } = useCommandPalette()

  const back = () => {
    setPages((previous) => previous.slice(0, -1))
    setSearchValue('')
  }

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Backspace' && !searchValue) {
        event.preventDefault()
        setPages((previous) => previous.slice(0, -1))
        setSearchValue('')
      }
    },
    [searchValue, setPages, setSearchValue],
  )

  return (
    <Command onKeyDown={handleKeyDown}>
      <CommandInput
        aria-label={t`Buscar laboratório…`}
        autoFocus
        onValueChange={setSearchValue}
        placeholder={t`Buscar laboratório…`}
        value={searchValue}
      />
      <CommandList>
        <OrganizationGroup />
      </CommandList>
      <CommandFooter>
        <Button onClick={back} size="sm" type="button" variant="ghost">
          {t`Voltar`}
        </Button>
        <Button
          className="ms-auto sm:hidden"
          onClick={() => setOpen(false)}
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
