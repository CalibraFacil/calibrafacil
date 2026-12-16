// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { QuoteItemsTable } from './quote-items-table'

afterEach(cleanup)

describe('QuoteItemsTable', () => {
  it('gives the description every width the fixed columns leave', () => {
    render(
      <QuoteItemsTable
        items={[]}
        totals={{ totalCents: 0, optionalCents: 0, optionalCount: 0 }}
        catalogAvailable={false}
        onChange={() => {}}
        onChangeType={() => {}}
        onRemove={() => {}}
        onSelectMaterial={() => {}}
        onClearMaterial={() => {}}
      />,
    )
    const description = screen.getByRole('columnheader', { name: 'Descrição' })
    expect(description.closest('table')?.className).toContain('table-fixed')
    expect(description.className).not.toMatch(/(^|\s)(min-)?w-\d/)
    for (const name of ['Tipo', 'Qtd.', 'Un.', 'Valor unit.', 'Total']) {
      expect(screen.getByRole('columnheader', { name }).className).toMatch(
        /(^|\s)w-\d+/,
      )
    }
  })
})
