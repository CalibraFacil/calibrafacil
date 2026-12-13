import { describe, expect, it } from 'vitest'

import { setFormatLocale } from '@calibra-facil/shared/format'

import {
  parseCapaForm,
  dateToDayString,
  dayStringToDate,
  parseImpactAssessmentForm,
  parseNonConformanceForm,
  type CapaFormData,
  type ImpactAssessmentFormData,
} from './forms'

describe('quality feature forms', () => {
  it('builds and validates non-conformance create payloads', () => {
    const result = parseNonConformanceForm(
      {
        type: 'work',
        description: 'Resultado fora do critério de aceitação',
        jobId: '42',
      },
      // A date picker hands back the chosen day at local midnight.
      new Date(2026, 4, 20),
      '14:35',
    )

    expect(result).toMatchObject({
      success: true,
      data: {
        type: 'work',
        description: 'Resultado fora do critério de aceitação',
        jobId: 42,
      },
    })
    // 14:35 on the day picked, in the user's own time zone.
    expect(result.success && result.data.detectedAt).toBe(
      new Date(2026, 4, 20, 14, 35).toISOString(),
    )
  })

  it('accepts the §7.10 out_of_tolerance non-conformance type', () => {
    const result = parseNonConformanceForm(
      {
        type: 'out_of_tolerance',
        description: 'Resultado como encontrado fora de tolerância',
        jobId: '',
      },
      new Date('2026-05-20T00:00:00.000Z'),
      '10:00',
    )

    expect(result).toMatchObject({
      success: true,
      data: {
        type: 'out_of_tolerance',
        description: 'Resultado como encontrado fora de tolerância',
      },
    })
  })

  it('maps non-conformance schema issues to route form fields', () => {
    const result = parseNonConformanceForm(
      {
        type: 'equipment',
        description: 'curta',
        jobId: '',
      },
      new Date('2026-05-20T00:00:00.000Z'),
      '09:00',
    )

    expect(result).toEqual({
      success: false,
      message: 'Descrição deve ter pelo menos 10 caracteres',
      fieldErrors: [
        {
          field: 'description',
          message: 'Descrição deve ter pelo menos 10 caracteres',
        },
      ],
    })
  })

  it('builds and validates CAPA create payloads', () => {
    const form = validCapaForm()
    const result = parseCapaForm(
      form,
      new Date('2026-05-20T00:00:00.000Z'),
      new Date('2026-06-20T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: true,
      data: {
        title: form.title,
        description: form.description,
        source: 'nc_detection',
        type: 'corrective',
        severity: 'minor',
        category: 'procedure',
        actionPlan: form.actionPlan,
        responsibleId: 'user-1',
      },
    })
  })

  it('names each missing day on its own picker, alongside the other refused fields', () => {
    const result = parseCapaForm(
      { ...validCapaForm(), actionPlan: 'curto' },
      undefined,
      undefined,
    )

    expect(result).toEqual({
      success: false,
      message: 'Informe a data de detecção',
      fieldErrors: [
        { field: 'detectionDate', message: 'Informe a data de detecção' },
        { field: 'dueDate', message: 'Informe o prazo' },
        {
          field: 'actionPlan',
          message: 'Plano de ação deve ter pelo menos 10 caracteres',
        },
      ],
    })
    expect(
      parseCapaForm(
        validCapaForm(),
        new Date('2026-05-20T00:00:00.000Z'),
        undefined,
      ),
    ).toMatchObject({
      success: false,
      fieldErrors: [{ field: 'dueDate', message: 'Informe o prazo' }],
    })
  })

  it('maps CAPA schema issues to route form fields', () => {
    const result = parseCapaForm(
      {
        ...validCapaForm(),
        actionPlan: 'curto',
        responsibleId: '',
      },
      new Date('2026-05-20T00:00:00.000Z'),
      new Date('2026-06-20T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: false,
      message: 'Plano de ação deve ter pelo menos 10 caracteres',
      fieldErrors: [
        {
          field: 'actionPlan',
          message: 'Plano de ação deve ter pelo menos 10 caracteres',
        },
        {
          field: 'responsibleId',
          message: 'Responsável é obrigatório',
        },
      ],
    })
  })
  it('builds and validates §7.10 impact assessment payloads', () => {
    const result = parseImpactAssessmentForm({
      ...emptyImpactAssessmentForm(),
      deviationSummary: 'Desvio de +0.02 mm no ponto de 25 mm, como encontrado',
      deviationMagnitude: '0.02',
      customerTolerance: '0.5',
      toleranceUnit: 'mm',
      affectedFrom: '2026-01-05',
      affectedTo: '2026-06-01',
      items: [
        {
          description: 'Lote de blocos padrão classe 1',
          disposition: 'recheck',
          note: 'Reavaliar contra padrão de referência',
        },
        {
          description: 'Medições de rotina em linha',
          disposition: 'no_impact',
          note: '',
        },
      ],
      conclusion: 'no_significant_impact',
      correctiveActionNote: 'Ajuste do padrão de trabalho realizado',
    })

    expect(result).toMatchObject({
      success: true,
      data: {
        deviationSummary:
          'Desvio de +0.02 mm no ponto de 25 mm, como encontrado',
        deviationMagnitude: 0.02,
        customerTolerance: 0.5,
        toleranceUnit: 'mm',
        affectedFrom: '2026-01-05',
        affectedTo: '2026-06-01',
        items: [
          {
            description: 'Lote de blocos padrão classe 1',
            disposition: 'recheck',
            note: 'Reavaliar contra padrão de referência',
          },
          {
            description: 'Medições de rotina em linha',
            disposition: 'no_impact',
          },
        ],
        conclusion: 'no_significant_impact',
        correctiveActionNote: 'Ajuste do padrão de trabalho realizado',
      },
    })
  })

  it('omits optional impact assessment fields left blank', () => {
    const result = parseImpactAssessmentForm({
      ...emptyImpactAssessmentForm(),
      deviationSummary: 'Desvio pontual acima do critério de aceitação',
    })

    expect(result).toMatchObject({ success: true })
    if (result.success) {
      expect(result.data.deviationMagnitude).toBeUndefined()
      expect(result.data.customerTolerance).toBeUndefined()
      expect(result.data.affectedFrom).toBeUndefined()
      expect(result.data.conclusion).toBeUndefined()
      expect(result.data.items).toEqual([])
    }
  })

  it('reads the deviation and tolerance as pt-BR numbers and sends the same numbers', () => {
    const result = parseImpactAssessmentForm({
      ...emptyImpactAssessmentForm(),
      deviationSummary: 'Desvio de +0,02 mm no ponto de 25 mm',
      deviationMagnitude: '0,02',
      customerTolerance: '1.000,5',
    })
    expect(result).toMatchObject({
      success: true,
      data: { deviationMagnitude: 0.02, customerTolerance: 1000.5 },
    })
  })

  it('names the number that is not a number, ambiguous or not positive', () => {
    const base = {
      ...emptyImpactAssessmentForm(),
      deviationSummary: 'Desvio de +0,02 mm no ponto de 25 mm',
    }
    expect(
      parseImpactAssessmentForm({ ...base, deviationMagnitude: 'abc' }),
    ).toMatchObject({
      success: false,
      fieldErrors: [
        { field: 'deviationMagnitude', message: '“abc” não é um número' },
      ],
    })
    const ambiguous = parseImpactAssessmentForm({
      ...base,
      customerTolerance: '1.000',
    })
    expect(ambiguous).toMatchObject({
      success: false,
      fieldErrors: [{ field: 'customerTolerance' }],
    })
    expect(!ambiguous.success && ambiguous.fieldErrors[0]?.message).toMatch(
      /ambíguo/,
    )
    expect(
      parseImpactAssessmentForm({ ...base, deviationMagnitude: '0' }),
    ).toMatchObject({
      success: false,
      fieldErrors: [
        {
          field: 'deviationMagnitude',
          message: 'Informe um valor maior que zero',
        },
      ],
    })
  })

  it('points at the item row the schema refused', () => {
    const result = parseImpactAssessmentForm({
      ...emptyImpactAssessmentForm(),
      deviationSummary: 'Desvio de +0,02 mm no ponto de 25 mm',
      items: [
        { description: 'Lote de blocos', disposition: 'recheck', note: '' },
        { description: 'ab', disposition: 'no_impact', note: '' },
      ],
    })
    expect(result).toMatchObject({
      success: false,
      itemErrors: [{ index: 1, message: 'Descreva o item/medição afetada' }],
    })
  })

  it('converts a day field to the picker date and back without a timezone shift', () => {
    const date = dayStringToDate('2026-01-05')
    expect(date?.getFullYear()).toBe(2026)
    expect(date?.getMonth()).toBe(0)
    expect(date?.getDate()).toBe(5)
    expect(dateToDayString(date)).toBe('2026-01-05')
    // An ISO timestamp from the API keeps its calendar day.
    expect(dateToDayString(dayStringToDate('2026-06-01T00:00:00.000Z'))).toBe(
      '2026-06-01',
    )
    expect(dayStringToDate('')).toBeUndefined()
    expect(dateToDayString(undefined)).toBe('')
  })

  it('maps impact assessment schema issues to form fields', () => {
    const result = parseImpactAssessmentForm({
      ...emptyImpactAssessmentForm(),
      deviationSummary: 'curto',
      items: [{ description: 'ab', disposition: 'no_impact', note: '' }],
    })

    expect(result).toMatchObject({
      success: false,
      message: 'Descreva a natureza e magnitude do desvio',
      fieldErrors: [
        {
          field: 'deviationSummary',
          message: 'Descreva a natureza e magnitude do desvio',
        },
        {
          field: 'items',
          message: 'Descreva o item/medição afetada',
        },
      ],
    })
  })
})

