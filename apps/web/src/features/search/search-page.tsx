import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { EllipsisIcon, SearchIcon, WifiOffIcon } from 'lucide-react'
import { checkRolePermission } from '@calibra-facil/auth/client'
import type { PermissionCheck } from '@calibra-facil/auth/access'
import { formatLocale } from '@calibra-facil/shared/format'
import { ActionPanel } from '@calibra-facil/ui/action-panel'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Card } from '@calibra-facil/ui/card'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFilterTabs,
  ListFrame,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'

import { NavAnchor } from '@/app/shell/nav-anchor'
import { useCurrentRole } from '@/hooks/use-current-role'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

import { offlineSearchNotice, resolveSearchScope } from './availability'
import { groupResults, type SearchGroup } from './grouping'
import { resultActions, type ResultEffect } from './result-actions'
import { SearchResultContent } from './search-result-content'
import { searchListHref, seeAllHref } from './search-params'
import {
  SEARCH_DEBOUNCE_MS,
  SEARCH_MIN_LENGTH,
  formatSearchCount,
  searchTypeLabel,
  seeAllLabel,
  type SearchHit,
  type SearchType,
} from './types'
import { useDebouncedCallback } from './use-debounced-callback'
import { useFederatedSearch } from './use-federated-search'

/** Rows asked of each register in "Tudo" (and shown, five a group). */
const OVERVIEW_LIMIT = 10
const OVERVIEW_CAP = 5
/** Rows asked of the one register of a type's tab: the most the API returns in a page here. */
const TAB_LIMIT = 25

type TabValue = 'all' | SearchType

export type SearchPageProps = {
  /** What was searched (the `q` of the URL). */
  q: string
  /** The tab (the `type` of the URL); all types when absent. */
  type: SearchType | undefined
  /**
   * Sets the URL: the route adapter navigates. `replace` is true while
   * typing (one history entry for the whole search) and false for a tab, so
   * Back returns to the previous tab.
   */
  onChange: (next: {
    q: string
    type: SearchType | undefined
    replace: boolean
  }) => void
}

function ResultRow({
  hit,
  showType,
  can,
  query,
}: {
  hit: SearchHit
  showType: boolean
  can: (permission: PermissionCheck) => boolean
  query: string
}) {
  const router = useRouter()
  const title = hit.title
  const apply = (effect: ResultEffect) => {
    if (effect.kind === 'navigate') void router.navigate({ href: effect.href })
    else if (effect.kind === 'new-tab') {
      window.open(
        router.history.createHref(effect.href),
        '_blank',
        'noopener,noreferrer',
      )
    } else {
      void navigator.clipboard
        ?.writeText(effect.text)
        .then(() => {
          const what = effect.what
          toast.success(t`${what} copiado`)
        })
        .catch(() => toast.error(t`Não foi possível copiar`))
    }
  }
  return (
    <li className="group/result flex items-center gap-1 pe-2">
      <NavAnchor
        className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-4 py-2 text-sm outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
        href={hit.href}
      >
        <SearchResultContent hit={hit} showType={showType} query={query} />
      </NavAnchor>
      <ActionPanel
        actions={resultActions(hit, can).map((spec) => ({
          id: spec.id,
          label: spec.label,
          onSelect: () => apply(spec.effect),
          ...(spec.disabledReason
            ? { disabledReason: spec.disabledReason }
            : {}),
        }))}
        hideShortcuts
        label={t`Ações de ${title}`}
        primaryId="open"
        trigger={
          // Quiet until the row is hovered or focused; always there on touch
          // and while its menu is open.
          <Button
            aria-label={t`Ações de ${title}`}
            className="text-muted-foreground opacity-0 transition-opacity focus-visible:opacity-100 group-focus-within/result:opacity-100 group-hover/result:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100"
            size="icon-sm"
            variant="ghost"
          >
            <EllipsisIcon />
          </Button>
        }
      />
    </li>
  )
}

function RowsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 p-4">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="h-4 w-2/5" />
    </div>
  )
}

/**
 * The results page (`/dashboard/search`, "Ver todos" of the palette): the same
 * registers, ranking and actions as ⌘K, with a tab per type. The URL holds the
 * query and the tab, so a result list can be shared and reloaded.
 */
