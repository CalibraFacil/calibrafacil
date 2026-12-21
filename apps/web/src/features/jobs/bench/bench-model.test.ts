import {
  DECISION_RULE_KINDS,
  decidePoint,
  type DecisionRule,
  type PointDecision,
} from '@calibra-facil/shared/decision-rule'
import { describe, expect, it } from 'vitest'

import type {
  MethodFormula,
  MethodInputField,
} from '@/features/methods/runtime/types'
import {
  BENCH_ELEMENT,
  BENCH_STEP,
  benchGateSummary,
  benchIncompletePoints,
  benchPointGroups,
  benchPointReadout,
  benchSubmitChecklist,
  buildBenchSteps,
  decisionRuleSummary,
  pointDecisionView,
  pointValueText,
  readingsStepId,
  type BenchStepInput,
} from './bench-model'

const table: MethodInputField = {
  key: 'pontos',
  label: 'Pontos de carga',
  type: 'table',
  tableRole: 'calibration_points',
  pointColumn: 'valor_padrao',
  required: true,
  phaseBlockKey: 'carga',
  phaseBlockLabel: 'Carga',
  columns: [
    {
      key: 'valor_padrao',
      label: 'Valor padrão',
      type: 'number',
      unit: 'g',
      quantityKind: 'reference',
    },
    {
      key: 'antes_1',
      label: 'Antes 1',
      type: 'number',
      role: 'reading',
      phase: 'before',
    },
    {
      key: 'apos_1',
      label: 'Após 1',
      type: 'number',
      role: 'reading',
      phase: 'after',
    },
    { key: 'nota', label: 'Nota', type: 'text' },
  ],
}

const phases = (
  mode: 'before_and_after' | 'before_only' | 'not_performed',
) => ({
  blocks: { carga: { mode, reason: null } },
})

const rows = [
  { valor_padrao: 100, antes_1: 100.1, apos_1: 100.0 },
  { valor_padrao: 200, antes_1: 200.2, apos_1: '' },
  { valor_padrao: 500, antes_1: '', apos_1: '' },
]

describe('benchPointGroups', () => {
  it('counts a point complete when every reading of an active phase holds a value', () => {
    const [group] = benchPointGroups({
      fields: [table],
      formData: { pontos: rows },
      calibrationPhases: phases('before_and_after'),
      missingPhaseReasons: [],
    })
    expect(group).toMatchObject({
      fieldKey: 'pontos',
      total: 3,
      complete: 1,
      firstIncompleteRow: 1,
      missingReason: false,
    })
  })

  it('ignores the columns of a phase that is not performed, and text notes', () => {
    const [group] = benchPointGroups({
      fields: [table],
      formData: { pontos: rows },
      calibrationPhases: phases('before_only'),
      missingPhaseReasons: [],
    })
    expect(group?.complete).toBe(2)
    expect(group?.firstIncompleteRow).toBe(2)
  })

  it('has no points to fill in a block not performed, and flags a missing reason', () => {
    const [group] = benchPointGroups({
      fields: [table],
      formData: { pontos: rows },
      calibrationPhases: phases('not_performed'),
      missingPhaseReasons: [{ key: 'carga', label: 'Carga' }],
    })
    expect(group).toMatchObject({ total: 0, complete: 0, missingReason: true })
  })
})

function stepInput(overrides: Partial<BenchStepInput> = {}): BenchStepInput {
  return {
    isEditable: true,
    performedAt: '',
    performedAtField: 'performedAt',
    locationDone: true,
    selectedStandardCount: 1,
    standardProblemCount: 0,
    missingAssetSpecCount: 0,
    environment: { done: true, warnings: [], summary: '20,1 °C · 48 %UR' },
    pointGroups: benchPointGroups({
      fields: [table],
      formData: { pontos: rows },
      calibrationPhases: phases('before_and_after'),
      missingPhaseReasons: [],
    }),
    scalarReadings: null,
    result: { formulaCount: 3, awaitingCount: 1, alertCount: 0 },
    canSubmit: false,
    blockedReason: 'informe a data da calibração.',
    submitted: false,
    ...overrides,
  }
}

