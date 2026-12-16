// @vitest-environment jsdom
import type { ComponentProps } from 'react'
import type { LabNotificationContent } from '@calibra-facil/contracts/notification-content'
import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InboxPage } from './inbox-page'
import { validateInboxSearch, type InboxSearch } from './inbox-search'

const mocks = vi.hoisted(() => ({
  listRecent: vi.fn(),
  getUnreadCount: vi.fn(),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
}))
vi.mock('@/utils/api', () => ({ calibraApi: { notifications: mocks } }))
vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'org-a',
    isContextSwitching: false,
  }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, ...props }: ComponentProps<'a'> & { to: string }) => (
    <a href={to} {...props} />
  ),
}))

function notice(
  id: number,
  content: LabNotificationContent,
  status = 'UNREAD',
) {
  return {
    id,
    content,
    type: 'CERTIFICATE_READY',
    status,
    priority: 'HIGH',
    actionUrl: `/dashboard/jobs/${id}`,
    createdAt: new Date().toISOString(),
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.getUnreadCount.mockResolvedValue({ count: 1 })
  mocks.listRecent.mockResolvedValue({
    data: [
      notice(1, { key: 'job.certificate_issued', jobCode: 'CAL-1' }),
      notice(
        2,
        { key: 'job.approved', actorName: 'Ana', jobCode: 'CAL-2' },
        'READ',
      ),
    ],
    pagination: { page: 1, limit: 30, total: 2, totalPages: 1 },
  })
  mocks.markRead.mockResolvedValue({ message: 'ok', updatedIds: [1] })
  mocks.markAllRead.mockResolvedValue({ message: 'ok', count: 1 })
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(cleanup)

const NO_SEARCH: InboxSearch = {}

function Harness({ initial = NO_SEARCH }: { initial?: InboxSearch }) {
  const [search, setSearch] = useState<InboxSearch>(initial)
  return (
    <InboxPage
      filter={search.filter ?? 'all'}
      item={search.item}
      onChange={(next) => setSearch(next)}
    />
  )
}

function setup(initial?: InboxSearch) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <Harness initial={initial} />
    </QueryClientProvider>,
  )
}

describe('validateInboxSearch', () => {
  it('keeps a numeric item and the unread filter, drops anything else', () => {
    expect(validateInboxSearch({ filter: 'unread', item: '12' })).toEqual({
      filter: 'unread',
      item: 12,
    })
    expect(validateInboxSearch({ filter: 'other', item: 'x' })).toEqual({})
  })
})

describe('InboxPage', () => {
  it('reads a notice beside the list and marks it read when it opens', async () => {
    setup()
    const list = await screen.findByRole('listbox', { name: 'Notificações' })
    expect(screen.getByText('Nenhuma notificação selecionada')).toBeTruthy()
    fireEvent.click(within(list).getByText('Certificado emitido'))
    const article = await screen.findByRole('article')
    expect(within(article).getByRole('heading').textContent).toBe(
      'Certificado emitido',
    )
    expect(
      within(article)
        .getByText('Abrir registro')
        .closest('a')
        ?.getAttribute('href'),
    ).toBe('/dashboard/jobs/1')
    await waitFor(() =>
      expect(mocks.markRead).toHaveBeenCalledWith({
        body: { notificationIds: [1] },
      }),
    )
  })

  it('does not mark a notice that is already read', async () => {
    setup()
    const list = await screen.findByRole('listbox', { name: 'Notificações' })
    fireEvent.click(within(list).getByText('Calibração aprovada'))
    await screen.findByRole('article')
    expect(mocks.markRead).not.toHaveBeenCalled()
  })

  it('opens a notice from the URL without marking it read', async () => {
    setup({ item: 1 })
    await screen.findByRole('article')
    expect(mocks.markRead).not.toHaveBeenCalled()
  })

  it('shows the notice as unread again when marking fails', async () => {
    mocks.markRead.mockRejectedValue(new Error('offline'))
    setup()
    const list = await screen.findByRole('listbox', { name: 'Notificações' })
    fireEvent.click(within(list).getByText('Certificado emitido'))
    await waitFor(() => expect(mocks.markRead).toHaveBeenCalled())
    await waitFor(() =>
      expect(within(list).getAllByText('Não lida')).toHaveLength(1),
    )
  })

  it('says all is read on an empty unread tab and offers every notice', async () => {
    mocks.listRecent.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 30, total: 0, totalPages: 0 },
    })
    setup({ filter: 'unread' })
    expect(await screen.findByText('Tudo em dia')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas' }))
    await waitFor(() =>
      expect(mocks.listRecent).toHaveBeenLastCalledWith({
        query: { page: 1, limit: 30 },
      }),
    )
  })
})
