// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { StackedRow, StackedRows } from './stacked-rows'

afterEach(cleanup)

function row(facts: Array<ReactNode>) {
  return (
    <StackedRows label="Itens">
      <StackedRow
        link={(props) => <a href="/x" {...props} />}
        title="Item"
        facts={facts}
      />
    </StackedRows>
  )
}

describe('StackedRow facts', () => {
  it('keeps a numeric 0 and skips the empty ones', () => {
    render(row([0, null, undefined, false, '', 'prazo 10/12']))
    const facts = screen
      .getByRole('link')
      .querySelectorAll('.tabular-nums > span')
    expect(Array.from(facts, (fact) => fact.textContent)).toEqual([
      '0',
      'prazo 10/12',
    ])
  })

  it('renders no facts line when every fact is empty', () => {
    render(row([null, false, '']))
    expect(screen.getByRole('link').querySelector('.tabular-nums')).toBeNull()
  })
})
