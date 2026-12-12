// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { RecordPeek } from './record-peek'
import type { ListPeek } from './use-list-peek'

afterEach(cleanup)

const PEEK: ListPeek['peekProps'] = {
  open: true,
  onOpenChange: () => {},
  onNavigate: () => {},
  onOpenRecord: () => {},
  returnFocus: () => null,
}

const LONG_NAME = 'Dinamômetro Kratos SF-500 com célula de carga de 5 kN'

describe('RecordPeek', () => {
  it('labels every stage in a list, with the next step under the current one (P1)', () => {
    render(
      <RecordPeek
        peek={PEEK}
        title="CAL-2026-0130"
        stagesLabel="Etapas da calibração"
        stages={[
          { id: 'a', label: 'Execução', state: 'done' },
          { id: 'b', label: 'Revisão', state: 'current' },
          { id: 'c', label: 'Emissão', state: 'todo' },
        ]}
        next={{ sentence: 'Próximo: revisão técnica por um aprovador' }}
      />,
    )
    const stages = screen.getByRole('group', { name: 'Etapas da calibração' })
    expect(stages.getAttribute('data-variant')).toBe('list')
    const current = within(stages)
      .getAllByRole('listitem')
      .find((item) => item.getAttribute('aria-current') === 'step')
    expect(current?.textContent).toContain('Revisão')
    expect(current?.textContent).toContain(
      'Próximo: revisão técnica por um aprovador',
    )
  })

  it('shows long values in full-width rows and short ones in a block, never truncated (P2)', () => {
    render(
      <RecordPeek
        peek={PEEK}
        title="CAL-2026-0130"
        fieldsLabel="Dados da calibração"
        fields={[
          { id: 'asset', label: 'Instrumento', value: LONG_NAME },
          {
            id: 'tag',
            label: 'Tag',
            value: 'CPS-BAL-002',
            mono: true,
            short: true,
          },
          { id: 'due', label: 'Prazo', value: null, short: true },
        ]}
      />,
    )
    const fields = screen.getByRole('region', { name: 'Dados da calibração' })
    const value = within(fields).getByText(LONG_NAME)
    expect(value.className).not.toContain('truncate')
    expect(value.className).toContain('line-clamp-2')
    expect(within(fields).getByText('CPS-BAL-002').className).toContain(
      'font-mono',
    )
    expect(within(fields).getByText('não informado')).toBeTruthy()
  })
})
