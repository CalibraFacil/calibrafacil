// @vitest-environment jsdom

import { type ReactNode, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

import {
  BenchActivePointContext,
  type BenchActivePoint,
  focusBenchPoint,
} from '@/features/jobs/bench/active-point'

import { toast } from '@calibra-facil/ui/toast-facade'

import {
  type CertifiedValueOption,
  TableInputRenderer,
} from './table-input-renderer'
import type { MethodInputField } from './types'

/** ≤ 5 columns: the point table (one row per point). */
const POINT_TABLE: MethodInputField = {
  key: 'pontos',
  label: 'Pontos',
  type: 'table',
  columns: [
    { key: 'carga', label: 'Carga', type: 'number', unit: 'g' },
    { key: 'l1', label: 'Leitura 1', type: 'number', unit: 'g' },
    { key: 'l2', label: 'Leitura 2', type: 'number', unit: 'g' },
    { key: 'l3', label: 'Leitura 3', type: 'number', unit: 'g' },
  ],
}

/** > 5 columns: the worksheet grid (one row per quantity, one column per point). */
const WORKSHEET: MethodInputField = {
  key: 'leituras',
  label: 'Leituras',
  type: 'table',
  columns: [
    { key: 'carga', label: 'Carga', type: 'number', unit: 'g' },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({
      key: `l${n}`,
      label: `Leitura ${n}`,
      type: 'number' as const,
      unit: 'g',
    })),
  ],
}

/** Both phases: as found (before) and as left (after). */
const PHASED: MethodInputField = {
  key: 'fases',
  label: 'Fases',
  type: 'table',
  columns: [
    { key: 'carga', label: 'Carga', type: 'number', unit: 'g' },
    { key: 'antes_1', label: 'Leitura 1', type: 'number', phase: 'before' },
    { key: 'antes_2', label: 'Leitura 2', type: 'number', phase: 'before' },
    { key: 'apos_1', label: 'Leitura 1', type: 'number', phase: 'after' },
    { key: 'apos_2', label: 'Leitura 2', type: 'number', phase: 'after' },
    { key: 'obs', label: 'Observação', type: 'text' },
  ],
}

function pointRows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    carga: (index + 1) * 100,
    l1: null,
    l2: null,
    l3: null,
  }))
}

function Harness({
  field,
  initial,
  onRows,
  onReport,
  wrapper,
  certifiedValueOptions,
}: {
  field: MethodInputField
  initial: Array<Record<string, unknown>>
  onRows?: (rows: Array<Record<string, unknown>>) => void
  onReport?: (point: BenchActivePoint) => void
  wrapper?: (children: ReactNode) => ReactNode
  certifiedValueOptions?: CertifiedValueOption[]
}) {
  const [rows, setRows] = useState(initial)
  const [benchContext] = useState(() => ({
    activePoint: null,
    reportActivePoint: (point: BenchActivePoint) => onReport?.(point),
  }))
  const table = (
    <TableInputRenderer
      field={field}
      certifiedValueOptions={certifiedValueOptions}
      value={rows}
      onChange={(next) => {
        setRows(next)
        onRows?.(next)
      }}
    />
  )
  return (
    <BenchActivePointContext.Provider value={benchContext}>
      {wrapper ? wrapper(table) : table}
    </BenchActivePointContext.Provider>
  )
}

/** The input of the cell at grid position (`row`, `col`). */
function cellInput(row: number, col: number): HTMLInputElement {
  const input = document.querySelector(
    `[data-entry-row="${row}"][data-entry-col="${col}"] input`,
  )
  if (!(input instanceof HTMLInputElement)) {
    throw new Error(`no input at ${row}:${col}`)
  }
  return input
}

function focused(): Element | null {
  return document.activeElement
}

