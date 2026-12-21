import type {
  ConformityPoint,
  ConformityRecord,
  DecisionRule,
  PointDecision,
} from '@calibra-facil/shared/decision-rule'
import { describe, expect, it } from 'vitest'
import { plainDecimalText } from '@calibra-facil/shared/decimal'

import {
  buildAcceptanceItems,
  buildAdjustmentSummaryRows,
  buildApprovedJobRecordModel,
  buildJobReviewModel,
  buildJobVerdictModel,
  buildScopeComplianceWarnings,
  jobCloudCommandTarget,
  formatDate,
  formatDateTime,
  formatExpandedUncertainty,
  formatReviewValue,
  decimalValues,
  reviewColumnDisplayLabel,
} from './detail-model'
import { formatCoverageFactor } from './detail-model/verdict'
import { recordResults } from './detail-model/reported-results'

const ROW = { kind: 'table_row', tableKey: 'pontos_indicacao' }

function phased(
  outputKey: string,
  role: string,
  phase: 'before' | 'after' | null,
  unit?: string,
) {
  return {
    outputKey,
    scope: ROW,
    ...(unit ? { unit } : {}),
    reporting: { role, ...(phase ? { phase } : {}) },
  }
}

const SIMPLE: DecisionRule = {
  kind: 'simple_acceptance',
  specification: 'EMT',
  conformanceProbabilityOnCertificate: false,
}

function decided(decision: PointDecision, margin: string): ConformityPoint {
  return {
    row: 0,
    value: '0',
    lowerLimit: '-1',
    upperLimit: '1',
    expandedUncertainty: '0.02',
    combinedStandardUncertainty: '0.01',
    decision,
    margin,
    distribution: { kind: 'student_t', degreesOfFreedom: 'Infinity' },
    conformanceProbability: '0.9',
    decisionRisk: '0.5',
  }
}

function recordedDecisions(
  tables: Array<['before' | 'after', ConformityPoint]>,
): ConformityRecord {
  return {
    rule: SIMPLE,
    risk: 'false_accept',
    ilacBound: '0.5',
    claimHolds: true,
    tables: tables.map(([phase, point]) => ({
      tableKey: 'pontos_indicacao',
      phase,
      valueKey: 'erro',
      points: [point],
    })),
  }
}

const PHASED_FORMULAS = [
  phased('erro_indicacao_antes', 'primary_result', 'before'),
  phased('erro_indicacao_apos', 'primary_result', 'after'),
  phased('incerteza_expandida_antes', 'expanded_uncertainty', 'before'),
  phased('incerteza_expandida_apos', 'expanded_uncertainty', 'after'),
]

