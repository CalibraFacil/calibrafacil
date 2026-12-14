import { describe, expect, it } from 'vitest'
import type { CatalogOption } from '@calibra-facil/contracts'

import {
  applyCatalogPatch,
  catalogSuggestions,
  optionReason,
  optionTitle,
  withCatalogOption,
  withoutCatalog,
  type CatalogFormState,
  type CatalogSpecField,
} from './catalog-form'

const SCALE_FIELDS: CatalogSpecField[] = [
  { key: 'capacity', label: 'Capacidade Máxima', type: 'number', unit: 'g' },
  { key: 'resolution', label: 'Resolução (d)', type: 'number', unit: 'g' },
  {
    key: 'accuracyClass',
    label: 'Classe de exatidão',
    type: 'select',
    options: ['I', 'II', 'III', 'IIII'],
  },
  {
    key: 'verificationScaleInterval',
    label: 'Divisão de verificação (e)',
    type: 'number',
    unit: 'g',
  },
  {
    key: 'minimumCapacity',
    label: 'Carga mínima (Min)',
    type: 'number',
    unit: 'g',
  },
  {
    key: 'verificationScaleIntervals',
    label: 'Número de divisões (n)',
    type: 'number',
  },
  { key: 'portaria', label: 'Portaria', type: 'text' },
]

const EMPTY_FORM: CatalogFormState = {
  manufacturer: '',
  model: '',
  modelId: null,
  baseMeasurementUnit: null,
  specifications: {},
}

function option(overrides: Partial<CatalogOption> = {}): CatalogOption {
  return {
    key: 'm:m-upx-skyled',
    kind: 'model',
    modelId: 'm-upx-skyled',
    brand: 'UPX',
    manufacturer: null,
    model: 'SKY LED',
    family: false,
    part: 'instrument',
    approval: {
      name: 'Portaria Inmetro 421/2026',
      number: 421,
      year: 2026,
      status: 'em_vigor',
      pdfUrl: 'http://sistema-sil.inmetro.gov.br/pam/PAM008838.pdf',
    },
    plate: {
      classes: ['III'],
      max: { from: 15, to: 15, unit: 'kg' },
      e: { from: 5, to: 5, unit: 'g' },
      dEqualsE: true,
      minLoad: '20.e',
      n: { to: 3000, unit: '' },
    },
    verified: true,
    match: 'exact',
    brandApprox: false,
    approvalMatched: false,
    ...overrides,
  }
}

const byKey = (form: CatalogFormState, picked: CatalogOption) =>
  Object.fromEntries(
    catalogSuggestions(picked, SCALE_FIELDS, form).map((s) => [s.key, s]),
  )

