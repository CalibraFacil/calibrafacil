import { plural, t } from '@lingui/core/macro'
import { useState, type KeyboardEvent } from 'react'
import { useRouter } from '@tanstack/react-router'
import {
  ChevronRightIcon,
  ClockIcon,
  PinIcon,
  WifiOffIcon,
  type LucideIcon,
} from 'lucide-react'
import { checkRolePermission } from '@calibra-facil/auth/client'
import type { PermissionCheck } from '@calibra-facil/auth/access'
import { Button } from '@calibra-facil/ui/button'
import {
  Command,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@calibra-facil/ui/command'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'
import { cn } from '@calibra-facil/ui/utils'

import { useIsMacPlatform } from '@/app/shell/use-mac-platform'
import { useCurrentRole } from '@/hooks/use-current-role'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'
import {
  offlineSearchNotice,
  resolveSearchScope,
} from '@/features/search/availability'
import { groupResults, type SearchGroup } from '@/features/search/grouping'
import type { ResultEffect } from '@/features/search/result-actions'
import { SearchResultContent } from '@/features/search/search-result-content'
import { searchPageHref, seeAllHref } from '@/features/search/search-params'
import {
  SEARCH_DEBOUNCE_MS,
  SEARCH_MIN_LENGTH,
  formatSearchCount,
  joinNames,
  searchTypeLabel,
  seeAllLabel,
  type SearchHit,
  type SearchType,
} from '@/features/search/types'
import { useDebouncedCallback } from '@/features/search/use-debounced-callback'
import { useExactMatchOpener } from '@/features/search/use-exact-match-opener'
import { useFederatedSearch } from '@/features/search/use-federated-search'

import { useCommandPalette } from './command-context'
import { ResultActionsPage } from './result-actions-page'
import {
  commandsLead,
  groupCommands,
  matchCommands,
  paletteSectionHeading,
  type PaletteCommand,
} from './commands'
import { usePaletteCommands } from './use-palette-commands'
import { usePaletteRecents, type PaletteRecent } from './use-palette-recents'

/** Rows a group shows in "Tudo", and rows fetched to rank them. */
const GROUP_CAP = 5
const FETCH_LIMIT = 10
/** Rows a scoped type shows. */
const SCOPED_CAP = 10

function valueOf(kind: string, id: string) {
  return `${kind}:${id}`
}

const ALL_RESULTS_VALUE = 'all:results'

function typeNames(types: readonly SearchType[]): string {
  return joinNames(types.map((type) => searchTypeLabel(type)))
}

/**
 * The palette's first page (spec §3.8): one box that searches every register
 * the user can read and lists commands in the same list. Nothing to pick first.
 */
export function PaletteRoot({
  actionsHit,
  onActionsHitChange,
}: {
  /**
   * The result whose actions page is showing, or null for the results page.
   * Held by the dialog so its Escape handler can step back instead of closing.
   */
  actionsHit: SearchHit | null
  onActionsHitChange: (hit: SearchHit | null) => void
}) {
  const router = useRouter()
  const { open, setOpen, searchValue, setSearchValue } = useCommandPalette()
  const role = useCurrentRole()
  const offline = useDesktopCloudOnlyUnavailable()
  const mac = useIsMacPlatform()
  const allCommands = usePaletteCommands()
  const recentRecords = usePaletteRecents()
  const pinnedRecords = recentRecords.filter((record) => record.pinned)
  const recents = recentRecords.filter((record) => !record.pinned)

  // The registers are asked for `query`, which trails the input by the
  // debounce; commands and the rest follow the input at once.
  const [query, setQuery] = useState('')
  const debounced = useDebouncedCallback(setQuery, SEARCH_DEBOUNCE_MS)
  const [scopeType, setScopeType] = useState<SearchType | null>(null)
  const [selected, setSelected] = useState('')

  const can = (permission: PermissionCheck) =>
    checkRolePermission(role, permission)
  const scope = resolveSearchScope({ can, offline })
  const notice = offline ? offlineSearchNotice(scope) : null

  const raw = searchValue.trim()
  const minLength = SEARCH_MIN_LENGTH
  const placeholder = t`Buscar por código, nome ou número de série…`
  const searching = query.length >= SEARCH_MIN_LENGTH
  const typedLongEnough = raw.length >= SEARCH_MIN_LENGTH

  // Every register is asked, whatever the scope: the type chips need each
  // type's count, and a scoped view is the same answer filtered.
  const search = useFederatedSearch({
    query,
    scope,
    limit: FETCH_LIMIT,
    enabled: open,
  })

  const scopeTabs = searching
    ? scope.types.filter((type) => (search.byType[type]?.total ?? 0) > 0)
    : []
  const scopeOrder: Array<SearchType | null> = [null, ...scopeTabs]
  // A scope the new answer has nothing for falls back to "Tudo", but not
  // while that answer is still on its way.
  const activeScope: SearchType | null =
    scopeType !== null &&
    (scopeTabs.includes(scopeType) || search.isFetching || search.isStale)
      ? scopeType
      : null

  const results = searching
    ? groupResults(
        activeScope === null
          ? search.byType
          : { [activeScope]: search.byType[activeScope] },
        {
          query,
          cap: activeScope === null ? GROUP_CAP : SCOPED_CAP,
          promoteExact: activeScope === null,
        },
      )
    : { topHit: null, groups: [] }
  const hitCount =
    (results.topHit ? 1 : 0) +
    results.groups.reduce((sum, group) => sum + group.hits.length, 0)

  const commands = matchCommands(allCommands, raw)
  const commandBlocks = groupCommands(commands)
  const leadWithCommands = commandsLead(commands, raw)
  const showPinned = raw === '' && pinnedRecords.length > 0
  const showRecents = raw === '' && recents.length > 0

  // Rows of an earlier query stay on screen while the new one loads, but they
  // cannot be selected: Enter never opens a record the user has typed past.
  const stale = typedLongEnough && (raw !== query || search.isStale)
  const busy = typedLongEnough && (raw !== query || search.isFetching)
  const waiting =
    typedLongEnough && hitCount === 0 && (busy || search.isPending)
  const noResults =
    typedLongEnough &&
    !waiting &&
    !search.allFailed &&
    hitCount === 0 &&
    commands.length === 0

  // The rows in the order they are drawn. cmdk only reselects when the
  // selected row goes away, so a new list would keep an old selection: the
  // selection is set here, to the first row that can be chosen, each time the
  // list changes.
  const commandValues = commandBlocks.flatMap((block) =>
    block.commands.map((command) => valueOf('cmd', command.id)),
  )
  const resultValues = [
    ...(results.topHit ? [valueOf('hit', results.topHit.key)] : []),
    ...(leadWithCommands ? commandValues : []),
    ...results.groups.flatMap((group) => [
      ...group.hits.map((hit) => valueOf('hit', hit.key)),
      ...(group.hasMore ? [valueOf('more', group.type)] : []),
    ]),
  ]
  const hasResults = results.topHit !== null || results.groups.length > 0
  const orderedValues = [
    ...(showPinned ? pinnedRecords.map((r) => valueOf('recent', r.key)) : []),
    ...(showRecents ? recents.map((r) => valueOf('recent', r.key)) : []),
    ...resultValues,
    ...(leadWithCommands ? [] : commandValues),
    ...(hasResults ? [ALL_RESULTS_VALUE] : []),
  ]
  const disabledValues = new Set(
    stale
      ? [
          ...(results.topHit ? [valueOf('hit', results.topHit.key)] : []),
          ...results.groups.flatMap((group) => [
            ...group.hits.map((hit) => valueOf('hit', hit.key)),
            valueOf('more', group.type),
          ]),
          ALL_RESULTS_VALUE,
        ]
      : [],
  )
  const listSignature = orderedValues.join('|') + (stale ? '|stale' : '')
  const [seenSignature, setSeenSignature] = useState('')
  if (listSignature !== seenSignature) {
    setSeenSignature(listSignature)
    setSelected(orderedValues.find((value) => !disabledValues.has(value)) ?? '')
  }

  // The hit under the cursor, for the action panel (cmdk keeps the value).
  const hits = [
    ...(results.topHit ? [results.topHit] : []),
    ...results.groups.flatMap((group) => group.hits),
  ]
  const selectedHit = stale
    ? null
    : (hits.find(
        (hit) =>
          valueOf('hit', hit.key).toLowerCase() === selected.toLowerCase(),
      ) ?? null)

  const close = () => setOpen(false)
  const go = (href: string) => {
    close()
    void router.navigate({ href })
  }
  const apply = (effect: ResultEffect) => {
    if (effect.kind === 'navigate') go(effect.href)
    else if (effect.kind === 'new-tab') {
      close()
      window.open(
        router.history.createHref(effect.href),
        '_blank',
        'noopener,noreferrer',
      )
    } else {
      close()
      void navigator.clipboard
        ?.writeText(effect.text)
        .then(() => {
          const what = effect.what
          toast.success(t`${what} copiado`)
        })
        .catch(() => toast.error(t`Não foi possível copiar`))
    }
  }
  // "Ver todos" of a type goes to the register's own list when it has one
  // (same query, same rows, paginated); the results page serves the types
  // without a list and the mixed view.
  const seeAllOf = (group: SearchGroup) => go(seeAllHref(group, query))
  const seeAllResults = () => {
    const scoped = results.groups.find((group) => group.type === activeScope)
    go(scoped ? seeAllHref(scoped, query) : searchPageHref(query))
  }

  // Enter before the registers answered (a code pasted and confirmed at once)
  // opens the exact match as soon as it resolves.
  const exactMatch = useExactMatchOpener({
    scope,
    limit: FETCH_LIMIT,
    onOpen: (hit) => go(hit.href),
  })

  const handleValueChange = (next: string) => {
    exactMatch.cancel()
    // A paste (more than one character at once) is a finished query: search
    // now instead of waiting out the typing pause.
    const pasted = next.length - searchValue.length > 1
    setSearchValue(next)
    const trimmed = next.trim()
    if (trimmed.length < SEARCH_MIN_LENGTH || pasted) debounced.flush(trimmed)
    else debounced.call(trimmed)
  }

  const openActions = () => {
    if (selectedHit) onActionsHitChange(selectedHit)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented) return
    // Tab scopes the search to one type, but only from the input, only while
    // there is a query with results in more than one type, and only until the
    // first or last type: past either end Tab moves focus on as usual, so the
    // chips, "Ações" and "Fechar" stay reachable and Tab never traps a user.
    if (
      event.key === 'Tab' &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      if (event.target instanceof HTMLInputElement && scopeTabs.length > 1) {
        const index = scopeOrder.indexOf(activeScope)
        const next = scopeOrder[index + (event.shiftKey ? -1 : 1)]
        if (next !== undefined) {
          event.preventDefault()
          setScopeType(next)
          setSelected('')
        }
      }
      return
    }
    if (event.key === 'Backspace' && raw === '' && activeScope !== null) {
      event.preventDefault()
      setScopeType(null)
      return
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      // The platform's modifier (⌘ on a Mac, Ctrl elsewhere) with Enter opens
      // the actions of the selected result. Any other modified Enter does
      // nothing, so cmdk never runs the selected row for it.
      event.preventDefault()
      const platformModifier = mac ? event.metaKey : event.ctrlKey
      if (platformModifier && !event.shiftKey && !event.altKey) openActions()
      return
    }
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.altKey &&
      typedLongEnough &&
      selected === '' &&
      (raw !== query || search.isFetching || search.isPending)
    ) {
      event.preventDefault()
      exactMatch.request(raw)
      return
    }
    if (event.key === 'ArrowRight' && selectedHit) {
      const target = event.target
      if (
        target instanceof HTMLInputElement &&
        target.selectionStart === target.value.length &&
        target.selectionEnd === target.value.length
      ) {
        event.preventDefault()
        openActions()
      }
    }
  }

  const runCommand = (command: PaletteCommand) => {
    if (!command.keepOpen) close()
    command.run()
  }

  const renderCommands = () =>
    commandBlocks.map(({ section, commands: inSection }) => (
      <CommandGroup heading={paletteSectionHeading(section)} key={section}>
        {inSection.map((command) => (
          <CommandItem
            key={command.id}
            onSelect={() => runCommand(command)}
            value={valueOf('cmd', command.id)}
          >
            <span aria-hidden="true" className="text-muted-foreground">
              {command.icon}
            </span>
            <span className="min-w-0 flex-1 truncate">{command.label}</span>
            {command.hint ? (
              <span className="shrink-0 text-muted-foreground text-xs">
                {command.hint}
              </span>
            ) : null}
          </CommandItem>
        ))}
      </CommandGroup>
    ))

  const renderRecords = (
    heading: string,
    records: PaletteRecent[],
    Icon: LucideIcon,
  ) => (
    <CommandGroup heading={heading}>
      {records.map((record) => (
        <CommandItem
          key={record.key}
          onSelect={() => go(record.href)}
          value={valueOf('recent', record.key)}
        >
          <Icon aria-hidden="true" className="text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{record.label}</span>
          <span className="shrink-0 text-muted-foreground text-xs">
            {record.noun}
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  )

  const renderGroup = (group: SearchGroup) => (
    <CommandGroup heading={searchTypeLabel(group.type)} key={group.type}>
      {group.hits.map((hit) => (
        <CommandItem
          disabled={stale}
          key={hit.key}
          onSelect={() => go(hit.href)}
          value={valueOf('hit', hit.key)}
        >
          <SearchResultContent hit={hit} query={query} />
        </CommandItem>
      ))}
      {group.hasMore ? (
        <CommandItem
          disabled={stale}
          onSelect={() => seeAllOf(group)}
          value={valueOf('more', group.type)}
        >
          <span className="flex-1 ps-6.5 text-muted-foreground">
            {seeAllLabel(group.total, group.partial)}
          </span>
          <ChevronRightIcon
            aria-hidden="true"
            className="text-muted-foreground"
          />
        </CommandItem>
      ) : null}
    </CommandGroup>
  )

  const announcement = !typedLongEnough
    ? ''
    : waiting
      ? t`Buscando…`
      : hitCount > 0
        ? plural(hitCount, {
            0: '0 resultados',
            one: '# resultado',
            other: '# resultados',
          })
        : t`Nenhum resultado`

  const failedNames = typeNames(
    search.failed.flatMap((fetcher) => fetcher.types),
  )

  if (actionsHit !== null) {
    return (
      <ResultActionsPage
        can={can}
        hit={actionsHit}
        onApply={apply}
        onBack={() => onActionsHitChange(null)}
        onClose={close}
      />
    )
  }

  return (
    <Command
      label={t`Buscar e ir para`}
      loop
      onKeyDown={handleKeyDown}
      onValueChange={setSelected}
      shouldFilter={false}
      value={selected}
    >
      <CommandInput
        aria-label={placeholder}
        autoFocus
        onValueChange={handleValueChange}
        placeholder={placeholder}
        value={searchValue}
      />
      {scopeTabs.length > 1 ? (
        <div
          aria-label={t`Filtrar por tipo`}
          className="flex shrink-0 gap-1 overflow-x-auto border-b px-2.5 py-1.5"
          role="group"
        >
          {scopeOrder.map((type) => (
            <Button
              aria-pressed={activeScope === type}
              className={cn(
                'shrink-0',
                activeScope === type && 'bg-accent text-accent-foreground',
              )}
              key={type ?? 'all'}
              onClick={() => {
                setScopeType(type)
                setSelected('')
              }}
              size="xs"
              type="button"
              variant="ghost"
            >
              {type === null ? t`Tudo` : searchTypeLabel(type)}
              {type === null ? null : (
                <span className="text-muted-foreground tabular-nums">
                  {formatSearchCount(
                    search.byType[type]?.total ?? 0,
                    search.byType[type]?.partial,
                  )}
                </span>
              )}
            </Button>
          ))}
        </div>
      ) : null}
      <CommandList aria-busy={busy}>
        {notice ? (
          <div
            className="mb-1 flex items-start gap-2 rounded-md bg-muted/64 px-2.5 py-2 text-muted-foreground text-xs"
            role="note"
          >
            <WifiOffIcon
              aria-hidden="true"
              className="mt-0.5 size-3.5 shrink-0"
            />
            <span>{notice}</span>
          </div>
        ) : null}

        {raw.length === 1 ? (
          <p className="px-2.5 py-2 text-muted-foreground text-xs">
            {t`Digite pelo menos ${minLength} caracteres para buscar nos registros.`}
          </p>
        ) : null}

        {showPinned ? renderRecords(t`Fixados`, pinnedRecords, PinIcon) : null}
        {showRecents ? renderRecords(t`Recentes`, recents, ClockIcon) : null}

        {results.topHit ? (
          <CommandGroup heading={t`Melhor resultado`}>
            <CommandItem
              disabled={stale}
              onSelect={() => go(results.topHit?.href ?? '/dashboard')}
              value={valueOf('hit', results.topHit.key)}
            >
              <SearchResultContent
                hit={results.topHit}
                showType
                query={query}
              />
            </CommandItem>
          </CommandGroup>
        ) : null}

        {leadWithCommands ? renderCommands() : null}

        {results.groups.map(renderGroup)}

        {waiting ? (
          <div aria-hidden="true" className="flex flex-col gap-2 px-2.5 py-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        ) : null}

        {searching && search.failed.length > 0 && !search.allFailed ? (
          <div
            className="mx-0.5 my-1 flex items-center justify-between gap-2 rounded-md bg-muted/64 px-2.5 py-2 text-xs"
            role="alert"
          >
            <span className="text-muted-foreground">
              {t`Não foi possível buscar em ${failedNames}.`}
            </span>
            <Button
              onClick={search.retry}
              size="xs"
              type="button"
              variant="ghost"
            >
              {t`Tentar de novo`}
            </Button>
          </div>
        ) : null}

        {search.allFailed && searching ? (
          <div
            className="flex flex-col items-center gap-2 px-4 py-6 text-center"
            role="alert"
          >
            <p className="text-sm">{t`Não foi possível buscar agora.`}</p>
            <p className="text-muted-foreground text-xs">
              {t`Verifique a conexão e tente de novo.`}
            </p>
            <Button
              onClick={search.retry}
              size="sm"
              type="button"
              variant="outline"
            >
              {t`Tentar de novo`}
            </Button>
          </div>
        ) : null}

        {noResults ? (
          <div className="px-4 py-6 text-center">
            <p className="text-sm">{t`Nenhum resultado para “${raw}”.`}</p>
            <p className="mt-1 text-muted-foreground text-xs">
              {t`Tente o código completo (CAL-2026-0125), o número de série ou parte do nome.`}
            </p>
          </div>
        ) : null}

        {leadWithCommands ? null : renderCommands()}

        {results.topHit || results.groups.length > 0 ? (
          <CommandGroup>
            <CommandItem
              disabled={stale}
              onSelect={seeAllResults}
              value={ALL_RESULTS_VALUE}
            >
              <ChevronRightIcon
                aria-hidden="true"
                className="text-muted-foreground"
              />
              <span>{t`Ver todos os resultados de “${query}”`}</span>
            </CommandItem>
          </CommandGroup>
        ) : null}
      </CommandList>
      <div aria-live="polite" className="sr-only" role="status">
        {announcement}
      </div>
      <CommandFooter className="gap-3">
        <div className="ms-auto flex items-center gap-1.5">
          {selectedHit ? (
            // The actions of the selected result, as a second page of this
            // dialog. The keys (⌘/Ctrl + Enter, →) are not drawn; assistive
            // technology is told through aria-keyshortcuts.
            <Button
              aria-keyshortcuts={mac ? 'Meta+Enter' : 'Control+Enter'}
              onClick={openActions}
              size="xs"
              type="button"
              variant="ghost"
            >
              {t`Ações`}
            </Button>
          ) : null}
          <Button
            className="sm:hidden"
            onClick={close}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t`Fechar`}
          </Button>
        </div>
      </CommandFooter>
    </Command>
  )
}
