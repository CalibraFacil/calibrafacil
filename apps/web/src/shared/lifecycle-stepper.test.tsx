// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { LifecycleStepper } from './lifecycle-stepper'

const STAGES = [
  { value: 'a', label: 'Aberta' },
  { value: 'b', label: 'Investigação' },
  { value: 'c', label: 'Fechada' },
] as const

describe('LifecycleStepper', () => {
  afterEach(cleanup)

  it('marks the stages behind the record done, the current one as the step and the rest pending', () => {
    render(<LifecycleStepper stages={STAGES} current="b" aria-label="Etapas" />)
    const items = screen.getAllByRole('listitem')
    expect(items[0]?.textContent).toContain('(concluída)')
    expect(items[1]?.getAttribute('aria-current')).toBe('step')
    expect(items[1]?.textContent).toContain('(etapa atual)')
    expect(items[2]?.textContent).toContain('(pendente)')
  })

  it('marks every stage done once the record is complete', () => {
    render(
      <LifecycleStepper
        stages={STAGES}
        current="c"
        complete
        aria-label="Etapas"
      />,
    )
    for (const item of screen.getAllByRole('listitem')) {
      expect(item.textContent).toContain('(concluída)')
      expect(item.getAttribute('aria-current')).toBeNull()
    }
  })
})
