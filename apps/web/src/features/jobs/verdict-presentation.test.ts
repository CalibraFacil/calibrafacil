import { describe, expect, it } from 'vitest'

import type { JobVerdictLevel } from './detail-model'
import { VERDICT_PRESENTATION } from './verdict-presentation'

describe('REQ-SPLIT-2 verdict presentation', () => {
  it('REQ-SPLIT-2 presents every verdict level with a label, description and tone', () => {
    const levels: JobVerdictLevel[] = [
      'conforme',
      'nao_conforme',
      'atencao',
      'incompleto',
      'nao_avaliado',
    ]
    expect(Object.keys(VERDICT_PRESENTATION)).toHaveLength(levels.length)
    expect(Object.keys(VERDICT_PRESENTATION)).toEqual(
      expect.arrayContaining(levels),
    )
    for (const level of levels) {
      const presentation = VERDICT_PRESENTATION[level]
      expect(presentation.label).not.toBe('')
      expect(presentation.description).not.toBe('')
    }
    expect(VERDICT_PRESENTATION.nao_conforme.tone).toBe('critical')
    expect(VERDICT_PRESENTATION.conforme.tone).toBe('ok')
    // Not assessing conformity is the normal state of a method without a
    // tolerance: not a warning.
    expect(VERDICT_PRESENTATION.nao_avaliado.tone).toBe('neutral')
  })
})