describe('catalog suggestions', () => {
  it('offers the portaria first and the plate in its order, nothing taken yet', () => {
    const suggestions = catalogSuggestions(option(), SCALE_FIELDS, EMPTY_FORM)
    expect(suggestions.map((s) => s.key)).toEqual([
      'approval',
      'class',
      'max',
      'e',
      'd',
      'min',
      'n',
    ])
    expect(suggestions.every((s) => !s.taken)).toBe(true)
    expect(suggestions[0]).toMatchObject({
      label: 'Aprovação do modelo',
      text: 'Portaria Inmetro 421/2026',
    })
  })

  it('converts an exact Max into the form unit and picks a base unit when none is set', () => {
    const max = byKey(EMPTY_FORM, option()).max
    expect(max?.patch).toEqual({
      specifications: { capacity: 15 },
      baseMeasurementUnit: 'kg',
    })
    const inGrams = byKey(
      { ...EMPTY_FORM, baseMeasurementUnit: 'g' },
      option(),
    ).max
    expect(inGrams?.patch).toEqual({ specifications: { capacity: 15000 } })
  })

  it('derives d and Min from an exact e, and takes them only by a click', () => {
    const suggestions = byKey(
      { ...EMPTY_FORM, baseMeasurementUnit: 'g' },
      option(),
    )
    expect(suggestions.d?.text).toBe('igual a e')
    expect(suggestions.d?.patch?.specifications).toEqual({ resolution: 5 })
    expect(suggestions.min?.patch?.specifications).toEqual({
      minimumCapacity: 100,
    })
    expect(suggestions.n?.patch).toBeNull()
  })

  it('says a family range but never offers it as a number', () => {
    const family = option({
      family: true,
      model: 'VTX-xxx',
      plate: {
        classes: ['III'],
        max: { from: 50000, to: 250000, unit: 'kg' },
        e: { from: 5, unit: 'kg' },
        dEqualsE: true,
        minLoad: '20.e',
      },
    })
    const suggestions = byKey(EMPTY_FORM, family)
    expect(suggestions.max?.patch).toBeNull()
    expect(suggestions.max?.text).toContain('a')
    expect(suggestions.e?.patch).toBeNull()
    expect(suggestions.d?.patch).toBeNull()
    expect(suggestions.min?.patch).toBeNull()
    expect(suggestions.min?.text).toBe('20 e')
    expect(suggestions.class?.patch).toEqual({
      specifications: { accuracyClass: 'III' },
    })
  })

  it('offers no class when the act approves several', () => {
    const suggestions = byKey(
      EMPTY_FORM,
      option({ plate: { classes: ['I', 'II'] } }),
    )
    expect(suggestions.class).toMatchObject({ text: 'I / II', patch: null })
  })

  it('marks a suggestion taken once the form holds its value', () => {
    const picked = option()
    const approval = byKey(EMPTY_FORM, picked).approval
    if (!approval?.patch) throw new Error('approval suggestion expected')
    const after = applyCatalogPatch(EMPTY_FORM, approval.patch)
    expect(byKey(after, picked).approval?.taken).toBe(true)
    expect(after.specifications).toEqual({
      portaria: 'Portaria Inmetro 421/2026',
    })
  })

  it('offers nothing for a brand or for no option', () => {
    expect(catalogSuggestions(null, SCALE_FIELDS, EMPTY_FORM)).toEqual([])
    expect(
      catalogSuggestions(
        option({ kind: 'brand', modelId: null, model: null }),
        SCALE_FIELDS,
        EMPTY_FORM,
      ),
    ).toEqual([])
  })

  it('leaves out a plate value the type has no field for, unless it is a plate value to read', () => {
    const suggestions = catalogSuggestions(option(), [], EMPTY_FORM)
    expect(suggestions.find((s) => s.key === 'approval')).toBeUndefined()
    expect(suggestions.every((s) => s.patch === null)).toBe(true)
  })
})

describe('picking from the catalog', () => {
  it('fills manufacturer and model and links the model', () => {
    expect(withCatalogOption(EMPTY_FORM, option())).toMatchObject({
      manufacturer: 'UPX',
      model: 'SKY LED',
      modelId: 'm-upx-skyled',
    })
  })

  it('keeps the member typed for a family and the typed model otherwise', () => {
    const family = option({
      family: true,
      model: 'AD',
      modelId: 'm-marte-ad',
      typedModel: 'AD5002',
    })
    expect(withCatalogOption({ ...EMPTY_FORM, model: 'x' }, family).model).toBe(
      'AD5002',
    )
    expect(
      withCatalogOption(
        { ...EMPTY_FORM, model: 'AD-raro' },
        { ...family, typedModel: undefined },
      ).model,
    ).toBe('AD-raro')
  })

  it('fills only the manufacturer for a brand, and "Outro" keeps the text and unlinks', () => {
    const brand = option({ kind: 'brand', modelId: null, model: null })
    expect(
      withCatalogOption({ ...EMPTY_FORM, model: 'X1' }, brand),
    ).toMatchObject({ manufacturer: 'UPX', model: 'X1', modelId: null })
    const linked = withCatalogOption(EMPTY_FORM, option())
    expect(withoutCatalog(linked)).toMatchObject({
      manufacturer: 'UPX',
      model: 'SKY LED',
      modelId: null,
    })
  })

  it('titles a row by brand and model and says why it matched', () => {
    expect(optionTitle(option())).toBe('UPX · SKY LED')
    expect(optionTitle(option({ family: true, model: 'VTX-xxx' }))).toBe(
      'UPX · VTX…',
    )
    expect(optionTitle(option({ part: 'indicator' }))).toBe(
      'UPX · SKY LED (indicador)',
    )
    expect(optionReason(option({ family: true, typedModel: 'VTX 120' }))).toBe(
      'VTX 120 fica como modelo',
    )
    expect(optionReason(option({ approvalMatched: true }))).toBe(
      'Pela portaria digitada',
    )
    expect(optionReason(option())).toBeNull()
  })
})
