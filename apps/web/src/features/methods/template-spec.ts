import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { z } from 'zod'
import { FORMULA_REPORTING_ROLES } from '@calibra-facil/shared'

import type { MethodSpec } from './components/method-spec-preview'

const nullableString = z.string().nullish()

const templateSpecSchema = z.object({
  dataFields: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
        type: z.string(),
        unit: nullableString,
        required: z.boolean().nullish(),
        columns: z
          .array(
            z.object({
              key: z.string(),
              label: z.string(),
              type: nullableString,
            }),
          )
          .nullish(),
      }),
    )
    .default([]),
  formulas: z
    .array(
      z.object({
        outputKey: z.string(),
        label: nullableString,
        expression: z.string(),
        unit: nullableString,
        reporting: z
          .object({ role: z.enum(FORMULA_REPORTING_ROLES).nullish() })
          .nullish(),
      }),
    )
    .default([]),
  measurementModels: z
    .array(
      z.object({
        key: nullableString,
        label: nullableString,
        measurand: nullableString,
        expression: nullableString,
        outputUnit: nullableString,
        quantities: z.array(z.unknown()).nullish(),
      }),
    )
    .default([]),
  validations: z
    .array(
      z.object({
        leftExpression: z.string(),
        operator: z.string(),
        rightExpression: z.string(),
        severity: z.string(),
        message: nullableString,
      }),
    )
    .default([]),
  uncertaintyParams: z
    .array(
      z.object({
        name: z.string(),
        value: z.union([z.number(), z.string()]),
        distribution: z.string(),
        degreesOfFreedom: z.number().nullish(),
      }),
    )
    .default([]),
  certificateContent: z
    .object({
      procedureCode: nullableString,
      referenceStandards: z.array(z.string()).nullish(),
      sections: z.array(z.unknown()).nullish(),
    })
    .nullish(),
})

const EMPTY_SPEC: MethodSpec = {
  dataFields: [],
  formulas: [],
  measurementModels: [],
  validations: [],
  uncertaintyParams: [],
  certificateContent: null,
}

export function parseTemplateSpec(spec: unknown): MethodSpec {
  const parsed = templateSpecSchema.safeParse(spec)
  return parsed.success ? parsed.data : EMPTY_SPEC
}

const DISCIPLINE_LABELS: Record<string, MessageDescriptor> = {
  mass: msg`Massa`,
  force: msg`Força`,
  torque: msg`Torque`,
  voltage: msg`Tensão (DC)`,
  current: msg`Corrente`,
  resistance: msg`Resistência`,
  frequency: msg`Frequência / RPM`,
  volume: msg`Volume`,
  humidity: msg`Umidade`,
  temperature: msg`Temperatura`,
  pressure: msg`Pressão`,
}

export function disciplineLabel(discipline: string): string {
  const label = DISCIPLINE_LABELS[discipline]
  return label
    ? i18n._(label)
    : discipline.charAt(0).toUpperCase() + discipline.slice(1)
}

export function shortSourceSigla(source: {
  title: string
  edition: string
}): string {
  const base = source.title.replace(/^(EURAMET|UKAS)\s+/i, '')
  return /^v\d/i.test(source.edition) ? `${base} ${source.edition}` : base
}
