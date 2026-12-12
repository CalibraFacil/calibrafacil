// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// — The world the shell reads: route, role, connectivity —
type World = {
  routeId: string
  pathname: string
  search: Record<string, unknown>
  role: string
  isLabManager: boolean
  offline: boolean
  isMobile: boolean
  navigate: (options: unknown) => void
}

const world = vi.hoisted(
  (): World => ({
    routeId: '/dashboard/jobs/',
    pathname: '/dashboard/jobs',
    search: {},
    role: 'owner',
    isLabManager: true,
    offline: false,
    isMobile: false,
    navigate: () => undefined,
  }),
)

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({
    history: { createHref: (href: string) => `#${href}` },
    navigate: (options: unknown) => world.navigate(options),
    state: { location: { pathname: world.pathname } },
    subscribe: () => () => {},
  }),
  useMatches: ({
    select,
  }: {
    select: (matches: Array<{ routeId: string }>) => unknown
  }) => select([{ routeId: '__root__' }, { routeId: world.routeId }]),
  useLocation: ({
    select,
  }: {
    select: (location: {
      pathname: string
      search: Record<string, unknown>
    }) => unknown
  }) => select({ pathname: world.pathname, search: world.search }),
}))

vi.mock('@calibra-facil/auth/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@calibra-facil/auth/client')>()),
  useSession: () => ({ data: { user: { id: 'user-1', name: 'Ana Lima' } } }),
}))

vi.mock('@calibra-facil/ui/use-mobile', () => ({
  useIsMobile: () => world.isMobile,
}))

vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => world.role,
  useIsLabManager: () => world.isLabManager,
}))

vi.mock('@/hooks/use-finance-access', () => ({
  useFinanceModuleAvailable: () => true,
}))

vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'org-1',
    isContextSwitching: false,
  }),
}))

vi.mock('@/features/command-palette/command-context', () => ({
  useCommandPalette: () => ({ setOpen: () => {} }),
}))

vi.mock('@/features/notifications/notification-center', () => ({
  NotificationCenter: () => null,
}))

vi.mock('@/runtime/sync-status', () => ({
  useDesktopCloudOnlyUnavailable: () => world.offline,
  useSyncStatus: () => ({ isDesktop: false }),
  DesktopDataSourceIndicator: () => null,
  DesktopSyncButton: () => null,
}))

vi.mock('./account-menu', () => ({
  AccountMenu: ({ onShowShortcuts }: { onShowShortcuts: () => void }) => (
    <button type="button" onClick={onShowShortcuts}>
      Conta
    </button>
  ),
}))

vi.mock('./unit-switcher', () => ({ UnitSwitcher: () => null }))

vi.mock('./nav-counts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./nav-counts')>()),
  useNavCounts: () => new Map(),
}))

vi.mock('./record-labels', () => ({
  useRecordLabels: () => new Map(),
  cachedRecordLabel: () => null,
}))

import { AppShell } from './app-shell'
import {
  PANEL_COLLAPSED_KEY,
  SINGLE_KEY_SHORTCUTS_KEY,
} from './shell-preferences'

function at(path: string, search: Record<string, unknown> = {}) {
  world.pathname = path
  world.routeId = path === '/dashboard' ? '/dashboard/' : path
  world.search = search
}

function renderShell() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, enabled: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return render(
    <AppShell>
      <h1>Página</h1>
    </AppShell>,
    { wrapper },
  )
}

const panel = () => screen.queryByRole('navigation', { name: /^Visões:/ })
const press = (key: string) =>
  act(() => {
    fireEvent.keyDown(document.body, { key })
  })

beforeEach(() => {
  window.localStorage.clear()
  world.role = 'owner'
  world.isLabManager = true
  world.offline = false
  world.isMobile = false
  world.navigate = vi.fn()
  at('/dashboard/jobs')
})

afterEach(() => cleanup())

