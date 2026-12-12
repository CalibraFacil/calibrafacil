// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { NextActionCard } from './next-action-card'
import { PrimaryCommandButton } from './primary-command-button'
import { RecordLayout } from './record-layout'

afterEach(cleanup)

function note() {
  return document.querySelector('[data-slot="record-command-note"]')
}

function live() {
  return document.querySelector('[data-slot="record-command-live"]')
}

describe('NextActionCard and PrimaryCommandButton', () => {
  it('shows a blocked command’s reason as visible text from the start, and repeats it in the live line when tapped', () => {
    const run = vi.fn()
    render(
      <NextActionCard
        title="Sua decisão"
        primary={
          <PrimaryCommandButton
            onClick={run}
            disabledReason="Você executou esta calibração: outro aprovador deve liberar o certificado."
          >
            Aprovar e assinar
          </PrimaryCommandButton>
        }
      />,
    )
    const button = screen.getByRole('button', { name: 'Aprovar e assinar' })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    // No hover, no tap: the reason is on the page.
    expect(note()?.textContent).toBe(
      'Você executou esta calibração: outro aprovador deve liberar o certificado.',
    )
    // Not announced on load…
    expect(live()?.textContent).toBe('')
    fireEvent.click(button)
    // …but when asked; and nothing runs.
    expect(live()?.textContent).toContain('outro aprovador deve liberar')
    expect(run).not.toHaveBeenCalled()
  })

  it('a command waiting for an input stays enabled, says what is missing, and points at it instead of running', () => {
    const run = vi.fn()
    const point = vi.fn()
    render(
      <NextActionCard
        title="Próximo passo"
        primary={
          <PrimaryCommandButton
            onClick={run}
            missingInput={{
              reason: 'Preencha o diagnóstico da avaliação técnica.',
              onPoint: point,
            }}
          >
            Registrar avaliação
          </PrimaryCommandButton>
        }
      />,
    )
    const button = screen.getByRole('button', { name: 'Registrar avaliação' })
    expect(button.hasAttribute('disabled')).toBe(false)
    expect(button.getAttribute('aria-disabled')).toBeNull()
    expect(
      document.querySelector('[data-slot="missing-input-note"]')?.textContent,
    ).toBe('Preencha o diagnóstico da avaliação técnica.')
    fireEvent.click(button)
    expect(point).toHaveBeenCalledTimes(1)
    expect(run).not.toHaveBeenCalled()
  })

  it('a runnable command has no note', () => {
    render(
      <NextActionCard
        title="Próximo passo"
        primary={<PrimaryCommandButton>Iniciar execução</PrimaryCommandButton>}
      />,
    )
    expect(note()?.textContent).toBe('')
  })

  it('below xl the card comes first, right after the header, and the rest of the rail follows the evidence', () => {
    render(
      <RecordLayout
        header={<header data-slot="page-header">Cabeçalho</header>}
        rail={
          <>
            <NextActionCard title="Sua decisão" description="Uma frase." />
            <dl data-slot="properties">Propriedades</dl>
          </>
        }
        phoneBar
      >
        <section>Evidência</section>
      </RecordLayout>,
    )
    const rail = document.querySelector('[data-slot="record-rail"]')
    const card = document.querySelector('[data-slot="next-action-card"]')
    // The aside lends its children to the one-column grid below xl…
    expect(rail?.className).toContain('max-xl:contents')
    // …where the card takes the first row.
    expect(card?.className).toContain('max-xl:order-first')
    // The landmark stays (the card is still inside it, for a screen reader).
    expect(
      screen.getByRole('complementary', {
        name: 'Próximo passo e propriedades',
      }),
    ).toBeTruthy()
  })
  it('goes flat on a phone when it only has a sentence to say, and keeps its frame when it has checks', () => {
    const { unmount } = render(
      <NextActionCard
        title="Registro fechado"
        description="A NC não aceita alterações."
      />,
    )
    const flat = document.querySelector('[data-slot="next-action-card"]')
    expect(flat?.getAttribute('data-slim')).toBe('true')
    expect(flat?.className).toContain('max-md:border-0')
    // The sentence is still ONE paragraph in the page (no duplicate line).
    expect(screen.getAllByText('A NC não aceita alterações.')).toHaveLength(1)
    unmount()

    render(
      <NextActionCard
        title="Sua decisão"
        checks={[{ id: 'a', label: 'Padrão rastreável', tone: 'ok' }]}
        primary={<PrimaryCommandButton>Aprovar e assinar</PrimaryCommandButton>}
      />,
    )
    expect(
      document
        .querySelector('[data-slot="next-action-card"]')
        ?.hasAttribute('data-slim'),
    ).toBe(false)
  })

  it('keeps a card with commands and no phone bar framed (the commands stay in it)', () => {
    render(
      <NextActionCard
        title="Próximo passo"
        description="Registre a correção."
        phoneBar={false}
        primary={<PrimaryCommandButton>Resolver NC</PrimaryCommandButton>}
      />,
    )
    expect(
      document
        .querySelector('[data-slot="next-action-card"]')
        ?.hasAttribute('data-slim'),
    ).toBe(false)
  })

  it('never breaks a record code across lines', () => {
    render(
      <NextActionCard
        title="Próximo passo"
        description="A calibração CAL-2026-0124 já está aberta."
      />,
    )
    const code = screen.getByText('CAL-2026-0124')
    expect(code.className).toContain('whitespace-nowrap')
  })
})
