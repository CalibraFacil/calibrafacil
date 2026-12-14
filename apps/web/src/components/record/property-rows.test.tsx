// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { UserIcon } from 'lucide-react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PickerPropertyRow, PropertyRow, PropertyRows } from './property-rows'

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
Element.prototype.getAnimations ??= () => []

afterEach(cleanup)

const OPTIONS = [
  { value: 't1', label: 'Tina Técnica', detail: 'tina@lab.test' },
  { value: 't2', label: 'Rui Revisor', detail: 'rui@lab.test' },
]

function renderPicker(onSelect = vi.fn()) {
  render(
    <PropertyRows>
      <PickerPropertyRow
        icon={<UserIcon />}
        label="Técnico"
        value="t1"
        unsetLabel="Atribuir técnico"
        options={OPTIONS}
        shortcut={{ id: 'test.technician', key: 'a', label: 'Trocar técnico' }}
        onSelect={onSelect}
      >
        Tina Técnica
      </PickerPropertyRow>
      <PropertyRow icon={<UserIcon />} label="Aprovação" />
    </PropertyRows>,
  )
  return onSelect
}

describe('label-less property rows', () => {
  it('reads a value, and leaves out a row with nothing to say', () => {
    renderPicker()
    expect(
      screen.getByRole('button', { name: 'Técnico' }).textContent,
    ).toContain('Tina Técnica')
    expect(screen.queryByText('Aprovação')).toBeNull()
  })

  it('opens its picker with its key and picks with a digit while the search is empty', () => {
    const onSelect = renderPicker()
    act(() => {
      fireEvent.keyDown(document.body, { key: 'a' })
    })
    const list = screen.getByRole('listbox', { name: 'Técnico' })
    expect(list).toBeTruthy()
    fireEvent.keyDown(list, { key: '2' })
    expect(onSelect).toHaveBeenCalledWith('t2')
  })

  it('does not open while the person is typing', () => {
    renderPicker()
    render(<input aria-label="Leitura" />)
    const input = screen.getByRole('textbox', { name: 'Leitura' })
    input.focus()
    fireEvent.keyDown(input, { key: 'a' })
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
