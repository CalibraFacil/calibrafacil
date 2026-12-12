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

import { SettingsNav } from './settings-nav'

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

describe('SettingsNav groups (spec §2.5, §2.6)', () => {
  it('shows only the personal group to whoever does not manage the laboratory', () => {
    state.isLabManager = false
    render(<SettingsNav />)
    expect(screen.getByRole('link', { name: 'Perfil' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Laboratório' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Membros/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Zona de perigo/ })).toBeNull()
  })

  it('opens only the group of the page on screen and folds the others', () => {
    state.isLabManager = true
    render(<SettingsNav />)
    expect(
      screen
        .getByRole('button', { name: 'Conta' })
        .getAttribute('aria-expanded'),
    ).toBe('true')
    expect(
      screen
        .getByRole('button', { name: 'Laboratório' })
        .getAttribute('aria-expanded'),
    ).toBe('false')
    expect(screen.getByRole('link', { name: 'Perfil' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Membros/ })).toBeNull()
    expect(screen.getByRole('link', { name: /Zona de perigo/ })).toBeTruthy()
  })

  it('opens a folded group on click and marks the current page', () => {
    state.isLabManager = true
    render(<SettingsNav />)
    fireEvent.click(screen.getByRole('button', { name: 'Laboratório' }))
    expect(screen.getByRole('link', { name: /Membros/ })).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Perfil' }).getAttribute('aria-current'),
    ).toBe('page')
  })

  it('opens the group of a page deep in the organization settings', () => {
    state.isLabManager = true
    state.pathname = '/dashboard/settings/certificate-release'
    render(<SettingsNav />)
    expect(
      screen
        .getByRole('link', { name: /Liberação ao cliente/ })
        .getAttribute('aria-current'),
    ).toBe('page')
    expect(screen.queryByRole('link', { name: 'Perfil' })).toBeNull()
  })
})

describe('SettingsNav search', () => {
  it('finds a setting by a keyword and links to its page and section', () => {
    state.isLabManager = true
    render(<SettingsNav />)
    search('cnpj')
    const link = screen.getByRole('link', { name: /Dados fiscais/ })
    expect(link.getAttribute('href')).toBe(
      '/dashboard/settings/organization#dados-fiscais',
    )
    expect(link.textContent).toContain('Laboratório › Geral')
    // Results replace the group list.
    expect(screen.queryByRole('button', { name: 'Conta' })).toBeNull()
  })

  it('ignores case and accents', () => {
    state.isLabManager = true
    render(<SettingsNav />)
    search('NUMERACAO')
    expect(
      screen.getByRole('link', { name: /Numeração/ }).getAttribute('href'),
    ).toBe('/dashboard/settings/certificate-numbering')
  })

  it('does not offer the organization settings to a non-manager', () => {
    state.isLabManager = false
    render(<SettingsNav />)
    search('cnpj')
    expect(screen.queryByRole('link', { name: /Dados fiscais/ })).toBeNull()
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
    expect(screen.getByRole('button', { name: 'Conta' })).toBeTruthy()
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
