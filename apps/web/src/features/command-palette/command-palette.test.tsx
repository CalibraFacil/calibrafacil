// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const mocks = vi.hoisted(() => {
  const emptyList = {
    data: [],
    pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
  }
  return {
    navigate: vi.fn(),
    setActive: vi.fn(),
    pathname: '/dashboard/jobs',
    role: 'admin',
    offline: false,
    emptyList,
    jobsList: vi.fn(),
    serviceOrdersList: vi.fn(),
    requestsList: vi.fn(),
    assetsList: vi.fn(),
    customersList: vi.fn(),
    standardsList: vi.fn(),
    methodsList: vi.fn(),
    ncList: vi.fn(),
    capasList: vi.fn(),
    denied: new Set<string>(),
    recordLabel: ((): string | null => null)(),
  }
})

vi.mock('@tanstack/react-router', () => ({
  useLocation: () => ({ pathname: mocks.pathname }),
  useNavigate: () => mocks.navigate,
  useRouter: () => ({
    navigate: mocks.navigate,
    history: { createHref: (href: string) => href },
  }),
}))
vi.mock('@calibra-facil/auth/client', async () => {
  const { roles } = await import('@calibra-facil/auth/access')
  return {
    signOut: vi.fn(),
    organization: { setActive: mocks.setActive },
    useActiveOrganization: () => ({ data: { id: 'one' } }),
    useSession: () => ({ data: { user: { id: 'user-1' } } }),
    useListOrganizations: () => ({
      data: [
        { id: 'one', name: 'Laboratório atual', slug: 'one', type: 'LAB' },
        { id: 'two', name: 'Outro laboratório', slug: 'two', type: 'LAB' },
        {
          id: 'client',
          name: 'Cliente privado',
          slug: 'client',
          type: 'CLIENT',
        },
      ],
      isPending: false,
    }),
    checkRolePermission: (
      role: keyof typeof roles,
      permission: Record<string, string[]>,
    ) =>
      !Object.keys(permission).some((resource) => mocks.denied.has(resource)) &&
      roles[role].authorize(permission).success,
  }
})
vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => mocks.role,
  useIsLabManager: () => mocks.role === 'admin' || mocks.role === 'owner',
}))
vi.mock('@/hooks/use-finance-access', () => ({
  useFinanceModuleAvailable: () => true,
}))
vi.mock('@/runtime/sync-status', () => ({
  useDesktopCloudOnlyUnavailable: () => mocks.offline,
}))
vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'one',
    isContextSwitching: false,
  }),
}))
vi.mock('@/app/shell/record-labels', () => ({
  useRecordLabels: () => new Map<string, string>(),
  cachedRecordLabel: () => mocks.recordLabel,
}))
vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: { list: mocks.jobsList },
    serviceOrders: { list: mocks.serviceOrdersList },
    calibrationRequests: { list: mocks.requestsList },
    assets: { list: mocks.assetsList },
    customers: { list: mocks.customersList },
    standards: { list: mocks.standardsList },
    methods: { list: mocks.methodsList },
    nonConformances: { list: mocks.ncList },
    capas: { list: mocks.capasList },
  },
}))
import { registerShortcuts } from '@calibra-facil/ui/shortcuts'
import { moduleShortcutId } from '@/app/shell/shortcuts'
import { CommandPaletteProvider } from './command-context'
import { CommandPalette } from './command-palette'
import { getStoredDashboardOrganizationId } from '@/lib/dashboard-scope-storage'
import { recordMemoryKey, recordMemoryStore } from '@/app/shell/record-memory'

const ALL_LISTS = [
  mocks.jobsList,
  mocks.serviceOrdersList,
  mocks.requestsList,
  mocks.assetsList,
  mocks.customersList,
  mocks.standardsList,
  mocks.methodsList,
  mocks.ncList,
  mocks.capasList,
]

const noop = () => {}

