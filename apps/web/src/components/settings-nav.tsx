import { t } from '@lingui/core/macro'
import { ChevronDownIcon, OctagonAlertIcon, SearchIcon } from 'lucide-react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { flushSync } from 'react-dom'

import { Input } from '@calibra-facil/ui/input'
import { cn } from '@calibra-facil/ui/utils'

import { settingsNavGroupsFor } from '@/app/router/route-meta'
import type { SettingsNavRouteId } from '@/app/router/route-registry'
import {
  searchSettings,
  type SettingsSearchResult,
} from '@/app/router/settings-search'
import { useIsLabManager } from '@/hooks/use-current-role'
import { revealAnchor } from '@/lib/reveal-anchor'

const dangerRoute: SettingsNavRouteId = '/dashboard/settings/danger'

// The app's one active-state language (see NAV_ITEM_ACTIVE_CLASS in the
// sidebar): a quiet neutral fill and full-strength text at medium weight.
function navItemClass(isActive: boolean) {
  return cn(
    'flex min-h-8 items-center gap-2.5 rounded-lg px-2.5 py-1 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
    isActive
      ? 'bg-accent font-medium text-foreground'
      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
  )
}

/**
 * The settings navigation (spec §2.6): groups, each with its pages, and a
 * search that finds pages and individual settings.
 *
 * Only the group of the page on screen is open, the others fold to their
 * title and open on click, so ~20 pages stay a short list. "Zona de perigo"
 * is pinned under the list. Whoever does not manage the laboratory sees only
 * the personal group (spec §2.5; the pages stay guarded on the server).
 *
 * `onNavigate` lets a host that shows the nav in a disclosure (a phone) close
 * it once a page is chosen.
 */
export function SettingsNav({
  onNavigate,
  className,
}: {
  onNavigate?: () => void
  className?: string
}) {
  const { pathname, hash } = useLocation({
    select: (location) => ({
      pathname: location.pathname,
      hash: location.hash,
    }),
  })
  const navigate = useNavigate()
  const isLabManager = useIsLabManager()
  const groups = settingsNavGroupsFor(isLabManager).filter(
    (group) => group.id !== 'advanced',
  )
  const dangerLabel =
    settingsNavGroupsFor(isLabManager)
      .find((group) => group.id === 'advanced')
      ?.items.find((item) => item.to === dangerRoute)?.label ?? null

  const activeGroupId = groups.find((group) =>
    group.items.some((item) => pathname.startsWith(item.to)),
  )?.id
  // What the person opened or closed by hand; a group nobody touched is open
  // exactly while it holds the page on screen.
  const [toggled, setToggled] = useState<Readonly<Record<string, boolean>>>({})
  const isOpen = (id: string) => toggled[id] ?? id === activeGroupId

  const [query, setQuery] = useState('')
  const searchedQuery = query.trim()
  const searching = searchedQuery !== ''
  const results = searching ? searchSettings(query, isLabManager) : []

  const visit = () => {
    setQuery('')
    onNavigate?.()
  }
  const openResult = (result: SettingsSearchResult) => {
    // Already at that address (the same result picked again after scrolling
    // away): the URL won't change, so nothing would remount the scroller.
    if (result.anchor && pathname === result.to && hash === result.anchor) {
      // Commit the close first: below `xl` the nav is a disclosure above the
      // page, and measuring before it folds lands the section off screen.
      flushSync(visit)
      revealAnchor(result.anchor)
      return
    }
    visit()
    void navigate({ to: result.to, hash: result.anchor })
  }

  return (
    <nav
      className={cn(
        'flex w-full flex-col gap-3 xl:w-56 xl:shrink-0',
        className,
      )}
      aria-label={t`Configurações`}
    >
      <div className="relative">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          size="sm"
          value={query}
          placeholder={t`Buscar configuração`}
          aria-label={t`Buscar nas configurações`}
          autoComplete="off"
          className="ps-8"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setQuery('')
            } else if (event.key === 'Enter' && results[0]) {
              event.preventDefault()
              openResult(results[0])
            }
          }}
        />
      </div>

      {searching ? (
        results.length > 0 ? (
          <ul
            aria-label={t`Resultados da busca`}
            className="flex flex-col gap-0.5"
          >
            {results.map((result) => (
              <li key={`${result.to}#${result.anchor ?? ''}`}>
                <Link
                  to={result.to}
                  hash={result.anchor}
                  onClick={(event) => {
                    // The same address again: the link would not navigate,
                    // so reveal it the way Enter does.
                    if (
                      result.anchor &&
                      pathname === result.to &&
                      hash === result.anchor
                    ) {
                      event.preventDefault()
                      openResult(result)
                      return
                    }
                    visit()
                  }}
                  className={cn(
                    navItemClass(false),
                    'flex-col items-start gap-0',
                  )}
                >
                  <span className="text-foreground">{result.label}</span>
                  <span className="text-muted-foreground text-xs">
                    {result.path}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="px-2.5 text-muted-foreground text-sm">
            {t`Nada encontrado para “${searchedQuery}”.`}
          </p>
        )
      ) : (
        <div className="flex flex-col gap-1">
          {groups.map((group) => {
            const open = isOpen(group.id)
            const listId = `settings-nav-${group.id}`
            return (
              <div key={group.id}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={listId}
                  onClick={() =>
                    setToggled((prev) => ({ ...prev, [group.id]: !open }))
                  }
                  className={cn(
                    'flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                    open || group.id === activeGroupId
                      ? 'font-medium text-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  <span>{group.label}</span>
                  <ChevronDownIcon
                    aria-hidden
                    className={cn(
                      'size-3.5 transition-transform duration-200 motion-reduce:transition-none',
                      !open && '-rotate-90',
                    )}
                  />
                </button>
                {open ? (
                  <ul
                    id={listId}
                    className="mt-0.5 ms-3.5 flex flex-col gap-0.5 border-s ps-1.5"
                  >
                    {group.items.map((item) => {
                      const isActive = pathname.startsWith(item.to)
                      return (
                        <li key={item.value}>
                          <Link
                            to={item.to}
                            onClick={visit}
                            className={navItemClass(isActive)}
                            aria-current={isActive ? 'page' : undefined}
                          >
                            {item.label}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {dangerLabel ? (
        <div className="border-t pt-2">
          <Link
            to={dangerRoute}
            onClick={visit}
            className={navItemClass(pathname.startsWith(dangerRoute))}
            aria-current={pathname.startsWith(dangerRoute) ? 'page' : undefined}
          >
            <OctagonAlertIcon
              aria-hidden
              className="size-4 shrink-0 text-destructive"
            />
            {dangerLabel}
          </Link>
        </div>
      ) : null}
    </nav>
  )
}