describe('buildBenchSteps', () => {
  it('lists the phases in order, one readings step per table', () => {
    const steps = buildBenchSteps(stepInput(), null)
    expect(steps.map((step) => step.id)).toEqual([
      BENCH_STEP.preparation,
      BENCH_STEP.environment,
      readingsStepId('pontos'),
      BENCH_STEP.result,
      BENCH_STEP.submit,
    ])
  })

  it('says what preparation lacks without calling an empty date blocked', () => {
    const [preparation] = buildBenchSteps(stepInput(), null)
    expect(preparation).toMatchObject({ state: 'current', hint: 'Falta: data' })
  })

  it('blocks preparation on a typed date the rules refuse', () => {
    const [preparation] = buildBenchSteps(
      stepInput({ performedAt: '2030-01-01' }),
      null,
    )
    expect(preparation).toMatchObject({
      state: 'blocked',
      hint: 'Corrija a data da calibração',
    })
  })

  it('shows the point progress, and the submit blocker as text', () => {
    const steps = buildBenchSteps(stepInput(), BENCH_STEP.result)
    expect(steps[2]).toMatchObject({
      state: 'todo',
      hint: '1 de 3 pontos completos',
    })
    expect(steps[3]).toMatchObject({
      state: 'current',
      hint: 'Aguardando leituras',
    })
    expect(steps[4]).toMatchObject({
      state: 'blocked',
      hint: 'Informe a data da calibração',
    })
  })

  it('keeps a done step done when it is the one in view', () => {
    const steps = buildBenchSteps(stepInput(), BENCH_STEP.environment)
    expect(steps[1]?.state).toBe('done')
  })

  it('treats an environment out of limits as an alert, not a blocker', () => {
    const [, environment] = buildBenchSteps(
      stepInput({
        environment: {
          done: false,
          warnings: ['Temperatura fora da faixa'],
          summary: '30 °C',
        },
      }),
      BENCH_STEP.preparation,
    )
    expect(environment).toMatchObject({
      state: 'todo',
      hint: 'Fora do limite · 30 °C',
    })
  })
})

describe('benchGateSummary', () => {
  it('reads "Pontos 1/3 · Ambiente ✓ · Padrões !"', () => {
    expect(
      benchGateSummary({
        pointGroups: stepInput().pointGroups,
        scalarReadings: null,
        environmentDone: true,
        environmentWarningCount: 0,
        selectedStandardCount: 1,
        standardProblemCount: 1,
        alertCount: 2,
      }),
    ).toEqual({
      progress: { label: 'Pontos', done: 1, total: 3 },
      environment: 'ok',
      standards: 'warning',
      alertCount: 2,
    })
  })
})

describe('benchSubmitChecklist', () => {
  it('itemises what blocks the submit, each pointing at its cell or step', () => {
    const items = benchSubmitChecklist({
      performedAt: '',
      performedAtField: 'performedAt',
      missingAssetSpecLabels: ['Resolução'],
      locationDone: false,
      missingPhaseReasons: [{ key: 'carga', label: 'Carga' }],
      pointGroups: [],
      fields: [
        table,
        {
          key: 'carga_max',
          label: 'Carga máxima',
          type: 'number',
          required: true,
        },
      ],
      formData: {},
      calibrationPhases: phases('not_performed'),
    })
    expect(items.map((item) => [item.id, item.target])).toEqual([
      [
        'date',
        {
          kind: 'step',
          stepId: BENCH_STEP.preparation,
          elementId: BENCH_ELEMENT.date,
        },
      ],
      [
        'asset-specs',
        {
          kind: 'step',
          stepId: BENCH_STEP.preparation,
          elementId: BENCH_ELEMENT.assetSpecs,
        },
      ],
      [
        'location',
        {
          kind: 'step',
          stepId: BENCH_STEP.preparation,
          elementId: BENCH_ELEMENT.location,
        },
      ],
      [
        'phase-reason-carga',
        { kind: 'point', fieldKey: 'pontos', rowIndex: null },
      ],
      [
        'field-carga_max',
        { kind: 'point', fieldKey: 'carga_max', rowIndex: null },
      ],
    ])
  })

  it('lists incomplete points starting at the first one', () => {
    expect(benchIncompletePoints(stepInput().pointGroups)).toEqual([
      expect.objectContaining({
        label: 'Pontos de carga: 2 pontos incompletos',
        target: { kind: 'point', fieldKey: 'pontos', rowIndex: 1 },
      }),
    ])
  })
})