function deferred<T>() {
  let resolve: (value: T) => void = noop
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function jobRow(id: number, jobId: string, overrides = {}) {
  return {
    id,
    jobId,
    certificateName: null,
    status: 'REVIEW',
    customerName: 'Marte Indústria',
    assetName: 'Paquímetro 150 mm',
    assetTag: 'PAQ-0042',
    ...overrides,
  }
}

function customerRow(id: number, name: string) {
  return {
    id,
    name,
    tradeName: null,
    taxId: `0000000${id}`,
    email: null,
  }
}

function page(rows: unknown[], total = rows.length) {
  return {
    data: rows,
    pagination: { page: 1, limit: 10, total, totalPages: 1 },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  mocks.role = 'admin'
  mocks.pathname = '/dashboard/jobs'
  mocks.recordLabel = null
  mocks.offline = false
  mocks.denied.clear()
  mocks.setActive.mockResolvedValue({ data: {} })
  for (const list of ALL_LISTS) list.mockResolvedValue(mocks.emptyList)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openPalette() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  })
  client.setQueryData(['previous-tenant'], 'private data')
  render(
    <QueryClientProvider client={client}>
      <CommandPaletteProvider>
        <CommandPalette />
      </CommandPaletteProvider>
    </QueryClientProvider>,
  )
  fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
  return client
}

async function typeQuery(value: string) {
  const input = await screen.findByRole('combobox')
  fireEvent.change(input, { target: { value } })
  return input
}

/**
 * A result's title or line by its whole text: the letters the query matched
 * are wrapped in <mark> (K1), so the text spans several nodes.
 */
function hitText(text: string) {
  return (_content: string, element: Element | null) =>
    element !== null &&
    element.textContent === text &&
    Array.from(element.children).every((child) => child.tagName === 'MARK')
}

it('lists commands and recent records while empty, with no hint for a key nobody registered', async () => {
  const key = recordMemoryKey('user-1', 'one')
  if (key === null) throw new Error('no key')
  recordMemoryStore.set(key, {
    pinned: [],
    recent: [
      {
        kind: 'job',
        id: 'CAL-2026-0125',
        path: '/dashboard/jobs/CAL-2026-0125',
        label: 'CAL-2026-0125',
      },
    ],
  })
  openPalette()
  const dialog = await screen.findByRole('dialog', {
    name: 'Paleta de comandos',
  })
  const list = within(dialog).getByRole('listbox')
  expect(within(list).getByText('Recentes')).toBeTruthy()
  expect(within(list).getByText('CAL-2026-0125')).toBeTruthy()
  expect(within(list).getByText('Nova calibração')).toBeTruthy()
  expect(within(list).getByText('Operação')).toBeTruthy()
  expect(list.querySelector('kbd')).toBeNull()
  expect(screen.queryByText('Aprovar Ordem de Serviço')).toBeNull()
  fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
  fireEvent.keyDown(document, { key: 'g' })
  fireEvent.keyDown(document, { key: 'c' })
  expect(mocks.navigate).not.toHaveBeenCalled()
  // Nothing is searched until something is typed.
  for (const fn of ALL_LISTS) expect(fn).not.toHaveBeenCalled()
})

it('opens a recent record', async () => {
  const key = recordMemoryKey('user-1', 'one')
  if (key === null) throw new Error('no key')
  recordMemoryStore.set(key, {
    pinned: [],
    recent: [
      {
        kind: 'asset',
        id: 'paq-0042',
        path: '/dashboard/assets/paq-0042',
        label: 'Paquímetro 150 mm',
      },
    ],
  })
  openPalette()
  fireEvent.click(await screen.findByText('Paquímetro 150 mm'))
  expect(mocks.navigate).toHaveBeenCalledWith({
    href: '/dashboard/assets/paq-0042',
  })
})

it('hides what the role cannot create and offers what it can', async () => {
  mocks.role = 'member'
  openPalette()
  await screen.findByText('Meu trabalho')
  expect(screen.queryByText('Nova calibração')).toBeNull()
  expect(screen.queryByText('Registrar não conformidade')).toBeNull()
  cleanup()
  mocks.role = 'technician'
  openPalette()
  expect(await screen.findByText('Nova calibração')).toBeTruthy()
})

