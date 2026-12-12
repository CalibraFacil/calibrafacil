import {
  DECISION_RULE_KINDS,
  decidePoint,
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
  decisionFromMargin,
  decisionRuleKindOf,
  decisionRuleStatementOf,
  normalizeVerdictText,
  pointValueText,
  verdictFromText,
  readingsStepId,
  type BenchStepInput,
} from './bench-model'

const table: MethodInputField = {
  key: 'pontos',
  label: 'Pontos de carga',
  type: 'table',
  required: true,
  phaseBlockKey: 'carga',
  phaseBlockLabel: 'Carga',
  columns: [
    { key: 'valor_padrao', label: 'Valor padrão', type: 'number', unit: 'g' },
    { key: 'antes_1', label: 'Antes 1', type: 'number', phase: 'before' },
    { key: 'apos_1', label: 'Após 1', type: 'number', phase: 'after' },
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
    // The first step not done is the current one.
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
  // Templates declare `reporting.phase`; the runtime type predates it, so it
  // rides along as an extra property.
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

describe('benchPointReadout', () => {
  const formulas = [
    formula('erro_antes', 'primary_result', { phase: 'before' }),
    formula('erro_apos', 'primary_result', { phase: 'after' }),
    formula('u_combinada_apos', 'expanded_uncertainty', {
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
    formula('margem_conformidade_apos', 'conformity_margin', {
      phase: 'after',
    }),
  ]
  const results = {
    erro_antes: { displayValue: '[0,3; 0,4; -]' },
    erro_apos: { displayValue: '[0,005; -0,002; -]' },
    u_combinada_apos: { displayValue: '[0,006; 0,006; -]' },
    incerteza_expandida_apos: { displayValue: '[0,012; 0,013; -]' },
    fator_k_apos: { displayValue: '[2,00; 2,05; -]' },
    margem_conformidade_apos: { displayValue: '[0,033; -0,004; -]' },
  }

  it('shows the point error after adjustment with its U and k, and a conforming margin', () => {
    const readout = benchPointReadout({
      point: { fieldKey: 'pontos', rowIndex: 0 },
      field: table,
      rows,
      formulas,
      results,
      displayUnitFor: unitFor,
    })
    expect(readout).toMatchObject({
      title: 'Ponto 1 · 100 g',
      waiting: false,
      value: { text: '+0,005', unit: 'g' },
      uncertainty: { value: '0,012', unit: 'g', k: '2,00' },
      decision: { tone: 'ok', label: 'Conforme', source: 'margin' },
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
    })
    expect(readout.value?.text).toBe('-0,002')
    expect(readout.decision).toMatchObject({
      tone: 'critical',
      label: 'Não conforme',
      detail: 'margem -0,004 g · U 0,013 g',
    })
  })

  it('reads a guard-band verdict from the method as indeterminate', () => {
    const readout = benchPointReadout({
      point: { fieldKey: 'pontos', rowIndex: 0 },
      field: table,
      rows,
      formulas: [
        ...formulas,
        formula('veredito', 'conformity_verdict', { phase: 'after' }),
      ],
      results: {
        ...results,
        veredito: { displayValue: '[Zona de guarda; OK; -]' },
      },
      displayUnitFor: unitFor,
    })
    expect(readout.decision).toMatchObject({
      tone: 'warning',
      label: 'Indeterminado (zona de guarda)',
      source: 'verdict',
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
    })
    expect(readout).toMatchObject({ waiting: true, title: 'Ponto 3 · 500 g' })
    expect(readout.value).toBeUndefined()
  })

  it('reads values the engine returned as arrays', () => {
    expect(pointValueText({ value: [1.5, 2] }, 1)).toBe('2')
    expect(pointValueText({ error: 'x' }, 0)).toBeNull()
  })
})

describe('decisionRuleStatementOf', () => {
  it('reads the statement the certificate prints, if any', () => {
    expect(
      decisionRuleStatementOf({
        certificateContent: { decisionRuleStatement: ' Aceitação simples ' },
      }),
    ).toBe('Aceitação simples')
    expect(decisionRuleStatementOf({})).toBeNull()
  })
})

describe('verdictFromText (fails toward Indeterminado)', () => {
  it.each([
    // Exact known words, accents, case, hyphens and spacing folded.
    ['Conforme', 'ok', 'Conforme'],
    ['CONFORME', 'ok', 'Conforme'],
    ['  conforme. ', 'ok', 'Conforme'],
    ['Aprovado', 'ok', 'Conforme'],
    ['aprovada', 'ok', 'Conforme'],
    ['Dentro da tolerância', 'ok', 'Conforme'],
    ['Não conforme', 'critical', 'Não conforme'],
    ['NÃO CONFORME', 'critical', 'Não conforme'],
    ['Não-conforme', 'critical', 'Não conforme'],
    ['nao_conforme', 'critical', 'Não conforme'],
    ['Não  conforme', 'critical', 'Não conforme'],
    ['Não–conforme', 'critical', 'Não conforme'],
    ['Inconforme', 'critical', 'Não conforme'],
    ['Não aprovado', 'critical', 'Não conforme'],
    ['Não aprovada', 'critical', 'Não conforme'],
    ['Reprovado', 'critical', 'Não conforme'],
    ['Fora da tolerância', 'critical', 'Não conforme'],
    ['Não conforme condicional', 'critical', 'Não conforme condicional'],
    ['Indeterminado', 'warning', 'Indeterminado (zona de guarda)'],
    ['Zona de guarda', 'warning', 'Indeterminado (zona de guarda)'],
    [
      'Indeterminado (zona de guarda)',
      'warning',
      'Indeterminado (zona de guarda)',
    ],
    ['Conforme condicional', 'warning', 'Conforme condicional'],
    // Unknown or qualified texts are never read as a pass or a fail.
    ['Conforme (fora da zona de guarda)', 'warning', 'Indeterminado'],
    ['Conforme?', 'warning', 'Indeterminado'],
    ['Dentro', 'warning', 'Indeterminado'],
    ['Fora', 'warning', 'Indeterminado'],
    ['OK', 'warning', 'Indeterminado'],
    ['Aprovado com ressalvas', 'warning', 'Indeterminado'],
    ['Não é possível afirmar conformidade', 'warning', 'Indeterminado'],
  ])('"%s" → %s %s', (text, tone, label) => {
    expect(verdictFromText(text)).toMatchObject({ tone, label })
  })

  it('shows an unknown verdict as the method wrote it', () => {
    expect(verdictFromText('Conforme (fora da zona de guarda)').note).toContain(
      '“Conforme (fora da zona de guarda)”',
    )
  })

  it('folds accents, case, hyphens and spaces', () => {
    expect(normalizeVerdictText(' NÃO-Conforme. ')).toBe('nao conforme')
  })
})

describe('decisionFromMargin (the rule approval applies)', () => {
  it.each([
    // [rule, margin, U, label]
    ['simple_acceptance', 0.01, 0.02, 'Conforme'],
    ['simple_acceptance', 0, null, 'Conforme'],
    ['simple_acceptance', -0.01, 0.02, 'Não conforme'],
    // Binary guard band: inside by less than U is a rejection, not a maybe.
    ['guarded_acceptance', 0.03, 0.02, 'Conforme'],
    ['guarded_acceptance', 0.02, 0.02, 'Conforme'],
    ['guarded_acceptance', 0.01, 0.02, 'Não conforme'],
    ['guarded_acceptance', 0.5, null, 'Indeterminado'],
    ['guarded_acceptance', -0.01, 0.02, 'Não conforme'],
    // Non-binary: the four ILAC-G8 4.2.3 outcomes.
    ['non_binary', 0.03, 0.02, 'Conforme'],
    ['non_binary', 0.01, 0.02, 'Conforme condicional'],
    ['non_binary', -0.01, 0.02, 'Não conforme condicional'],
    ['non_binary', -0.03, 0.02, 'Não conforme'],
    // No declared rule: simple acceptance, as approval judges it.
    [null, 0.01, 0.02, 'Conforme'],
    [null, 0.5, null, 'Conforme'],
    [null, -0.01, 0.02, 'Não conforme'],
  ] as const)('%s, m = %s, U = %s → %s', (rule, margin, u, label) => {
    expect(
      decisionFromMargin({ margin, expandedUncertainty: u, rule }).label,
    ).toBe(label)
  })

  it('agrees with decidePoint on every rule, margin and U', () => {
    const expected = {
      pass: { tone: 'ok', label: 'Conforme' },
      conditional_pass: { tone: 'warning', label: 'Conforme condicional' },
      conditional_fail: { tone: 'critical', label: 'Não conforme condicional' },
      fail: { tone: 'critical', label: 'Não conforme' },
      undetermined: { tone: 'warning', label: 'Indeterminado' },
    } as const
    const margins = [-0.05, -0.02, -0.0001, 0, 0.0001, 0.019, 0.02, 0.05]
    const uncertainties = [null, 0, 0.02]
    for (const rule of [...DECISION_RULE_KINDS, null]) {
      for (const margin of margins) {
        for (const u of uncertainties) {
          const official = decidePoint(rule ?? 'simple_acceptance', margin, u)
          const { tone, label } = decisionFromMargin({
            margin,
            expandedUncertainty: u,
            rule,
          })
          expect({ tone, label }).toEqual(expected[official])
        }
      }
    }
  })

  it('explains a guard-band rejection inside the tolerance', () => {
    expect(
      decisionFromMargin({
        margin: 0.01,
        expandedUncertainty: 0.02,
        rule: 'guarded_acceptance',
      }).note,
    ).toContain('banda de guarda rejeita')
  })

  it('says when the method declares no rule', () => {
    expect(
      decisionFromMargin({
        margin: 0.01,
        expandedUncertainty: 0.02,
        rule: null,
      }).note,
    ).toContain('não declara a regra de decisão')
    expect(
      decisionFromMargin({
        margin: 0.01,
        expandedUncertainty: 0.02,
        rule: 'simple_acceptance',
      }).note,
    ).toBeUndefined()
  })
})

describe('the conformity preview on a point', () => {
  const verdictFormulas = [
    formula('erro_apos', 'primary_result', { phase: 'after' }),
    formula('incerteza_expandida_apos', 'expanded_uncertainty', {
      phase: 'after',
      group: 'calibration_result',
    }),
    formula('margem_conformidade_apos', 'conformity_margin', {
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
          { displayValue: value },
        ]),
      ),
      displayUnitFor: unitFor,
      ...extra,
    })

  it('judges an undeclared rule by simple acceptance, as approval does, and says so', () => {
    const readout = read({
      erro_apos: '[0,04]',
      incerteza_expandida_apos: '[0,02]',
      margem_conformidade_apos: '[0,01]',
    })
    expect(readout.decision).toMatchObject({
      tone: 'ok',
      label: 'Conforme',
      source: 'margin',
    })
    expect(readout.decision?.note).toContain('não declara a regra de decisão')
  })

  it('rejects the same margin under a binary guard band', () => {
    const readout = read(
      {
        erro_apos: '[0,04]',
        incerteza_expandida_apos: '[0,02]',
        margem_conformidade_apos: '[0,01]',
      },
      { decisionRule: 'guarded_acceptance' },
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
        margem_conformidade_apos: '[0,01]',
      },
      { decisionRule: 'simple_acceptance' },
    )
    expect(readout.decision).toMatchObject({ tone: 'ok', label: 'Conforme' })
  })

  it('never lets "Não-conforme", "Não aprovado" or "Inconforme" read as conforme', () => {
    for (const text of ['Não-conforme', 'Não aprovado', 'Inconforme']) {
      const readout = benchPointReadout({
        point: { fieldKey: 'pontos', rowIndex: 0 },
        field: table,
        rows,
        formulas: [
          ...verdictFormulas,
          formula('veredito', 'conformity_verdict', { phase: 'after' }),
        ],
        results: {
          erro_apos: { displayValue: '[0,04]' },
          incerteza_expandida_apos: { displayValue: '[0,02]' },
          // A margin that would say conforme: the method's verdict wins.
          margem_conformidade_apos: { displayValue: '[0,5]' },
          veredito: { displayValue: `[${text}]` },
        },
        displayUnitFor: unitFor,
        decisionRule: 'simple_acceptance',
      })
      expect(readout.decision).toMatchObject({
        tone: 'critical',
        label: 'Não conforme',
        source: 'verdict',
      })
    }
  })

  it('keeps the verdict of a method that has no main result for the point', () => {
    const readout = benchPointReadout({
      point: { fieldKey: 'pontos', rowIndex: 0 },
      field: table,
      rows,
      formulas: [formula('veredito', 'conformity_verdict')],
      results: { veredito: { displayValue: '[Não conforme]' } },
      displayUnitFor: unitFor,
    })
    expect(readout.value).toBeUndefined()
    expect(readout.waiting).toBe(false)
    expect(readout.decision).toMatchObject({
      tone: 'critical',
      label: 'Não conforme',
    })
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
        erro_apos: { displayValue: '[0,0412345]' },
        incerteza_expandida_apos: { displayValue: '[0,199444]' },
        fator_k_apos: { displayValue: '[2,428809]' },
        margem_conformidade_apos: { displayValue: '[0,51234]' },
      },
      displayUnitFor: unitFor,
    })
    expect(readout.value?.text).toBe('+0,04')
    expect(readout.uncertainty).toMatchObject({ value: '0,20', k: '2,43' })
    expect(readout.decision?.detail).toBe('margem +0,51 g · U 0,20 g')
  })

  it('prints a value that rounds to zero without a minus sign', () => {
    const readout = read({
      erro_apos: '[-0,0004]',
      incerteza_expandida_apos: '[0,2]',
      margem_conformidade_apos: '[0,0496]',
    })
    expect(readout.value?.text).toBe('0,00')
    expect(readout.decision?.detail).toBe('margem +0,05 g · U 0,20 g')
  })

  it('rounds U in the tens onto its grid', () => {
    const readout = read({
      erro_apos: '[1234,4]',
      incerteza_expandida_apos: '[118]',
      margem_conformidade_apos: '[300]',
    })
    expect(readout.value?.text).toBe('+1230')
    expect(readout.uncertainty?.value).toBe('120')
  })
})

describe('decisionRuleKindOf', () => {
  it('reads the declared rule, and nothing else', () => {
    expect(
      decisionRuleKindOf({
        certificateContent: { decisionRuleKind: 'guarded_acceptance' },
      }),
    ).toBe('guarded_acceptance')
    expect(
      decisionRuleKindOf({ certificateContent: { decisionRuleKind: 'x' } }),
    ).toBeNull()
    expect(decisionRuleKindOf({})).toBeNull()
  })
})
