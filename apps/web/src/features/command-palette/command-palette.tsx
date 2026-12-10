import { KeyboardEvent, useCallback } from 'react'
import { useCommandPalette } from './command-context'
import { ContextGroup } from './groups/context-group'
import { QuickCreateGroup } from './groups/quick-create'
import { GlobalSearchGroup } from './groups/global-search'
import { NavigationGroup } from './groups/navigation-group'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandFooter,
  CommandInput,
  CommandList,
  CommandSeparator,
} from '@calibra-facil/ui/command'
import { Button } from '@calibra-facil/ui/button'
import { Kbd, KbdGroup } from '@calibra-facil/ui/kbd'
import { OrganizationGroup } from './groups/organization-group'

export function CommandPalette() {
  const { open, setOpen, activePage, setPages, searchValue, setSearchValue } =
    useCommandPalette()

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen)
    },
    [setOpen],
  )

  // Backspace on an empty query returns to the previous page; Escape closes.
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (activePage !== 'root' && e.key === 'Backspace' && !searchValue) {
        e.preventDefault()
        setPages((prev) => prev.slice(0, -1))
        setSearchValue('')
      }
    },
    [activePage, searchValue, setPages, setSearchValue],
  )

  const getPlaceholder = () => {
    switch (activePage) {
      case 'search-assets':
        return 'Buscar ativo por ID ou número de série…'
      case 'organizations':
        return 'Buscar laboratório…'
      case 'search-clients':
        return 'Buscar cliente por nome ou CNPJ…'
      case 'search-standards':
        return 'Buscar padrão por identificação…'
      case 'search-jobs':
        return 'Buscar calibração…'
      default:
        return 'Busque ou digite um comando…'
    }
  }

  return (
    <>
      <CommandDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="Paleta de comandos"
        description="Busque registros, navegue entre páginas e selecione ações."
      >
        <Command
          key={activePage}
          onKeyDown={handleKeyDown}
          shouldFilter={activePage === 'root' || activePage === 'organizations'}
        >
          <CommandInput
            autoFocus
            aria-label={getPlaceholder()}
            placeholder={getPlaceholder()}
            value={searchValue}
            onValueChange={setSearchValue}
          />
          <CommandList>
            {activePage === 'root' && (
              <CommandEmpty>Nenhum resultado encontrado.</CommandEmpty>
            )}

            {activePage === 'root' && (
              <>
                <ContextGroup />
                <QuickCreateGroup />
                <CommandSeparator />
                <GlobalSearchGroup
                  searchValue={searchValue}
                  onSearchModeSelect={() => setSearchValue('')}
                />
                <CommandSeparator />
                <NavigationGroup />
              </>
            )}

            {activePage === 'organizations' && <OrganizationGroup />}
            {activePage.startsWith('search-') && (
              <GlobalSearchGroup searchValue={searchValue} />
            )}
          </CommandList>
          <CommandFooter>
            {activePage !== 'root' ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPages((previous) => previous.slice(0, -1))
                  setSearchValue('')
                }}
              >
                Voltar
              </Button>
            ) : (
              <span className="flex items-center gap-3 max-sm:hidden">
                <span className="inline-flex items-center gap-1.5">
                  <KbdGroup>
                    <Kbd>↑</Kbd>
                    <Kbd>↓</Kbd>
                  </KbdGroup>
                  navegar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Kbd>↵</Kbd>
                  abrir
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Kbd>esc</Kbd>
                  fechar
                </span>
              </span>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="ms-auto sm:hidden"
              onClick={() => setOpen(false)}
            >
              Fechar
            </Button>
          </CommandFooter>
        </Command>
      </CommandDialog>
    </>
  )
}