describe('job detail model', () => {
  it('formats dates', () => {
    expect(formatDate(null)).toBe('-')
    expect(formatDate('2026-05-20T10:30:00.000Z')).toContain('20/05/2026')
    expect(formatDateTime('2026-05-20T10:30:00.000Z')).toContain('20/05/2026')
  })

  it('formats review values and numeric coercions', () => {
    expect(formatReviewValue(null, 'g')).toBe('-')
    expect(
      formatReviewValue({
        kind: 'mass_standard_composition',
        targetUnit: 'g',
        label: 'Peso 1 g',
        items: [],
        totals: {
          certifiedValue: 1,
          expandedUncertainty: null,
          maxError: null,
          drift: null,
          buoyancy: null,
        },
        warnings: [],
      }),
    ).toBe('Peso 1 g')
    expect(formatReviewValue(1.25, 'g')).toBe('1,25 g')
    expect(
      decimalValues([[1, '2.5'], 'x', '2,5', 3]).map(plainDecimalText),
    ).toEqual(['1', '2.5', '3'])
  })

  it('builds adjustment summary rows from indication data and results', () => {
    expect(
      buildAdjustmentSummaryRows({
        indicationRows: [
          {
            valor_padrao: '10 g',
            antes_leitura_1: 10.1,
            antes_leitura_2: 10.2,
            antes_leitura_3: 10.3,
            apos_leitura_1: 10,
            apos_leitura_2: 10,
            apos_leitura_3: 10.1,
          },
        ],
        columns: [
          { key: 'valor_padrao', label: 'Padrão', type: 'number' },
          ...['antes_leitura_1', 'antes_leitura_2', 'antes_leitura_3'].map(
            (key) => ({
              key,
              label: key,
              type: 'number' as const,
              role: 'reading',
              phase: 'before',
            }),
          ),
          ...['apos_leitura_1', 'apos_leitura_2', 'apos_leitura_3'].map(
            (key) => ({
              key,
              label: key,
              type: 'number' as const,
              role: 'reading',
              phase: 'after',
            }),
          ),
        ],
        pointKey: 'valor_padrao',
        record: recordResults(
          { formulas: PHASED_FORMULAS },
          {
            erro_indicacao_antes: ['0.2'],
            erro_indicacao_apos: ['0.05'],
            incerteza_expandida_antes: ['0.03'],
            incerteza_expandida_apos: ['0.02'],
          },
        ),
        conformity: recordedDecisions([
          ['before', decided('fail', '-0.1')],
          ['after', decided('pass', '0.2')],
        ]),
        uncertaintyComparable: { before: false, after: true },
      }),
    ).toEqual([
      {
        key: '0-10 g',
        point: '10 g',
        beforeReadings: [10.1, 10.2, 10.3],
        afterReadings: [10, 10, 10.1],
        beforeError: '0.2',
        afterError: '0.05',
        beforeMargin: '-0.1',
        afterMargin: '0.2',
        beforePoint: decided('fail', '-0.1'),
        afterPoint: decided('pass', '0.2'),
        beforeUncertainty: null,
        afterUncertainty: '0.02',
      },
    ])
  })

  it('reads each criterion’s outcome from the recorded execution, never from its text', () => {
    const items = buildAcceptanceItems({
      validations: [
        {
          leftExpression: 'margem_conformidade_antes',
          operator: '>=',
          rightExpression: '0',
          message: 'Antes dentro da tolerância',
          severity: 'error',
        },
        {
          leftExpression: 'maior_desvio_excentricidade_apos',
          operator: '<=',
          rightExpression: 'tolerancia_maxima',
          message: 'Excentricidade dentro da tolerância',
          severity: 'error',
        },
        {
          leftExpression: 'temperatura',
          operator: '<=',
          rightExpression: 'limite',
          message: 'Temperatura próxima do limite',
          severity: 'warning',
        },
      ],
      results: {
        __compiledExecution: {
          acceptanceCriteriaResults: [
            { key: 'criterion_1', passed: true },
            { key: 'criterion_2', passed: false },
          ],
        },
      },
    })

    expect(items).toMatchObject([
      { status: 'ok', message: 'Antes dentro da tolerância' },
      { status: 'error', message: 'Excentricidade dentro da tolerância' },
      { status: 'warning', message: 'Temperatura próxima do limite' },
    ])
  })

  it('builds the review model consumed by the job detail route', () => {
    const model = buildJobReviewModel({
      methodSnapshot: {
        dataFields: [
          {
            key: 'capacity',
            label: 'Capacidade',
            type: 'number',
            source: 'asset_spec',
            assetSpecKey: 'capacity',
            unit: 'g',
          },
          {
            key: 'pontos_indicacao',
            label: 'Pontos de indicação',
            type: 'table',
            tableRole: 'calibration_points',
            pointColumn: 'valor_padrao',
            columns: [
              {
                key: 'valor_padrao',
                label: 'Padrão',
                type: 'number',
                quantityKind: 'reference',
              },
              {
                key: 'antes_leitura_1',
                label: 'Antes 1',
                type: 'number',
                role: 'reading',
                phase: 'before',
              },
              {
                key: 'apos_leitura_1',
                label: 'Após 1',
                type: 'number',
                role: 'reading',
                phase: 'after',
              },
            ],
          },
          {
            key: 'operador',
            label: 'Operador',
            type: 'text',
          },
        ],
        formulas: [
          { outputKey: 'resultado_auxiliar', label: 'Auxiliar' },
          {
            ...phased('erro_indicacao_antes', 'primary_result', 'before'),
            label: 'Erro antes',
          },
          phased('emt_superior_antes', 'tolerance_upper_limit', 'before'),
        ],
        validations: [
          {
            leftExpression: 'margem_conformidade_antes',
            operator: '>=',
            rightExpression: '0',
            message: 'Margem antes',
            severity: 'error',
          },
        ],
      },
      assetSnapshot: {
        specifications: { capacity: 1000 },
      },
      standardsSnapshot: [
        {
          id: 1,
          name: 'Peso padrão',
          certificateNumber: 'CERT',
          calibrationDate: '2026-01-01',
          uncertainty: null,
          uncertaintyUnit: null,
          coverageFactor: 2,
        },
      ],
      data: {
        operador: 'Ana',
        pontos_indicacao: [
          {
            valor_padrao: 10,
            antes_leitura_1: 10.1,
            apos_leitura_1: 10,
          },
        ],
      },
      results: {
        erro_indicacao_antes: [0.2],
        emt_superior_antes: [0.3],
        __conformity: recordedDecisions([['before', decided('pass', '0.1')]]),
        resultado_auxiliar: 5,
        __compiledExecution: {
          acceptanceCriteriaResults: [{ key: 'criterion_1', passed: true }],
        },
      },
      environmentalSnapshot: { withinLimits: false },
    })

    expect(model.reviewHasData).toBe(true)
    expect(model.reviewHasResults).toBe(true)
    expect(model.criticalReviewFields.map((field) => field.key)).toEqual([
      'pontos_indicacao',
    ])
    expect(model.reviewContextItems).toEqual([
      { key: 'capacity', label: 'Capacidade', value: '1000 g' },
      { key: 'operador', label: 'Operador', value: 'Ana' },
    ])
    expect(
      model.orderedReviewFormulas.map((formula) => formula.outputKey),
    ).toEqual([
      'erro_indicacao_antes',
      'emt_superior_antes',
      'resultado_auxiliar',
    ])
    expect(model.adjustmentSummaryRows[0]).toMatchObject({
      point: 10,
      beforeError: '0.2',
      beforeMargin: '0.1',
    })
    expect(model.quickAlertItems).toEqual([
      expect.objectContaining({ status: 'ok', message: 'Margem antes' }),
      expect.objectContaining({
        key: 'environmental-limits',
        status: 'warning',
      }),
    ])
    expect(model.reviewStandards).toHaveLength(1)
  })

  it('builds the approved record model consumed by the approved job component', () => {
    const model = buildApprovedJobRecordModel({
      id: 7,
      publicId: 'job-7',
      jobId: 'JOB-7',
      status: 'APPROVED',
      customerName: 'Cliente',
      assetName: 'Balança',
      assetTag: 'BAL-1',
      serviceName: 'Calibração',
      methodSnapshot: {
        methodId: 1,
        methodName: 'Massa',
        methodVersion: 3,
        dataFields: [
          {
            key: 'capacity',
            label: 'Capacidade',
            type: 'number',
            source: 'asset_spec',
            assetSpecKey: 'capacity',
            unit: 'g',
          },
          {
            key: 'pontos_indicacao',
            label: 'Pontos de indicação',
            type: 'table',
            tableRole: 'calibration_points',
            pointColumn: 'valor_padrao',
          },
          {
            key: 'observacoes',
            label: 'Observações',
            type: 'text',
          },
          {
            key: 'leituras_auxiliares',
            label: 'Leituras auxiliares',
            type: 'table',
          },
        ],
        formulas: [{ outputKey: 'erro', label: 'Erro', unit: 'g' }],
        validations: [
          {
            leftExpression: 'erro',
            operator: '<=',
            rightExpression: 'tolerancia',
            message: 'Erro dentro da tolerância',
            severity: 'error',
          },
        ],
      },
      data: {
        observacoes: 'Sem ressalvas',
        pontos_indicacao: [{ valor_padrao: 10 }],
        leituras_auxiliares: [{ leitura: 1 }],
      },
      results: { erro: 0.01 },
      standardsSnapshot: [],
      assetSnapshot: {
        baseMeasurementUnit: 'g',
        specifications: { capacity: 220 },
      },
      technicianName: 'Técnica',
      approvedBy: 'approver-1',
      approverName: 'Aprovadora',
      approvedAt: '2026-05-20T10:00:00.000Z',
      performedAt: '2026-05-20T09:00:00.000Z',
      createdAt: '2026-05-19T10:00:00.000Z',
    })

    expect(model.approvedContextItems).toEqual([
      { key: 'capacity', label: 'Capacidade', value: '220 g' },
      { key: 'observacoes', label: 'Observações', value: 'Sem ressalvas' },
      expect.objectContaining({ key: 'createdAt', label: 'Criado' }),
      expect.objectContaining({ key: 'performedAt', label: 'Executado' }),
      expect.objectContaining({ key: 'approvedAt', label: 'Aprovado' }),
    ])
    expect(model.measurementFields.map((field) => field.key)).toEqual([
      'pontos_indicacao',
    ])
    expect(model.displayResults?.erro).toBe('0.01')
    expect(model.validations).toEqual([
      expect.objectContaining({ message: 'Erro dentro da tolerância' }),
    ])
  })

  it('formats the worst-case expanded uncertainty of the declared U, as-left first', () => {
    expect(
      formatExpandedUncertainty(
        recordResults(
          {
            formulas: [
              phased(
                'incerteza_expandida_apos',
                'expanded_uncertainty',
                'after',
                'mg',
              ),
              phased(
                'incerteza_expandida_antes',
                'expanded_uncertainty',
                'before',
                'mg',
              ),
            ],
          },
          {
            incerteza_expandida_apos: ['0.4', '0.9', '-0.2'],
            incerteza_expandida_antes: ['5'],
          },
        ),
        () => 'mg',
      ),
    ).toBe('±0,90 mg')
    expect(
      formatExpandedUncertainty(recordResults({}, {}), () => undefined),
    ).toBeNull()
  })

  it('reads U and k by their declared roles, whatever their keys', () => {
    const record = recordResults(
      {
        formulas: [
          phased('qualquer_u', 'expanded_uncertainty', null, 'kg'),
          phased('qualquer_k', 'coverage_factor', null),
        ],
      },
      { qualquer_u: ['0.0012', '0.0031'], qualquer_k: ['2.00', '2.00'] },
    )
    expect(formatExpandedUncertainty(record, (unit) => unit ?? undefined)).toBe(
      '±0,0031 kg',
    )
    expect(formatCoverageFactor(record)).toBe('k = 2,00')
  })

  it('reads nothing from a key named like U when no role is declared', () => {
    const record = recordResults(
      { formulas: [{ outputKey: 'incerteza_expandida_apos', scope: ROW }] },
      { incerteza_expandida_apos: ['0.5'] },
    )
    expect(formatExpandedUncertainty(record, () => undefined)).toBeNull()
  })

  it('derives the approval verdict from criteria and tolerance margins', () => {
    const pointOf = (margin: number | null) =>
      margin === null
        ? null
        : decided(margin >= 0 ? 'pass' : 'fail', String(margin))
    const row = (after: number | null, before: number | null) => ({
      key: `${after}-${before}`,
      point: 10,
      beforeReadings: [],
      afterReadings: [],
      beforeError: null,
      afterError: null,
      beforeMargin: before === null ? null : String(before),
      afterMargin: after === null ? null : String(after),
      beforePoint: pointOf(before),
      afterPoint: pointOf(after),
      beforeUncertainty: null,
      afterUncertainty: null,
    })
    const base = {
      decisionRule: SIMPLE,
      acceptanceItems: [],
      adjustmentSummaryRows: [row(0.2, 0.1), row(0.05, -0.3)],
      reviewHasData: true,
      reviewHasResults: true,
      standardsCount: 2,
      environmentWithinLimits: true,
      expandedUncertainty: '±0.02 g',
    }

    const conforme = buildJobVerdictModel(base)
    expect(conforme.level).toBe('conforme')
    expect(conforme.pointsTotal).toBe(2)
    expect(conforme.pointsWithin).toBe(2)

    expect(
      buildJobVerdictModel({ ...base, reviewHasResults: false }).level,
    ).toBe('incompleto')
    expect(
      buildJobVerdictModel({
        ...base,
        adjustmentSummaryRows: [row(-0.1, 0.2)],
      }).level,
    ).toBe('nao_conforme')
    expect(
      buildJobVerdictModel({
        ...base,
        acceptanceItems: [
          {
            key: 'c1',
            message: 'critério reprovado',
            severity: 'error',
            status: 'error',
          },
        ],
      }).level,
    ).toBe('nao_conforme')
    expect(
      buildJobVerdictModel({ ...base, environmentWithinLimits: false }).level,
    ).toBe('atencao')
    expect(
      buildJobVerdictModel({ ...base, adjustmentSummaryRows: [] }).level,
    ).toBe('nao_avaliado')
  })

  it('blocks cloud commands while the job still has local readings queued', () => {
    expect(jobCloudCommandTarget({ syncState: 'local' })).toEqual({
      synced: true,
      hasPendingLocalChanges: true,
    })
  })

  it('allows cloud commands once the job row is acknowledged', () => {
    expect(jobCloudCommandTarget({ syncState: 'synced' })).toEqual({
      synced: true,
      hasPendingLocalChanges: false,
    })
  })

  it('reports no local changes for a cloud-read job with no sync metadata', () => {
    expect(jobCloudCommandTarget({ id: 1 })).toEqual({
      synced: true,
      hasPendingLocalChanges: false,
    })
    expect(jobCloudCommandTarget(null)).toEqual({
      synced: true,
      hasPendingLocalChanges: false,
    })
  })
})