it('switches organization, persists selection and clears previous tenant data', async () => {
  const client = openPalette()
  fireEvent.click(await screen.findByText('Trocar de laboratório'))
  expect(screen.queryByText('Cliente privado')).toBeNull()
  fireEvent.click(await screen.findByText('Outro laboratório'))
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith({ to: '/dashboard' }),
  )
  expect(mocks.setActive).toHaveBeenCalledWith({ organizationId: 'two' })
  expect(getStoredDashboardOrganizationId()).toBe('two')
  expect(client.getQueryData(['previous-tenant'])).toBeUndefined()
})

it('keeps the picker open and preserves scope when switching fails', async () => {
  mocks.setActive.mockResolvedValue({ error: { message: 'Sem permissão' } })
  const client = openPalette()
  fireEvent.click(await screen.findByText('Trocar de laboratório'))
  fireEvent.click(await screen.findByText('Outro laboratório'))
  await screen.findByText('Sem permissão')
  expect(mocks.navigate).not.toHaveBeenCalled()
  expect(getStoredDashboardOrganizationId()).toBeNull()
  expect(client.getQueryData(['previous-tenant'])).toBe('private data')
  expect(screen.getByRole('dialog')).toBeTruthy()
})

it('a command found by typing runs with Enter, before any search result', async () => {
  openPalette()
  const input = await typeQuery('Trocar')
  expect(await screen.findByText('Trocar de laboratório')).toBeTruthy()
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(await screen.findByText('Outro laboratório')).toBeTruthy()
  expect(screen.getByRole('combobox')).toBeTruthy()
})

