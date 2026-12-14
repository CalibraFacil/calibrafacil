// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { NuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { useQueryState } from 'nuqs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SavedViewTabs, type SavedView } from './saved-view-tabs'
import { useSavedViews } from './use-saved-views'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@calibra-facil/auth/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@calibra-facil/auth/client')>()),
  useSession: () => ({ data: { user: { id: 'user-1' } } }),
}))
const runtime = vi.hoisted(() => ({ desktop: true }))
const api = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('@/runtime/desktop', () => ({
  isDesktopRuntime: () => runtime.desktop,
}))
vi.mock('@/utils/api', () => ({
  calibraApi: { listViews: api },
}))
vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'org-1',
    isContextSwitching: false,
  }),
}))

const STORAGE_KEY = 'calibra-facil:saved-views:v1:user-1:org-1:jobs'

type Tab = 'all' | 'REVIEW'

const VIEWS: SavedView<Tab>[] = [
  { value: 'all', label: 'Todas', count: 10 },
  { value: 'REVIEW', label: 'Em revisão', count: 3 },
]

function Harness() {
  const [status, setStatus] = useQueryState('status')
  const personal = useSavedViews({
    listKey: 'jobs',
    keys: ['status', 'query', 'due'],
    tabKey: 'status',
  })
  return (
    <SavedViewTabs<Tab>
      value={status === 'REVIEW' ? 'REVIEW' : 'all'}
      onValueChange={(next) => void setStatus(next === 'all' ? null : next)}
      views={VIEWS}
      personal={personal}
    />
  )
}

function renderTabs(searchParams = '') {
  const updates: UrlUpdateEvent[] = []
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter
        searchParams={searchParams}
        hasMemory
        onUrlUpdate={(event) => updates.push(event)}
      >
        <Harness />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  )
  return updates
}

function desktopTabs() {
  return screen.getByRole('group', { name: 'Visões da lista' })
}

beforeEach(() => {
  window.localStorage.clear()
  runtime.desktop = true
  vi.clearAllMocks()
})
afterEach(cleanup)

describe('SavedViewTabs on the desktop: views kept on this computer', () => {
  it('offers no save while the list only picks a tab: a tab is already a view', () => {
    renderTabs('?status=REVIEW')
    expect(screen.queryByRole('button', { name: /Salvar visão/ })).toBeNull()
  })

  it('offers "Salvar visão" once filters narrow the list, and saves them for this user', async () => {
    renderTabs('?status=REVIEW&due=overdue')
    const trigger = screen.getByRole('button', { name: 'Salvar visão' })
    fireEvent.click(trigger)
    fireEvent.change(await screen.findByLabelText('Nome da visão'), {
      target: { value: 'Revisões atrasadas' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    const tab = await within(desktopTabs()).findByRole('button', {
      name: 'Revisões atrasadas',
    })
    expect(tab.getAttribute('aria-pressed')).toBe('true')
    expect(
      within(desktopTabs())
        .getByRole('button', { name: /Em revisão/ })
        .getAttribute('aria-pressed'),
    ).toBe('false')
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? '[]',
    )
    expect(stored).toEqual([
      {
        id: expect.any(String),
        name: 'Revisões atrasadas',
        search: { status: 'REVIEW', due: 'overdue' },
      },
    ])
  })

  it('applies a saved view: its filters replace the URL and the page resets', async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'v1',
          name: 'Revisões atrasadas',
          search: { status: 'REVIEW', due: 'overdue' },
        },
      ]),
    )
    const updates = renderTabs('?query=balan%C3%A7a&page=3')
    fireEvent.click(
      within(desktopTabs()).getByRole('button', { name: 'Revisões atrasadas' }),
    )
    await waitFor(() => expect(updates.length).toBeGreaterThan(0))
    const last = updates[updates.length - 1]
    expect(last?.searchParams.get('status')).toBe('REVIEW')
    expect(last?.searchParams.get('due')).toBe('overdue')
    expect(last?.searchParams.get('query')).toBeNull()
    expect(last?.searchParams.get('page')).toBeNull()
  })

  it('renames and deletes the active saved view from its "⋯"', async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        { id: 'v1', name: 'Atrasadas', search: { due: 'overdue' } },
      ]),
    )
    renderTabs('?due=overdue')
    fireEvent.click(
      screen.getByRole('button', { name: 'Opções da visão “Atrasadas”' }),
    )
    const name = await screen.findByLabelText('Nome da visão')
    fireEvent.change(name, { target: { value: 'Minhas atrasadas' } })
    fireEvent.click(screen.getByRole('button', { name: 'Renomear' }))
    expect(
      await within(desktopTabs()).findByRole('button', {
        name: 'Minhas atrasadas',
      }),
    ).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Opções da visão “Minhas atrasadas”',
      }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Excluir visão' }),
    )
    await waitFor(() =>
      expect(
        within(desktopTabs()).queryByRole('button', {
          name: 'Minhas atrasadas',
        }),
      ).toBeNull(),
    )
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('ignores stored data it cannot read', () => {
    window.localStorage.setItem(STORAGE_KEY, '{not json')
    renderTabs()
    expect(within(desktopTabs()).getAllByRole('button')).toHaveLength(2)
  })
})

describe('SavedViewTabs in the cloud: views kept by the laboratory', () => {
  beforeEach(() => {
    runtime.desktop = false
  })

  it("shows the lab views and the user's own, and saves a lab view when allowed", async () => {
    api.list.mockResolvedValue({
      canManageLabViews: true,
      data: [
        {
          id: 'lab-1',
          listKey: 'jobs',
          name: 'Revisões do laboratório',
          params: { status: 'REVIEW' },
          scope: 'lab',
          position: 0,
          canManage: true,
        },
      ],
    })
    api.create.mockResolvedValue({})
    renderTabs('?status=REVIEW&due=overdue')
    expect(
      await within(desktopTabs()).findByRole('button', {
        name: 'Revisões do laboratório',
      }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Salvar visão' }))
    fireEvent.click(
      await screen.findByRole('radio', { name: /Para o laboratório/ }),
    )
    fireEvent.change(screen.getByLabelText('Nome da visão'), {
      target: { value: 'Atrasadas em revisão' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith({
        body: {
          listKey: 'jobs',
          name: 'Atrasadas em revisão',
          params: { status: 'REVIEW', due: 'overdue' },
          scope: 'lab',
        },
      }),
    )
  })

  it('moves the views this browser kept into the account once', async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        { id: 'v1', name: 'Antiga', search: { due: 'overdue' } },
      ]),
    )
    api.create.mockResolvedValue({})
    api.list.mockResolvedValue({ canManageLabViews: false, data: [] })
    renderTabs()
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith({
        body: {
          listKey: 'jobs',
          name: 'Antiga',
          params: { due: 'overdue' },
          scope: 'personal',
        },
      }),
    )
    await waitFor(() =>
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull(),
    )
  })
})