describe('AppShell', () => {
  it('keeps the module the user picked while the page is one of its views', () => {
    world.role = 'technician'
    world.isLabManager = false
    at('/dashboard/jobs', { status: 'REJECTED', technician: 'me' })
    renderShell()
    // By path the jobs list belongs to Operação.
    expect(panel()?.getAttribute('aria-label')).toBe('Visões: Operação')

    fireEvent.click(screen.getByRole('link', { name: /^Meu trabalho/ }))
    expect(panel()?.getAttribute('aria-label')).toBe('Visões: Meu trabalho')
    const queues = screen.getByRole('list', { name: 'Minhas filas' })
    const returned = within(queues).getByRole('link', {
      name: /^Devolvidas/,
    })
    expect(returned.getAttribute('aria-current')).toBe('page')
    expect(returned.getAttribute('href')).toBe(
      '#/dashboard/jobs?status=REJECTED&technician=me',
    )
  })

  it('drops back to the route module when the page leaves the picked view', () => {
    world.role = 'technician'
    world.isLabManager = false
    at('/dashboard/jobs', { status: 'REJECTED', technician: 'me' })
    const { rerender } = renderShell()
    fireEvent.click(screen.getByRole('link', { name: /^Meu trabalho/ }))
    expect(panel()?.getAttribute('aria-label')).toBe('Visões: Meu trabalho')

    at('/dashboard/jobs', {})
    rerender(
      <AppShell>
        <h1>Página</h1>
      </AppShell>,
    )
    expect(panel()?.getAttribute('aria-label')).toBe('Visões: Operação')
  })

  it('shows no views panel on settings pages, so settings has one navigation', () => {
    at('/dashboard/settings/profile')
    renderShell()
    expect(panel()).toBeNull()
    const settings = screen.getByRole('link', {
      name: 'Config. (Configurações)',
    })
    expect(settings.getAttribute('aria-current')).toBe('page')
    // Search and create move to the rail meanwhile.
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Novo' })).toBeTruthy()
  })

  it('remembers the collapsed panel across renders', () => {
    const first = renderShell()
    expect(panel()).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Recolher painel' }))
    expect(panel()).toBeNull()
    expect(window.localStorage.getItem(PANEL_COLLAPSED_KEY)).toBe('true')
    first.unmount()

    renderShell()
    expect(panel()).toBeNull()
    press('[')
    expect(panel()).not.toBeNull()
    expect(window.localStorage.getItem(PANEL_COLLAPSED_KEY)).toBe('false')
  })

  it('disables offline the views the desktop cannot answer', () => {
    world.offline = true
    renderShell()
    const row = (name: RegExp) => screen.getByRole('link', { name })
    // A status filter is answered by the local list...
    expect(row(/^Em revisão/).getAttribute('aria-disabled')).toBeNull()
    // ...a due filter is not (the local list would show every job)...
    expect(row(/^Atrasadas/).getAttribute('aria-disabled')).toBe('true')
    // ...and requests are a cloud-only list.
    expect(row(/^Entrada · triagem/).getAttribute('aria-disabled')).toBe('true')
  })

  it('opens the create menu with C while the panel is collapsed', () => {
    window.localStorage.setItem(PANEL_COLLAPSED_KEY, 'true')
    renderShell()
    expect(panel()).toBeNull()
    press('c')
    expect(
      screen.getByRole('menuitem', { name: /Ordem de serviço/ }),
    ).toBeTruthy()
  })

  it('turns the single-key shortcuts off from the ? sheet', () => {
    renderShell()
    press('?')
    const sheet = screen.getByRole('dialog', { name: 'Atalhos de teclado' })
    const toggle = within(sheet).getByRole('switch', {
      name: 'Atalhos de uma tecla',
    })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(toggle)
    expect(window.localStorage.getItem(SINGLE_KEY_SHORTCUTS_KEY)).toBe('false')
    press('Escape')

    press('c')
    expect(
      screen.queryByRole('menuitem', { name: /Ordem de serviço/ }),
    ).toBeNull()
    press('[')
    expect(panel()).not.toBeNull()
  })
})
