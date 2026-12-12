// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Highlight, matchRanges } from './highlight'

describe('matchRanges', () => {
  it('matches without accents or case and maps back to the original letters', () => {
    expect(matchRanges('Balança Toledo', 'balanca')).toEqual([[0, 7]])
    expect(matchRanges('CALIBRAÇÃO', 'calibracao')).toEqual([[0, 10]])
  })

  it('marks every word of the query and merges ranges that touch', () => {
    expect(matchRanges('Dinamômetro Kratos SF-500', 'kratos dina')).toEqual([
      [0, 4],
      [12, 18],
    ])
    expect(matchRanges('aaaa', 'aa a')).toEqual([[0, 4]])
  })

  it('returns nothing without a query or a match', () => {
    expect(matchRanges('Balança', '')).toEqual([])
    expect(matchRanges('Balança', 'paquímetro')).toEqual([])
  })
})

describe('Highlight', () => {
  it('wraps the matched letters in <mark> and keeps the text intact', () => {
    const { container } = render(
      <span>
        <Highlight text="Balança Toledo" query="balanca" />
      </span>,
    )
    expect(container.textContent).toBe('Balança Toledo')
    const marks = container.querySelectorAll('mark')
    expect(marks).toHaveLength(1)
    expect(marks[0]?.textContent).toBe('Balança')
  })

  it('renders plain text without a query', () => {
    const { container } = render(
      <span>
        <Highlight text="CAL-2026-0130" />
      </span>,
    )
    expect(container.querySelector('mark')).toBeNull()
    expect(container.textContent).toBe('CAL-2026-0130')
  })
})
