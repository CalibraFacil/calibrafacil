// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'

import { revealAnchor } from './reveal-anchor'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('revealAnchor', () => {
  it('scrolls to the section and moves focus to its heading', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    document.body.innerHTML =
      '<section id="dados-fiscais"><h2>Dados fiscais</h2><input /></section>'
    const section = document.getElementById('dados-fiscais')
    if (!section) throw new Error('no section')
    const scroll = vi.fn()
    section.scrollIntoView = scroll

    expect(revealAnchor('dados-fiscais')).toBe(true)
    expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' })
    const heading = section.querySelector('h2')
    expect(document.activeElement).toBe(heading)
    expect(heading?.getAttribute('tabindex')).toBe('-1')
    expect(heading?.classList.contains('outline-none')).toBe(true)
    vi.unstubAllGlobals()
  })

  it('lands on a settings section legend (the FormSection markup), not the fieldset', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    document.body.innerHTML =
      '<fieldset id="dados-fiscais"><div data-slot="fieldset-legend">Dados fiscais</div><input /></fieldset>'
    const section = document.getElementById('dados-fiscais')
    if (!section) throw new Error('no section')
    section.scrollIntoView = vi.fn()
    revealAnchor('dados-fiscais')
    expect(document.activeElement?.getAttribute('data-slot')).toBe(
      'fieldset-legend',
    )
    vi.unstubAllGlobals()
  })

  it('reports a section that is not on the page yet', () => {
    expect(revealAnchor('nada')).toBe(false)
  })
})
