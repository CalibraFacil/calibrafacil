// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ColumnDef } from '@tanstack/react-table'

import { FinanceDataTable } from './finance-data-table'

type Row = { id: string; name: string; status: string }

const columns: ColumnDef<Row, unknown>[] = [
  { accessorKey: 'name', id: 'name', header: 'Nome', meta: { label: 'Nome' } },
  {
    accessorKey: 'status',
    id: 'status',
    header: 'Status',
    filterFn: 'arrIncludesSome',
    meta: { label: 'Status' },
  },
]

const data: Row[] = [
  { id: '1', name: 'Alpha', status: 'OPEN' },
  { id: '2', name: 'Beta', status: 'PAID' },
]

afterEach(cleanup)

describe('FinanceDataTable', () => {
  // Guards against runtime crashes from the toolbar (e.g. the column-visibility
  // menu must mount without "MenuGroupRootContext is missing").
  it('renders rows, the search box and the column-visibility control', () => {
    render(
      <FinanceDataTable
        columns={columns}
        data={data}
        getRowId={(row) => row.id}
        facets={[
          {
            columnId: 'status',
            title: 'Status',
            options: [
              { value: 'OPEN', label: 'Aberto' },
              { value: 'PAID', label: 'Pago' },
            ],
          },
        ]}
      />,
    )

    expect(screen.getByText('Alpha')).toBeTruthy()
    expect(screen.getByText('Beta')).toBeTruthy()
    expect(screen.getByText('Colunas')).toBeTruthy()
  })

  it('renders the empty state when there is no data', () => {
    render(
      <FinanceDataTable
        columns={columns}
        data={[]}
        getRowId={(row) => row.id}
        emptyState="Nada aqui."
      />,
    )
    expect(screen.getByText('Nada aqui.')).toBeTruthy()
  })

  describe('status tabs', () => {
    type ExportRow = { id: string; name: string; exportStatus: string }
    const exportColumns: ColumnDef<ExportRow, unknown>[] = [
      { accessorKey: 'name', id: 'name', header: 'Nome' },
      {
        accessorKey: 'exportStatus',
        id: 'exportStatus',
        header: 'Envio',
        filterFn: 'arrIncludesSome',
      },
    ]
    const exportData: ExportRow[] = [
      { id: '1', name: 'Alpha', exportStatus: 'NOT_EXPORTED' },
      { id: '2', name: 'Beta', exportStatus: 'EXPORTED' },
      { id: '3', name: 'Gama', exportStatus: 'NOT_EXPORTED' },
    ]
    const primaryFilter = {
      columnId: 'exportStatus',
      options: [
        { value: 'NOT_EXPORTED', label: 'Não exportado' },
        { value: 'EXPORTED', label: 'Exportado' },
      ],
    }

    it('shows a count per status and filters by exact status', () => {
      render(
        <FinanceDataTable
          columns={exportColumns}
          data={exportData}
          getRowId={(row) => row.id}
          primaryFilter={primaryFilter}
        />,
      )
      const all = screen.getByRole('button', { name: /Todos/ })
      expect(all.textContent).toContain('3')
      expect(
        screen.getByRole('button', { name: /Não exportado/ }).textContent,
      ).toContain('2')

      // 'NOT_EXPORTED' contains 'EXPORTED': the filter must not match it.
      fireEvent.click(screen.getByRole('button', { name: /^Exportado/ }))
      expect(screen.getByText('Beta')).toBeTruthy()
      expect(screen.queryByText('Alpha')).toBeNull()
      expect(screen.queryByText('Gama')).toBeNull()
    })

    it('offers to clear the filters when they match nothing', () => {
      render(
        <FinanceDataTable
          columns={exportColumns}
          data={exportData}
          getRowId={(row) => row.id}
          primaryFilter={primaryFilter}
          search="zzz"
        />,
      )
      expect(screen.getByText('Nenhum resultado')).toBeTruthy()
      expect(
        screen.getByRole('button', { name: 'Limpar filtros' }),
      ).toBeTruthy()
    })

    it('reports the selection to the bulk actions', () => {
      render(
        <FinanceDataTable
          columns={exportColumns}
          data={exportData}
          getRowId={(row) => row.id}
          enableRowSelection
          bulkActions={(selected) => (
            <span>{`ids:${selected.map((r) => r.id)}`}</span>
          )}
        />,
      )
      fireEvent.click(
        screen.getAllByRole('checkbox', { name: 'Selecionar linha' })[0],
      )
      expect(screen.getByText('1 selecionado')).toBeTruthy()
      expect(screen.getByText('ids:1')).toBeTruthy()
    })
  })

  it('reads the select-all box as mixed, not checked, while some listed rows cannot be selected', () => {
    render(
      <FinanceDataTable
        columns={columns}
        data={[...data, { id: '3', name: 'Gamma', status: 'OPEN' }]}
        getRowId={(row) => row.id}
        enableRowSelection={(row) => row.original.id === '1'}
        bulkActions={() => null}
      />,
    )
    expect(
      screen
        .getByRole('checkbox', { name: 'Selecionar todos' })
        .getAttribute('aria-checked'),
    ).toBe('false')

    fireEvent.click(
      screen.getAllByRole('checkbox', { name: 'Selecionar linha' })[0],
    )
    expect(screen.getByText('1 selecionado')).toBeTruthy()
    // Re-queried: the header cell remounts when the toolbar swaps to the bulk bar.
    const mixed = screen.getByRole('checkbox', { name: 'Selecionar todos' })
    expect(mixed.getAttribute('aria-checked')).toBe('mixed')
    expect(mixed.hasAttribute('data-checked')).toBe(false)
  })

  it('reads the select-all box as checked once every listed row is selected', () => {
    render(
      <FinanceDataTable
        columns={columns}
        data={data}
        getRowId={(row) => row.id}
        enableRowSelection
        bulkActions={() => null}
      />,
    )
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todos' }))
    expect(
      screen
        .getByRole('checkbox', { name: 'Selecionar todos' })
        .getAttribute('aria-checked'),
    ).toBe('true')
    expect(screen.getByText('2 selecionados')).toBeTruthy()
  })

  it('opens a row from its own cells but not from controls inside it', () => {
    const opened: string[] = []
    const withAction: ColumnDef<Row, unknown>[] = [
      ...columns,
      {
        id: 'action',
        header: 'Ação',
        cell: () => <button type="button">Registrar</button>,
      },
    ]
    render(
      <FinanceDataTable
        columns={withAction}
        data={data}
        getRowId={(row) => row.id}
        onRowClick={(row) => opened.push(row.id)}
      />,
    )
    fireEvent.click(screen.getAllByRole('button', { name: 'Registrar' })[0])
    expect(opened).toEqual([])
    fireEvent.click(screen.getByText('Alpha'))
    expect(opened).toEqual(['1'])
  })
})