it('returns with Back and closes with Escape from the laboratory picker', async () => {
  openPalette()
  fireEvent.click(await screen.findByText('Trocar de laboratório'))
  fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
  expect(await screen.findByText('Trocar de laboratório')).toBeTruthy()
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('a pasted calibration code is searched at the root and its exact match opens with Enter', async () => {
  mocks.jobsList.mockResolvedValue(
    page([jobRow(2, 'CAL-2026-0126'), jobRow(1, 'CAL-2026-0125')]),
  )
  openPalette()
  const input = await typeQuery('CAL-2026-0125')
  await screen.findByText('Melhor resultado')
  expect(mocks.jobsList).toHaveBeenCalledWith({
    query: { page: 1, limit: 10, query: 'CAL-2026-0125' },
  })
  // The exact match leads, whatever order the register answered in.
  const first = screen.getAllByRole('option')[0]
  if (!first) throw new Error('no options')
  expect(first.textContent).toContain('CAL-2026-0125')
  expect(within(first).getByText('Calibração')).toBeTruthy()
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('2 resultados'),
  )
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(mocks.navigate).toHaveBeenCalledWith({
    href: '/dashboard/jobs/CAL-2026-0125',
  })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('never acts on the results of a query the user has typed past', async () => {
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  openPalette()
  const input = await typeQuery('CAL-2026-0125')
  await screen.findByText('Melhor resultado')
  // Retype before the new query is answered: the old match is still listed,
  // but Enter runs the command that starts the new query, not that record.
  fireEvent.change(input, { target: { value: 'Trocar' } })
  const topHit = screen.getAllByRole('option')[0]
  expect(topHit?.textContent).toContain('CAL-2026-0125')
  expect(topHit?.getAttribute('aria-disabled')).toBe('true')
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(await screen.findByText('Outro laboratório')).toBeTruthy()
  expect(mocks.navigate).not.toHaveBeenCalled()
})

it('after a new query the selection goes to its first result, not the row the user was on', async () => {
  mocks.customersList.mockResolvedValue(
    page([customerRow(1, 'Marte Indústria')]),
  )
  openPalette()
  const input = await typeQuery('Marte')
  await screen.findByText(hitText('Marte Indústria'))
  mocks.customersList.mockResolvedValue(page([]))
  mocks.jobsList.mockResolvedValue(
    page([jobRow(2, 'CAL-2026-0126'), jobRow(1, 'CAL-2026-0125')]),
  )
  fireEvent.change(input, { target: { value: 'CAL-2026-0125' } })
  await screen.findByText('Melhor resultado')
  await waitFor(() => {
    const selected = document.querySelector('[cmdk-item][aria-selected="true"]')
    expect(selected?.textContent).toContain('CAL-2026-0125')
  })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(mocks.navigate).toHaveBeenCalledWith({
    href: '/dashboard/jobs/CAL-2026-0125',
  })
})

it('groups results by type, caps each group and links to all of them', async () => {
  mocks.jobsList.mockResolvedValue(
    page(
      [1, 2, 3, 4, 5, 6, 7].map((id) => jobRow(id, `CAL-2026-020${id}`)),
      31,
    ),
  )
  mocks.customersList.mockResolvedValue(
    page([customerRow(1, 'Marte Indústria')]),
  )
  openPalette()
  await typeQuery('Marte')
  const dialog = await screen.findByRole('dialog')
  const groups = await waitFor(() => {
    const found = dialog.querySelectorAll('[cmdk-group-heading]')
    expect(found.length).toBeGreaterThanOrEqual(2)
    return [...found].map((heading) => heading.textContent)
  })
  expect(groups).toEqual(expect.arrayContaining(['Calibrações', 'Clientes']))
  expect(screen.getAllByText(/^CAL-2026-020/)).toHaveLength(5)
  // Calibrações has a list page that reads the same query: "Ver todos" opens
  // that list (paginated, the same 31 rows), not the capped results page.
  fireEvent.click(screen.getByText('Ver todos (31)'))
  expect(mocks.navigate).toHaveBeenCalledWith({
    href: '/dashboard/jobs?query=Marte',
  })
})

it('"Ver todos" of a type without a list page opens the results page on its tab', async () => {
  mocks.ncList.mockResolvedValue(
    page(
      [1, 2, 3, 4, 5, 6].map((id) => ({
        id,
        ncNumber: `NC-2026-00${id}`,
        status: 'open',
        description: 'Desvio de temperatura',
      })),
      40,
    ),
  )
  openPalette()
  await typeQuery('Desvio')
  fireEvent.click(await screen.findByText('Ver todos (40)'))
  expect(mocks.navigate).toHaveBeenCalledWith({
    href: '/dashboard/search?q=Desvio&type=nonConformance',
  })
})

it('the mixed "Ver todos os resultados" goes to the results page', async () => {
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')], 12))
  mocks.customersList.mockResolvedValue(
    page([customerRow(1, 'Calibra Metrologia')]),
  )
  openPalette()
  await typeQuery('Cal')
  await screen.findByText(hitText('Calibra Metrologia'))
  fireEvent.click(screen.getByText(/Ver todos os resultados de/))
  expect(mocks.navigate).toHaveBeenLastCalledWith({
    href: '/dashboard/search?q=Cal',
  })
})

it('"Ver todos os resultados" of a scoped type goes to that type\'s list', async () => {
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')], 12))
  mocks.customersList.mockResolvedValue(
    page([customerRow(1, 'Calibra Metrologia')]),
  )
  openPalette()
  const input = await typeQuery('Cal')
  await screen.findByText(hitText('Calibra Metrologia'))
  fireEvent.keyDown(input, { key: 'Tab' })
  await waitFor(() =>
    expect(
      screen
        .getByRole('button', { name: /^Calibrações/ })
        .getAttribute('aria-pressed'),
    ).toBe('true'),
  )
  fireEvent.click(screen.getByText(/Ver todos os resultados de/))
  expect(mocks.navigate).toHaveBeenLastCalledWith({
    href: '/dashboard/jobs?query=Cal',
  })
})

it('asks only the registers the role may read', async () => {
  mocks.denied = new Set(['client', 'non_conformance'])
  openPalette()
  await typeQuery('Marte')
  await waitFor(() => expect(mocks.jobsList).toHaveBeenCalled())
  expect(mocks.serviceOrdersList).toHaveBeenCalled()
  expect(mocks.standardsList).toHaveBeenCalled()
  expect(mocks.customersList).not.toHaveBeenCalled()
  expect(mocks.ncList).not.toHaveBeenCalled()
})

it('offline on the desktop, searches the device and says what it cannot search', async () => {
  mocks.offline = true
  openPalette()
  expect(
    await screen.findByText(
      'Busca offline: calibrações, ordens de serviço, instrumentos, clientes, padrões e métodos no dispositivo. Não pesquisáveis sem conexão: solicitações, não conformidades e CAPA.',
    ),
  ).toBeTruthy()
  await typeQuery('Marte')
  await waitFor(() => expect(mocks.jobsList).toHaveBeenCalled())
  expect(mocks.customersList).toHaveBeenCalled()
  expect(mocks.requestsList).not.toHaveBeenCalled()
  expect(mocks.ncList).not.toHaveBeenCalled()
  expect(mocks.capasList).not.toHaveBeenCalled()
})

it('waits for two characters before asking any register', async () => {
  openPalette()
  await typeQuery('M')
  expect(
    await screen.findByText(
      'Digite pelo menos 2 caracteres para buscar nos registros.',
    ),
  ).toBeTruthy()
  expect(mocks.jobsList).not.toHaveBeenCalled()
})

it('says so when nothing matches, and announces it', async () => {
  openPalette()
  await typeQuery('zzzxq')
  expect(await screen.findByText('Nenhum resultado para “zzzxq”.')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('Nenhum resultado')
})

it('reports a failure instead of claiming there are no results, and retries', async () => {
  for (const list of ALL_LISTS) list.mockRejectedValue(new Error('offline'))
  openPalette()
  await typeQuery('Marte')
  expect(await screen.findByText('Não foi possível buscar agora.')).toBeTruthy()
  expect(screen.queryByText(/Nenhum resultado para/)).toBeNull()
  for (const list of ALL_LISTS) list.mockResolvedValue(mocks.emptyList)
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
  await screen.findByText(hitText('CAL-2026-0125'))
})

it('keeps the other registers when one fails', async () => {
  mocks.standardsList.mockRejectedValue(new Error('boom'))
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  openPalette()
  await typeQuery('CAL')
  await screen.findByText(hitText('CAL-2026-0125'))
  expect(
    await screen.findByText('Não foi possível buscar em Padrões.'),
  ).toBeTruthy()
})

it('Tab scopes the search to one type and Shift+Tab goes back', async () => {
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  mocks.customersList.mockResolvedValue(
    page([customerRow(1, 'Calibra Metrologia')]),
  )
  openPalette()
  const input = await typeQuery('Cal')
  await screen.findByText(hitText('Calibra Metrologia'))
  const all = screen.getByRole('button', { name: /^Tudo/ })
  expect(all.getAttribute('aria-pressed')).toBe('true')

  fireEvent.keyDown(input, { key: 'Tab' })
  await waitFor(() =>
    expect(
      screen
        .getByRole('button', { name: /^Calibrações/ })
        .getAttribute('aria-pressed'),
    ).toBe('true'),
  )
  expect(screen.queryByText(hitText('Calibra Metrologia'))).toBeNull()

  fireEvent.keyDown(input, { key: 'Tab', shiftKey: true })
  await waitFor(() =>
    expect(
      screen
        .getByRole('button', { name: /^Tudo/ })
        .getAttribute('aria-pressed'),
    ).toBe('true'),
  )
  expect(await screen.findByText(hitText('Calibra Metrologia'))).toBeTruthy()
})

it('Tab never traps: it scopes only from the input, between the types, and then moves focus on', async () => {
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  mocks.customersList.mockResolvedValue(
    page([customerRow(1, 'Calibra Metrologia')]),
  )
  openPalette()
  // Nothing typed: no scoping, Tab is left to the browser.
  const input = await screen.findByRole('combobox')
  expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(true)
  fireEvent.change(input, { target: { value: 'Cal' } })
  await screen.findByText(hitText('Calibra Metrologia'))
  // Tudo -> Calibrações -> Clientes scope (the event is taken) ...
  expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(false)
  expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(false)
  // ... past the last type the browser moves focus on (to the chips, "Ações",
  // "Fechar"), and before the first type Shift+Tab leaves the input.
  expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: /^Tudo/ }))
  expect(fireEvent.keyDown(input, { key: 'Tab', shiftKey: true })).toBe(true)
  // Every control is tabbable: the chips are not removed from the order.
  for (const chip of screen.getAllByRole('button', {
    name: /^(Tudo|Calibr|Clientes)/,
  })) {
    expect(chip.getAttribute('tabindex')).not.toBe('-1')
  }
  // Pressed on a button (not the input), Tab is never taken.
  expect(
    fireEvent.keyDown(screen.getByRole('button', { name: /^Tudo/ }), {
      key: 'Tab',
    }),
  ).toBe(true)
})

it('the actions of a result are a second page of the same dialog: no popup, no kbd, Esc goes back', async () => {
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  openPalette()
  const input = await typeQuery('CAL-2026-0125')
  await screen.findByText('Melhor resultado')
  fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true })
  const dialog = screen.getByRole('dialog', { name: 'Paleta de comandos' })
  expect(await within(dialog).findByText('Abrir calibração')).toBeTruthy()
  // Inside the one dialog (nothing portaled over the input), titled with the
  // result, with no keyboard hint anywhere in the document.
  expect(document.querySelector('[data-slot="action-panel"]')).toBeNull()
  expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
  const title = dialog.querySelector('[data-slot="palette-actions-title"]')
  expect(title?.textContent).toContain('CAL-2026-0125')
  expect(document.querySelector('kbd')).toBeNull()
  expect(document.body.textContent).not.toMatch(/executar|navegar/)
  // Escape steps back to the results, with the search intact; a second one
  // closes the palette.
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
  await waitFor(() => {
    expect(screen.queryByText('Abrir calibração')).toBeNull()
  })
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(screen.getByRole('combobox')).toHaveProperty('value', 'CAL-2026-0125')
  expect(await screen.findByText('Melhor resultado')).toBeTruthy()
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('keys pressed on the actions page do not reach the results behind it', async () => {
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  mocks.customersList.mockResolvedValue(
    page([customerRow(1, 'Calibra Metrologia')]),
  )
  openPalette()
  const input = await typeQuery('CAL-2026-0125')
  await screen.findByText(hitText('Calibra Metrologia'))
  fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true })
  const filter = await screen.findByPlaceholderText('Buscar ações…')
  // Tab on the page is not the results' type scoping.
  expect(fireEvent.keyDown(filter, { key: 'Tab' })).toBe(true)
  // Backspace on the empty filter goes back; the results are as they were.
  fireEvent.keyDown(filter, { key: 'Backspace' })
  expect(await screen.findByText(hitText('Calibra Metrologia'))).toBeTruthy()
  expect(
    screen.getByRole('button', { name: /^Tudo/ }).getAttribute('aria-pressed'),
  ).toBe('true')
})