const rowScope = { kind: 'table_row' as const, tableKey: 'pontos' }
type Reporting = NonNullable<MethodFormula['reporting']>
function formula(
  outputKey: string,
  role: Reporting['role'],
  extra: {
    phase?: 'before' | 'after'
    group?: Reporting['group']
    unit?: string
  } = {},
): MethodFormula {
  const reporting = { role, group: extra.group, phase: extra.phase }
  return {
    outputKey,
    expression: '0',
    scope: rowScope,
    unit: 'unit' in extra ? extra.unit : 'g',
    label: outputKey,
    reporting,
  }
}

const unitFor = (unit?: string | null) => unit ?? undefined

const SPEC = {
  specification: 'EMT',
  conformanceProbabilityOnCertificate: false,
}
const SIMPLE: DecisionRule = { kind: 'simple_acceptance', ...SPEC }
const GUARDED: DecisionRule = {
  kind: 'guarded_acceptance',
  guardBand: { basis: 'ilac_g8', multiplier: '1' },
  ...SPEC,
}

function shown(displayValue: string) {
  const displayValues = displayValue
    .slice(1, -1)
    .split(';')
    .map((part) => part.trim())
  const value = displayValues.map((part) =>
    part === '-' ? '' : part.replace(',', '.'),
  )
  return { displayValue, displayValues, value }
}

describe('benchPointReadout', () => {
  const formulas = [
    formula('erro_antes', 'primary_result', { phase: 'before' }),
    formula('erro_apos', 'primary_result', { phase: 'after' }),
    formula('u_combinada_apos', 'combined_standard_uncertainty', {
      phase: 'after',
      group: 'uncertainty_budget',
    }),
    formula('incerteza_expandida_apos', 'expanded_uncertainty', {
      phase: 'after',
      group: 'calibration_result',
    }),
    formula('fator_k_apos', 'coverage_factor', {
      phase: 'after',
      unit: undefined,
    }),
    formula('emt_inferior_apos', 'tolerance_lower_limit', {
      phase: 'after',
    }),
    formula('emt_superior_apos', 'tolerance_upper_limit', {
      phase: 'after',
    }),
  ]
  const results = {
    erro_antes: shown('[0,3; 0,4; -]'),
    erro_apos: shown('[0,005; -0,002; -]'),
    u_combinada_apos: shown('[0,006; 0,006; -]'),
    incerteza_expandida_apos: shown('[0,012; 0,013; -]'),
    fator_k_apos: shown('[2,00; 2,05; -]'),
    emt_inferior_apos: shown('[-0,038; 0,002; -]'),
    emt_superior_apos: shown('[0,038; 0,1; -]'),
  }

  it('shows the point error after adjustment with its U and k, and a conforming margin', () => {
    const readout = benchPointReadout({
      point: { fieldKey: 'pontos', rowIndex: 0 },
      field: table,
      rows,
      formulas,
      results,
      displayUnitFor: unitFor,
      decisionRule: SIMPLE,
    })
    expect(readout).toMatchObject({
      title: 'Ponto 1 · 100,000 g',
      waiting: false,
      value: { text: '+0,005', unit: 'g' },
      uncertainty: { value: '0,012', unit: 'g', k: '2,00' },
      decision: { tone: 'ok', label: 'Conforme' },
    })
    expect(readout.budget.map((row) => row.key)).toEqual(['u_combinada_apos'])
  })

  it('calls a negative margin não conforme', () => {
    const readout = benchPointReadout({
      point: { fieldKey: 'pontos', rowIndex: 1 },
      field: table,
      rows,
      formulas,
      results,
      displayUnitFor: unitFor,
      decisionRule: SIMPLE,
    })
    expect(readout.value?.text).toBe('-0,002')
    expect(readout.decision).toMatchObject({
      tone: 'critical',
      label: 'Não conforme',
      detail: 'margem -0,004 g · U 0,013 g',
    })
  })

  it('waits for readings on a point with no computed values', () => {
    const readout = benchPointReadout({
      point: { fieldKey: 'pontos', rowIndex: 2 },
      field: table,
      rows,
      formulas,
      results,
      displayUnitFor: unitFor,
      decisionRule: SIMPLE,
    })
    expect(readout).toMatchObject({ waiting: true, title: 'Ponto 3 · 500 g' })
    expect(readout.value).toBeUndefined()
  })

  it('reads values the engine returned as arrays', () => {
    expect(pointValueText({ value: ['1.5', '2'] }, 1)).toBe('2')
    expect(pointValueText(shown('[0,000024; -0,01; 0]'), 1)).toBe('-0,01')
    expect(
      pointValueText(
        { displayValue: '[0,000024; -0,01]', value: ['0.000024', '-0.01'] },
        1,
      ),
    ).toBe('-0,01')
    expect(pointValueText({ error: 'x' }, 0)).toBeNull()
  })
})