describe('reviewColumnDisplayLabel', () => {
  it('prefixes the phase for bare reading labels in flat tables', () => {
    expect(
      reviewColumnDisplayLabel({
        key: 'leitura_1',
        label: 'Leitura 1',
        type: 'number',
        phase: 'before',
      }),
    ).toBe('Antes do ajuste · Leitura 1')
    expect(
      reviewColumnDisplayLabel({
        key: 'apos_leitura_1',
        label: 'Leitura 1',
        type: 'number',
        role: 'reading',
        phase: 'after',
      }),
    ).toBe('Após o ajuste · Leitura 1')
  })

  it('names an eccentricity reading by its phase, and never reads the label for one', () => {
    expect(
      reviewColumnDisplayLabel(
        {
          key: 'antes',
          label: 'Antes do ajuste',
          type: 'number',
          role: 'reading',
          phase: 'before',
        },
        'eccentricity',
      ),
    ).toBe('Antes do ajuste')
    expect(
      reviewColumnDisplayLabel({
        key: 'before',
        label: 'Before adjustment',
        type: 'number',
        phase: 'before',
      }),
    ).toBe('Antes do ajuste · Before adjustment')
    expect(
      reviewColumnDisplayLabel({
        key: 'leitura_1',
        label: 'Antes leitura 1',
        type: 'number',
      }),
    ).toBe('Antes leitura 1')
  })

  it('passes through columns without phase metadata', () => {
    expect(
      reviewColumnDisplayLabel({
        key: 'condicao',
        label: 'Condição',
        type: 'text',
      }),
    ).toBe('Condição')
  })
})