/** Lays the grid out at `width` px: a ResizeObserver that reports it at once. */
function stubWidth(width: number) {
  class FixedWidthObserver {
    callback: (entries: Array<{ contentRect: { width: number } }>) => void
    constructor(
      callback: (entries: Array<{ contentRect: { width: number } }>) => void,
    ) {
      this.callback = callback
    }
    observe() {
      this.callback([{ contentRect: { width } }])
    }
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', FixedWidthObserver)
}

function useGridLayout() {
  // The wide-table default is cards where `matchMedia` is missing (jsdom).
  fireEvent.click(screen.getByRole('radio', { name: 'Grade' }))
}

/** Section titles in the grid (the view options carry the same words). */
function sections() {
  return [...document.querySelectorAll('tbody td[colspan]')].map(
    (cell) => cell.textContent,
  )
}

function quantityRows() {
  return document.querySelectorAll('tbody th[scope=row]').length
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('readings grid keyboard model (point table)', () => {
  it('arrows move between cells; a cell reached by the keyboard selects its value', () => {
    render(<Harness field={POINT_TABLE} initial={pointRows(3)} />)

    act(() => cellInput(0, 0).focus())
    expect(cellInput(0, 0).selectionStart).toBe(0)
    expect(cellInput(0, 0).selectionEnd).toBe('100'.length)

    fireEvent.keyDown(cellInput(0, 0), { key: 'ArrowRight' })
    expect(focused()).toBe(cellInput(0, 1))
    // Point rows are even grid rows (a "Leituras" sub-row would be odd).
    fireEvent.keyDown(cellInput(0, 1), { key: 'ArrowDown' })
    expect(focused()).toBe(cellInput(2, 1))
    fireEvent.keyDown(cellInput(2, 1), { key: 'ArrowUp' })
    expect(focused()).toBe(cellInput(0, 1))
    fireEvent.keyDown(cellInput(0, 1), { key: 'ArrowLeft' })
    expect(focused()).toBe(cellInput(0, 0))
    // Edges stay put.
    fireEvent.keyDown(cellInput(0, 0), { key: 'ArrowLeft' })
    expect(focused()).toBe(cellInput(0, 0))
    fireEvent.keyDown(cellInput(0, 0), { key: 'End' })
    expect(focused()).toBe(cellInput(0, 3))
    fireEvent.keyDown(cellInput(0, 3), { key: 'End', ctrlKey: true })
    expect(focused()).toBe(cellInput(4, 3))
    fireEvent.keyDown(cellInput(4, 3), { key: 'Home', ctrlKey: true })
    expect(focused()).toBe(cellInput(0, 0))
  })

  it('Enter commits and moves down; from the last point it goes to the next column', () => {
    const onRows = vi.fn()
    render(
      <Harness field={POINT_TABLE} initial={pointRows(3)} onRows={onRows} />,
    )

    const first = cellInput(0, 1)
    act(() => first.focus())
    fireEvent.keyDown(first, { key: '1' })
    fireEvent.change(first, { target: { value: '100,002' } })
    fireEvent.keyDown(first, { key: 'Enter' })
    expect(focused()).toBe(cellInput(2, 1))
    expect(onRows).toHaveBeenLastCalledWith([
      { carga: 100, l1: 100.002, l2: null, l3: null },
      { carga: 200, l1: null, l2: null, l3: null },
      { carga: 300, l1: null, l2: null, l3: null },
    ])

    fireEvent.keyDown(cellInput(2, 1), { key: 'Enter' })
    expect(focused()).toBe(cellInput(4, 1))
    fireEvent.keyDown(cellInput(4, 1), { key: 'Enter' })
    expect(focused()).toBe(cellInput(0, 2))
    fireEvent.keyDown(cellInput(0, 2), { key: 'Enter', shiftKey: true })
    expect(focused()).toBe(cellInput(0, 2))
  })

  it('while editing, left/right move the caret, not the cell; F2 starts editing', () => {
    render(<Harness field={POINT_TABLE} initial={pointRows(2)} />)
    const input = cellInput(0, 0)
    act(() => input.focus())
    fireEvent.keyDown(input, { key: 'F2' })
    expect(input.selectionStart).toBe(input.value.length)
    fireEvent.keyDown(input, { key: 'ArrowLeft' })
    expect(focused()).toBe(input)
    // Up/down still move while editing.
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(focused()).toBe(cellInput(2, 0))
  })

  it('a click edits in place: left/right stay in the value', () => {
    render(<Harness field={POINT_TABLE} initial={pointRows(2)} />)
    const input = cellInput(0, 1)
    fireEvent.pointerDown(input)
    act(() => input.focus())
    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(focused()).toBe(input)
  })

  it('Esc restores the exact stored value from focus time and stays in the grid', async () => {
    const onRows = vi.fn()
    const outerKeys: string[] = []
    render(
      <Harness
        field={POINT_TABLE}
        initial={[{ carga: 100, l1: 100.00042, l2: null, l3: null }]}
        onRows={onRows}
        wrapper={(children) => (
          <div onKeyDown={(event) => outerKeys.push(event.key)}>{children}</div>
        )}
      />,
    )
    const input = cellInput(0, 1)
    act(() => input.focus())
    fireEvent.keyDown(input, { key: '5' })
    fireEvent.change(input, { target: { value: '5' } })
    expect(onRows).toHaveBeenLastCalledWith([
      { carga: 100, l1: 5, l2: null, l3: null },
    ])

    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onRows).toHaveBeenLastCalledWith([
      { carga: 100, l1: 100.00042, l2: null, l3: null },
    ])
    expect(outerKeys).not.toContain('Escape')
    await act(async () => {})
    expect(focused()).toBe(input)
    expect(input.value).toBe('100,00042')

    // Nothing left to cancel: Esc is the page's again (the bench's "Sair").
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(outerKeys.filter((key) => key === 'Escape')).toHaveLength(1)

    // The restore is not committed again on blur.
    const calls = onRows.mock.calls.length
    act(() => input.blur())
    expect(onRows.mock.calls.length).toBe(calls)
  })

  it('Esc restores a plain text cell too', () => {
    const onRows = vi.fn()
    const field: MethodInputField = {
      key: 'obs',
      label: 'Obs',
      type: 'table',
      columns: [
        { key: 'carga', label: 'Carga', type: 'number' },
        { key: 'nota', label: 'Nota', type: 'text' },
      ],
    }
    render(
      <Harness
        field={field}
        initial={[{ carga: 1, nota: 'ok' }]}
        onRows={onRows}
      />,
    )
    const input = cellInput(0, 1)
    act(() => input.focus())
    fireEvent.keyDown(input, { key: 'x' })
    fireEvent.change(input, { target: { value: 'okx' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onRows).toHaveBeenLastCalledWith([{ carga: 1, nota: 'ok' }])
    expect(input.value).toBe('ok')
  })

  it('skips calculated cells (disabled) when moving', () => {
    const field: MethodInputField = {
      ...POINT_TABLE,
      eccentricityIndicator: {
        enabled: true,
        variant: 'road_scale',
        pointColumn: 'carga',
      },
    }
    render(<Harness field={field} initial={pointRows(4)} />)
    // The load point column is fixed by the method (disabled).
    expect(cellInput(0, 0).disabled).toBe(true)
    act(() => cellInput(0, 1).focus())
    fireEvent.keyDown(cellInput(0, 1), { key: 'ArrowLeft' })
    expect(focused()).toBe(cellInput(0, 1))
    fireEvent.keyDown(cellInput(0, 1), { key: 'Home' })
    expect(focused()).toBe(cellInput(0, 1))
  })

  it('reports the active point to the bench once per point, again after leaving', () => {
    const onReport = vi.fn()
    render(
      <>
        <Harness
          field={POINT_TABLE}
          initial={pointRows(3)}
          onReport={onReport}
        />
        <button type="button">fora</button>
      </>,
    )
    act(() => cellInput(2, 0).focus())
    expect(onReport).toHaveBeenLastCalledWith({
      fieldKey: 'pontos',
      rowIndex: 1,
    })
    fireEvent.keyDown(cellInput(2, 0), { key: 'ArrowRight' })
    expect(onReport).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(cellInput(2, 1), { key: 'ArrowDown' })
    expect(onReport).toHaveBeenLastCalledWith({
      fieldKey: 'pontos',
      rowIndex: 2,
    })
    expect(onReport).toHaveBeenCalledTimes(2)

    act(() => screen.getByRole('button', { name: 'fora' }).focus())
    act(() => cellInput(4, 1).focus())
    expect(onReport).toHaveBeenCalledTimes(3)
  })

  it('marks rows for the bench, so its thumb bar and checklist can focus a point', () => {
    render(<Harness field={POINT_TABLE} initial={pointRows(3)} />)
    act(() => {
      expect(focusBenchPoint('pontos', 2, document)).toBe(true)
    })
    // The first empty input of that point.
    expect(focused()).toBe(cellInput(4, 1))
  })
})

describe('pasting a spreadsheet column (paste.ts) through the grid', () => {
  it('fills one column down from the pasted cell, other columns intact', () => {
    const onRows = vi.fn()
    render(
      <Harness field={POINT_TABLE} initial={pointRows(3)} onRows={onRows} />,
    )
    fireEvent.paste(cellInput(0, 2).closest('td') ?? cellInput(0, 2), {
      clipboardData: { getData: () => '100,001\n200,002\n300,003\n' },
    })
    expect(onRows).toHaveBeenLastCalledWith([
      { carga: 100, l1: null, l2: 100.001, l3: null },
      { carga: 200, l1: null, l2: 200.002, l3: null },
      { carga: 300, l1: null, l2: 300.003, l3: null },
    ])
  })

  it('adds points when the pasted column is longer than the table', () => {
    const onRows = vi.fn()
    render(
      <Harness field={POINT_TABLE} initial={pointRows(1)} onRows={onRows} />,
    )
    fireEvent.paste(cellInput(0, 1), {
      clipboardData: { getData: () => '1,5\n2,5' },
    })
    const rows = onRows.mock.lastCall?.[0]
    expect(rows).toHaveLength(2)
    expect(rows?.[0]).toMatchObject({ carga: 100, l1: 1.5 })
    expect(rows?.[1]).toMatchObject({ l1: 2.5 })
  })

  it('a single value is left to the input (no matrix interception)', () => {
    const onRows = vi.fn()
    render(
      <Harness field={POINT_TABLE} initial={pointRows(2)} onRows={onRows} />,
    )
    fireEvent.paste(cellInput(0, 1), {
      clipboardData: { getData: () => '12,5' },
    })
    expect(onRows).not.toHaveBeenCalled()
  })

  it('pastes into the worksheet grid from a point column', () => {
    const onRows = vi.fn()
    render(<Harness field={WORKSHEET} initial={pointRows(3)} onRows={onRows} />)
    useGridLayout()
    // Quantity row 2 is "Leitura 1"; grid columns are point indexes.
    fireEvent.paste(cellInput(2, 1), {
      clipboardData: { getData: () => '200,5\n300,5' },
    })
    const rows = onRows.mock.lastCall?.[0]
    expect(rows?.[0]).toMatchObject({ l1: null })
    expect(rows?.[1]).toMatchObject({ l1: 200.5 })
    expect(rows?.[2]).toMatchObject({ l1: 300.5 })
  })
})

describe('worksheet grid', () => {
  it('moves across points and quantities by keyboard', () => {
    render(<Harness field={WORKSHEET} initial={pointRows(3)} />)
    useGridLayout()
    expect(
      screen.getByRole('table', { name: 'Leituras: leituras por ponto' }),
    ).toBeTruthy()
    act(() => cellInput(1, 0).focus())
    fireEvent.keyDown(cellInput(1, 0), { key: 'ArrowRight' })
    expect(focused()).toBe(cellInput(1, 1))
    fireEvent.keyDown(cellInput(1, 1), { key: 'ArrowDown' })
    expect(focused()).toBe(cellInput(2, 1))
    // Down a point's quantities with Enter, then on to the next point's top.
    for (let row = 2; row < 7; row += 1) {
      fireEvent.keyDown(cellInput(row, 1), { key: 'Enter' })
    }
    expect(focused()).toBe(cellInput(7, 1))
    fireEvent.keyDown(cellInput(7, 1), { key: 'Enter' })
    expect(focused()).toBe(cellInput(1, 2))
  })

  it('reports the point (grid column) as the active point', () => {
    const onReport = vi.fn()
    render(
      <Harness field={WORKSHEET} initial={pointRows(3)} onReport={onReport} />,
    )
    useGridLayout()
    act(() => cellInput(3, 2).focus())
    expect(onReport).toHaveBeenLastCalledWith({
      fieldKey: 'leituras',
      rowIndex: 2,
    })
  })

  it('shows the as-found or the as-left readings alone (a view: values untouched)', () => {
    const onRows = vi.fn()
    render(<Harness field={PHASED} initial={pointRows(2)} onRows={onRows} />)
    useGridLayout()
    expect(sections()).toEqual(['Antes do ajuste', 'Após o ajuste'])
    expect(quantityRows()).toBe(6)

    fireEvent.click(screen.getByRole('radio', { name: 'Antes do ajuste' }))
    expect(sections()).toEqual(['Antes do ajuste'])
    expect(quantityRows()).toBe(4)
    fireEvent.click(screen.getByRole('radio', { name: 'Após o ajuste' }))
    expect(sections()).toEqual(['Após o ajuste'])
    fireEvent.click(screen.getByRole('radio', { name: 'Antes e após' }))
    expect(sections()).toEqual(['Antes do ajuste', 'Após o ajuste'])
    expect(onRows).not.toHaveBeenCalled()
  })
})

describe('fit: never scroll sideways', () => {
  it('windows the points at the bench width (720 px inside the frame) and follows the keyboard', () => {
    stubWidth(722)
    render(<Harness field={WORKSHEET} initial={pointRows(11)} />)
    useGridLayout()

    expect(screen.getByText('Pontos 1–4 de 11')).toBeTruthy()
    expect(screen.queryByRole('columnheader', { name: /Ponto 5/ })).toBeNull()
    const table = screen.getByRole('table', {
      name: 'Leituras: leituras por ponto',
    })
    expect(table.style.width).toBe(`${208 + 4 * 128}px`)
    expect(table.className).toContain('table-fixed')

    act(() => cellInput(1, 3).focus())
    fireEvent.keyDown(cellInput(1, 3), { key: 'ArrowRight' })
    expect(screen.getByText('Pontos 2–5 de 11')).toBeTruthy()
    expect(focused()).toBe(cellInput(1, 4))

    fireEvent.keyDown(cellInput(1, 4), { key: 'End' })
    expect(screen.getByText('Pontos 8–11 de 11')).toBeTruthy()
    expect(focused()).toBe(cellInput(1, 10))

    fireEvent.click(screen.getByRole('button', { name: 'Pontos anteriores' }))
    expect(screen.getByText('Pontos 4–7 de 11')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Próximos pontos' }))
    expect(screen.getByText('Pontos 8–11 de 11')).toBeTruthy()
  })

  it('a bench jump to a point outside the window brings it into view', () => {
    stubWidth(722)
    const onReport = vi.fn()
    render(
      <Harness field={WORKSHEET} initial={pointRows(11)} onReport={onReport} />,
    )
    useGridLayout()
    act(() => {
      expect(focusBenchPoint('leituras', 8, document)).toBe(true)
    })
    expect(screen.getByText('Pontos 6–9 de 11')).toBeTruthy()
    // The point's first empty input: Leitura 1 (its load is filled).
    expect(focused()).toBe(cellInput(2, 8))
    expect(onReport).toHaveBeenLastCalledWith({
      fieldKey: 'leituras',
      rowIndex: 8,
    })
  })

  it('collapses the trailing readings of the point table into a sub-row', () => {
    stubWidth(500)
    render(<Harness field={POINT_TABLE} initial={pointRows(2)} />)
    const table = screen.getByRole('table', { name: 'Pontos' })
    expect(
      table.querySelectorAll('thead th').length,
      '#, 3 columns, actions',
    ).toBe(5)
    // Leitura 3 lives in each point's sub-row, labelled.
    const subRowInputs = screen.getAllByLabelText('Leitura 3 (g)')
    expect(subRowInputs).toHaveLength(2)
    // Changed with the goal column (council W3, M3): ↓ used to drop into the
    // sub-row and then onto another column. It now keeps its column, past the
    // sub-row; → continues into the sub-row, where ↓ goes sub-row to sub-row.
    act(() => cellInput(0, 2).focus())
    fireEvent.keyDown(cellInput(0, 2), { key: 'ArrowDown' })
    expect(focused()).toBe(cellInput(2, 2))
    fireEvent.keyDown(cellInput(2, 2), { key: 'ArrowUp' })
    expect(focused()).toBe(cellInput(0, 2))
    fireEvent.keyDown(cellInput(0, 2), { key: 'ArrowRight' })
    expect(focused()).toBe(subRowInputs[0])
    fireEvent.keyDown(cellInput(1, 3), { key: 'ArrowDown' })
    expect(focused()).toBe(subRowInputs[1])
  })

  it('Enter down "Leitura 1" stays in "Leitura 1" past the sub-rows (goal column)', () => {
    stubWidth(500)
    const onRows = vi.fn()
    render(
      <Harness field={POINT_TABLE} initial={pointRows(3)} onRows={onRows} />,
    )
    act(() => cellInput(0, 1).focus())
    for (const [row, value] of [
      [0, '1,1'],
      [2, '2,1'],
      [4, '3,1'],
    ] as const) {
      const input = cellInput(row, 1)
      expect(focused()).toBe(input)
      fireEvent.keyDown(input, { key: value[0] })
      fireEvent.change(input, { target: { value } })
      fireEvent.keyDown(input, { key: 'Enter' })
    }
    expect(onRows.mock.lastCall?.[0]).toEqual([
      { carga: 100, l1: 1.1, l2: null, l3: null },
      { carga: 200, l1: 2.1, l2: null, l3: null },
      { carga: 300, l1: 3.1, l2: null, l3: null },
    ])
    // From the last point, Enter goes on to the next column's top.
    expect(focused()).toBe(cellInput(0, 2))
  })

  it('a detour to a shorter row keeps the goal: ↑ then ↓ comes back to the column', () => {
    stubWidth(500)
    render(<Harness field={POINT_TABLE} initial={pointRows(2)} />)
    const subRowInputs = screen.getAllByLabelText('Leitura 3 (g)')
    // From the first sub-row (Leitura 3, column 3), no row above has it.
    act(() => subRowInputs[0]?.focus())
    fireEvent.keyDown(cellInput(1, 3), { key: 'ArrowUp' })
    expect(focused()).toBe(cellInput(0, 2))
    fireEvent.keyDown(cellInput(0, 2), { key: 'ArrowDown' })
    expect(focused()).toBe(subRowInputs[0])
  })

  it('a phone gets one card per point with 44 px inputs', () => {
    stubWidth(358)
    render(<Harness field={POINT_TABLE} initial={pointRows(2)} />)
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByText('Ponto 1')).toBeTruthy()
    expect(screen.getByText('Ponto 2')).toBeTruthy()
    const inputs = screen.getAllByRole('textbox')
    expect(inputs).toHaveLength(8)
    for (const input of inputs) expect(input.className).toContain('max-sm:h-11')
  })
})

/** PHASED rows: as found filled, as left empty, notes filled. */
function phasedRows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    carga: (index + 1) * 100,
    obs: 'ok',
    antes_1: index + 1,
    antes_2: index + 1,
    apos_1: null,
    apos_2: null,
  }))
}

