import { t } from '@lingui/core/macro'
import { KeyboardEvent, useCallback, useState, type ReactNode } from 'react'
import type { SearchHit } from '@/features/search/types'
import { useCommandPalette } from './command-context'
import { OrganizationGroup } from './groups/organization-group'
import { LanguageGroup, ThemeGroup } from './groups/preference-groups'
import { PaletteRoot } from './palette-root'
import { PALETTE_PAGE } from './palette-pages'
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
      {activePage === PALETTE_PAGE.organizations ? (
        <SubPage key="organizations" placeholder={t`Buscar laboratório…`}>
          <OrganizationGroup />
        </SubPage>
      ) : activePage === PALETTE_PAGE.theme ? (
        <SubPage key="theme" filter={false} placeholder={t`Escolher o tema…`}>
          <ThemeGroup />
        </SubPage>
      ) : activePage === PALETTE_PAGE.language ? (
        <SubPage
          key="language"
          filter={false}
          placeholder={t`Escolher o idioma…`}
        >
          <LanguageGroup />
        </SubPage>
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

function SubPage({
  placeholder,
  filter = true,
  children,
}: {
  placeholder: string
  filter?: boolean
  children: ReactNode
}) {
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
    <Command onKeyDown={handleKeyDown} shouldFilter={filter} loop>
      <CommandInput
        aria-label={placeholder}
        autoFocus
        onValueChange={setSearchValue}
        placeholder={placeholder}
        value={searchValue}
      />
      <CommandList>{children}</CommandList>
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
