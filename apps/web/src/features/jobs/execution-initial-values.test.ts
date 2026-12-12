import { describe, expect, it } from 'vitest'

import { executionInitialValues } from './execute-page-helpers'
import type { JobData } from './execution'

// The one loader of the saved worksheet: the bench (`ExecuteJobForm`) opens
// with it and the board's submit check judges it, so the two never check
// different values.

function job(overrides: Partial<JobData> = {}): JobData {
  return {
    id: 7,
    jobId: 'CAL-0007',
    status: 'IN_PROGRESS',
    customerName: 'Cliente',
    assetName: 'Balança',
    assetTag: 'BAL-01',
    assetTypeId: 1,
    serviceName: 'Calibração',
    methodSnapshot: {
      methodId: 1,
      methodName: 'Método',
      methodVersion: 1,
      dataFields: [
        { key: 'load', label: 'Carga', type: 'number', required: true },
      ],
      formulas: [],
      validations: [],
      uncertaintyParams: [],
    },
    data: { load: 10 },
    results: null,
    standardsSnapshot: [],
    calibrationLocationSnapshot: { type: 'lab', addressText: 'Rua A, 1' },
    ...overrides,
  }
}

describe('executionInitialValues', () => {
  it('loads what the server saved, and never a back-date reason', () => {
    const values = executionInitialValues(
      job({
        performedAt: '2026-12-08T15:00:00.000Z',
        methodDeviations: 'Sem desvios',
        environmentalSnapshot: {
          temperature: 21.5,
          humidity: 48,
          pressure: null,
          recordedAt: '2026-12-08T15:00:00.000Z',
          recordedBy: 'user-1',
          limits: null,
          withinLimits: true,
          outOfLimitsJustification: null,
        },
        standardsSnapshot: [
          {
            id: 4,
            name: 'Massa',
            certificateNumber: 'C-4',
            calibrationDate: '2026-01-01',
            uncertainty: null,
            uncertaintyUnit: null,
            coverageFactor: 2,
            distribution: 'normal',
            drift: null,
            certifiedValues: null,
          },
        ],
      }),
    )
    expect(values).toMatchObject({
      formData: { load: 10 },
      selectedStandardIds: [4],
      environment: { temperature: 21.5, humidity: 48, pressure: null },
      calibrationLocation: { type: 'lab', addressText: 'Rua A, 1' },
      performedAt: '2026-12-08',
      backdateReason: '',
      methodDeviations: 'Sem desvios',
    })
  })

  it('starts empty where nothing was saved', () => {
    const values = executionInitialValues(
      job({ data: null, standardsSnapshot: null, performedAt: null }),
    )
    expect(values).toMatchObject({
      formData: {},
      selectedStandardIds: [],
      environment: { temperature: null, humidity: null, pressure: null },
      performedAt: '',
      methodDeviations: '',
    })
  })
})
