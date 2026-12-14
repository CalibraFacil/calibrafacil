// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const world = vi.hoisted(() => ({ isDesktop: false }))

vi.mock('@/runtime/sync-status', () => ({
  useSyncStatus: () => ({ isDesktop: world.isDesktop }),
}))

import { ConnectionStatus } from './connection-status'

function renderStatus(client = new QueryClient()) {
  render(
    <QueryClientProvider client={client}>
      <ConnectionStatus />
    </QueryClientProvider>,
  )
  return client
}

beforeEach(() => {
  world.isDesktop = false
  onlineManager.setOnline(true)
})

afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
})

describe('ConnectionStatus', () => {
  it('says nothing while the browser is online', () => {
    renderStatus()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('shows a quiet line and retries the queries on screen when offline', () => {
    const client = renderStatus()
    const refetch = vi.spyOn(client, 'refetchQueries')
    act(() => onlineManager.setOnline(false))
    expect(screen.getByRole('status').textContent).toContain('Sem conexão')
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(refetch).toHaveBeenCalledWith({ type: 'active' })
    act(() => onlineManager.setOnline(true))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('leaves the desktop to its own sync indicator', () => {
    world.isDesktop = true
    renderStatus()
    act(() => onlineManager.setOnline(false))
    expect(screen.queryByRole('status')).toBeNull()
  })
})
