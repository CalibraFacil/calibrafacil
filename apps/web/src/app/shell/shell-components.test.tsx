// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const navigate = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({
    history: { createHref: (href: string) => `#${href}` },
    navigate,
  }),
}))

import { listNavModules } from '@/app/router/route-meta'

import { navIcons } from './icons'
import { ModuleRail, type RailModule } from './module-rail'
import { ViewsPanel } from './views-panel'

const rail: RailModule[] = listNavModules()
  .filter((module) =>
    ['work', 'operation', 'quality', 'settings'].includes(module.id),
  )
  .map((module) => ({
    ...module,
    href: module.home,
    attention: module.id === 'quality',
    unavailable: module.id === 'settings',
  }))

afterEach(() => {
  cleanup()
  navigate.mockReset()
})

describe('ModuleRail', () => {
  it('labels every module under its icon and marks the active one', () => {
    render(
      <ModuleRail
        modules={rail}
        activeModule="operation"
        onSelect={() => {}}
      />,
    )

    const nav = screen.getByRole('navigation', { name: 'Módulos' })
    expect(nav.textContent).toContain('Meu trabalho')
    expect(nav.textContent).toContain('Operação')
    const active = screen.getByRole('link', { name: 'Operação' })
    expect(active.getAttribute('aria-current')).toBe('page')
    expect(active.getAttribute('href')).toBe('#/dashboard/jobs')
  })

  it('says where something waits, without a number', () => {
    render(
      <ModuleRail modules={rail} activeModule="work" onSelect={() => {}} />,
    )
    const quality = screen.getByRole('link', {
      name: 'Qualidade, há pendências',
    })
    expect(quality.textContent).not.toMatch(/\d/)
  })

  it('starts every accessible name with the visible words (WCAG 2.5.3)', () => {
    render(
      <ModuleRail modules={rail} activeModule="work" onSelect={() => {}} />,
    )
    for (const link of screen.getAllByRole('link')) {
      const visible = (link.textContent ?? '').trim()
      expect(link.getAttribute('aria-label')?.startsWith(visible)).toBe(true)
    }
    expect(
      screen.getByRole('link', { name: 'Config. (Configurações)' }),
    ).toBeTruthy()
  })

  it('puts search and create on the rail when given them', () => {
    render(
      <ModuleRail
        modules={rail}
        activeModule="work"
        onSelect={() => {}}
        tools={<button type="button">Buscar</button>}
      />,
    )
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeTruthy()
  })

  it('navigates in place and reports the module', () => {
    const onSelect = vi.fn()
    render(
      <ModuleRail modules={rail} activeModule="work" onSelect={onSelect} />,
    )
    fireEvent.click(screen.getByRole('link', { name: 'Operação' }))
    expect(navigate).toHaveBeenCalledWith({ href: '/dashboard/jobs' })
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'operation' }),
    )
  })

  it('does not navigate to a module that needs the cloud while offline', () => {
    render(
      <ModuleRail modules={rail} activeModule="work" onSelect={() => {}} />,
    )
    const settings = screen.getByRole('link', {
      name: 'Config. (Configurações)',
    })
    expect(settings.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(settings)
    expect(navigate).not.toHaveBeenCalled()
  })
})

function renderPanel(onSearch = vi.fn(), onTogglePin = vi.fn()) {
  return render(
    <ViewsPanel
      title="Operação"
      groups={[
        {
          label: 'Filas',
          items: [
            {
              id: 'op-review',
              label: 'Em revisão',
              href: '/dashboard/jobs?status=REVIEW',
              icon: navIcons.eye,
              active: true,
              count: { value: 4, tone: 'neutral' },
            },
            {
              id: 'op-overdue',
              label: 'Atrasadas',
              href: '/dashboard/jobs?due=overdue',
              icon: navIcons.alert,
              active: false,
              count: { value: 3, tone: 'critical' },
            },
          ],
        },
        { label: 'Registros', items: [] },
      ]}
      pinned={[
        {
          key: 'job:42',
          label: 'CAL-2026-0042',
          href: '/dashboard/jobs/42',
          active: false,
          pinned: true,
        },
      ]}
      recent={[]}
      searchShortcut="Ctrl K"
      onSearch={onSearch}
      onNavigate={() => {}}
      onTogglePin={onTogglePin}
    />,
  )
}

describe('ViewsPanel', () => {
  it('lists queues with their counts and the current one', () => {
    renderPanel()
    const review = screen.getByRole('link', { name: /Em revisão/ })
    expect(review.textContent).toContain('4')
    expect(review.getAttribute('aria-current')).toBe('page')
    expect(review.getAttribute('href')).toBe('#/dashboard/jobs?status=REVIEW')
    // An empty group renders no label.
    expect(screen.queryByText('Registros')).toBeNull()
    expect(screen.getByText('Fixados')).toBeTruthy()
    expect(screen.queryByText('Recentes')).toBeNull()
  })

  it('names its lists by their labels, with no headings before the page h1', () => {
    renderPanel()
    expect(screen.queryAllByRole('heading')).toEqual([])
    expect(screen.getByRole('list', { name: 'Filas' })).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Fixados' })).toBeTruthy()
  })

  it('reads counts as part of the row name and keeps them unclipped', () => {
    renderPanel()
    const overdue = screen.getByRole('link', { name: /Atrasadas/ })
    expect(overdue.textContent).toContain('3')
    // Neutral counts are plain muted text (4.5:1), never a faded alpha.
    const review = screen.getByRole('link', { name: /Em revisão/ })
    expect(review.innerHTML).not.toContain('text-muted-foreground/')
  })

  it('opens search and unpins', () => {
    const onSearch = vi.fn()
    const onTogglePin = vi.fn()
    renderPanel(onSearch, onTogglePin)
    const search = screen.getByRole('button', { name: /^Buscar/ })
    expect(search.getAttribute('aria-keyshortcuts')).toBe('Control+K')
    expect(search.textContent).toContain('Ctrl K')
    fireEvent.click(search)
    expect(onSearch).toHaveBeenCalled()
    fireEvent.click(
      screen.getByRole('button', { name: 'Desafixar CAL-2026-0042' }),
    )
    expect(onTogglePin).toHaveBeenCalledWith('job:42')
  })
})
