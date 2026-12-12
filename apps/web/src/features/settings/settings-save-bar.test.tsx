// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { SettingsFormActions } from './settings-page'

afterEach(() => cleanup())

// 20:18 UTC is 17:18 in the laboratory's zone (America/Sao_Paulo, UTC-3).
const SAVED_AT = new Date('2026-12-11T20:18:00Z')

function bar(props: { dirty: boolean; savedAt?: Date | null }) {
  return (
    <SettingsFormActions
      dirty={props.dirty}
      savedAt={props.savedAt}
      pending={false}
      onDiscard={() => undefined}
      submitLabel="Salvar alterações"
    />
  )
}

describe('SettingsFormActions status line (G1)', () => {
  it('says nothing while the form is clean and nothing was saved', () => {
    render(bar({ dirty: false }))
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('shows "Alterações não salvas" while the form differs from what is saved', () => {
    render(bar({ dirty: true }))
    expect(screen.getByRole('status').textContent).toContain(
      'Alterações não salvas',
    )
    expect(
      screen
        .getByRole('button', { name: 'Salvar alterações' })
        .getAttribute('aria-disabled'),
    ).toBeNull()
  })

  it('keeps Salvar disabled until something changes', () => {
    render(bar({ dirty: false }))
    expect(
      screen
        .getByRole('button', { name: 'Salvar alterações' })
        .getAttribute('aria-disabled'),
    ).toBe('true')
  })

  it('shows the save time, in the laboratory zone, once the form is clean again', () => {
    const { rerender } = render(bar({ dirty: true }))
    rerender(bar({ dirty: false, savedAt: SAVED_AT }))
    expect(screen.getByRole('status').textContent).toContain('Salvo às 17:18')
  })

  it('drops the save time on the next edit and does not bring it back on discard', () => {
    const { rerender } = render(bar({ dirty: false, savedAt: SAVED_AT }))
    expect(screen.getByRole('status').textContent).toContain('Salvo às 17:18')
    rerender(bar({ dirty: true, savedAt: SAVED_AT }))
    expect(screen.getByRole('status').textContent).toContain(
      'Alterações não salvas',
    )
    rerender(bar({ dirty: false, savedAt: SAVED_AT }))
    expect(screen.getByRole('status').textContent).toBe('')
  })
})