function pasteInto(input: HTMLInputElement, text: string) {
  fireEvent.paste(input, { clipboardData: { getData: () => text } })
}

describe('the as-found / as-left view never hides where data goes', () => {
  // PHASED grid rows: 1 Carga, 2 Observação, 3–4 Antes (L1, L2), 5–6 Após.

  it('a paste that would reach the hidden phase writes nothing and says why', () => {
    const errorSpy = vi.spyOn(toast, 'error')
    const onRows = vi.fn()
    render(<Harness field={PHASED} initial={phasedRows(2)} onRows={onRows} />)
    useGridLayout()
    fireEvent.click(screen.getByRole('radio', { name: 'Antes do ajuste' }))

    // Four values from "Leitura 1" (antes): antes_1, antes_2, apos_1, apos_2.
    pasteInto(cellInput(3, 0), '7\t8\t9\t10')
    expect(onRows).not.toHaveBeenCalled()
    const [message, options] = errorSpy.mock.lastCall ?? []
    expect(String(message)).toContain('Após o ajuste')
    expect(String(message)).toContain('Nada foi colado')

    // Its action shows both phases.
    act(() => options?.action?.onClick())
    expect(sections()).toEqual(['Antes do ajuste', 'Após o ajuste'])
  })

  it('a paste inside the shown phase writes only shown columns', () => {
    const onRows = vi.fn()
    render(<Harness field={PHASED} initial={phasedRows(2)} onRows={onRows} />)
    useGridLayout()
    fireEvent.click(screen.getByRole('radio', { name: 'Antes do ajuste' }))
    pasteInto(cellInput(3, 0), '7\t8')
    expect(onRows.mock.lastCall?.[0]?.[0]).toMatchObject({
      antes_1: 7,
      antes_2: 8,
      apos_1: null,
      apos_2: null,
    })
  })

  it('a bench jump to a point whose gap is in the hidden phase shows it and focuses the gap', () => {
    render(<Harness field={PHASED} initial={phasedRows(2)} />)
    useGridLayout()
    fireEvent.click(screen.getByRole('radio', { name: 'Antes do ajuste' }))
    expect(
      screen.getByText(
        '4 leituras vazias em "Após o ajuste", fora desta visualização',
      ),
    ).toBeTruthy()

    act(() => {
      expect(focusBenchPoint('fases', 1, document)).toBe(true)
    })
    expect(sections()).toEqual(['Antes do ajuste', 'Após o ajuste'])
    // Point 2's first empty reading: Após o ajuste, Leitura 1.
    expect(focused()).toBe(cellInput(5, 1))
  })

  it('a jump to an off-window point whose gap is in the hidden phase shows both', () => {
    stubWidth(722)
    render(<Harness field={PHASED} initial={phasedRows(11)} />)
    useGridLayout()
    fireEvent.click(screen.getByRole('radio', { name: 'Antes do ajuste' }))
    expect(screen.getByText('Pontos 1–4 de 11')).toBeTruthy()
    act(() => {
      expect(focusBenchPoint('fases', 9, document)).toBe(true)
    })
    expect(screen.getByText('Pontos 7–10 de 11')).toBeTruthy()
    expect(sections()).toEqual(['Antes do ajuste', 'Após o ajuste'])
    expect(focused()).toBe(cellInput(5, 9))
  })

  it('a jump to a point with nothing hidden missing keeps the view', () => {
    const rows = phasedRows(2).map((row) => ({ ...row, apos_1: 1, apos_2: 1 }))
    render(<Harness field={PHASED} initial={rows} />)
    useGridLayout()
    fireEvent.click(screen.getByRole('radio', { name: 'Antes do ajuste' }))
    act(() => {
      expect(focusBenchPoint('fases', 1, document)).toBe(true)
    })
    expect(sections()).toEqual(['Antes do ajuste'])
    expect(focused()).toBe(cellInput(1, 1))
  })

  it('↓ off the edge of the shown phase shows the hidden one and lands in it', () => {
    render(<Harness field={PHASED} initial={phasedRows(2)} />)
    useGridLayout()
    fireEvent.click(screen.getByRole('radio', { name: 'Antes do ajuste' }))
    act(() => cellInput(4, 0).focus())
    fireEvent.keyDown(cellInput(4, 0), { key: 'ArrowDown' })
    expect(sections()).toEqual(['Antes do ajuste', 'Após o ajuste'])
    expect(focused()).toBe(cellInput(5, 0))
  })

  it('Enter fills the shown phase point by point, and only then goes on into the hidden one', () => {
    render(<Harness field={PHASED} initial={phasedRows(2)} />)
    useGridLayout()
    fireEvent.click(screen.getByRole('radio', { name: 'Antes do ajuste' }))
    act(() => cellInput(4, 0).focus())
    fireEvent.keyDown(cellInput(4, 0), { key: 'Enter' })
    // The next point's top, still in this view.
    expect(sections()).toEqual(['Antes do ajuste'])
    expect(focused()).toBe(cellInput(1, 1))
    fireEvent.keyDown(cellInput(4, 1), { key: 'Enter' })
    expect(sections()).toEqual(['Antes do ajuste', 'Após o ajuste'])
    expect(focused()).toBe(cellInput(5, 1))
  })
})

