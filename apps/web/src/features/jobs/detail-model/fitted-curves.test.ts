import { describe, expect, it } from 'vitest'

import { withFormatLocale } from '@calibra-facil/shared/format'

import { buildFittedCurves, fittedCurveValueAt } from './fitted-curves'

const curveFits = [
  {
    key: 'aproximacao_erro',
    label: 'Erro aproximado por uma reta pela origem',
    uncertainty: 'stated',
    xUnit: 'g',
    outputUnit: 'g',
  },
]

const results = {
  __compiledExecution: {
    fitResults: [
      {
        key: 'aproximacao_erro',
        inputFingerprint: 'in',
        resultFingerprint: 'out',
        points: [
          {
            row: 0,
            x: '50.0004',
            y: '0.0004',
            standardUncertainty: '0.00016376',
            sharedVariance: '0.42203',
          },
          {
            row: 1,
            x: '100.0006',
            y: '0.0007',
            standardUncertainty: '0.00024561',
            sharedVariance: '0.70160',
          },
        ],
        parameters: [
          {
            name: 'b1',
            power: 1,
            value: '0.000006709414651016966',
            standardUncertainty: '0.000001242598817713223',
          },
        ],
        correlation: [['1']],
        degreesOfFreedom: 'Infinity',
        residualDegreesOfFreedom: '1',
        residualSumOfSquares: '0.29798825',
        consistent: true,
        predictions: [
          {
            x: '50.0004',
            value: '0.0003354734163167087',
            standardUncertainty: '0.00006213043792518822',
            coverageFactor: '2.000002443899603898866069517828118',
            expandedUncertainty: '0.0001242610276909290757',
            atPoint: true,
          },
          {
            x: '100.0006',
            value: '0.0006709454907504872',
            standardUncertainty: '0.0001242606273306129',
            coverageFactor: '2.000002443899603898866069517828118',
            expandedUncertainty: '0.0002485215583417237',
            atPoint: true,
          },
        ],
        range: { low: '50.0004', high: '100.0006' },
      },
    ],
  },
}

describe('the fitted curves of a calibration, as the review shows them', () => {
  it('reads the recorded fit with the certificate’s own rounding: parameters to three digits of their uncertainty, the curve and U at each point on U’s two digits', () => {
    const [curve] = withFormatLocale('pt-BR', () =>
      buildFittedCurves(curveFits, results),
    )
    expect(curve).toMatchObject({
      title: 'Erro aproximado por uma reta pela origem',
      equation: 'f(x) = a₁·x',
      parameters: [
        {
          symbol: 'a₁',
          value: '0,00000671',
          standardUncertainty: '0,00000124',
        },
      ],
      range: { low: '50,0004', high: '100,0006' },
      coverageFactor: '2,00',
      scatter: null,
      largestSharedShare: '70,2',
    })
    expect(curve?.points.map((point) => point.fittedText)).toEqual([
      '0,00034',
      '0,00067',
    ])
    expect(curve?.points.map((point) => point.expandedUncertaintyText)).toEqual(
      ['0,00012', '0,00025'],
    )
    expect(curve?.points.map((point) => point.residualText)).toEqual([
      '0,00006',
      '0,00003',
    ])
  })

  it('writes the same figures with the locale’s separators', () => {
    const [curve] = withFormatLocale('en', () =>
      buildFittedCurves(curveFits, results),
    )
    expect(curve?.parameters[0]?.value).toBe('0.00000671')
  })

  it('says when the points scattered more than their uncertainties explain and the fit was made again, with s in the result’s unit', () => {
    const [fit] = results.__compiledExecution.fitResults
    const refitted = {
      __compiledExecution: {
        fitResults: [
          {
            ...fit,
            consistent: false,
            refit: {
              standardDeviation: '0.001242806830745506972896348250419893',
              firstChiSquared: '51.55613098212356775937996089173692',
              chiSquared: '2.352405461196821362775362543067746',
              firstInputFingerprint: 'first-in',
              firstResultFingerprint: 'first-out',
            },
          },
        ],
      },
    }
    const [curve] = withFormatLocale('pt-BR', () =>
      buildFittedCurves(curveFits, refitted),
    )
    expect(curve?.scatter).toBe('0,0012 g')
  })

  it('draws the curve from its parameters, and reads nothing it does not know', () => {
    const [curve] = buildFittedCurves(curveFits, results)
    if (!curve) throw new Error('curve')
    expect(fittedCurveValueAt(curve, 200)).toBeCloseTo(0.0013418829, 9)
    expect(buildFittedCurves([], results)).toEqual([])
    expect(buildFittedCurves(curveFits, null)).toEqual([])
  })
})
