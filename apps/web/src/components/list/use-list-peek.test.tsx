// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { NuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ColumnDef } from '@tanstack/react-table'

import { DataTable } from '@calibra-facil/ui/data-table'
import { Peek } from '@calibra-facil/ui/peek'
import { setSingleKeyShortcuts } from '@/app/shell/shell-preferences'

import { useListPeek } from './use-list-peek'

type Row = { id: string; name: string }

const ROWS: Row[] = [
  { id: 'CAL-1', name: 'Balança 1' },
  { id: 'CAL-2', name: 'Balança 2' },
  { id: 'CAL-3', name: 'Balança 3' },
]

const columns: ColumnDef<Row>[] = [{ accessorKey: 'name', header: 'Nome' }]

function Harness({ onOpenRecord }: { onOpenRecord: (id: string) => void }) {
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows: ROWS,
    getId: (row) => row.id,
    label: 'Calibrações',
    onOpenRecord,
  })
  return (
    <>
      <div ref={bindList}>
        <DataTable columns={columns} data={ROWS} getRowProps={getRowProps} />
      </div>
      <button type="button">Fora da lista</button>
      <Peek {...peekProps} title={shownId ?? ''}>
        Prévia de {shownId}
      </Peek>
    </>
  )
}

function renderList(searchParams = '') {
  const updates: UrlUpdateEvent[] = []
  const onOpenRecord = vi.fn()
  render(
    <NuqsTestingAdapter
      searchParams={searchParams}
      onUrlUpdate={(event) => {
        updates.push(event)
        // Mirror each write into the real address bar, as the browser adapter
        // does: the hook compares window.location when it closes.
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${event.queryString}`,
        )
      }}
      hasMemory
    >
      <Harness onOpenRecord={onOpenRecord} />
    </NuqsTestingAdapter>,
  )
  return { updates, onOpenRecord }
}

function row(name: string): HTMLElement {
  const element = screen.getByText(name).closest('tr')
  if (!element) throw new Error(`row ${name} not found`)
  return element
}

const lastPeek = (updates: UrlUpdateEvent[]) =>
  updates.at(-1)?.searchParams.get('peek') ?? null

afterEach(() => {
  cleanup()
  setSingleKeyShortcuts(true)
  window.history.replaceState(null, '', window.location.pathname)
})

describe('useListPeek', () => {
  it('opens the peek from ?peek= (a shared link) and ignores an id that is not one', async () => {
    renderList('?peek=CAL-2')
    expect(await screen.findByText('Prévia de CAL-2')).toBeTruthy()
    expect(row('Balança 2').getAttribute('aria-current')).toBe('true')
    cleanup()

    renderList('?peek=%3Cscript%3E')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a row click pushes ?peek=<id> (Back closes it); closing pops that entry', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const { updates } = renderList()
    fireEvent.click(row('Balança 1'))
    await waitFor(() => expect(lastPeek(updates)).toBe('CAL-1'))
    expect(updates.at(-1)?.options.history).toBe('push')
    expect(await screen.findByText('Prévia de CAL-1')).toBeTruthy()

    // Another row while open: the same entry, not a second one.
    fireEvent.click(row('Balança 2'))
    await waitFor(() => expect(lastPeek(updates)).toBe('CAL-2'))
    expect(updates.at(-1)?.options.history).toBe('replace')
    const pushes = updates.filter((u) => u.options.history === 'push')
    expect(pushes).toHaveLength(1)

    // Esc pops the entry the list pushed: no dead Back step is left.
    const count = updates.length
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1))
    expect(updates).toHaveLength(count)
    back.mockRestore()
  })

  it('closing after the list changed its URL (tab, search, page) drops ?peek= without going Back', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const before = window.location.href
    const { updates } = renderList()
    fireEvent.click(row('Balança 1'))
    await waitFor(() => expect(lastPeek(updates)).toBe('CAL-1'))

    // A status tab clicked while the peek is open replaces the URL in place
    // (no history entry): popping now would silently undo the filter.
    window.history.replaceState(null, '', '?peek=CAL-1&status=REVIEW')
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' })
    await waitFor(() =>
      expect(updates.at(-1)?.searchParams.has('peek')).toBe(false),
    )
    expect(updates.at(-1)?.options.history).toBe('replace')
    expect(back).not.toHaveBeenCalled()

    window.history.replaceState(null, '', before)
    back.mockRestore()
  })

  it('closing a peek that came with the URL (a shared link) replaces the entry', async () => {
    const back = vi.spyOn(window.history, 'back')
    const { updates } = renderList('?peek=CAL-2')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Fechar prévia' }),
    )
    await waitFor(() =>
      expect(updates.at(-1)?.searchParams.has('peek')).toBe(false),
    )
    expect(updates.at(-1)?.options.history).toBe('replace')
    expect(back).not.toHaveBeenCalled()
    back.mockRestore()
  })

  it('Space on a focused row toggles the peek, Enter opens the record', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const { updates, onOpenRecord } = renderList()
    const second = row('Balança 2')
    act(() => second.focus())
    fireEvent.keyDown(second, { key: ' ' })
    await waitFor(() => expect(lastPeek(updates)).toBe('CAL-2'))

    // Space again closes it by popping the entry it pushed.
    fireEvent.keyDown(second, { key: ' ' })
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1))
    back.mockRestore()

    fireEvent.keyDown(second, { key: 'Enter' })
    expect(onOpenRecord).toHaveBeenCalledWith('CAL-2')
  })

  it('J/K on a focused row move the selection and the focus', async () => {
    renderList()
    const first = row('Balança 1')
    expect(first.tabIndex).toBe(0)
    expect(row('Balança 2').tabIndex).toBe(-1)
    act(() => first.focus())
    fireEvent.keyDown(first, { key: 'j' })
    await act(async () => {})
    expect(document.activeElement).toBe(row('Balança 2'))
    expect(row('Balança 2').getAttribute('aria-current')).toBe('true')
    fireEvent.keyDown(row('Balança 2'), { key: 'k' })
    await act(async () => {})
    expect(document.activeElement).toBe(first)
  })

  it('J moves an open peek to the next row, replacing the history entry', async () => {
    const { updates } = renderList('?peek=CAL-1')
    const drawer = await screen.findByRole('dialog')
    fireEvent.keyDown(drawer, { key: 'j' })
    await waitFor(() => expect(lastPeek(updates)).toBe('CAL-2'))
    expect(updates.at(-1)?.options.history).toBe('replace')
    expect(await screen.findByText('Prévia de CAL-2')).toBeTruthy()
  })

  it('window-wide J follows the single-key shortcut switch', async () => {
    renderList()
    const outside = screen.getByRole('button', { name: 'Fora da lista' })
    act(() => outside.focus())
    fireEvent.keyDown(outside, { key: 'j' })
    await act(async () => {})
    expect(row('Balança 1').getAttribute('aria-current')).toBe('true')
    cleanup()

    act(() => setSingleKeyShortcuts(false))
    renderList()
    const off = screen.getByRole('button', { name: 'Fora da lista' })
    act(() => off.focus())
    fireEvent.keyDown(off, { key: 'j' })
    await act(async () => {})
    expect(row('Balança 1').getAttribute('aria-current')).toBeNull()

    // A focused row's own keys are scoped to it and stay on.
    const first = row('Balança 1')
    act(() => first.focus())
    fireEvent.keyDown(first, { key: 'j' })
    await act(async () => {})
    expect(row('Balança 2').getAttribute('aria-current')).toBe('true')
  })

  it('a link inside a row keeps its own Enter', () => {
    const { onOpenRecord } = renderList()
    const first = row('Balança 1')
    const cell = first.querySelector('td')
    const link = document.createElement('a')
    link.href = '#'
    link.textContent = 'código'
    cell?.append(link)
    fireEvent.keyDown(link, { key: 'Enter' })
    expect(onOpenRecord).not.toHaveBeenCalled()
  })
})