it('the actions open from the footer button, and a copy closes the palette', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  openPalette()
  await typeQuery('CAL-2026-0125')
  await screen.findByText('Melhor resultado')
  const button = await screen.findByRole('button', { name: 'Ações' })
  expect(button.getAttribute('aria-keyshortcuts')).toBe('Control+Enter')
  fireEvent.click(button)
  fireEvent.click(await screen.findByText('Copiar número'))
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('CAL-2026-0125'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('only the platform modifier with Enter opens the actions', async () => {
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  openPalette()
  const input = await typeQuery('CAL-2026-0125')
  await screen.findByText('Melhor resultado')
  // Ctrl+Shift+Enter is not "actions" and not "open": nothing happens.
  fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true, shiftKey: true })
  expect(screen.queryByText('Abrir calibração')).toBeNull()
  expect(mocks.navigate).not.toHaveBeenCalled()
  fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true })
  expect(await screen.findByText('Abrir calibração')).toBeTruthy()
})

it('⌘↵ is the modifier on a Mac, and Ctrl+Enter then does nothing', async () => {
  vi.stubGlobal('navigator', { ...navigator, userAgent: 'Macintosh' })
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  openPalette()
  const input = await typeQuery('CAL-2026-0125')
  await screen.findByText('Melhor resultado')
  fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true })
  expect(screen.queryByText('Abrir calibração')).toBeNull()
  expect(
    (await screen.findByRole('button', { name: 'Ações' })).getAttribute(
      'aria-keyshortcuts',
    ),
  ).toBe('Meta+Enter')
  fireEvent.keyDown(input, { key: 'Enter', metaKey: true })
  expect(await screen.findByText('Abrir calibração')).toBeTruthy()
})

