import { t } from '@lingui/core/macro'
import { useState, type ReactNode } from 'react'
import { BellIcon, MenuIcon, SearchIcon } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useMatches, useRouter } from '@tanstack/react-router'

import { useSession } from '@calibra-facil/auth/client'
import { Sheet, SheetPopup, SheetTitle } from '@calibra-facil/ui/sheet'
import { KeyboardShortcuts } from '@calibra-facil/ui/shortcuts'
import { useIsMobile } from '@calibra-facil/ui/use-mobile'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

import {
  findActiveNavView,
  listNavModules,
  moduleForRoute,
  navAudienceFor,
  navViewHref,
  resolveNavModules,
  resolveNavViews,
  type DashboardModuleId,
  type NavAccess,
  type NavView,
} from '@/app/router/route-meta'
import { toRouteTo, type DashboardRouteId } from '@/app/router/route-registry'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useCommandPalette } from '@/features/command-palette/command-context'
import { NotificationCenter } from '@/features/notifications/notification-center'
import { INBOX_PATH } from '@/features/notifications/inbox-path'
import { useUnreadNotificationsData } from '@/features/notifications/queries'
import { useCurrentRole, useIsLabManager } from '@/hooks/use-current-role'
import { useFinanceModuleAvailable } from '@/hooks/use-finance-access'
import {
  DesktopDataSourceIndicator,
  DesktopSyncButton,
  useDesktopCloudOnlyUnavailable,
  useSyncStatus,
} from '@/runtime/sync-status'

import { AccountMenu } from './account-menu'
import { ConnectionStatus } from './connection-status'
import { CreateMenu } from './create-menu'
import { navIcons } from './icons'
import { useLocalStore } from './local-store'
import { ModuleRail, type RailModule } from './module-rail'
import { PanelFootNudges } from './panel-foot-nudges'
import {
  modulesNeedingAttention,
  useNavCountState,
  type NavCount,
} from './nav-counts'
import { isNavViewAvailableOffline } from './offline-views'
import { cachedRecordLabel, useRecordLabels } from './record-labels'
import {
  isPinned,
  recordMemoryKey,
  recordMemoryStore,
  recordNoun,
  recordRefFromPath,
  withPinToggled,
  withVisit,
  type RememberedRecord,
} from './record-memory'
import {
  panelCollapsedStore,
  PANEL_COLLAPSED_KEY,
  setSingleKeyShortcuts,
  useSingleKeyShortcuts,
} from './shell-preferences'
import { shellShortcuts } from './shortcuts'
import { ShortcutsSheet } from './shortcuts-sheet'
import { UnitSwitcher } from './unit-switcher'
import { useIsMacPlatform } from './use-mac-platform'
import {
  SearchButton,
  ViewsPanel,
  type PanelGroup,
  type PanelItem,
  type PanelRecord,
} from './views-panel'

function setCollapsed(next: boolean) {
  panelCollapsedStore.set(PANEL_COLLAPSED_KEY, next)
}

const ANONYMOUS_RECORDS_KEY = 'calibra:shell:records:anonymous'

/** Where a rail button goes: the module home, or its first offline view. */
function moduleHref(
  module: { home: DashboardRouteId },
  views: readonly NavView[],
  offline: boolean,
): { href: string; unavailable: boolean } {
  if (!offline || isNavViewAvailableOffline({ to: module.home, search: {} })) {
    return { href: module.home, unavailable: false }
  }
  const firstOffline = views.find((view) => isNavViewAvailableOffline(view))
  return firstOffline
    ? { href: navViewHref(firstOffline), unavailable: false }
    : { href: module.home, unavailable: true }
}

/**
 * Records every record page the user opens into Recentes. Keyed by the
 * storage key by its parent, so a new user or laboratory starts a new
 * subscription with the right key.
 */
function RecordVisitTracker({ storageKey }: { storageKey: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()

  useMountEffect(() => {
    const remember = (pathname: string) => {
      const ref = recordRefFromPath(pathname)
      if (!ref) return
      recordMemoryStore.set(
        storageKey,
        withVisit(recordMemoryStore.get(storageKey), {
          ...ref,
          label: cachedRecordLabel(queryClient, ref),
        }),
      )
    }
    remember(router.state.location.pathname)
    return router.subscribe('onResolved', (event) => {
      if (!event.pathChanged && !event.hrefChanged) return
      remember(event.toLocation.pathname)
    })
  })

  return null
}

function DesktopSyncRow() {
  const sync = useSyncStatus()
  if (!sync.isDesktop) return null
  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <DesktopDataSourceIndicator />
      <DesktopSyncButton />
    </div>
  )
}

