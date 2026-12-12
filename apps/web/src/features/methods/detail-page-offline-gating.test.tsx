// @vitest-environment jsdom

import React from 'react'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  forgetDesktopBridge,
  renderOnDesktop,
} from '@/runtime/desktop-connectivity-test-support'

// The method review workflow (technical review, quality approval, return to
// draft) is online-only, but the method detail page stays readable
// offline. On a disconnected desktop those buttons must be disabled instead of
// failing with a network error. Only availability is under test: who may press
// them stays with the role and the API, so each scenario signs in as the role
// that owns the step (the administrator reviews, the owner approves).

const methodMock = vi.hoisted((): { current: unknown } => ({ current: null }))
const roleMock = vi.hoisted((): { current: string } => ({ current: 'owner' }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    render,
  }: {
    children?: React.ReactNode
    to?: string
    render?: React.ReactNode
  }) => (render ? <>{render}</> : <a href={to}>{children}</a>),
  useNavigate: () => vi.fn(),
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

vi.mock('@/runtime/desktop', () => ({ isDesktopRuntime: () => true }))

vi.mock('@/utils/api', () => ({ calibraApi: { methods: {} } }))

vi.mock('@/hooks/use-current-role', () => ({
  useIsLabManager: () => true,
  useCurrentRole: () => roleMock.current,
}))

vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({ activeOrganizationId: null }),
}))

vi.mock('@/features/methods/components/method-spec-preview', () => ({
  MethodSpecPreview: () => null,
}))

vi.mock('@/features/methods/queries', () => ({
  methodsListQueryOptions: () => ({
    queryKey: ['methods', 'test'],
    queryFn: async () => ({ data: [] }),
  }),
  useMethodDetailData: () => ({
    data: methodMock.current,
    isLoading: false,
    error: null,
  }),
  useMethodAuditLogData: () => ({ data: { data: [] } }),
}))

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'
import { MethodDetailPage } from './detail-page'

// cmdk (the `⋯` panel's list) measures items with ResizeObserver and scrolls
// the active one into view.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}

function method(status: string, extra: Record<string, unknown> = {}) {
  return {
    id: 7,
    name: 'Erro de massa',
    version: 2,
    status,
    createdAt: '2026-01-15T10:00:00.000Z',
    createdByName: 'Ana',
    ...extra,
  }
}

const SCENARIOS = [
  {
    action: 'Revisar tecnicamente',
    status: 'PENDING_APPROVAL',
    role: 'admin',
  },
  {
    action: 'Aprovar qualidade',
    status: 'TECHNICAL_REVIEWED',
    role: 'owner',
  },
] as const

function renderPage(
  status: string,
  connectivity: 'online' | 'offline',
  role = 'owner',
  extra: Record<string, unknown> = {},
) {
  methodMock.current = method(status, extra)
  roleMock.current = role
  return renderOnDesktop(<MethodDetailPage id="7" />, connectivity)
}

/** The `⋯` panel keeps every secondary command; an unavailable one is dimmed. */
async function returnToDraftOption() {
  fireEvent.click(
    await screen.findByRole('button', { name: 'Ações do método' }),
  )
  return await screen.findByRole('option', { name: /Retornar para rascunho/ })
}

describe('method detail page on a disconnected desktop (Q13)', () => {
  beforeEach(forgetDesktopBridge)
  afterEach(() => {
    cleanup()
    forgetDesktopBridge()
  })

  it.each(SCENARIOS)(
    '"$action" is enabled while connected (control)',
    async ({ action, status, role }) => {
      renderPage(status, 'online', role)

      expect(
        isBlocked(await screen.findByRole('button', { name: action })),
      ).toBe(false)
    },
  )

  it.each(SCENARIOS)(
    '"$action" is disabled with no connection',
    async ({ action, status, role }) => {
      renderPage(status, 'offline', role)

      expect(
        isBlocked(await screen.findByRole('button', { name: action })),
      ).toBe(true)
    },
  )

  it('"Retornar para rascunho" is available while connected (control)', async () => {
    renderPage('PENDING_APPROVAL', 'online', 'admin')

    expect(
      (await returnToDraftOption()).getAttribute('data-unavailable'),
    ).toBeNull()
  })

  it('"Retornar para rascunho" is unavailable with no connection', async () => {
    renderPage('PENDING_APPROVAL', 'offline', 'admin')

    expect((await returnToDraftOption()).getAttribute('data-unavailable')).toBe(
      'true',
    )
  })

  it('keeps the review with the administrator: the owner sees why it is held back', async () => {
    renderPage('PENDING_APPROVAL', 'online', 'owner')

    expect(
      isBlocked(
        await screen.findByRole('button', { name: 'Revisar tecnicamente' }),
      ),
    ).toBe(true)
  })

  it('keeps the page itself readable offline', async () => {
    renderPage('PENDING_APPROVAL', 'offline')

    expect(await screen.findByText('Erro de massa')).toBeTruthy()
  })

  it('summarises the publication evidence in one quiet line, fingerprints behind a disclosure', async () => {
    renderPage('PUBLISHED', 'online', 'admin', {
      methodCompiledAt: '2026-07-14T12:00:00.000Z',
      methodFingerprint: 'a'.repeat(64),
      publicationEvidence: {
        compiledAt: '2026-07-14T12:00:00.000Z',
        previewResults: [{}],
        diagnostics: [],
        publicationFingerprint: 'b'.repeat(64),
      },
    })
    const evidence = await screen.findByText(/^Publicação: Compilado em/)
    expect(evidence.textContent).toContain('1 prévia · 0 diagnósticos')
    // No heading of its own: it is a line, not a section.
    expect(
      screen.queryByRole('heading', { name: 'Evidência de publicação' }),
    ).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Ver impressões digitais' }),
    ).toBeTruthy()
  })

  it('keeps the record skeleton: one primary in the rail, Atividade last', async () => {
    renderPage('PENDING_APPROVAL', 'online', 'admin')
    await screen.findByRole('button', { name: 'Revisar tecnicamente' })
    expectRecordSkeleton({ primary: 'Revisar tecnicamente' })
  })
})

/**
 * A command held back with a reason stays focusable (`aria-disabled`, so its
 * reason is reachable by tap and keyboard); one merely unavailable may be
 * natively disabled.
 */
function isBlocked(button: HTMLElement): boolean {
  return (
    button.hasAttribute('disabled') ||
    button.getAttribute('aria-disabled') === 'true'
  )
}
