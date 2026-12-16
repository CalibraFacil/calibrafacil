import { describe, expect, it } from 'vitest'
import type { ServiceFiscalCodeRow } from '@calibra-facil/contracts'

import {
  formatNationalTaxCode,
  formatNbsCode,
  movesToProduction,
  parseProfileForm,
  parseServiceCodeForm,
  profileFormFrom,
  serviceCodeFormFrom,
  type NfseProfileForm,
  ibsCbsReadiness,
} from './forms'

const SAVED = {
  municipalRegistration: '123',
  municipalityCode: '3550308',
  simplesOption: 'me_epp',
  simplesTaxRegime: 'all_inside_simples',
  ibsCbsSimplesRegime: 'inside_simples',
  specialTaxRegime: 'none',
  signingCertificateId: 7,
  environment: 'restricted_production',
  productionEnabledAt: null,
  dpsSeries: 1,
  nextDpsNumber: 12,
  approximateTaxBps: 1650,
  fallbackServiceId: null,
  updatedAt: '2026-12-01T00:00:00.000Z',
} as const

function form(overrides: Partial<NfseProfileForm> = {}): NfseProfileForm {
  return { ...profileFormFrom(SAVED), ...overrides }
}

describe('NFS-e profile form', () => {
  it('starts a new profile with no fiscal choice made, in produção restrita', () => {
    const empty = profileFormFrom(null)
    expect(empty.simplesOption).toBe('')
    expect(empty.simplesTaxRegime).toBe('')
    expect(empty.signingCertificateId).toBe('')
    expect(empty.environment).toBe('restricted_production')
  })

  it("fills the municipality from the emitter's city when none is saved, never over a saved one", () => {
    expect(profileFormFrom(null, '4106902').municipalityCode).toBe('4106902')
    expect(profileFormFrom(null, null).municipalityCode).toBe('')
    expect(profileFormFrom(SAVED, '4106902').municipalityCode).toBe('3550308')
  })

  it('refuses to save until the Simples Nacional situation is chosen', () => {
    const parsed = parseProfileForm(
      { ...profileFormFrom(null), municipalityCode: '3550308' },
      { confirmProduction: false },
    )
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors.simplesOption).toBe(
      'Escolha a situação perante o Simples Nacional',
    )
  })

  it('round-trips a saved profile into the same payload', () => {
    const parsed = parseProfileForm(form(), { confirmProduction: false })
    expect(parsed).toEqual({
      ok: true,
      payload: {
        municipalRegistration: '123',
        municipalityCode: '3550308',
        simplesOption: 'me_epp',
        simplesTaxRegime: 'all_inside_simples',
        ibsCbsSimplesRegime: 'inside_simples',
        specialTaxRegime: 'none',
        signingCertificateId: 7,
        environment: 'restricted_production',
        dpsSeries: 1,
        nextDpsNumber: 12,
        approximateTaxBps: 1650,
        fallbackServiceId: null,
      },
    })
  })

  it('asks the Simples regime of an ME/EPP and drops it for anyone else', () => {
    const missing = parseProfileForm(form({ simplesTaxRegime: '' }), {
      confirmProduction: false,
    })
    expect(missing.ok).toBe(false)
    if (!missing.ok) {
      expect(missing.errors.simplesTaxRegime).toContain('regime de apuração')
    }
    const notOptant = parseProfileForm(form({ simplesOption: 'not_optant' }), {
      confirmProduction: false,
    })
    expect(notOptant.ok).toBe(true)
    if (notOptant.ok) expect(notOptant.payload.simplesTaxRegime).toBeNull()
  })

  it('reads the approximate tax percentage with a decimal comma and refuses text', () => {
    const typed = parseProfileForm(form({ approximateTaxPercent: '6,5' }), {
      confirmProduction: false,
    })
    expect(typed.ok && typed.payload.approximateTaxBps).toBe(650)
    const blank = parseProfileForm(form({ approximateTaxPercent: '' }), {
      confirmProduction: false,
    })
    expect(blank.ok && blank.payload.approximateTaxBps).toBeNull()
    const text = parseProfileForm(form({ approximateTaxPercent: 'abc' }), {
      confirmProduction: false,
    })
    expect(text.ok).toBe(false)
  })

  it('refuses a municipality code that is not 7 digits and a series outside the application range', () => {
    const parsed = parseProfileForm(
      form({ municipalityCode: '35503', dpsSeries: '70000' }),
      { confirmProduction: false },
    )
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors.municipalityCode).toContain('7 dígitos')
    expect(parsed.errors.dpsSeries).toContain('1 a 49999')
  })

  it('only sends the production confirmation when the dialog confirmed it', () => {
    const production = form({ environment: 'production' })
    expect(movesToProduction(production, SAVED)).toBe(true)
    expect(movesToProduction(production, null)).toBe(true)
    expect(
      movesToProduction(production, { ...SAVED, environment: 'production' }),
    ).toBe(false)
    const plain = parseProfileForm(production, { confirmProduction: false })
    expect(plain.ok && 'confirmProduction' in plain.payload).toBe(false)
    const confirmed = parseProfileForm(production, { confirmProduction: true })
    expect(confirmed.ok && confirmed.payload.confirmProduction).toBe(true)
  })
})