function emptyImpactAssessmentForm(): ImpactAssessmentFormData {
  return {
    deviationSummary: '',
    deviationMagnitude: '',
    customerTolerance: '',
    toleranceUnit: '',
    affectedFrom: '',
    affectedTo: '',
    items: [],
    conclusion: '',
    correctiveActionNote: '',
  }
}

function validCapaForm(): CapaFormData {
  return {
    title: 'Ajustar procedimento',
    description: 'Procedimento atual permite execução ambígua',
    source: 'nc_detection',
    sourceReference: '',
    type: 'corrective',
    severity: 'minor',
    category: 'procedure',
    actionPlan: 'Revisar procedimento e treinar equipe técnica',
    responsibleId: 'user-1',
    rootCauseAnalysis: '',
    rootCauseAnalysisMethod: '',
    preventiveMeasures: '',
  }
}

describe('impact assessment numbers in en', () => {
  it('reads the en point and refuses a decimal comma', () => {
    setFormatLocale('en')
    try {
      const base = {
        ...emptyImpactAssessmentForm(),
        deviationSummary: 'Deviation of +0.02 mm at the 25 mm point',
      }
      expect(
        parseImpactAssessmentForm({
          ...base,
          deviationMagnitude: '0.02',
          customerTolerance: '1,000.5',
        }),
      ).toMatchObject({
        success: true,
        data: { deviationMagnitude: 0.02, customerTolerance: 1000.5 },
      })
      expect(
        parseImpactAssessmentForm({ ...base, deviationMagnitude: '0,02' }),
      ).toMatchObject({
        success: false,
        fieldErrors: [
          {
            field: 'deviationMagnitude',
            message:
              '“0,02”: use o ponto como separador decimal e a vírgula só para milhares',
          },
        ],
      })
    } finally {
      setFormatLocale('pt-BR')
    }
  })
})
