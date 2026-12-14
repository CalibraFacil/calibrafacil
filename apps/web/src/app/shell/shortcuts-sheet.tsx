import { t } from '@lingui/core/macro'
import { useId, useState } from 'react'
import { SearchIcon } from 'lucide-react'

import { Input } from '@calibra-facil/ui/input'
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
} from '@calibra-facil/ui/sheet'
import {
  groupShortcuts,
  shortcutSearchText,
  ShortcutKeys,
  useRegisteredShortcuts,
  type RegisteredShortcut,
} from '@calibra-facil/ui/shortcuts'
import { Switch } from '@calibra-facil/ui/switch'
import { cn } from '@calibra-facil/ui/utils'

export function filterShortcuts(
  shortcuts: readonly RegisteredShortcut[],
  query: string,
): RegisteredShortcut[] {
  const words = query
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return [...shortcuts]
  return shortcuts.filter((shortcut) => {
    const text = shortcutSearchText(shortcut)
    return words.every((word) => text.includes(word))
  })
}

export function ShortcutsSheet({
  open,
  onOpenChange,
  singleKeyEnabled,
  onSingleKeyChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  singleKeyEnabled: boolean
  onSingleKeyChange: (enabled: boolean) => void
}) {
  const switchId = useId()
  const hintId = useId()
  const [query, setQuery] = useState('')
  const registered = useRegisteredShortcuts()
  const groups = groupShortcuts(filterShortcuts(registered, query))

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery('')
        onOpenChange(next)
      }}
    >
      <SheetPopup side="right" className="sm:max-w-sm">
        <SheetHeader className="gap-3 pb-3">
          <SheetTitle>{t`Atalhos de teclado`}</SheetTitle>
          <SheetDescription>
            {t`Atalhos de uma tecla só navegam: nenhum aprova, libera, assina, cancela ou exclui.`}
          </SheetDescription>
          <div className="relative">
            <SearchIcon
              aria-hidden
              className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={t`Buscar atalhos`}
              placeholder={t`Buscar atalhos`}
              className="ps-8"
            />
          </div>
        </SheetHeader>
        <SheetPanel className="grid content-start gap-5 pt-1">
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground" role="status">
              {t`Nenhum atalho para “${query}”.`}
            </p>
          ) : null}
          {groups.map((group) => (
            <section
              key={group.group}
              aria-label={group.group}
              className="grid gap-1"
            >
              <p className="text-xs font-medium text-muted-foreground">
                {group.group}
              </p>
              <dl className="grid">
                {group.shortcuts.map((shortcut) => (
                  <div
                    key={shortcut.id}
                    className={cn(
                      'flex min-h-8 items-center justify-between gap-4 text-sm',
                      shortcut.singleKey && !singleKeyEnabled && 'opacity-64',
                    )}
                  >
                    <dt>{shortcut.label}</dt>
                    <dd>
                      <ShortcutKeys binding={shortcut.binding} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
            <div className="grid gap-0.5">
              <label htmlFor={switchId} className="text-sm font-medium">
                {t`Atalhos de uma tecla`}
              </label>
              <p id={hintId} className="text-xs text-muted-foreground">
                {t`Desligue se usa entrada por voz ou digita sem querer. A busca (Ctrl K ou ⌘K) e os atalhos com modificador continuam ativos.`}
              </p>
            </div>
            <Switch
              id={switchId}
              aria-describedby={hintId}
              checked={singleKeyEnabled}
              onCheckedChange={(checked) => onSingleKeyChange(checked)}
            />
          </div>
        </SheetPanel>
      </SheetPopup>
    </Sheet>
  )
}
