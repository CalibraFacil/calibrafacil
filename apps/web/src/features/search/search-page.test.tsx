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
  }
})

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({
    navigate: mocks.navigate,
    history: { createHref: (href: string) => href },
  }),
}))
vi.mock('@calibra-facil/auth/client', async () => {
  const { roles } = await import('@calibra-facil/auth/access')
  return {
    checkRolePermission: (
      role: keyof typeof roles,
      permission: Record<string, string[]>,
    ) => roles[role].authorize(permission).success,
  }
})
vi.mock('@/hooks/use-current-role', () => ({ useCurrentRole: () => 'admin' }))
vi.mock('@/runtime/sync-status', () => ({
  useDesktopCloudOnlyUnavailable: () => mocks.offline,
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

import { SearchPage } from './search-page'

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

function page(rows: unknown[], total = rows.length) {
  return {
    data: rows,
    pagination: { page: 1, limit: 10, total, totalPages: 1 },
  }
}

function jobRow(id: number) {
  return {
    id,
    publicId: `job-${id}`,
    jobId: `CAL-2026-020${id}`,
    certificateName: null,
    status: 'REVIEW',
    customerName: 'Marte Indústria',
    assetName: 'Paquímetro',
    assetTag: 'PAQ-1',
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.offline = false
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

function renderPage(props: Partial<Parameters<typeof SearchPage>[0]> = {}) {
  const onChange = vi.fn()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  })
  render(
    <QueryClientProvider client={client}>
      <SearchPage onChange={onChange} q="Marte" type={undefined} {...props} />
    </QueryClientProvider>,
  )
  return onChange
}

it('prompts for a query when there is none, and asks nothing', () => {
  renderPage({ q: '' })
  expect(screen.getByText('O que você procura?')).toBeTruthy()
  for (const list of ALL_LISTS) expect(list).not.toHaveBeenCalled()
})

it('shows a group per type with its count, and a tab per type found', async () => {
  mocks.jobsList.mockResolvedValue(page([1, 2, 3, 4, 5, 6].map(jobRow), 18))
  mocks.customersList.mockResolvedValue(
    page([
      {
        id: 1,
        name: 'Marte Indústria',
        tradeName: null,
        identifiers: [
          {
            id: 1,
            scheme: 'BR_CNPJ',
            value: '1',
            display: '1',
            issuingCountry: 'BR',
            isPrimary: true,
            validationState: 'valid',
            verification: null,
          },
        ],
        email: null,
      },
    ]),
  )
  renderPage()
  expect(
    await screen.findByText('Calibrações', { selector: 'h2' }),
  ).toBeTruthy()
  expect(screen.getByText('Clientes', { selector: 'h2' })).toBeTruthy()
  expect(screen.getAllByText(/^CAL-2026-020/)).toHaveLength(5)
  const tabs = screen.getByRole('group', { name: 'Tipo de registro' })
  expect(
    within(tabs).getByRole('button', { name: /^Calibrações\s*18$/ }),
  ).toBeTruthy()
  expect(
    within(tabs).getByRole('button', { name: /^Clientes\s*1$/ }),
  ).toBeTruthy()
  expect(within(tabs).queryByRole('button', { name: /^Padrões/ })).toBeNull()
  expect(within(tabs).getByRole('button', { name: /^Tudo$/ })).toBeTruthy()
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('19+ resultados'),
  )
})

it('"Ver todos" of a type with a list page opens that list with the query', async () => {
  mocks.jobsList.mockResolvedValue(page([1, 2, 3, 4, 5, 6].map(jobRow), 18))
  const onChange = renderPage()
  fireEvent.click(await screen.findByRole('button', { name: /Ver todos \(18/ }))
  expect(mocks.navigate).toHaveBeenCalledWith({
    href: '/dashboard/jobs?query=Marte',
  })
  expect(onChange).not.toHaveBeenCalled()
})

it('"Ver todos" of a type without a list page opens its tab, a new history entry', async () => {
  mocks.ncList.mockResolvedValue(
    page(
      [1, 2, 3, 4, 5, 6].map((id) => ({
        id,
        ncNumber: `NC-2026-00${id}`,
        status: 'open',
        description: 'Marte fora da tolerância',
      })),
      30,
    ),
  )
  const onChange = renderPage()
  fireEvent.click(await screen.findByRole('button', { name: /Ver todos \(30/ }))
  expect(onChange).toHaveBeenCalledWith({
    q: 'Marte',
    type: 'nonConformance',
    replace: false,
  })
})

it('a tab asks 25 rows of its register and says honestly how many it shows, with a link to the list', async () => {
  mocks.jobsList.mockResolvedValue(page([1, 2, 3, 4, 5, 6].map(jobRow), 18))
  renderPage({ type: 'job' })
  await waitFor(() =>
    expect(mocks.jobsList).toHaveBeenCalledWith({
      query: { page: 1, limit: 25, query: 'Marte' },
    }),
  )
  expect(await screen.findByText(/Mostrando os primeiros 6 de 18/)).toBeTruthy()
  expect(screen.queryByText(/melhores/)).toBeNull()
  const link = screen.getByRole('link', {
    name: 'Ver todos na lista de calibrações',
  })
  expect(link.getAttribute('href')).toBe('/dashboard/jobs?query=Marte')
})

it('a tab without a list page says it shows the first rows and to refine the search', async () => {
  mocks.ncList.mockResolvedValue(
    page(
      [1, 2].map((id) => ({
        id,
        ncNumber: `NC-2026-00${id}`,
        status: 'open',
        description: 'Marte fora da tolerância',
      })),
      40,
    ),
  )
  renderPage({ type: 'nonConformance' })
  expect(
    await screen.findByText(/Mostrando os primeiros 2 de 40\. Refine a busca/),
  ).toBeTruthy()
  expect(screen.queryByRole('link', { name: /Ver todos na lista/ })).toBeNull()
})

it('the certificate chip and tab never disagree: a partial count is left off the chip', async () => {
  const certificateJob = (id: number) => ({
    ...jobRow(id),
    status: 'APPROVED',
    jobId: `CAL-2026-90${id}`,
    certificateName: `Certificado Marte ${id}`,
  })
  mocks.jobsList.mockResolvedValue(page([1, 2, 3].map(certificateJob), 60))
  renderPage()
  const tabs = await screen.findByRole('group', { name: 'Tipo de registro' })
  const chip = await within(tabs).findByRole('button', {
    name: /^Certificados/,
  })
  expect(chip.textContent).not.toMatch(/\d/)
  expect(screen.getByRole('status').textContent).toBe('60+ resultados')
  cleanup()
  renderPage({ type: 'certificate' })
  expect(
    await screen.findByText(
      /Mostrando os 3 primeiros encontrados; pode haver mais/,
    ),
  ).toBeTruthy()
})

it('typing updates the URL after the debounce, with the tab kept', async () => {
  const onChange = renderPage({ q: '', type: 'customer' })
  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: 'CAL-2026-0125' },
  })
  await waitFor(() =>
    expect(onChange).toHaveBeenCalledWith({
      q: 'CAL-2026-0125',
      type: 'customer',
      replace: true,
    }),
  )
})

it('says when nothing matches, and when every register failed', async () => {
  renderPage({ q: 'zzzxq' })
  expect(await screen.findByText('Nenhum resultado para “zzzxq”')).toBeTruthy()
  cleanup()
  for (const list of ALL_LISTS) list.mockRejectedValue(new Error('offline'))
  renderPage({ q: 'Marte' })
  expect(await screen.findByText('Não foi possível buscar agora')).toBeTruthy()
  expect(screen.queryByText(/Nenhum resultado para/)).toBeNull()
})

it('offline, searches the device and says which registers it cannot', async () => {
  mocks.offline = true
  renderPage()
  await waitFor(() => expect(mocks.jobsList).toHaveBeenCalled())
  expect(mocks.requestsList).not.toHaveBeenCalled()
  expect(mocks.capasList).not.toHaveBeenCalled()
  expect(screen.getByRole('note').textContent).toContain('Busca offline')
})

it('each row carries the same actions as ⌘K, as links a new tab can open', async () => {
  mocks.jobsList.mockResolvedValue(page([jobRow(1)]))
  renderPage({ q: 'CAL' })
  const link = await screen.findByRole('link', { name: /CAL-2026-0201/ })
  expect(link.getAttribute('href')).toBe('/dashboard/jobs/job-1')
  fireEvent.click(
    screen.getByRole('button', { name: /Ações de CAL-2026-0201/ }),
  )
  expect(await screen.findByText('Abrir para revisão')).toBeTruthy()
  expect(screen.getByText('Copiar número')).toBeTruthy()
})
