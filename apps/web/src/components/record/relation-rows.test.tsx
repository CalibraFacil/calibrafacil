// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { RelationRow, RelationSection } from './relation-rows'

afterEach(cleanup)

describe('RelationSection', () => {
  it('reads its title and count as two phrases', () => {
    render(
      <RelationSection title="Calibrações desta OS" count="0 de 1">
        <RelationRow
          icon={null}
          title="Calibração"
          meta="abre quando o serviço terminar"
        />
      </RelationSection>,
    )

    const name = /^Calibrações desta OS,\s*0 de 1$/
    expect(screen.getByRole('heading', { name })).toBeTruthy()
    expect(screen.getByRole('region', { name })).toBeTruthy()
    const row = screen.getByRole('listitem')
    const spoken = row.cloneNode(true)
    if (!(spoken instanceof Element)) throw new Error('no row')
    for (const hidden of spoken.querySelectorAll('[aria-hidden]')) {
      hidden.remove()
    }
    expect(spoken.textContent).toBe(
      'Calibração, abre quando o serviço terminar',
    )
  })
})