describe('pointDecisionView (the decision approval records)', () => {
  it('labels each decision of the shared rule and adds the conformance probability', () => {
    const expected: Record<PointDecision, { tone: string; label: string }> = {
      pass: { tone: 'ok', label: 'Conforme' },
      conditional_pass: { tone: 'warning', label: 'Conforme condicional' },
      conditional_fail: { tone: 'critical', label: 'Não conforme condicional' },
      fail: { tone: 'critical', label: 'Não conforme' },
      undetermined: { tone: 'warning', label: 'Indeterminado' },
    }
    for (const kind of DECISION_RULE_KINDS) {
      const rule: DecisionRule =
        kind === 'simple_acceptance' ? SIMPLE : { ...GUARDED, kind }
      for (const value of [
        '-0.06',
        '-0.05',
        '-0.04',
        '0',
        '0.03',
        '0.041',
        '0.06',
      ]) {
        const decision = decidePoint(rule, {
          value,
          lower: '-0.05',
          upper: '0.05',
          expandedUncertainty: '0.01',
        })
        const { tone, label } = pointDecisionView({ decision, rule })
        expect({ tone, label }).toEqual(expected[decision])
      }
    }
    expect(
      pointDecisionView({
        decision: 'pass',
        rule: GUARDED,
        conformanceProbability: '0.97590',
      }).note,
    ).toBe('Probabilidade de conformidade 97,6 %.')
  })

  it('explains a guard-band rejection inside the tolerance', () => {
    expect(
      pointDecisionView({ decision: 'fail', rule: GUARDED }).note,
    ).toContain('banda de guarda rejeita')
  })

  it('decides nothing when the method declares no rule', () => {
    expect(pointDecisionView({ decision: 'pass', rule: null })).toMatchObject({
      tone: 'neutral',
      label: 'Sem regra de decisão',
    })
  })

  it('names the rule with its multiplier and where the multiplier comes from', () => {
    expect(decisionRuleSummary(SIMPLE)).toBe(
      'Aceitação simples (sem banda de guarda)',
    )
    expect(decisionRuleSummary(GUARDED)).toContain(
      'w = 1 × U (valor da ILAC-G8)',
    )
    expect(
      decisionRuleSummary({
        ...GUARDED,
        guardBand: { basis: 'customer_agreed', multiplier: '0.5' },
      }),
    ).toContain('w = 0,5 × U (acordado com o cliente)')
  })
})

