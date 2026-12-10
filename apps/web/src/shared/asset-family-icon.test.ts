import {
  AnalyticalBalanceIcon,
  MassStandardIcon,
  MeasuringInstrumentIcon,
  PressureGaugeIcon,
  ThermoHygrometerIcon,
  VernierCaliperIcon,
  WeighingScaleIcon,
} from '@calibra-facil/ui/metrology-icons'
import { describe, expect, it } from 'vitest'

import { assetFamilyIcon } from './asset-family-icon'

describe('assetFamilyIcon', () => {
  it('maps seeded type slugs to their family icon', () => {
    expect(assetFamilyIcon('balanca-digital')).toBe(WeighingScaleIcon)
    expect(assetFamilyIcon('manometro-analogico')).toBe(PressureGaugeIcon)
    expect(assetFamilyIcon('termometro-liquido-vidro')).toBe(
      ThermoHygrometerIcon,
    )
    expect(assetFamilyIcon('paquimetro-digital')).toBe(VernierCaliperIcon)
    expect(assetFamilyIcon('peso-padrao')).toBe(MassStandardIcon)
  })

  it('checks the more specific fragment first', () => {
    // "balanca-analitica" holds both "balanca" and "analitica".
    expect(assetFamilyIcon('balanca-analitica')).toBe(AnalyticalBalanceIcon)
  })

  it('folds accents and case when only the type name is known', () => {
    expect(assetFamilyIcon('Balança Analítica')).toBe(AnalyticalBalanceIcon)
    expect(assetFamilyIcon('MANÔMETRO')).toBe(PressureGaugeIcon)
    expect(assetFamilyIcon('Paquímetro')).toBe(VernierCaliperIcon)
  })

  it('falls back to the generic instrument', () => {
    expect(assetFamilyIcon('tipo-do-laboratorio')).toBe(MeasuringInstrumentIcon)
    expect(assetFamilyIcon(null)).toBe(MeasuringInstrumentIcon)
    expect(assetFamilyIcon('')).toBe(MeasuringInstrumentIcon)
  })
})
