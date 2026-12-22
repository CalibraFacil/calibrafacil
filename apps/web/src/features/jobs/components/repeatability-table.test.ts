import { describe, expect, it } from 'vitest'

import { buildRepeatabilityGroups } from './repeatability-table'
import type { ReviewMethodColumn } from '../detail-model'

function reading(
  key: string,
  label: string,
  phase: 'before' | 'after',
): ReviewMethodColumn {
  return { key, label, type: 'number', unit: 'g', role: 'reading', phase }
}

const columns: ReviewMethodColumn[] = [
  { key: 'condicao', label: 'Condição', type: 'text', role: 'condition' },
  reading('leitura_1', 'Antes leitura 1', 'before'),
  reading('leitura_2', 'Antes leitura 2', 'before'),
  reading('apos_leitura_1', 'Após leitura 1', 'after'),
  reading('apos_leitura_2', 'Após leitura 2', 'after'),
]

describe('buildRepeatabilityGroups', () => {
  it('transposes wide before/after readings into per-condition reading rows', () => {
    const groups = buildRepeatabilityGroups(columns, [
      {
        condicao: '1000 kg',
        leitura_1: 999,
        leitura_2: 998,
        apos_leitura_1: 1000,
        apos_leitura_2: 1001,
      },
    ])

    expect(groups).toHaveLength(1)
    const [group] = groups
    expect(group.conditionLabel).toBe('Condição')
    expect(group.condition).toBe('1000 kg')
    expect(group.readings).toEqual([
      { label: 'Leitura 1', before: 999, after: 1000 },
      { label: 'Leitura 2', before: 998, after: 1001 },
    ])
  })

  it('produces one group per condition row', () => {
    const groups = buildRepeatabilityGroups(columns, [
      { condicao: '500 kg', leitura_1: 500, apos_leitura_1: 500 },
      { condicao: '1000 kg', leitura_1: 999, apos_leitura_1: 1000 },
    ])

    expect(groups.map((group) => group.condition)).toEqual([
      '500 kg',
      '1000 kg',
    ])
  })

  it('reads the declared roles and phases, whatever the columns are called', () => {
    const phaseColumns: ReviewMethodColumn[] = [
      { key: 'load', label: 'Load', type: 'text', role: 'condition' },
      { key: 'note', label: 'Note', type: 'text' },
      reading('first', 'Reading', 'before'),
      { key: 'temperature', label: 'Temperature', type: 'number', unit: '°C' },
      reading('second', 'Reading', 'after'),
    ]

    const [group] = buildRepeatabilityGroups(phaseColumns, [
      { load: '1000 kg', note: 'x', first: 999, temperature: 20, second: 1000 },
    ])

    expect(group.conditionLabel).toBe('Load')
    expect(group.condition).toBe('1000 kg')
    expect(group.readings).toEqual([
      { label: 'Leitura 1', before: 999, after: 1000 },
    ])
  })

  it('ignores non-record and empty values', () => {
    expect(buildRepeatabilityGroups(columns, null)).toEqual([])
    expect(buildRepeatabilityGroups(columns, [null, 'x', 42])).toEqual([])
  })
})
