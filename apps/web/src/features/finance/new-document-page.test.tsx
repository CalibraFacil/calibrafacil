// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import type { FinanceEligibleJob } from '@calibra-facil/contracts'

const mocks = vi.hoisted(() => ({ listEligibleJobs: vi.fn() }))

vi.mock('@/utils/api', () => ({
  calibraApi: { finance: { listEligibleJobs: mocks.listEligibleJobs } },
}))

vi.mock('@/hooks/use-lab-currency', () => ({ useLabCurrency: () => 'BRL' }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
}))

import { NewFinanceDocumentPage } from './new-document-page'

function job(overrides: Partial<FinanceEligibleJob>): FinanceEligibleJob {
  return {
    id: 43,
    publicId: 'job-43',
    jobId: 'CAL-2026-0043',
    customerId: 1,
    customerName: 'Farmacêutica Ipê Roxo Ltda',
    unitId: 1,
    unitName: 'Matriz',
    serviceId: 1,
    serviceName: 'Calibração de balança',
    servicePrice: 250,
    currency: 'BRL',
    approvedAt: '2026-12-16T10:00:00.000Z',
    amendedBy: null,
    priceCents: 25_000,
    paymentTermDays: 30,
    snapshotId: 43,
    ...overrides,
  }
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <NewFinanceDocumentPage />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  mocks.listEligibleJobs.mockReset()
})

describe('Nova cobrança', () => {
  it('names its rows calibrations, not service orders', async () => {
    mocks.listEligibleJobs.mockResolvedValue({ data: [job({})] })
    renderPage()

    const list = await screen.findByRole('list', {
      name: 'Calibrações a cobrar',
    })
    expect(within(list).getByText('CAL-2026-0043')).toBeTruthy()
    expect(
      screen.getByPlaceholderText('Buscar pelo código da calibração…'),
    ).toBeTruthy()
    expect(screen.queryByText('OS elegíveis')).toBeNull()
    expect(screen.queryByText(/número da OS/)).toBeNull()
    expect(
      screen.getByText(/As OS são cobradas em Pronto para faturar/),
    ).toBeTruthy()
  })

  it('says an amended calibration is billed as the original, naming its amendment', async () => {
    mocks.listEligibleJobs.mockResolvedValue({
      data: [job({ amendedBy: 'CAL-2026-0055' })],
    })
    renderPage()

    expect(
      await screen.findByText(
        'Retificada por CAL-2026-0055: a cobrança é desta calibração, a original.',
      ),
    ).toBeTruthy()
  })
})
