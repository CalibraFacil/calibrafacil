// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ isLabManager: true }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))
vi.mock('@/hooks/use-current-role', () => ({
  useIsLabManager: () => state.isLabManager,
}))
vi.mock('./summaries', () => ({
  SETTINGS_SUMMARIES: {
    '/dashboard/settings/organization': () => 'Moeda: BRL · Selo: Cgcre',
    '/dashboard/settings/members': () => '3 membros',
  },
}))

import { SettingsLandingPage } from './landing-page'

afterEach(cleanup)

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SettingsLandingPage />
    </QueryClientProvider>,
  )
}

describe('SettingsLandingPage', () => {
  it('links every page with its live value, grouped by job, danger zone last', () => {
    state.isLabManager = true
    renderPage()
    const general = screen.getByRole('link', { name: /Geral/ })
    expect(general.getAttribute('href')).toBe(
      '/dashboard/settings/organization',
    )
    expect(general.textContent).toContain('Moeda: BRL · Selo: Cgcre')
    expect(
      screen.getByRole('link', { name: /Membros e convites/ }).textContent,
    ).toContain('3 membros')
    const links = screen.getAllByRole('link')
    expect(links.at(-1)?.getAttribute('href')).toBe(
      '/dashboard/settings/danger',
    )
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
    ).toEqual(['Conta', 'Laboratório', 'Certificados', 'Portal e integrações'])
  })

  it('shows a non-manager the laboratory pages in place, without links', () => {
    state.isLabManager = false
    renderPage()
    expect(screen.getByRole('link', { name: /Perfil/ })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Geral/ })).toBeNull()
    expect(
      screen.getByText('Identidade, acreditação, endereço e moeda'),
    ).toBeTruthy()
    expect(screen.getAllByText('Administradores').length).toBeGreaterThan(0)
  })
})
