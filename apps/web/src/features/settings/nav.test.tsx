// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Revealed = { anchor: string; panelOpen: boolean }

const state = vi.hoisted(() => ({
  isLabManager: false,
  pathname: '/dashboard/settings/profile',
  hash: '',
  navigate: vi.fn(),
  revealed: new Array<Revealed>(),
}))

vi.mock('@/lib/reveal-anchor', () => ({
  revealAnchor: (anchor: string) => {
    state.revealed.push({
      anchor,
      panelOpen: document.querySelector('[data-testid="panel"]') !== null,
    })
    return true
  },
}))

vi.mock('@tanstack/react-router', () => ({
  useLocation: ({
    select,
  }: {
    select?: (location: { pathname: string; hash: string }) => unknown
  } = {}) => {
    const location = { pathname: state.pathname, hash: state.hash }
    return select ? select(location) : location
  },
  useNavigate: () => state.navigate,
  Link: ({
    to,
    hash,
    children,
    ...props
  }: {
    to: string
    hash?: string
    children: ReactNode
  }) => (
    <a href={hash ? `${to}#${hash}` : to} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/hooks/use-current-role', () => ({
  useIsLabManager: () => state.isLabManager,
}))

import { SettingsNav } from './nav'

afterEach(() => {
  cleanup()
  state.pathname = '/dashboard/settings/profile'
  state.hash = ''
  state.revealed = []
  state.navigate.mockReset()
})

function search(value: string) {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value } })
}

describe('SettingsNav groups', () => {
  it('shows only the personal group to whoever does not manage the laboratory', () => {
    state.isLabManager = false
    render(<SettingsNav />)
    expect(screen.getByRole('link', { name: 'Perfil' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Laboratório' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Membros/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Zona de perigo/ })).toBeNull()
  })

  it('lists every group open, with the overview first and the danger zone last', () => {
    state.isLabManager = true
    render(<SettingsNav />)
    const links = screen.getAllByRole('link')
    expect(links[0]?.textContent).toBe('Visão geral')
    expect(links.at(-1)?.textContent).toContain('Zona de perigo')
    expect(screen.getByRole('heading', { name: 'Laboratório' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Membros/ })).toBeTruthy()
  })

  it('marks the current page, and the overview at the settings root', () => {
    state.isLabManager = true
    state.pathname = '/dashboard/settings/certificate-release'
    const { unmount } = render(<SettingsNav />)
    expect(
      screen
        .getByRole('link', { name: /Liberação ao cliente/ })
        .getAttribute('aria-current'),
    ).toBe('page')
    unmount()
    state.pathname = '/dashboard/settings'
    render(<SettingsNav />)
    expect(
      screen
        .getByRole('link', { name: 'Visão geral' })
        .getAttribute('aria-current'),
    ).toBe('page')
  })
})

describe('SettingsNav search', () => {
  it('finds a setting by a keyword and links to its page and section', () => {
    state.isLabManager = true
    render(<SettingsNav />)
    search('cnpj')
    const link = screen.getByRole('link', { name: /Identidade legal/ })
    expect(link.getAttribute('href')).toBe(
      '/dashboard/settings/organization#dados-fiscais',
    )
    const page = screen.getByRole('link', { name: /Geral/ })
    expect(page.getAttribute('href')).toBe('/dashboard/settings/organization')
    expect(page.textContent).toContain('Laboratório')
    expect(screen.queryByRole('heading', { name: 'Conta' })).toBeNull()
  })

  it('ignores case and accents', () => {
    state.isLabManager = true
    render(<SettingsNav />)
    search('NUMERACAO')
    expect(
      screen
        .getAllByRole('link', { name: /Numeração/ })[0]
        ?.getAttribute('href'),
    ).toBe('/dashboard/settings/certificate-numbering')
  })

  it('does not offer the organization settings to a non-manager', () => {
    state.isLabManager = false
    render(<SettingsNav />)
    search('cnpj')
    expect(screen.queryByRole('link', { name: /Identidade legal/ })).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('Nada encontrado')
  })

  it('opens the best match on Enter and clears the search on Escape', () => {
    state.isLabManager = true
    render(<SettingsNav />)
    search('logotipo')
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' })
    expect(state.navigate).toHaveBeenCalledWith({
      to: '/dashboard/settings/organization',
      hash: 'logotipo',
    })

    search('perfil')
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' })
    expect(screen.getByRole('heading', { name: 'Conta' })).toBeTruthy()
  })

  it('picked again at the same address, reveals the section after the disclosure has closed', () => {
    state.isLabManager = true
    state.pathname = '/dashboard/settings/organization'
    state.hash = 'logotipo'
    function Host() {
      const [open, setOpen] = useState(true)
      return open ? (
        <div data-testid="panel">
          <SettingsNav onNavigate={() => setOpen(false)} />
        </div>
      ) : null
    }
    render(<Host />)
    search('logotipo')
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' })
    expect(state.navigate).not.toHaveBeenCalled()
    expect(state.revealed).toEqual([{ anchor: 'logotipo', panelOpen: false }])
  })

  it('a mouse click on the same result again reveals it too', () => {
    state.isLabManager = true
    state.pathname = '/dashboard/settings/organization'
    state.hash = 'logotipo'
    render(<SettingsNav />)
    search('logotipo')
    const link = screen
      .getAllByRole('link')
      .find((element) => element.getAttribute('href')?.endsWith('#logotipo'))
    if (!link) throw new Error('no result link')
    fireEvent.click(link)
    expect(state.revealed).toEqual([{ anchor: 'logotipo', panelOpen: false }])
  })
})
