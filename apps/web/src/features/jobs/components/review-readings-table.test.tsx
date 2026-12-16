// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ReviewReadingsTable } from './review-readings-table'

afterEach(cleanup)

describe('the readings a reviewer approves', () => {
  it('shows every digit the technician captured, never a display rounding', () => {
    render(
      <ReviewReadingsTable
        label="Pontos de calibração de pesagem"
        columns={[
          { key: 'm_ref', label: 'm_ref', type: 'number', unit: 'g' },
          {
            key: 'incerteza_padrao',
            label: 'U do padrão',
            type: 'number',
            unit: 'g',
          },
          { key: 'u_deriva', label: 'u(δm_D)', type: 'number', unit: 'g' },
        ]}
        value={[
          {
            m_ref: 19.9999976,
            incerteza_padrao: '0.0000333',
            u_deriva: 0.0000072,
          },
        ]}
        displayUnit={(unit) => unit ?? undefined}
      />,
    )

    expect(screen.getByText('19,9999976')).toBeTruthy()
    expect(screen.getByText('0,0000333')).toBeTruthy()
    expect(screen.getByText('0,0000072')).toBeTruthy()
    expect(screen.queryByText('0,000007')).toBeNull()
    expect(screen.queryByText('19,999998')).toBeNull()
  })
})