describe('buildScopeComplianceWarnings', () => {
  it('returns nothing for a clean PASS or an absent status', () => {
    expect(buildScopeComplianceWarnings(null)).toEqual([])
    expect(
      buildScopeComplianceWarnings({ scopeComplianceStatus: 'PASS' }),
    ).toEqual([])
  })

  it('maps each server finding to a warning item', () => {
    const items = buildScopeComplianceWarnings({
      scopeComplianceStatus: 'U_BELOW_CMC',
      scopeComplianceFindings: [
        { kind: 'u_below_cmc', message: 'Incerteza menor que a CMC em 100 g.' },
        { kind: 'out_of_scope', message: 'Ponto 600 g fora do escopo.' },
      ],
    })
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({
      severity: 'warning',
      status: 'warning',
      message: 'Incerteza menor que a CMC em 100 g.',
    })
  })

  it('falls back to a generic warning when findings are missing', () => {
    const items = buildScopeComplianceWarnings({
      scopeComplianceStatus: 'OUT_OF_SCOPE',
    })
    expect(items).toHaveLength(1)
    expect(items[0]?.message).toContain('fora do escopo da acreditação')
  })

  it('appends scope warnings to quickAlertItems in the review model', () => {
    const model = buildJobReviewModel({
      methodSnapshot: null,
      scopeComplianceStatus: 'U_BELOW_CMC',
      scopeComplianceFindings: [
        { kind: 'u_below_cmc', message: 'Incerteza menor que a CMC.' },
      ],
    })
    expect(
      model.quickAlertItems.some(
        (item) => item.message === 'Incerteza menor que a CMC.',
      ),
    ).toBe(true)
  })
})