it('pinned records are listed once, under Fixados, and not again under Recentes', async () => {
  const key = recordMemoryKey('user-1', 'one')
  if (key === null) throw new Error('no key')
  const pinned = {
    kind: 'asset' as const,
    id: 'paq-0042',
    path: '/dashboard/assets/paq-0042',
    label: 'Paquímetro 150 mm',
  }
  recordMemoryStore.set(key, {
    pinned: [pinned],
    recent: [
      pinned,
      {
        kind: 'job' as const,
        id: 'CAL-2026-0125',
        path: '/dashboard/jobs/CAL-2026-0125',
        label: 'CAL-2026-0125',
      },
    ],
  })
  openPalette()
  const dialog = await screen.findByRole('dialog')
  const headings = await waitFor(() => {
    const found = [...dialog.querySelectorAll('[cmdk-group-heading]')]
    expect(found.length).toBeGreaterThan(1)
    return found.map((heading) => heading.textContent)
  })
  expect(headings.slice(0, 2)).toEqual(['Fixados', 'Recentes'])
  expect(screen.getAllByText('Paquímetro 150 mm')).toHaveLength(1)
  expect(screen.getAllByText('CAL-2026-0125')).toHaveLength(1)
})

it('Enter right after a paste opens the exact match once it resolves', async () => {
  const answer = deferred<unknown>()
  mocks.jobsList.mockReturnValue(answer.promise)
  openPalette()
  const input = await screen.findByRole('combobox')
  // A paste is searched at once, with no typing pause.
  fireEvent.change(input, { target: { value: 'CAL-2026-0125' } })
  await waitFor(() => expect(mocks.jobsList).toHaveBeenCalled())
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(mocks.navigate).not.toHaveBeenCalled()
  answer.resolve(page([jobRow(2, 'CAL-2026-0126'), jobRow(1, 'CAL-2026-0125')]))
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith({
      href: '/dashboard/jobs/CAL-2026-0125',
    }),
  )
})

