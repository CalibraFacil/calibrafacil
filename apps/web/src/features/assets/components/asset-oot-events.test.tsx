// @vitest-environment jsdom

import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CustomerOotEvent } from '@calibra-facil/contracts'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    children?: React.ReactNode
    to: string
    className?: string
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

import { AssetOotEvents, type OotEventsState } from './asset-oot-events'

afterEach(cleanup)

const EVENT: CustomerOotEvent = {
  id: 1,
  status: 'OPEN',
  detectedAt: '2026-11-02T10:00:00.000Z',
  assetId: 7,
  assetPublicId: 'asset-7',
  assetTag: 'MHA-BAL-001',
  assetName: 'Balança',
  jobId: 12,
  jobPublicId: 'job-12',
  jobIdentifier: 'CAL-2026-0012',
  assessmentDecision: null,
  assessmentCreatedAt: null,
}

function renderEvents(oot: OotEventsState) {
  render(<AssetOotEvents oot={oot} customerRouteId="metalurgica" />)
}

describe('AssetOotEvents: what the section may claim', () => {
  it('a failed read is an error with a retry, not "none"', () => {
    const retry = vi.fn()
    renderEvents({ state: 'error', retry })
    expect(screen.queryByText(/Nenhum evento/)).toBeNull()
    expect(
      screen.getByText('Não foi possível carregar os eventos'),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'tentar de novo' }))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('a loading read is a skeleton, not "none"', () => {
    renderEvents({ state: 'loading' })
    expect(screen.queryByText(/Nenhum evento/)).toBeNull()
  })

  it('an empty, loaded read draws no section (the page says it in one quiet line)', () => {
    renderEvents({ state: 'ready', events: [] })
    expect(document.body.textContent).toBe('')
    expect(
      screen.queryByRole('link', { name: 'Avaliação de impacto' }),
    ).toBeNull()
  })

  it('lists each event with its calibration and the way to the impact review', () => {
    renderEvents({ state: 'ready', events: [EVENT] })
    const list = screen.getByRole('list', {
      name: 'Eventos de fora de tolerância',
    })
    expect(list.textContent).toContain('CAL-2026-0012')
    expect(list.textContent).toContain('Detectado em 02/11/2026')
    expect(
      screen
        .getByRole('link', { name: 'Avaliação de impacto' })
        .getAttribute('href'),
    ).toBe('/dashboard/clients/$id/compliance')
  })
})