describe('buildScopeComplianceWarnings per accrediting body (#416)', () => {
  it('speaks of the seal for Cgcre and of the accreditation for any other body', () => {
    for (const scopeComplianceStatus of [
      'NOT_EVALUATED',
      'NO_SCOPE_LINES',
      'PARTIALLY_EVALUATED',
    ] as const) {
      const [cgcre] = buildScopeComplianceWarnings({ scopeComplianceStatus })
      expect(cgcre?.message).toContain('sem o símbolo de acreditação')
      const [other] = buildScopeComplianceWarnings(
        { scopeComplianceStatus },
        false,
      )
      expect(other?.message).toContain('sem a acreditação')
      expect(other?.message).not.toMatch(/símbolo|selo/)
    }
  })
})

describe('buildScopeComplianceWarnings — NOT_EVALUATED visibility', () => {
  it('warns the signer when the guard could not check anything', () => {
    const items = buildScopeComplianceWarnings({
      scopeComplianceStatus: 'NOT_EVALUATED',
    })
    expect(items).toHaveLength(1)
    expect(items[0]?.message).toContain('não pôde ser verificado')
  })

  it('Q42: a partially evaluated verdict says the seal is withheld and lists the points', () => {
    const items = buildScopeComplianceWarnings({
      scopeComplianceStatus: 'PARTIALLY_EVALUATED',
      scopeComplianceFindings: [
        {
          kind: 'not_evaluated',
          message: 'Ponto 200 g não pôde ser comparado ao escopo.',
        },
      ],
    })
    expect(items).toHaveLength(2)
    expect(items[0]?.message).toContain('sem o símbolo de acreditação')
    expect(items[1]?.message).toContain('não pôde ser comparado')
  })

  it('Q42: a legacy PASS carrying not_evaluated findings is treated as partial', () => {
    const items = buildScopeComplianceWarnings({
      scopeComplianceStatus: 'PASS',
      scopeComplianceFindings: [
        {
          kind: 'not_evaluated',
          message: 'Ponto 200 g não pôde ser comparado ao escopo.',
        },
      ],
    })
    expect(items).toHaveLength(2)
    expect(items[0]?.message).toContain('sem o símbolo de acreditação')
  })

  it('Q42: a unit without scope lines warns that the seal is withheld', () => {
    const items = buildScopeComplianceWarnings({
      scopeComplianceStatus: 'NO_SCOPE_LINES',
    })
    expect(items).toHaveLength(1)
    expect(items[0]?.message).toContain('não tem linhas de escopo')
    expect(items[0]?.message).toContain('sem o símbolo de acreditação')
  })

  it('stays silent on a clean PASS', () => {
    expect(
      buildScopeComplianceWarnings({
        scopeComplianceStatus: 'PASS',
        scopeComplianceFindings: [],
      }),
    ).toEqual([])
  })
})
