import { describe, expect, it } from 'vitest'
import { RegulatedIntervalSchema } from '@calibra-facil/schemas'
import { LEGAL_INTERVAL_PRESETS } from '@calibra-facil/shared/country/legal-metrology'
import { computeLegalDueDate } from '@calibra-facil/shared/legal-due-date'

import {
  buildRegulatedIntervalFromForm,
  DEFAULT_REGULATED_FORM_FIELDS,
  legalPresetToRegimePatch,
  legalRuleFromForm,
  readStoredRegulatedInterval,
  regulatedFormFieldsFromAsset,
  type MetrologyRegimeFormValues,
} from './forms'
import { legalPresetLabel } from '@/shared/legal-metrology/labels'

function formFor(id: string): MetrologyRegimeFormValues {
  const preset = LEGAL_INTERVAL_PRESETS.find((candidate) => candidate.id === id)
  if (!preset) throw new Error(id)
  return {
    metrologyRegime: 'LEGAL',
    ...DEFAULT_REGULATED_FORM_FIELDS,
    ...legalPresetToRegimePatch(preset),
  }
}

describe('country presets in the asset form', () => {
  it.each(LEGAL_INTERVAL_PRESETS.map((preset) => preset.id))(
    '%s becomes a valid stored rule with its source',
    (id) => {
      const preset = LEGAL_INTERVAL_PRESETS.find((p) => p.id === id)
      const stored = buildRegulatedIntervalFromForm(formFor(id))
      const parsed = RegulatedIntervalSchema.safeParse(stored)
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true)
      expect(stored).toMatchObject({
        presetId: id,
        regulationReference: preset?.source.title,
      })
      if (preset?.confidence !== 'high') {
        expect(stored).toMatchObject({ confirmWithAuthority: true })
      } else {
        expect(stored).not.toHaveProperty('confirmWithAuthority')
      }
      expect(legalPresetLabel(id)).not.toBe(id)
    },
  )

  it.each(LEGAL_INTERVAL_PRESETS.map((preset) => preset.id))(
    '%s computes the same date from the form as from the registry',
    (id) => {
      const preset = LEGAL_INTERVAL_PRESETS.find((p) => p.id === id)
      const rule = legalRuleFromForm(formFor(id))
      expect(rule).not.toBeNull()
      if (!rule || !preset) return
      for (const last of ['2024-02-29', '2025-01-01', '2025-12-31']) {
        expect(computeLegalDueDate(rule, { lastVerification: last })).toEqual(
          computeLegalDueDate(preset.rule, { lastVerification: last }),
        )
      }
    },
  )

  it('reads a stored window rule back into the form unchanged', () => {
    const stored = buildRegulatedIntervalFromForm(formFor('MX.nawi.semiannual'))
    const read = readStoredRegulatedInterval(stored)
    const fields = regulatedFormFieldsFromAsset({
      metrologyRegime: 'LEGAL',
      regulatedInterval: read,
    })
    expect(fields.regulatedKind).toBe('window')
    expect(fields.regulatedWindows).toEqual([
      { from: '01-01', to: '03-31' },
      { from: '07-01', to: '09-30' },
    ])
    expect(fields.regulatedPresetId).toBe('MX.nawi.semiannual')
    expect(buildRegulatedIntervalFromForm(fields)).toEqual(stored)
  })

  it('reads a German rule back with its late-period choice', () => {
    const form = { ...formFor('DE.nawi'), regulatedContinueLatePeriod: false }
    const stored = buildRegulatedIntervalFromForm(form)
    const fields = regulatedFormFieldsFromAsset({
      metrologyRegime: 'LEGAL',
      regulatedInterval: readStoredRegulatedInterval(stored),
    })
    expect(fields.regulatedContinueLatePeriod).toBe(false)
    expect(fields.regulatedValueMonths).toBe('24')
  })

  it('an old Brazilian rule without a preset reads back without provenance', () => {
    const stored = {
      kind: 'fixed_months',
      valueMonths: 12,
      anchor: 'calendar_year',
      regulationReference: 'Portaria Inmetro nº 157/2022',
      operationalizedByDelegate: true,
    }
    const fields = regulatedFormFieldsFromAsset({
      metrologyRegime: 'LEGAL',
      regulatedInterval: readStoredRegulatedInterval(stored),
    })
    expect(fields.regulatedPresetId).toBe('')
    expect(buildRegulatedIntervalFromForm(fields)).toEqual(stored)
  })

  it('an unfinished form has no rule to preview', () => {
    expect(
      legalRuleFromForm({
        metrologyRegime: 'LEGAL',
        ...DEFAULT_REGULATED_FORM_FIELDS,
        regulatedKind: 'years_after_calendar_year',
      }),
    ).toBeNull()
    expect(
      legalRuleFromForm({
        metrologyRegime: 'LEGAL',
        ...DEFAULT_REGULATED_FORM_FIELDS,
        regulatedKind: 'window',
      }),
    ).toBeNull()
    expect(
      legalRuleFromForm({
        metrologyRegime: 'INDUSTRIAL',
        ...DEFAULT_REGULATED_FORM_FIELDS,
      }),
    ).toBeNull()
  })
})