function recordFallbackLabel(record: RememberedRecord) {
  const noun = recordNoun(record.kind)
  return record.id.length <= 8 ? `${noun} ${record.id}` : noun
}

/**
 * The lab app's two-tier shell (spec §2.1, decision D4): a 56 px module rail
 * and the 240 px views panel of the active module, with no top bar. On a
 * phone both move into a drawer behind a slim top bar.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter()
  const isMobile = useIsMobile()
  const leafRouteId = useMatches({
    select: (matches) => matches.at(-1)?.routeId ?? '',
  })
  const pathname = useLocation({ select: (location) => location.pathname })
  const search = useLocation({ select: (location) => location.search })
  const commandPalette = useCommandPalette()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const { data: session } = useSession()

  const role = useCurrentRole()
  const isLabManager = useIsLabManager()
  const financeAvailable = useFinanceModuleAvailable()
  const offline = useDesktopCloudOnlyUnavailable()
  const access: NavAccess = {
    audience: navAudienceFor(role, isLabManager),
    canAccessFinance: isLabManager && financeAvailable,
  }

  const [stickyModule, setStickyModule] = useState<DashboardModuleId | null>(
    null,
  )
  const [createOpen, setCreateOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const collapsed = useLocalStore(panelCollapsedStore, PANEL_COLLAPSED_KEY)

  const visibleModules = resolveNavModules(access)
  const viewsByModule = new Map(
    visibleModules.map((module) => [
      module.id,
      resolveNavViews(module.id, access),
    ]),
  )
  const allViews = [...viewsByModule.values()].flat()
  const { counts, empty: emptyViews } = useNavCountState(allViews)
  const attention = modulesNeedingAttention(allViews, counts, access.audience)

  const railModules: RailModule[] = visibleModules.map((module) => ({
    ...module,
    ...moduleHref(module, viewsByModule.get(module.id) ?? [], offline),
    attention: attention.has(module.id),
  }))

  // The module whose panel shows: the one the user picked a view in, while
  // the page is still that view; otherwise the module that owns the route.
  const currentRoute = toRouteTo(leafRouteId || pathname)
  const location = { routeId: currentRoute, search }
  const stickyMatch = stickyModule
    ? findActiveNavView(viewsByModule.get(stickyModule) ?? [], location)
    : undefined
  const activeModuleId: DashboardModuleId =
    stickyModule && stickyMatch?.to === currentRoute
      ? stickyModule
      : moduleForRoute(currentRoute)
  const activeModule =
    listNavModules().find((module) => module.id === activeModuleId) ??
    listNavModules()[0]
  const moduleViews = viewsByModule.get(activeModuleId) ?? []
  const activeView = findActiveNavView(moduleViews, location)

  // — Fixados / Recentes —
  const memoryKey = recordMemoryKey(session?.user.id, activeOrganizationId)
  const memory = useLocalStore(
    recordMemoryStore,
    memoryKey ?? ANONYMOUS_RECORDS_KEY,
  )
  const recentOnly = memory.recent.filter((record) => !isPinned(memory, record))
  const fetchedLabels = useRecordLabels(
    [...memory.pinned, ...recentOnly],
    Boolean(memoryKey) && !offline && !isContextSwitching,
  )
  const toPanelRecord = (record: RememberedRecord): PanelRecord => ({
    key: `${record.kind}:${record.id}`,
    label:
      record.label ??
      fetchedLabels.get(record.path) ??
      recordFallbackLabel(record),
    href: record.path,
    active: pathname === record.path || pathname.startsWith(`${record.path}/`),
    pinned: isPinned(memory, record),
  })
  const togglePin = (key: string) => {
    if (!memoryKey) return
    const record = [...memory.pinned, ...memory.recent].find(
      (entry) => `${entry.kind}:${entry.id}` === key,
    )
    if (!record) return
    const label = record.label ?? fetchedLabels.get(record.path) ?? null
    recordMemoryStore.set(
      memoryKey,
      withPinToggled(recordMemoryStore.get(memoryKey), { ...record, label }),
    )
  }

  const onInbox = pathname === INBOX_PATH
  const unreadNotifications = useUnreadNotificationsData({
    organizationKey: activeOrganizationId ?? 'no-org',
    enabled: Boolean(activeOrganizationId) && !isContextSwitching && !offline,
  })
  const unreadCount = unreadNotifications.data?.count ?? 0
  const toItem = (view: NavView): PanelItem => {
    const count: NavCount | undefined = counts.get(view.id)
    return {
      id: view.id,
      label: view.label,
      href: navViewHref(view),
      icon: navIcons[view.icon],
      active: !onInbox && activeView?.id === view.id,
      empty: emptyViews.has(view.id),
      ...(count ? { count } : {}),
      unavailable: offline && !isNavViewAvailableOffline(view),
      ...(view.id === 'op-service-orders'
        ? { tourId: 'nav-serviceOrders' }
        : {}),
    }
  }
  const inboxItem: PanelItem = {
    id: 'inbox',
    label: t`Caixa de entrada`,
    href: INBOX_PATH,
    icon: BellIcon,
    active: onInbox,
    unavailable: offline,
    ...(unreadCount > 0
      ? { count: { value: unreadCount, tone: 'neutral' as const } }
      : {}),
  }
  const panelForRoute = activeModuleId !== 'settings'
  const groups: PanelGroup[] = [
    {
      items: [
        ...moduleViews.filter((view) => view.kind === 'home').map(toItem),
        ...(activeModuleId === 'work' ? [inboxItem] : []),
      ],
    },
    {
      // A technician's queues in Meu trabalho are their own (technician=me).
      label:
        activeModuleId === 'work' && access.audience === 'technician'
          ? t`Minhas filas`
          : t`Filas`,
      items: moduleViews.filter((view) => view.kind === 'queue').map(toItem),
      foldEmpty: true,
    },
    {
      label: t`Registros`,
      items: moduleViews.filter((view) => view.kind === 'register').map(toItem),
    },
  ]

  const isMac = useIsMacPlatform()
  const singleKeyShortcuts = useSingleKeyShortcuts()
  const searchShortcut = isMac ? '⌘K' : 'Ctrl K'
  // Desktop: the panel shows unless collapsed or on a settings page. On a
  // phone it lives in the drawer, settings pages excepted.
  const panelShown = panelForRoute && (isMobile || !collapsed)
  const selectModule = (module: RailModule) => {
    setStickyModule(module.id)
    if (module.id === activeModuleId && collapsed) setCollapsed(false)
  }
  const goToModule = (module: RailModule) => {
    selectModule(module)
    void router.navigate({ href: module.href })
  }
  const afterNavigate = () => {
    setStickyModule(activeModuleId)
    setDrawerOpen(false)
  }

  const openSearch = () => {
    setDrawerOpen(false)
    commandPalette.setOpen(true)
  }

  const focusListFilter = () => {
    const field = document.querySelector<HTMLElement>(
      '#conteudo input[type="search"], #conteudo [data-list-filter]',
    )
    if (!field) return false
    field.focus()
    return true
  }
  const keyboardShortcuts = shellShortcuts(
    railModules.map((module) => ({
      id: module.id,
      label: module.label,
      chord: module.chord,
    })),
    {
      onModule: (moduleId) => {
        const module = railModules.find((entry) => entry.id === moduleId)
        if (!module || module.unavailable) return false
        goToModule(module)
      },
      onTogglePanel: () => {
        if (isMobile) return false
        setCollapsed(!panelCollapsedStore.get(PANEL_COLLAPSED_KEY))
      },
      onCreate: () => {
        if (isMobile) setDrawerOpen(true)
        setCreateOpen(true)
      },
      onFocusFilter: focusListFilter,
      onHelp: () => commandPalette.setShortcutsOpen(true),
      onInbox: () => {
        if (offline) return false
        void router.navigate({ to: INBOX_PATH })
      },
    },
  )

  const createMenu = (compact: boolean) => (
    <CreateMenu
      role={role}
      open={createOpen}
      onOpenChange={setCreateOpen}
      offline={offline}
      compact={compact}
      singleKeyShortcuts={singleKeyShortcuts}
    />
  )

  const panel = (
    <ViewsPanel
      title={activeModule?.label ?? ''}
      groups={groups}
      pinned={memory.pinned.map(toPanelRecord)}
      recent={recentOnly.map(toPanelRecord)}
      searchShortcut={searchShortcut}
      onSearch={openSearch}
      onCollapse={isMobile ? undefined : () => setCollapsed(true)}
      collapsible={!isMobile}
      onNavigate={afterNavigate}
      onTogglePin={togglePin}
      createMenu={createMenu(false)}
      footer={
        <>
          <ConnectionStatus />
          <PanelFootNudges
            organizationId={activeOrganizationId}
            showSetup={access.audience === 'manager'}
            offline={offline}
          />
          <DesktopSyncRow />
          <UnitSwitcher />
        </>
      }
      className={isMobile ? 'h-full' : 'sticky top-0 h-svh'}
    />
  )

  const rail = (
    <ModuleRail
      modules={railModules}
      activeModule={activeModuleId}
      onSelect={(module) => {
        selectModule(module)
        setDrawerOpen(false)
      }}
      tools={
        // Search and create stay one click away while the panel that holds
        // them is hidden (collapsed, or on a settings page), so `C` always
        // has a menu to open.
        panelShown ? null : (
          <>
            <ConnectionStatus compact />
            <SearchButton
              compact
              shortcut={searchShortcut}
              onSearch={openSearch}
            />
            {createMenu(true)}
          </>
        )
      }
      footer={
        <>
          {isMobile ? null : <NotificationCenter indicator="dot" />}
          <AccountMenu
            onShowShortcuts={() => commandPalette.setShortcutsOpen(true)}
          />
        </>
      }
      className={isMobile ? 'h-full' : 'sticky top-0 h-svh'}
    />
  )

  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-2 focus:ring-ring"
      >
        {t`Pular para o conteúdo`}
      </a>
      <KeyboardShortcuts shortcuts={keyboardShortcuts} />
      {memoryKey ? (
        <RecordVisitTracker key={memoryKey} storageKey={memoryKey} />
      ) : null}

      <div
        data-slot="app-shell"
        className="flex min-h-svh w-full bg-background [--page-gutter:1rem] md:[--page-gutter:1.5rem]"
      >
        {isMobile ? (
          <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetPopup
              side="left"
              showCloseButton={false}
              className="w-auto max-w-none flex-row overflow-hidden border-e-0 p-0"
            >
              <SheetTitle className="sr-only">{t`Navegação`}</SheetTitle>
              {rail}
              {panelShown ? panel : null}
            </SheetPopup>
          </Sheet>
        ) : (
          <>
            {rail}
            {panelShown ? panel : null}
          </>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {isMobile ? (
            <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-1 border-b border-sidebar-border bg-background/95 px-2 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={t`Abrir navegação`}
                aria-expanded={drawerOpen}
                className="grid size-9 place-items-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MenuIcon aria-hidden className="size-5" />
              </button>
              <p className="min-w-0 flex-1 truncate text-sm font-medium">
                {activeModule?.label}
                {activeView && activeView.kind !== 'home' ? (
                  <span className="text-muted-foreground">
                    {' · '}
                    {activeView.label}
                  </span>
                ) : null}
              </p>
              <ConnectionStatus compact />
              <button
                type="button"
                onClick={openSearch}
                aria-label={t`Buscar`}
                data-tour="search"
                className="grid size-9 place-items-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <SearchIcon aria-hidden className="size-5" />
              </button>
              <NotificationCenter />
            </header>
          ) : null}
          <main
            id="conteudo"
            tabIndex={-1}
            className="flex-1 space-y-4 px-(--page-gutter) pt-6 pb-10 outline-none lg:pt-8"
          >
            {children}
          </main>
        </div>
      </div>

      <ShortcutsSheet
        open={commandPalette.shortcutsOpen}
        onOpenChange={commandPalette.setShortcutsOpen}
        singleKeyEnabled={singleKeyShortcuts}
        onSingleKeyChange={setSingleKeyShortcuts}
      />
    </>
  )
}
