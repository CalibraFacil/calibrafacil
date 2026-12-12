// @vitest-environment jsdom

import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ServiceOrderFinancialProperty,
  ServiceOrderFinancialStatusBlock,
} from './detail-page'
import type { ServiceOrderFinancialStatus } from '@calibra-facil/shared'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children?: React.ReactNode; to: string }) => (
    <a data-to={to} href={to}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))

function renderProperty(
  props: Partial<Parameters<typeof ServiceOrderFinancialProperty>[0]>,
) {
  return render(
    <dl>
      <ServiceOrderFinancialProperty
        status={null}
        loading={false}
        error={null}
        onRetry={vi.fn()}
        matters={false}
        {...props}
      />
    </dl>,
  )
}

describe('ServiceOrderFinancialProperty (the rail\'s "Faturamento")', () => {
  afterEach(() => {
    cleanup()
  })

  it('says it is loading in a scoped live region', () => {
    renderProperty({ loading: true })
    expect(
      screen.getByText('Carregando…').closest('[aria-live="polite"]'),
    ).toBeTruthy()
  })

  it('retries inline when the status could not be read', () => {
    const onRetry = vi.fn()
    renderProperty({ error: new Error('failed'), onRetry })
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('renders nothing for an empty status response', () => {
    const { container } = renderProperty({})
    expect(container.textContent).toBe('')
  })

  it('does not repeat the status label as its own detail', () => {
    renderProperty({
      status: financialStatus({
        status: 'READY_FOR_BILLING',
        label: 'Pronto para faturar',
        description: 'Pronto para faturar',
        billingDocument: null,
        blockers: [],
        providerEvidence: null,
      }),
    })
    expect(screen.getAllByText('Pronto para faturar')).toHaveLength(1)
  })

  it('stays neutral while billing is not what the order waits on (an order under evaluation has no price yet)', () => {
    const blocked = financialStatus({
      status: 'BLOCKED',
      label: 'Bloqueado para faturamento',
      description: 'Serviço sem preço ou mapeamento',
      billingDocument: null,
      providerEvidence: null,
    })
    renderProperty({ status: blocked, matters: false })
    const detail = screen.getByText('Serviço sem preço ou mapeamento')
    expect(detail.className).toContain('text-muted-foreground')
    // No provider freshness note ("Status local") in the rail.
    expect(screen.queryByText('Sincronizado')).toBeNull()
    cleanup()
    renderProperty({ status: blocked, matters: true })
    expect(
      screen.getByText('Serviço sem preço ou mapeamento').className,
    ).not.toContain('text-muted-foreground')
  })

  it('links a provider reconnect from the detail, provider-neutral', () => {
    renderProperty({ status: financialStatus() })
    expect(
      screen.getByRole('link', { name: 'Reconectar' }).getAttribute('data-to'),
    ).toBe('/dashboard/settings/integrations#financial-erp')
    expect(document.body.textContent).not.toContain('Conta Azul')
    expect(document.body.textContent).not.toContain('AWAITING_PAYMENT')
  })
})

describe('ServiceOrderFinancialStatusBlock (the billing figures)', () => {
  afterEach(() => {
    cleanup()
  })

  it('shows the figures once there is a billing document', () => {
    render(<ServiceOrderFinancialStatusBlock status={financialStatus()} />)
    expect(screen.getByText('Em aberto')).toBeTruthy()
    expect(screen.getByText('Vencido')).toBeTruthy()
    expect(screen.getByText('Recebido')).toBeTruthy()
    expect(screen.getByText(/R\$\s*500,00/)).toBeTruthy()
  })

  it('renders nothing without figures to count (only ready for billing, or unavailable)', () => {
    const { container, rerender } = render(
      <ServiceOrderFinancialStatusBlock
        status={financialStatus({
          status: 'READY_FOR_BILLING',
          label: 'Pronto para faturar',
          billingDocument: null,
        })}
      />,
    )
    expect(container.textContent).toBe('')
    rerender(
      <ServiceOrderFinancialStatusBlock
        status={financialStatus({
          status: 'STATUS_UNAVAILABLE',
          label: 'Status indisponível',
        })}
      />,
    )
    expect(container.textContent).toBe('')
  })

  it('only highlights the overdue figure when there is an overdue balance', () => {
    const { rerender } = render(
      <ServiceOrderFinancialStatusBlock status={financialStatus()} />,
    )
    const overdue = () =>
      screen.getByText('Vencido').parentElement?.querySelector('dd')
    expect(overdue()?.classList.contains('text-destructive-foreground')).toBe(
      false,
    )
    rerender(
      <ServiceOrderFinancialStatusBlock
        status={financialStatus({
          status: 'OVERDUE',
          label: 'Em atraso',
          installments: [
            {
              id: 71,
              installmentNumber: 1,
              status: 'OVERDUE',
              label: 'Em atraso',
              amountCents: 25000,
              currency: 'BRL',
              dueDate: '2026-05-20T00:00:00.000Z',
              paidAt: null,
              paymentMethod: null,
            },
          ],
        })}
      />,
    )
    expect(overdue()?.classList.contains('text-destructive-foreground')).toBe(
      true,
    )
  })
})

function financialStatus(
  overrides: Partial<ServiceOrderFinancialStatus> = {},
): ServiceOrderFinancialStatus {
  return {
    serviceOrderId: 1,
    serviceOrderNumber: 'OS-1',
    status: 'AWAITING_PAYMENT',
    label: 'Aguardando confirmação de pagamento',
    description: 'Sincronizado',
    readinessStatus: 'SENT',
    blockers: [],
    lines: [],
    warnings: [],
    amountCents: 50000,
    currency: 'BRL',
    billingDocument: {
      id: 10,
      documentNumber: 'FIN-10',
      status: 'ISSUED',
      exportStatus: 'EXPORTED',
      issuedAt: '2026-05-20T00:00:00.000Z',
      dueDate: '2026-06-20T00:00:00.000Z',
      totalCents: 50000,
      currency: 'BRL',
    },
    installments: [
      {
        id: 70,
        installmentNumber: 1,
        status: 'OPEN',
        label: 'Aguardando pagamento',
        amountCents: 50000,
        currency: 'BRL',
        dueDate: '2026-06-20T00:00:00.000Z',
        paidAt: null,
        paymentMethod: null,
      },
    ],
    installmentsSummary: {
      total: 1,
      totalCents: 50000,
      paidCents: 0,
      openCents: 50000,
      overdueCents: 0,
      paidCount: 0,
      openCount: 1,
      overdueCount: 0,
      voidCount: 0,
    },
    receipts: [],
    fiscalDocument: {
      availability: 'NONE',
      label: 'Sem documento fiscal vinculado',
      number: null,
      issuedAt: null,
      accessKey: null,
      xmlAvailable: false,
      consultationOnly: true,
      lastSyncedAt: null,
    },
    freshness: {
      status: 'fresh',
      lastSyncedAt: '2026-05-20T00:00:00.000Z',
      label: 'Sincronizado',
    },
    providerEvidence: {
      label: 'Reconecte Conta Azul para atualizar o status',
      integrationState: 'disconnected',
      reconnectPath: '/dashboard/settings/integrations#financial-erp',
    },
    ...overrides,
  }
}