it('Enter before the answer opens nothing when the user types on, or nothing matches exactly', async () => {
  const answer = deferred<unknown>()
  mocks.jobsList.mockReturnValue(answer.promise)
  openPalette()
  const input = await screen.findByRole('combobox')
  fireEvent.change(input, { target: { value: 'CAL-2026-0125' } })
  await waitFor(() => expect(mocks.jobsList).toHaveBeenCalled())
  fireEvent.keyDown(input, { key: 'Enter' })
  fireEvent.change(input, { target: { value: 'CAL-2026-012' } })
  answer.resolve(page([jobRow(1, 'CAL-2026-0125')]))
  await screen.findByText(hitText('CAL-2026-0125'))
  expect(mocks.navigate).not.toHaveBeenCalled()
})

it('⌘↵ opens the action panel of the result: legal next step as navigation, copy, new tab', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  openPalette()
  const input = await typeQuery('CAL-2026-0125')
  await screen.findByText('Melhor resultado')
  fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true })
  expect(await screen.findByText('Abrir calibração')).toBeTruthy()
  expect(screen.getByText('Abrir para revisão')).toBeTruthy()
  expect(screen.getByText('Ver prévia na lista')).toBeTruthy()
  expect(screen.getByText('Abrir em nova aba')).toBeTruthy()
  // The step is a navigation to the record: nothing is approved from here.
  expect(mocks.navigate).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Copiar número'))
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('CAL-2026-0125'))
})

