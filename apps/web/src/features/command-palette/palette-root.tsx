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
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Command,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@calibra-facil/ui/command'
import { ShortcutHint, ShortcutKeys } from '@calibra-facil/ui/shortcuts'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'
import { cn } from '@calibra-facil/ui/utils'

import { useSingleKeyShortcuts } from '@/app/shell/shell-preferences'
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
import { useRecordScope } from './use-record-scope'

const GROUP_CAP = 5
const FETCH_LIMIT = 10
const SCOPED_CAP = 10

function valueOf(kind: string, id: string) {
  return `${kind}:${id}`
}

const ALL_RESULTS_VALUE = 'all:results'

function typeNames(types: readonly SearchType[]): string {
  return joinNames(types.map((type) => searchTypeLabel(type)))
}

export function PaletteRoot({
  actionsHit,
  onActionsHitChange,
}: {
  actionsHit: SearchHit | null
  onActionsHitChange: (hit: SearchHit | null) => void
}) {
  const router = useRouter()
  const { open, setOpen, searchValue, setSearchValue } = useCommandPalette()
  const role = useCurrentRole()
  const offline = useDesktopCloudOnlyUnavailable()
  const mac = useIsMacPlatform()
  const allCommands = usePaletteCommands()
  const recordScope = useRecordScope()
  const singleKeys = useSingleKeyShortcuts()
  const recentRecords = usePaletteRecents()
  const pinnedRecords = recentRecords.filter((record) => record.pinned)
  const recents = recentRecords.filter(
    (record) => !record.pinned && record.href !== recordScope?.ref.path,
  )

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
  const recordFirst = raw === '' && recordScope !== null
  const groupedCommands = groupCommands(commands)
  const recordBlocks = recordFirst
    ? groupedCommands.filter((block) => block.section === 'record')
    : []
  const commandBlocks = recordFirst
    ? groupedCommands.filter((block) => block.section !== 'record')
    : groupedCommands
  const leadWithCommands = commandsLead(commands, raw)
  const showPinned = raw === '' && pinnedRecords.length > 0
  const showRecents = raw === '' && recents.length > 0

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
  const recordValues = recordBlocks.flatMap((block) =>
    block.commands.map((command) => valueOf('cmd', command.id)),
  )
  const orderedValues = [
    ...recordValues,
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
  const seeAllOf = (group: SearchGroup) => go(seeAllHref(group, query))
  const seeAllResults = () => {
    const scoped = results.groups.find((group) => group.type === activeScope)
    go(scoped ? seeAllHref(scoped, query) : searchPageHref(query))
  }

  const exactMatch = useExactMatchOpener({
    scope,
    limit: FETCH_LIMIT,
    onOpen: (hit) => go(hit.href),
  })

  const handleValueChange = (next: string) => {
    exactMatch.cancel()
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

  const renderCommands = (blocks = commandBlocks) =>
    blocks.map(({ section, commands: inSection }) => (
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
            {command.shortcutId && singleKeys ? (
              <ShortcutHint id={command.shortcutId} className="max-sm:hidden" />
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
      {recordScope ? (
        <div className="flex px-3 pt-3">
          <Badge
            variant="outline"
            className="max-w-full gap-1.5 font-normal text-muted-foreground"
          >
            <span>{recordScope.noun}</span>
            {recordScope.label ? (
              <span className="truncate font-medium text-foreground">
                {recordScope.label}
              </span>
            ) : null}
          </Badge>
        </div>
      ) : null}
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

        {recordFirst ? renderCommands(recordBlocks) : null}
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
        <div
          aria-hidden
          className="flex items-center gap-3 text-muted-foreground text-xs max-sm:hidden"
        >
          <span className="flex items-center gap-1.5">
            <ShortcutKeys binding={{ keys: ['ArrowUp'] }} />
            <ShortcutKeys binding={{ keys: ['ArrowDown'] }} />
            {t`navegar`}
          </span>
          <span className="flex items-center gap-1.5">
            <ShortcutKeys binding={{ keys: ['Enter'] }} />
            {t`abrir`}
          </span>
          <span className="flex items-center gap-1.5">
            <ShortcutKeys binding={{ keys: ['Escape'] }} />
            {t`fechar`}
          </span>
        </div>
        <div className="ms-auto flex items-center gap-1.5">
          {selectedHit ? (
            <Button
              aria-keyshortcuts={mac ? 'Meta+Enter' : 'Control+Enter'}
              onClick={openActions}
              size="xs"
              type="button"
              variant="ghost"
            >
              {t`Ações`}
              <ShortcutKeys
                aria-hidden
                binding={{ keys: ['Enter'], mod: true }}
              />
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
