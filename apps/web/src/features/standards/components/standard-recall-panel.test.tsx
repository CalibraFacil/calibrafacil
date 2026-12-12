// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
}))

vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => 'admin',
  useIsLabManager: () => true,
}))

vi.mock('@/runtime/use-operation-availability', () => ({
  useOperationAvailability: () => ({ status: 'available', available: true }),
}))

const impacted = {
  data: [
    {
      jobId: 41,
      certificateNumber: 'CAL-2026-0041',
      customer: { id: 1, name: 'Metalúrgica Horizonte' },
      asset: { id: 2, name: 'Balança', tag: 'BAL-1' },
      approvedAt: '2026-11-01T10:00:00.000Z',
      performedAt: '2026-10-30T10:00:00.000Z',
      alreadyNotified: false,
    },
  ],
  inFlight: [],
  window: {
    from: '2026-06-01T00:00:00.000Z',
    to: '2026-12-01T00:00:00.000Z',
  },
}

vi.mock('@/features/standards/queries', () => ({
  useStandardRecallData: () => ({
    data: { data: null },
    isLoading: false,
    error: null,
  }),
  useImpactedCertificatesData: () => ({
    data: impacted,
    isLoading: false,
    error: null,
  }),
  useSendStandardRecall: () => ({ mutate: vi.fn(), isPending: false }),
  useAddStandardRecallCertificates: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
}))

import { StandardRecallPanel } from './standard-recall-panel'

afterEach(cleanup)

function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <StandardRecallPanel
      id="1"
      standardStatus="OUT_OF_TOLERANCE"
      expanded={open}
      onExpandedChange={setOpen}
    />
  )
}

describe('StandardRecallPanel', () => {
  it('starts as a summary with the outline button of the recall step, no approval on the page', () => {
    render(<Harness />)

    expect(screen.getByText(/Avalie o impacto nos certificados/)).toBeTruthy()
    const open = screen.getByRole('button', {
      name: 'Avaliar impacto e recall',
    })
    expect(open.getAttribute('aria-expanded')).toBe('false')
    // Collapsed, the page's only ink command is the header's primary.
    expect(
      screen.queryByRole('button', { name: /Aprovar e enviar notificações/ }),
    ).toBeNull()
  })

  it('opens the wizard on the button of the recall step and collapses it again', () => {
    render(<Harness />)

    fireEvent.click(
      screen.getByRole('button', { name: 'Avaliar impacto e recall' }),
    )
    expect(
      screen.getByRole('button', {
        name: /Aprovar e enviar notificações \(1\)/,
      }),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Recolher recall' }))
    expect(
      screen.getByRole('button', { name: 'Avaliar impacto e recall' }),
    ).toBeTruthy()
  })
})