it('the review step is listed disabled, with the reason, for a role that cannot approve', async () => {
  mocks.role = 'technician'
  mocks.jobsList.mockResolvedValue(page([jobRow(1, 'CAL-2026-0125')]))
  openPalette()
  const input = await typeQuery('CAL-2026-0125')
  await screen.findByText('Melhor resultado')
  fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true })
  expect(await screen.findByText('Exige perfil de aprovador')).toBeTruthy()
  fireEvent.click(screen.getByText('Abrir para revisão'))
  expect(mocks.navigate).not.toHaveBeenCalled()
})

it('does not open over another open modal dialog', () => {
  const modal = document.createElement('div')
  modal.setAttribute('data-slot', 'alert-dialog-popup')
  document.body.append(modal)
  try {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <CommandPaletteProvider>
          <CommandPalette />
        </CommandPaletteProvider>
      </QueryClientProvider>,
    )
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(
      screen.queryByRole('dialog', { name: 'Paleta de comandos' }),
    ).toBeNull()
  } finally {
    modal.remove()
  }
})

it('marks the letters the query matched in each result, accents ignored', async () => {
  mocks.customersList.mockResolvedValue(
    page([customerRow(1, 'Balança Indústria')]),
  )
  openPalette()
  await typeQuery('balanca')
  const title = await screen.findByText(hitText('Balança Indústria'))
  const marks = title.querySelectorAll('mark')
  expect(marks).toHaveLength(1)
  expect(marks[0]?.textContent).toBe('Balança')
})

it('scopes the palette to the record on screen with safe record actions', async () => {
  mocks.pathname = '/dashboard/jobs/CAL-2026-0125'
  mocks.recordLabel = 'CAL-2026-0125'
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  openPalette()
  const dialog = await screen.findByRole('dialog', {
    name: 'Paleta de comandos',
  })
  expect(within(dialog).getByText('Calibração')).toBeTruthy()
  const list = within(dialog).getByRole('listbox')
  expect(within(list).getByText('Este registro')).toBeTruthy()
  expect(within(list).getByText('Copiar link')).toBeTruthy()
  expect(within(list).getByText('Fixar no painel')).toBeTruthy()
  expect(within(list).queryByText(/Aprovar|Assinar|Liberar|Excluir/)).toBeNull()
  fireEvent.click(within(list).getByText('Copiar “CAL-2026-0125”'))
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('CAL-2026-0125'))
})

it('shows a key only for a shortcut that is registered', async () => {
  const off = registerShortcuts([
    {
      id: moduleShortcutId('operation'),
      binding: { keys: ['g', 'o'] },
      label: 'Operação',
      group: 'Ir para',
      run: () => {},
    },
  ])
  openPalette()
  const dialog = await screen.findByRole('dialog', {
    name: 'Paleta de comandos',
  })
  const row = within(dialog).getByText('Operação').closest('[cmdk-item]')
  expect(row?.querySelector('[data-slot=shortcut-keys]')?.textContent).toBe(
    'GentãoO',
  )
  const other = within(dialog).getByText('Cadastros').closest('[cmdk-item]')
  expect(other?.querySelector('[data-slot=shortcut-keys]')).toBeNull()
  off()
})

it('changes the theme from a nested page and steps back with Backspace', async () => {
  openPalette()
  const input = await screen.findByRole('combobox')
  fireEvent.change(input, { target: { value: 'tema' } })
  fireEvent.click(await screen.findByText('Mudar o tema…'))
  expect(await screen.findByText('Escuro')).toBeTruthy()
  const pageInput = screen.getByRole('combobox')
  fireEvent.keyDown(pageInput, { key: 'Backspace' })
  expect(await screen.findByText('Criar')).toBeTruthy()
})
