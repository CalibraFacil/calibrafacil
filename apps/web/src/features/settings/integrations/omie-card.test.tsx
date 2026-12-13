// @vitest-environment jsdom

import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { buildIntegrationSummary } from '@calibra-facil/contracts/fixtures'
import { normalizeOmieConnectionConfig } from '@calibra-facil/shared'

const mocks = vi.hoisted(() => ({
  connectOmie: vi.fn(),
  updateOmieConfig: vi.fn(),
  listOmieCatalog: vi.fn(),
  pollOmie: vi.fn(),
  disconnectOmie: vi.fn(),
  validate: vi.fn(),
  toggle: vi.fn(),
  sync: vi.fn(),
  schedule: vi.fn(),
  retryRun: vi.fn(),
  listRunItems: vi.fn(),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: { integrations: mocks },
}))

import { OmieCard } from './omie-card'

function renderCard(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function omieIntegration(config: Record<string, unknown> = {}) {
  return buildIntegrationSummary({
    id: 'omie-1',
    provider: 'omie',
    name: 'Omie',
    connection: {
      id: 'conn-1',
      credentialType: 'bearer',
      config: normalizeOmieConnectionConfig({
        appKeyLast4: '8901',
        connectedCompanyName: 'Laboratório Alfa LTDA',
        ...config,
      }),
    },
  })
}

afterEach(() => {
  cleanup()
  for (const mock of Object.values(mocks)) mock.mockReset()
})

describe('OmieCard', () => {
  it('connects with the trimmed app key and secret', async () => {
    mocks.connectOmie.mockResolvedValue({
      integrationId: 'omie-1',
      companyName: 'Laboratório Alfa LTDA',
    })
    const onRefresh = vi.fn().mockResolvedValue(undefined)

    renderCard(<OmieCard integration={null} onRefresh={onRefresh} />)

    fill('App key', ' 3812345678901 ')
    fill('App secret', 'c0ffee5ecret9f3a')
    fireEvent.click(screen.getByRole('button', { name: 'Conectar Omie' }))

    await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1))
    expect(mocks.connectOmie).toHaveBeenCalledWith({
      body: { appKey: '3812345678901', appSecret: 'c0ffee5ecret9f3a' },
    })
  })

  it('says what is wrong before calling Omie', () => {
    renderCard(<OmieCard integration={null} onRefresh={vi.fn()} />)

    fill('App key', '3812345678901')
    fireEvent.click(screen.getByRole('button', { name: 'Conectar Omie' }))

    expect(
      screen.getByText('Informe a app key e o app secret do Omie.'),
    ).toBeTruthy()
    expect(mocks.connectOmie).not.toHaveBeenCalled()
  })

  it('names the other active ERP (Omie is never active next to one)', () => {
    renderCard(
      <OmieCard
        integration={null}
        onRefresh={vi.fn()}
        otherActiveErpName="Conta Azul"
      />,
    )
    expect(
      screen.getByText(
        'O Omie não fica ativo junto com outro ERP financeiro. Desative Conta Azul antes de conectar o Omie.',
      ),
    ).toBeTruthy()
  })

  it('shows the connected company, the key it holds and what is missing', () => {
    mocks.listOmieCatalog.mockResolvedValue({
      domain: 'categories',
      items: [],
      nextCursor: null,
    })

    renderCard(<OmieCard integration={omieIntegration()} onRefresh={vi.fn()} />)

    expect(screen.getByText('Laboratório Alfa LTDA')).toBeTruthy()
    expect(screen.getByText('8901')).toBeTruthy()
    expect(
      screen.getByText('Categoria de receita padrão escolhida'),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Consultar agora' })).toBeTruthy()
  })

  it('polls receivables on demand', async () => {
    mocks.listOmieCatalog.mockResolvedValue({
      domain: 'categories',
      items: [],
      nextCursor: null,
    })
    mocks.pollOmie.mockResolvedValue({
      processedCount: 3,
      updatedCount: 2,
      cursor: {
        cursorType: 'omie_receivables',
        lastRemoteUpdatedAt: null,
        lastSuccessfulPollAt: null,
        nextPage: null,
        state: null,
      },
      warnings: [],
    })
    const onRefresh = vi.fn().mockResolvedValue(undefined)

    renderCard(
      <OmieCard integration={omieIntegration()} onRefresh={onRefresh} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Consultar agora' }))

    await vi.waitFor(() => expect(onRefresh).toHaveBeenCalled())
    expect(mocks.pollOmie).toHaveBeenCalledWith({
      params: { id: 'omie-1' },
      body: { limit: 200 },
    })
  })
})