export function SearchPage({ q, type, onChange }: SearchPageProps) {
  const router = useRouter()
  const role = useCurrentRole()
  const offline = useDesktopCloudOnlyUnavailable()
  const can = (permission: PermissionCheck) =>
    checkRolePermission(role, permission)
  const scope = resolveSearchScope({ can, offline })
  const notice = offline ? offlineSearchNotice(scope) : null

  // The input is the user's until the URL catches up; a change that did not
  // come from this input (a new search from ⌘K) replaces it.
  const [draft, setDraft] = useState(q)
  const [seenQ, setSeenQ] = useState(q)
  const [committed, setCommitted] = useState(q)
  if (q !== seenQ) {
    setSeenQ(q)
    if (q !== committed) {
      setDraft(q)
      setCommitted(q)
    }
  }
  const commit = useDebouncedCallback((value: string) => {
    setCommitted(value)
    onChange({ q: value, type, replace: true })
  }, SEARCH_DEBOUNCE_MS)

  const searching = q.length >= SEARCH_MIN_LENGTH
  const tab: TabValue =
    type !== undefined && scope.types.includes(type) ? type : 'all'

  const overview = useFederatedSearch({
    query: q,
    scope,
    limit: OVERVIEW_LIMIT,
  })
  const tabFetchers =
    tab === 'all'
      ? []
      : scope.fetchers.filter((fetcher) => fetcher.types.includes(tab))
  const tabSearch = useFederatedSearch({
    query: q,
    scope: { ...scope, fetchers: tabFetchers },
    limit: TAB_LIMIT,
    enabled: tab !== 'all',
  })

  const counts = overview.byType
  const totalFound = scope.types.reduce(
    (sum, entry) => sum + (counts[entry]?.total ?? 0),
    0,
  )
  // A count that is only a lower bound (certificates are found among the
  // calibrations read) is said as "n+" in the text and left off the chips: a
  // chip must not promise a number the tab then contradicts.
  const totalPartial = scope.types.some((entry) => counts[entry]?.partial)
  const resultCount = formatSearchCount(totalFound, totalPartial)
  const resultsLabel =
    totalFound === 1 && !totalPartial
      ? t`${resultCount} resultado`
      : t`${resultCount} resultados`
  const tabItems: Array<{ value: TabValue; label: string; count?: number }> = [
    {
      value: 'all',
      label: t`Tudo`,
      ...(searching && !totalPartial ? { count: totalFound } : {}),
    },
    ...scope.types
      .filter((entry) => !searching || (counts[entry]?.total ?? 0) > 0)
      .map((entry) => ({
        value: entry,
        label: searchTypeLabel(entry),
        ...(searching && !counts[entry]?.partial
          ? { count: counts[entry]?.total ?? 0 }
          : {}),
      })),
  ]

  // A tab is a new place in the history (Back returns to the previous tab);
  // typing replaces, so one search is one entry.
  const setTab = (next: TabValue) =>
    onChange({ q, type: next === 'all' ? undefined : next, replace: false })
  // "Ver todos" of a group: the register's own list when it has one.
  const seeAllOf = (group: SearchGroup) => {
    if (group.listPath === null) setTab(group.type)
    else void router.navigate({ href: seeAllHref(group, q) })
  }

  const grouped = groupResults(overview.byType, {
    query: q,
    cap: OVERVIEW_CAP,
    promoteExact: false,
  })
  const tabHits =
    tab === 'all'
      ? []
      : (groupResults(
          { [tab]: tabSearch.byType[tab] },
          { query: q, cap: TAB_LIMIT, promoteExact: false },
        ).groups[0]?.hits ?? [])
  // The tab asks for more rows than the overview: its own answer, once
  // there, is the one to count by.
  const tabResult = tab === 'all' ? undefined : tabSearch.byType[tab]
  const tabTotal =
    tab === 'all' ? 0 : (tabResult?.total ?? counts[tab]?.total ?? 0)
  const tabPartial =
    tab === 'all'
      ? false
      : (tabResult?.partial ?? counts[tab]?.partial ?? false)
  const tabListPath = tabHits[0]?.listPath ?? null
  const shownCount = tabHits.length
  const tabListName =
    tab === 'all' ? '' : searchTypeLabel(tab).toLocaleLowerCase(formatLocale())
  const minLength = SEARCH_MIN_LENGTH

  const pending =
    searching &&
    (tab === 'all'
      ? overview.isPending
      : tabSearch.isPending && tabHits.length === 0)
  const failedAll = searching && overview.allFailed
  const empty =
    searching &&
    !pending &&
    !failedAll &&
    (tab === 'all' ? grouped.groups.length === 0 : tabHits.length === 0)

  return (
    <PageContainer>
      <PageHeader
        meta={
          searching
            ? [
                { id: 'query', label: t`“${q}”` },
                {
                  id: 'count',
                  label: pending ? t`Buscando…` : resultsLabel,
                },
              ]
            : undefined
        }
        title={t`Resultados da busca`}
      />

      <ListFrame>
        <ListToolbar>
          <ListSearch
            aria-label={t`Buscar por código, nome ou número de série`}
            className="sm:w-96"
            onValueChange={(value) => {
              setDraft(value)
              const trimmed = value.trim()
              if (trimmed.length < SEARCH_MIN_LENGTH) commit.flush(trimmed)
              else commit.call(trimmed)
            }}
            placeholder={t`Buscar por código, nome ou número de série…`}
            value={draft}
          />
          {tabItems.length > 1 ? (
            <ListFilterTabs
              aria-label={t`Tipo de registro`}
              items={tabItems}
              onValueChange={setTab}
              value={tab}
            />
          ) : null}
        </ListToolbar>

        <Card aria-busy={pending} className="gap-0 overflow-hidden py-0">
          <div aria-live="polite" className="sr-only" role="status">
            {!searching ? '' : pending ? t`Buscando…` : resultsLabel}
          </div>

          {!searching ? (
            <EmptyState
              description={
                draft.trim().length === 1
                  ? t`Digite pelo menos ${minLength} caracteres.`
                  : t`Um código (CAL-2026-0125), um número de série, o nome de um cliente ou de um instrumento.`
              }
              icon={SearchIcon}
              title={t`O que você procura?`}
            />
          ) : null}

          {pending ? <RowsSkeleton /> : null}

          {failedAll ? (
            <EmptyState
              actions={
                <Button onClick={overview.retry} variant="outline">
                  {t`Tentar de novo`}
                </Button>
              }
              description={t`Verifique a conexão e tente de novo.`}
              title={t`Não foi possível buscar agora`}
            />
          ) : null}

          {empty ? (
            <EmptyState
              description={t`Tente o código completo, o número de série ou parte do nome. A busca não corrige erros de digitação.`}
              icon={SearchIcon}
              title={t`Nenhum resultado para “${q}”`}
            />
          ) : null}

          {searching && tab === 'all'
            ? grouped.groups.map((group) => (
                <section
                  aria-labelledby={`search-group-${group.type}`}
                  className="border-b last:border-b-0"
                  key={group.type}
                >
                  <div className="flex items-center justify-between px-4 pt-3 pb-1">
                    <h2
                      className="font-medium text-muted-foreground text-xs"
                      id={`search-group-${group.type}`}
                    >
                      {searchTypeLabel(group.type)}
                    </h2>
                    {group.hasMore ? (
                      <Button
                        onClick={() => seeAllOf(group)}
                        size="xs"
                        variant="ghost"
                      >
                        {seeAllLabel(group.total, group.partial)}
                      </Button>
                    ) : null}
                  </div>
                  <ul className="p-1 pt-0">
                    {group.hits.map((hit) => (
                      <ResultRow
                        can={can}
                        hit={hit}
                        key={hit.key}
                        showType={false}
                        query={q}
                      />
                    ))}
                  </ul>
                </section>
              ))
            : null}

          {searching && tab !== 'all' && tabHits.length > 0 ? (
            <>
              <ul className="p-1">
                {tabHits.map((hit) => (
                  <ResultRow
                    can={can}
                    hit={hit}
                    key={hit.key}
                    showType={false}
                    query={q}
                  />
                ))}
              </ul>
              {tabTotal > tabHits.length || tabPartial ? (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t px-4 py-2.5 text-muted-foreground text-xs">
                  <p>
                    {tabPartial
                      ? t`Mostrando os ${shownCount} primeiros encontrados; pode haver mais.`
                      : t`Mostrando os primeiros ${shownCount} de ${tabTotal}.`}{' '}
                    {tabListPath === null
                      ? t`Refine a busca para ver os outros.`
                      : null}
                  </p>
                  {tabListPath === null ? null : (
                    <NavAnchor
                      className="font-medium text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                      href={searchListHref(tabListPath, q)}
                    >
                      {t`Ver todos na lista de ${tabListName}`}
                    </NavAnchor>
                  )}
                </div>
              ) : null}
            </>
          ) : null}
        </Card>
      </ListFrame>

      {searching && overview.failed.length > 0 && !failedAll ? (
        <Alert variant="warning">
          <AlertTitle>{t`Alguns registros não responderam`}</AlertTitle>
          <AlertDescription>
            {overview.failed
              .flatMap((fetcher) =>
                fetcher.types.map((entry) =>
                  searchTypeLabel(entry).toLocaleLowerCase(formatLocale()),
                ),
              )
              .join(', ')}
            .{' '}
            <Button onClick={overview.retry} size="xs" variant="link">
              {t`Tentar de novo`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {notice ? (
        <p
          className="flex items-start gap-2 text-muted-foreground text-xs"
          role="note"
        >
          <WifiOffIcon
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0"
          />
          {notice}
        </p>
      ) : null}
    </PageContainer>
  )
}
