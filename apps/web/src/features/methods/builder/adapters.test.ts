import { describe, expect, it } from 'vitest'

import { listTemplates } from '@calibra-facil/method-templates'
import { MethodInputFieldSchema } from '@calibra-facil/schemas'

import { draftToMethodSavePayload, methodDataToDraft } from './adapters'
import type { MethodRecordData } from './types'

describe('method builder quantityKind adapters', () => {
  it('round-trips quantityKind through load and save', () => {
    const draft = methodDataToDraft({
      name: 'Termômetro',
      dataFields: [
        {
          key: 'u_padrao',
          label: 'Incerteza padrão',
          type: 'number',
          unit: '°C',
          quantityKind: 'uncertainty',
        },
      ],
    })
    expect(draft.inputs[0]?.quantityKind).toBe('uncertainty')

    const payload = draftToMethodSavePayload(draft)
    expect(payload.dataFields[0]?.quantityKind).toBe('uncertainty')
  })
})

describe('a method made from a template keeps what its point labels depend on', () => {
  for (const template of listTemplates()) {
    it(template.key, () => {
      const fields = template.productDefinition.dataFields
      const loaded: MethodRecordData = JSON.parse(
        JSON.stringify({ name: template.defaultName, dataFields: fields }),
      )
      const payload = draftToMethodSavePayload(methodDataToDraft(loaded))
      const saved = MethodInputFieldSchema.array().parse(payload.dataFields)
      expect(saved.map((field) => field.pointColumn)).toEqual(
        fields.map((field) => field.pointColumn),
      )
      expect(saved.map((field) => field.weighingRangeResolver)).toEqual(
        fields.map((field) => field.weighingRangeResolver),
      )
      expect(
        saved.map((field) =>
          (field.columns ?? []).map((column) => column.quantityKind),
        ),
      ).toEqual(
        fields.map((field) =>
          (field.columns ?? []).map((column) => column.quantityKind),
        ),
      )
    })
  }
})