describe('the conformity preview on a point', () => {
  const verdictFormulas = [
    formula('erro_apos', 'primary_result', { phase: 'after' }),
    formula('incerteza_expandida_apos', 'expanded_uncertainty', {
      phase: 'after',
      group: 'calibration_result',
    }),
    formula('emt_inferior_apos', 'tolerance_lower_limit', {
      phase: 'after',
    }),
    formula('emt_superior_apos', 'tolerance_upper_limit', {
      phase: 'after',
    }),
  ]
  const read = (
    displayValues: Record<string, string>,
    extra: Partial<Parameters<typeof benchPointReadout>[0]> = {},
  ) =>
    benchPointReadout({
      point: { fieldKey: 'pontos', rowIndex: 0 },
      field: table,
      rows,
      formulas: verdictFormulas,
      results: Object.fromEntries(
        Object.entries(displayValues).map(([key, value]) => [
          key,
          shown(value),
        ]),
      ),
      displayUnitFor: unitFor,
      ...extra,
    })

  it('decides nothing while the method declares no rule, and says so', () => {
    const readout = read({
      erro_apos: '[0,04]',
      incerteza_expandida_apos: '[0,02]',
      emt_inferior_apos: '[-0,05]',
      emt_superior_apos: '[0,05]',
    })
    expect(readout.decision).toMatchObject({
      tone: 'neutral',
      label: 'Sem regra de decisão',
    })
  })

  it('rejects the same margin under a binary guard band', () => {
    const readout = read(
      {
        erro_apos: '[0,04]',
        incerteza_expandida_apos: '[0,02]',
        emt_inferior_apos: '[-0,05]',
        emt_superior_apos: '[0,05]',
      },
      { decisionRule: GUARDED },
    )
    expect(readout.decision).toMatchObject({
      tone: 'critical',
      label: 'Não conforme',
    })
  })

  it('says conforme on the same margin under simple acceptance', () => {
    const readout = read(
      {
        erro_apos: '[0,04]',
        incerteza_expandida_apos: '[0,02]',
        emt_inferior_apos: '[-0,05]',
        emt_superior_apos: '[0,05]',
      },
      { decisionRule: SIMPLE },
    )
    expect(readout.decision).toMatchObject({ tone: 'ok', label: 'Conforme' })
  })

  it('rounds U to two significant figures and the error to its place, as the certificate prints', () => {
    const readout = benchPointReadout({
      point: { fieldKey: 'pontos', rowIndex: 0 },
      field: table,
      rows,
      formulas: [
        ...verdictFormulas,
        formula('fator_k_apos', 'coverage_factor', {
          phase: 'after',
          unit: undefined,
        }),
      ],
      results: {
        erro_apos: shown('[0,0412345]'),
        incerteza_expandida_apos: shown('[0,199444]'),
        fator_k_apos: shown('[2,428809]'),
        emt_inferior_apos: shown('[-0,55345]'),
        emt_superior_apos: shown('[0,55345]'),
      },
      displayUnitFor: unitFor,
      decisionRule: SIMPLE,
    })
    expect(readout.value?.text).toBe('+0,04')
    expect(readout.uncertainty).toMatchObject({ value: '0,20', k: '2,43' })
    expect(readout.decision?.detail).toBe('margem +0,51 g · U 0,20 g')
  })

  it('prints a value that rounds to zero without a minus sign', () => {
    const readout = read(
      {
        erro_apos: '[-0,0004]',
        incerteza_expandida_apos: '[0,2]',
        emt_inferior_apos: '[-0,05]',
        emt_superior_apos: '[0,05]',
      },
      { decisionRule: SIMPLE },
    )
    expect(readout.value?.text).toBe('0,00')
    expect(readout.decision?.detail).toBe('margem +0,05 g · U 0,20 g')
  })

  it('rounds U in the tens onto its grid', () => {
    const readout = read({
      erro_apos: '[1234,4]',
      incerteza_expandida_apos: '[118]',
      emt_inferior_apos: '[-1534,4]',
      emt_superior_apos: '[1534,4]',
    })
    expect(readout.value?.text).toBe('+1230')
    expect(readout.uncertainty?.value).toBe('120')
  })
})