describe('service fiscal code form', () => {
  it('starts empty: no code and no retention rule are preselected', () => {
    expect(serviceCodeFormFrom(null)).toEqual({
      nationalTaxCode: '',
      municipalTaxCode: '',
      nbsCode: '',
      issRatePercent: '',
      issRetention: '',
      simplesActivityCode: '',
      ibsCbsOperationAtLab: '',
      ibsCbsOperationOnSite: '',
      ibsCbsCst: '',
      ibsCbsClassCode: '',
    })
  })

  it('refuses an empty code and an unchosen retention rule', () => {
    const parsed = parseServiceCodeForm(serviceCodeFormFrom(null))
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors.nationalTaxCode).toBe(
      'Informe o código de tributação nacional',
    )
    expect(parsed.errors.issRetention).toBe(
      'Escolha a regra de retenção do ISS',
    )
  })

  it('accepts the codes as the accountant writes them and sends digits', () => {
    const parsed = parseServiceCodeForm({
      nationalTaxCode: '17.09.01',
      municipalTaxCode: '',
      nbsCode: '1.1404.42.00',
      issRatePercent: '2,5',
      issRetention: 'not_retained',
      simplesActivityCode: '09',
      ibsCbsOperationAtLab: '050101',
      ibsCbsOperationOnSite: '05.01.02',
      ibsCbsCst: '000',
      ibsCbsClassCode: '000001',
    })
    expect(parsed).toEqual({
      ok: true,
      payload: {
        nationalTaxCode: '170901',
        municipalTaxCode: null,
        nbsCode: '114044200',
        issRateBps: 250,
        issRetention: 'not_retained',
        simplesActivityCode: '09',
        ibsCbsOperationAtLab: '050101',
        ibsCbsOperationOnSite: '050102',
        ibsCbsCst: '000',
        ibsCbsClassCode: '000001',
      },
    })
  })

  it('refuses a rate above 5% and a code of the wrong length', () => {
    const parsed = parseServiceCodeForm({
      nationalTaxCode: '1709',
      municipalTaxCode: '12',
      nbsCode: '',
      issRatePercent: '5,01',
      issRetention: 'not_retained',
      simplesActivityCode: '',
      ibsCbsOperationAtLab: '',
      ibsCbsOperationOnSite: '',
      ibsCbsCst: '',
      ibsCbsClassCode: '200001',
    })
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors.nbsCode).toContain('NBS')
    expect(parsed.errors.ibsCbsCst).toContain('juntas')
    expect(parsed.errors.nationalTaxCode).toContain('6 dígitos')
    expect(parsed.errors.municipalTaxCode).toContain('3 dígitos')
    expect(parsed.errors.issRatePercent).toContain('0% a 5%')
  })

  it('formats the stored digits back the way the lists write them', () => {
    expect(formatNationalTaxCode('170901')).toBe('17.09.01')
    expect(formatNbsCode('114044200')).toBe('1.1404.42.00')
  })
})

type ServiceCode = NonNullable<ServiceFiscalCodeRow['code']>

describe('IBS/CBS readiness for 2027', () => {
  const code: ServiceCode = {
    nationalTaxCode: '170901',
    lc116Item: '17.09',
    municipalTaxCode: null,
    nbsCode: '114044200',
    issRateBps: null,
    issRetention: 'not_retained',
    simplesActivityCode: '09',
    ibsCbsOperationAtLab: '050101',
    ibsCbsOperationOnSite: '050102',
    ibsCbsCst: '000',
    ibsCbsClassCode: '000001',
    updatedAt: '2026-12-01T00:00:00.000Z',
  }
  const row = (serviceId: number, overrides: Partial<ServiceCode> | null) => ({
    serviceId,
    serviceName: `Serviço ${serviceId}`,
    isActive: true,
    code: overrides === null ? null : { ...code, ...overrides },
  })

  it('counts the active services whose IBS/CBS codes are complete, and asks an ME/EPP for its regime', () => {
    const services = [
      row(1, {}),
      row(2, { ibsCbsOperationOnSite: null }),
      row(3, null),
      { ...row(4, {}), isActive: false },
    ]
    expect(ibsCbsReadiness(SAVED, services)).toEqual({
      regimeMissing: false,
      completeServices: 1,
      totalServices: 3,
    })
    expect(
      ibsCbsReadiness({ ...SAVED, ibsCbsSimplesRegime: null }, services)
        .regimeMissing,
    ).toBe(true)
    expect(
      ibsCbsReadiness(
        { ...SAVED, simplesOption: 'mei', ibsCbsSimplesRegime: null },
        [row(1, { simplesActivityCode: null })],
      ),
    ).toEqual({ regimeMissing: false, completeServices: 1, totalServices: 1 })
  })
})
