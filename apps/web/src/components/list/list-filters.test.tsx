// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  MenuGroup,
  MenuRadioGroup,
  MenuRadioItem,
} from '@calibra-facil/ui/menu'

import { FilterChips } from './list-filters'
import { peekIdFrom, validatePeekSearch } from './peek-search'

afterEach(cleanup)

describe('FilterChips', () => {
  it('renders nothing while no filter is applied', () => {
    const { container } = render(<FilterChips chips={[]} />)
    expect(container.innerHTML).toBe('')
  })

  it('removes one filter per chip, and offers "Limpar filtros" from two', () => {
    const removeTechnician = vi.fn()
    const removeDue = vi.fn()
    const clearAll = vi.fn()
    render(
      <FilterChips
        chips={[
          {
            id: 'technician',
            label: 'Atribuídas a mim',
            text: 'Atribuídas a mim',
            onRemove: removeTechnician,
          },
          {
            id: 'due',
            label: 'Atrasadas',
            text: 'Atrasadas',
            onRemove: removeDue,
          },
        ]}
        onClearAll={clearAll}
      />,
    )
    expect(
      screen.getByRole('group', { name: 'Filtros aplicados' }),
    ).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: 'Atribuídas a mim: remover filtro' }),
    )
    expect(removeTechnician).toHaveBeenCalledOnce()
    expect(removeDue).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(clearAll).toHaveBeenCalledOnce()
  })

  it('has no "Limpar filtros" for a single chip', () => {
    render(
      <FilterChips
        chips={[
          {
            id: 'due',
            label: 'Atrasadas',
            text: 'Atrasadas',
            onRemove: vi.fn(),
          },
        ]}
        onClearAll={vi.fn()}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).toBeNull()
  })
})

describe('FilterChips "+ Filtro" (L4)', () => {
  it('follows the chips with a "+ Filtro" chip that opens the filter menu', async () => {
    const onDue = vi.fn()
    render(
      <FilterChips
        chips={[
          {
            id: 'technician',
            label: 'Atribuídas a mim',
            text: 'Atribuídas a mim',
            onRemove: vi.fn(),
          },
        ]}
        filterMenu={
          <MenuGroup>
            <MenuRadioGroup value="" onValueChange={onDue}>
              <MenuRadioItem value="overdue">Atrasadas</MenuRadioItem>
            </MenuRadioGroup>
          </MenuGroup>
        }
      />,
    )
    const group = screen.getByRole('group', { name: 'Filtros aplicados' })
    const add = within(group).getByRole('button', { name: 'Filtro' })
    fireEvent.click(add)
    fireEvent.click(
      await screen.findByRole('menuitemradio', { name: 'Atrasadas' }),
    )
    expect(onDue).toHaveBeenCalled()
  })
})

describe('peek search', () => {
  it('keeps record ids and drops anything else', () => {
    expect(peekIdFrom('CAL-2026-0125')).toBe('CAL-2026-0125')
    expect(peekIdFrom('paq-0042')).toBe('paq-0042')
    expect(peekIdFrom(42)).toBe('42')
    expect(peekIdFrom('a b')).toBeUndefined()
    expect(peekIdFrom('<x>')).toBeUndefined()
    expect(peekIdFrom('')).toBeUndefined()
    expect(peekIdFrom(-1)).toBeUndefined()
  })

  it('validatePeekSearch keeps the other keys untouched', () => {
    expect(validatePeekSearch({ status: 'REVIEW', peek: 'CAL-1' })).toEqual({
      status: 'REVIEW',
      peek: 'CAL-1',
    })
    expect(validatePeekSearch({ status: 'REVIEW', peek: '<x>' })).toEqual({
      status: 'REVIEW',
    })
    const untouched = { page: 2 }
    expect(validatePeekSearch(untouched)).toBe(untouched)
  })
})