describe('pasting a sheet laid out like the grid (points across)', () => {
  it('a shape that reads both ways is applied one row per point, says so, and offers the other way', () => {
    const onRows = vi.fn()
    render(<Harness field={WORKSHEET} initial={pointRows(3)} onRows={onRows} />)
    useGridLayout()
    pasteInto(cellInput(1, 0), '1\t2\t3')
    expect(onRows.mock.lastCall?.[0]?.[0]).toMatchObject({
      carga: 1,
      l1: 2,
      l2: 3,
    })
    const notice = screen.getByRole('status')
    expect(notice.textContent).toContain(
      'Colado com um ponto por linha da planilha: Ponto 1 · Carga a Leitura 2.',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Pontos em colunas' }))
    const across = onRows.mock.lastCall?.[0]
    expect(across?.map((row: Record<string, unknown>) => row.carga)).toEqual([
      1, 2, 3,
    ])
    // The first reading was put back: nothing of it is left behind.
    expect(across?.[0]).toMatchObject({ l1: null, l2: null })
    expect(screen.getByRole('status').textContent).toContain(
      'Colado com um ponto por coluna da planilha, como na grade: Pontos 1–3 · Carga.',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(onRows.mock.lastCall?.[0]).toEqual(pointRows(3))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('a row too wide for one point but matching the grid fills across the points', () => {
    const onRows = vi.fn()
    render(<Harness field={WORKSHEET} initial={pointRows(3)} onRows={onRows} />)
    useGridLayout()
    // 8 values from "Carga": one row per point needs 8 columns (there are 7).
    pasteInto(cellInput(1, 0), '1\t2\t3\t4\t5\t6\t7\t8')
    const rows = onRows.mock.lastCall?.[0]
    expect(rows?.map((row: Record<string, unknown>) => row.carga)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ])
    expect(rows?.[0]).toMatchObject({ l1: null })
    expect(screen.getByRole('status').textContent).toContain(
      'um ponto por coluna da planilha, como na grade: Pontos 1–8 · Carga.',
    )
    expect(
      screen.queryByRole('button', { name: 'Pontos em linhas' }),
    ).toBeNull()
  })

  it('the notice goes away once the readings change after the paste', () => {
    render(<Harness field={WORKSHEET} initial={pointRows(3)} />)
    useGridLayout()
    pasteInto(cellInput(2, 0), '1\n2')
    expect(screen.getByRole('status')).toBeTruthy()
    const input = cellInput(3, 0)
    act(() => input.focus())
    fireEvent.change(input, { target: { value: '5' } })
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('Tab in the windowed worksheet grid', () => {
  it('Tab at the window edge reveals the next point; Shift+Tab the previous', () => {
    stubWidth(722)
    render(<Harness field={WORKSHEET} initial={pointRows(11)} />)
    useGridLayout()
    act(() => cellInput(2, 3).focus())
    expect(fireEvent.keyDown(cellInput(2, 3), { key: 'Tab' })).toBe(false)
    expect(screen.getByText('Pontos 2–5 de 11')).toBeTruthy()
    expect(focused()).toBe(cellInput(2, 4))

    expect(
      fireEvent.keyDown(cellInput(2, 1), { key: 'Tab', shiftKey: true }),
    ).toBe(false)
    expect(screen.getByText('Pontos 1–4 de 11')).toBeTruthy()
    expect(focused()).toBe(cellInput(2, 0))
  })

  it("inside the window Tab is the browser's", () => {
    stubWidth(722)
    render(<Harness field={WORKSHEET} initial={pointRows(11)} />)
    useGridLayout()
    act(() => cellInput(2, 1).focus())
    expect(fireEvent.keyDown(cellInput(2, 1), { key: 'Tab' })).toBe(true)
    expect(screen.getByText('Pontos 1–4 de 11')).toBeTruthy()
  })

  it('Tab from the last point of a row goes on to the next row from the first point', () => {
    stubWidth(722)
    render(<Harness field={WORKSHEET} initial={pointRows(11)} />)
    useGridLayout()
    act(() => cellInput(2, 0).focus())
    // End: the window's last point, then the row's.
    fireEvent.keyDown(cellInput(2, 0), { key: 'End' })
    fireEvent.keyDown(cellInput(2, 3), { key: 'End' })
    expect(focused()).toBe(cellInput(2, 10))
    expect(fireEvent.keyDown(cellInput(2, 10), { key: 'Tab' })).toBe(false)
    expect(screen.getByText('Pontos 1–4 de 11')).toBeTruthy()
    expect(focused()).toBe(cellInput(3, 0))
  })
})

describe('readings are never cut', () => {
  const WITH_PICKER: MethodInputField = {
    key: 'massas',
    label: 'Massas',
    type: 'table',
    columns: [
      { key: 'carga', label: 'Carga', type: 'number', unit: 'g' },
      { key: 'valor_padrao', label: 'Valor do padrão', type: 'number' },
      ...[1, 2, 3, 4, 5].map((n) => ({
        key: `l${n}`,
        label: `Leitura ${n}`,
        type: 'number' as const,
        unit: 'g',
      })),
    ],
  }
  const OPTIONS: CertifiedValueOption[] = [
    {
      label: '2 kg',
      value: 2000.00024,
      uncertainty: 0.0001,
      unit: 'g',
      standardName: 'Jogo M1',
    },
  ]

  function columnWidths() {
    return [...document.querySelectorAll('colgroup col')].map((col) =>
      col instanceof HTMLElement ? Number.parseFloat(col.style.width) : 0,
    )
  }

  it('a point column beside the picker fits "2000,00024"', () => {
    stubWidth(722)
    const rows = pointRows(11).map((row) => ({
      ...row,
      valor_padrao: 2000.00024,
    }))
    render(
      <Harness
        field={WITH_PICKER}
        initial={rows}
        certifiedValueOptions={OPTIONS}
      />,
    )
    useGridLayout()
    expect(cellInput(2, 0).value).toBe('2000,00024')
    expect(
      screen.getAllByRole('button', { name: 'Inserir valor certificado' })
        .length,
    ).toBeGreaterThan(0)
    const [, ...points] = columnWidths()
    // 3 points of ≥ 160 px (was 4 × 128, the picker taking 36 of them).
    expect(points).toHaveLength(3)
    for (const width of points) expect(width).toBeGreaterThanOrEqual(160)
    expect(screen.getByText('Pontos 1–3 de 11')).toBeTruthy()
  })

  it('a long value widens every point column to fit it, past the usual cap', () => {
    stubWidth(722)
    const rows = pointRows(4).map((row, index) => ({
      ...row,
      l1: index === 2 ? -123456.78901234 : row.l1,
    }))
    render(<Harness field={WORKSHEET} initial={rows} />)
    useGridLayout()
    // 12 significant digits: 14 characters.
    expect(cellInput(2, 2).value).toBe('-123456,789012')
    const [, ...points] = columnWidths()
    // 14 mono characters (8,4 px) + the input chrome.
    for (const width of points) {
      expect(width).toBeGreaterThanOrEqual(Math.ceil(14 * 8.4) + 36)
    }
  })
})
