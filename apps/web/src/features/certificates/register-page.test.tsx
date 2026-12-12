// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const listMock = vi.hoisted(() => vi.fn())
const getMock = vi.hoisted(() => vi.fn())
const releaseMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search: _search,
    ...rest
  }: {
    children?: React.ReactNode
    to: string
    params?: { id?: string }
    search?: unknown
  }) => (
    <a href={params?.id ? to.replace('$id', params.id) : to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))

vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'org-1',
    isContextSwitching: false,
  }),
}))

vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => 'admin',
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: { list: listMock, get: getMock },
    finance: { getCertificateRelease: releaseMock },
  },
}))

import { buildJobDetail } from '@calibra-facil/contracts/fixtures'

import { jobPeekQueryOptions } from '@/features/jobs/components/job-peek'
import { CertificatesRegisterPage } from './register-page'

function row(id: number, certificateName: string | null) {
  return {
    id,
    jobId: `CAL-2026-00${id}`,
    certificateName,
    status: 'APPROVED',
    dueDate: null,
    performedAt: null,
    createdAt: '2026-05-01T10:00:00.000Z',
    updatedAt: '2026-05-01T10:00:00.000Z',
    approvedAt: '2026-05-20T10:00:00.000Z',
    customerId: 1,
    customerName: 'Farmacêutica Ipê Roxo',
    assetId: 2,
    assetName: 'Balança analítica',
    assetTag: 'BAL-0102',
    serviceId: 3,
    serviceName: 'Calibração de balança',
    technicianId: null,
    technicianName: null,
    methodName: 'MAS-001',
    methodVersion: 2,
    isOverdue: null,
    daysUntilDue: null,
  }
}

function renderPage(
  searchParams = '',
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter searchParams={searchParams} hasMemory>
        <CertificatesRegisterPage />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  )
}

describe('CertificatesRegisterPage', () => {
  beforeEach(() => {
    listMock.mockReset()
    listMock.mockImplementation(
      async ({ query }: { query: { status: string; limit: number } }) => {
        const rows =
          query.status === 'APPROVED'
            ? [row(116, 'Certificado CAL-2026-00116'), row(115, null)]
            : [row(98, 'Certificado CAL-2026-0098')]
        return {
          data: query.limit === 1 ? rows.slice(0, 1) : rows,
          pagination: {
            page: 1,
            limit: query.limit,
            total: rows.length,
            totalPages: 1,
          },
        }
      },
    )
  })

  afterEach(cleanup)

  it('lists the issued certificates from the approved calibrations, by number (the calibration code)', async () => {
    renderPage()

    expect(await screen.findAllByText('CAL-2026-00116')).not.toHaveLength(0)
    expect(screen.getAllByText('CAL-2026-00115').length).toBeGreaterThan(0)
    expect(listMock).toHaveBeenCalledWith({
      query: expect.objectContaining({ status: 'APPROVED', page: 1 }),
    })
    const link = screen
      .getAllByRole('link')
      .find((element) => element.textContent === 'CAL-2026-00116')
    expect(link?.getAttribute('href')).toBe(
      '/dashboard/certificates/CAL-2026-00116',
    )
  })

  it('counts both views and switches to the rectified certificates', async () => {
    renderPage()

    const views = await screen.findByRole('group', {
      name: 'Situação do certificado',
    })
    await waitFor(() =>
      expect(
        within(views).getByRole('button', { name: /Emitidos/ }).textContent,
      ).toContain('2'),
    )
    fireEvent.click(within(views).getByRole('button', { name: /Retificados/ }))

    expect(await screen.findAllByText('CAL-2026-0098')).not.toHaveLength(0)
    expect(listMock).toHaveBeenCalledWith({
      query: expect.objectContaining({ status: 'SUPERSEDED' }),
    })
  })

  it('searches by number through the list query', async () => {
    renderPage('?query=0116')

    await screen.findAllByText('CAL-2026-00116')
    expect(listMock).toHaveBeenCalledWith({
      query: expect.objectContaining({ status: 'APPROVED', query: '0116' }),
    })
  })

  it('says in the Emitidos view that withdrawn certificates are included, and what each term means', async () => {
    renderPage()

    // Retificado and retirado are two states: the note tells them apart.
    const note = await screen.findByText(
      /Retificado e retirado são situações diferentes/,
    )
    expect(note.textContent).toContain(
      'um retirado foi cancelado, sem substituto',
    )
    expect(note.textContent).toContain('Os retirados também aparecem aqui')
    await waitFor(() =>
      expect(screen.getByText('2 emitidos (inclui retirados)')).toBeTruthy(),
    )
  })

  it('marks a row withdrawn when its detail is already read, without fetching it', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    queryClient.setQueryData(
      jobPeekQueryOptions('CAL-2026-00115').queryKey,
      buildJobDetail({
        id: 115,
        jobId: 'CAL-2026-00115',
        status: 'APPROVED',
        certificateLifecycle: {
          status: 'WITHDRAWN',
          changedAt: '2026-06-01T12:00:00.000Z',
          reason: 'Padrão recolhido',
        },
      }),
    )
    renderPage('', queryClient)

    await screen.findAllByText('CAL-2026-00115')
    expect(screen.getAllByText('Retirado').length).toBeGreaterThan(0)
    // Only the row whose detail says so: nothing else is read for it.
    expect(getMock).not.toHaveBeenCalled()
  })

  it('orders the loaded page by approval date, newest first', async () => {
    listMock.mockImplementation(
      async ({ query }: { query: { limit: number } }) => {
        const older = {
          ...row(201, null),
          approvedAt: '2026-05-04T10:00:00.000Z',
        }
        const newer = {
          ...row(202, null),
          approvedAt: '2026-05-09T10:00:00.000Z',
        }
        const middle = {
          ...row(203, null),
          approvedAt: '2026-05-07T10:00:00.000Z',
        }
        const rows = [older, newer, middle]
        return {
          data: query.limit === 1 ? rows.slice(0, 1) : rows,
          pagination: { page: 1, limit: query.limit, total: 3, totalPages: 1 },
        }
      },
    )
    renderPage()

    await screen.findAllByText('CAL-2026-00202')
    const table = screen.getByRole('table')
    const order = within(table)
      .getAllByRole('link')
      .map((link) => link.textContent)
      .filter((text) => text?.startsWith('CAL-'))
    expect(order).toEqual([
      'CAL-2026-00202',
      'CAL-2026-00203',
      'CAL-2026-00201',
    ])
  })

  it('reads no certificate release until a peek is open', async () => {
    renderPage()

    await screen.findAllByText('CAL-2026-00116')
    expect(releaseMock).not.toHaveBeenCalled()
  })
})
