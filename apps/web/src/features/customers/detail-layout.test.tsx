// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'

const routerLocation = vi.hoisted(() => ({
  pathname: '/dashboard/clients/coopersereno/overview',
}))
const outlet = vi.hoisted(() => ({
  render: (): React.ReactNode => null,
}))

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}

vi.mock('@tanstack/react-router', () => {
  return {
    Link: ({
      children,
      to,
      className,
      title,
    }: {
      children?: React.ReactNode
      to: string
      className?: string
      title?: string
    }) => (
      <a href={to} className={className} title={title}>
        {children}
      </a>
    ),
    Outlet: () => <>{outlet.render()}</>,
    useLocation: () => routerLocation,
    useNavigate: () => vi.fn(),
  }
})
vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock('@/hooks/use-current-role', () => ({ useCurrentRole: () => 'admin' }))

const page = (data: unknown[]) => ({
  data: {
    data,
    pagination: { page: 1, limit: 10, total: data.length, totalPages: 1 },
  },
  isLoading: false,
})

vi.mock('@/features/customers/queries', () => ({
  customerAuditLogQueryOptions: () => ({
    queryKey: ['audit'],
    queryFn: async () => ({
      data: [],
      pagination: { page: 1, limit: 50, total: 0 },
    }),
  }),
  useCustomerDetailData: () => ({
    data: {
      id: 2,
      name: 'Cooperativa Agroindustrial Planalto Sereno',
      identifiers: [
        {
          id: 1,
          scheme: 'BR_CNPJ',
          value: '08573926000188',
          display: '08.573.926/0001-88',
          issuingCountry: 'BR',
          isPrimary: true,
          validationState: 'valid',
          verification: null,
        },
      ],
      email: 'laboratorio@coopersereno.example',
      compliance: { qualificationStatus: 'qualified' },
      financialSummary: null,
    },
    isLoading: false,
  }),
  useCustomerAssetsData: () => ({ data: page([]).data }),
  useCustomerJobsData: () => page([]),
  useCustomerServiceOrdersData: () => page([]),
  useCustomerRequestsData: () => page([]),
  useCustomerMembersData: () => ({ data: [] }),
  useCustomerInvitationsData: () => ({ data: [] }),
}))
vi.mock('@/features/assets/queries', () => ({
  useOpenJobsTotal: () => ({ total: 0, isError: false }),
}))

import { ClientDetailLayout } from './detail-layout'
import { ClientOverviewTab } from './overview-page'

outlet.render = () => <ClientOverviewTab id="coopersereno" />

function renderRecord() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ClientDetailLayout id="coopersereno" />
    </QueryClientProvider>,
  )
}

describe('customer record page', () => {
  afterEach(cleanup)

  it('keeps the record skeleton on the overview: one primary in the rail, Atividade last', async () => {
    renderRecord()
    await screen.findByText('Atividade')
    expectRecordSkeleton({ primary: 'Nova OS', activity: false })
    const sections = document.querySelectorAll(
      '[data-slot="record-evidence"] section[data-slot="record-section"]',
    )
    expect(
      sections[sections.length - 1]?.querySelector('h2')?.textContent,
    ).toBe('Atividade')
  })

  it('keeps at most four tabs', () => {
    renderRecord()
    const tabs = screen.getByLabelText('Seções do cliente')
    expect(tabs.querySelectorAll('a').length).toBe(4)
  })

  it('keeps Certificados and Conformidade one visible link away from every tab', () => {
    renderRecord()
    const certificates = screen.getByRole('link', { name: 'Ver emitidos' })
    expect(certificates.getAttribute('href')).toBe(
      '/dashboard/clients/$id/certificates',
    )
    const compliance = document.querySelector(
      '[data-slot="record-rail"] a[href="/dashboard/clients/$id/compliance"]',
    )
    expect(compliance).not.toBeNull()
    expect(
      screen.getByLabelText('Seções do cliente').querySelectorAll('a').length,
    ).toBe(4)
  })

  it('wraps the e-mail only at "@" or a dot, never mid-word', () => {
    renderRecord()
    const email = screen.getByTitle('laboratorio@coopersereno.example')
    expect(email.textContent).toBe('laboratorio@coopersereno.example')
    expect(email.querySelectorAll('wbr').length).toBeGreaterThan(0)
    expect(email.className).toContain('[overflow-wrap:normal]')
  })
})
