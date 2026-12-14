import { t } from '@lingui/core/macro'
import { LayoutGridIcon, SearchIcon, XIcon } from 'lucide-react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

import { Input } from '@calibra-facil/ui/input'
import { cn } from '@calibra-facil/ui/utils'

import { settingsNavGroupsFor } from '@/app/router/route-meta'
import { useLabCountry } from '@/hooks/use-lab-country'
import type { SettingsNavRouteId } from '@/app/router/route-registry'
import { useIsLabManager } from '@/hooks/use-current-role'
import { revealAnchor } from '@/lib/reveal-anchor'

import { SETTINGS_PAGES } from './registry'
import {
  groupSearchResults,
  searchSettings,
  type SettingsSearchResult,
} from './search'

const SETTINGS_HOME = '/dashboard/settings'
const DANGER_ROUTE: SettingsNavRouteId = '/dashboard/settings/danger'

function navItemClass(isActive: boolean) {
  return cn(
    'flex min-h-8 items-center gap-2.5 rounded-lg px-2.5 py-1 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11',
    isActive
      ? 'bg-accent font-medium text-foreground'
      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
  )
}

function isOnPage(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`)
}

export function SettingsNav({
  onNavigate,
  searchOnly = false,
  className,
}: {
  onNavigate?: () => void
  searchOnly?: boolean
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
  const { hiddenModules } = useLabCountry()
  const allGroups = settingsNavGroupsFor(isLabManager, hiddenModules)
  const groups = allGroups.filter((group) => group.id !== 'advanced')
  const danger = allGroups
    .find((group) => group.id === 'advanced')
    ?.items.find((item) => item.to === DANGER_ROUTE)

  const [query, setQuery] = useState('')
  const searchedQuery = query.trim()
  const searching = searchedQuery !== ''
  const results = searching
    ? searchSettings(query, isLabManager, 12, hiddenModules)
    : []
  const resultGroups = groupSearchResults(results)
  const atHome = isSettingsHome(pathname)

  const visit = () => {
    setQuery('')
    onNavigate?.()
  }
  const sameAddress = (to: string, anchor: string | undefined) =>
    Boolean(anchor) && pathname === to && hash === anchor
  const openResult = (to: SettingsNavRouteId, anchor?: string) => {
    if (anchor && sameAddress(to, anchor)) {
      flushSync(visit)
      revealAnchor(anchor)
      return
    }
    visit()
    void navigate({ to, hash: anchor })
  }
  const firstResult: SettingsSearchResult | undefined = results[0]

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
          className="ps-8 pe-8 [&::-webkit-search-cancel-button]:hidden"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setQuery('')
            } else if (event.key === 'Enter' && firstResult) {
              event.preventDefault()
              openResult(firstResult.to, firstResult.anchor)
            }
          }}
        />
        {searching ? (
          <button
            type="button"
            aria-label={t`Limpar busca`}
            onClick={() => setQuery('')}
            className="absolute end-1 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <XIcon aria-hidden className="size-3.5" />
          </button>
        ) : null}
      </div>

      {searching ? (
        resultGroups.length > 0 ? (
          <div
            role="group"
            aria-label={t`Resultados da busca`}
            className="flex flex-col gap-2"
          >
            {resultGroups.map((group) => {
              const Icon = SETTINGS_PAGES[group.to].icon
              return (
                <ul key={group.to} className="flex flex-col gap-0.5">
                  <li>
                    <ResultLink
                      to={group.to}
                      onOpen={() => openResult(group.to)}
                      className={navItemClass(false)}
                    >
                      <Icon aria-hidden className="size-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-foreground">
                          {group.pageLabel}
                        </span>
                        <span className="block text-muted-foreground text-xs">
                          {group.groupLabel}
                        </span>
                      </span>
                    </ResultLink>
                  </li>
                  {group.settings.map((setting) => (
                    <li key={setting.anchor}>
                      <ResultLink
                        to={setting.to}
                        anchor={setting.anchor}
                        onOpen={() => openResult(setting.to, setting.anchor)}
                        sameAddress={sameAddress(setting.to, setting.anchor)}
                        className={cn(navItemClass(false), 'ps-9')}
                      >
                        <span className="text-foreground">{setting.label}</span>
                      </ResultLink>
                    </li>
                  ))}
                </ul>
              )
            })}
          </div>
        ) : (
          <p role="status" className="px-2.5 text-muted-foreground text-sm">
            {t`Nada encontrado para “${searchedQuery}”.`}
          </p>
        )
      ) : searchOnly ? null : (
        <div className="flex flex-col gap-4">
          <Link
            to={SETTINGS_HOME}
            onClick={visit}
            className={navItemClass(atHome)}
            aria-current={atHome ? 'page' : undefined}
          >
            <LayoutGridIcon aria-hidden className="size-4 shrink-0" />
            {t`Visão geral`}
          </Link>
          {groups.map((group) => (
            <div key={group.id} className="flex flex-col gap-0.5">
              <h2 className="px-2.5 pb-1 font-medium text-muted-foreground text-xs">
                {group.label}
              </h2>
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const isActive = isOnPage(pathname, item.to)
                  const Icon = SETTINGS_PAGES[item.to].icon
                  return (
                    <li key={item.value}>
                      <Link
                        to={item.to}
                        onClick={visit}
                        className={navItemClass(isActive)}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <Icon aria-hidden className="size-4 shrink-0" />
                        {item.label}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      {danger && !searching && !searchOnly ? (
        <div className="border-t pt-2">
          <Link
            to={DANGER_ROUTE}
            onClick={visit}
            className={navItemClass(isOnPage(pathname, DANGER_ROUTE))}
            aria-current={isOnPage(pathname, DANGER_ROUTE) ? 'page' : undefined}
          >
            <OctagonIcon />
            {danger.label}
          </Link>
        </div>
      ) : null}
    </nav>
  )
}

function OctagonIcon() {
  const Icon = SETTINGS_PAGES[DANGER_ROUTE].icon
  return <Icon aria-hidden className="size-4 shrink-0 text-destructive" />
}

function ResultLink({
  to,
  anchor,
  sameAddress = false,
  onOpen,
  className,
  children,
}: {
  to: SettingsNavRouteId
  anchor?: string
  sameAddress?: boolean
  onOpen: () => void
  className: string
  children: ReactNode
}) {
  return (
    <Link
      to={to}
      hash={anchor}
      onClick={(event) => {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return
        }
        event.preventDefault()
        onOpen()
      }}
      className={className}
      data-same-address={sameAddress || undefined}
    >
      {children}
    </Link>
  )
}

export function isSettingsHome(pathname: string) {
  return pathname === SETTINGS_HOME || pathname === `${SETTINGS_HOME}/`
}

export function currentSettingsPage(
  pathname: string,
  isLabManager: boolean,
): { group: string; label: string } | null {
  for (const group of settingsNavGroupsFor(isLabManager)) {
    for (const item of group.items) {
      if (isOnPage(pathname, item.to)) {
        return { group: group.label, label: item.label }
      }
    }
  }
  return null
}
