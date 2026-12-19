import { describe, expect, it } from 'vitest'

import * as execution from './index'

const SURFACE = [
  'DEFAULT_PHASE_MODE',
  'applyPastedReadings',
  'attachCompositionProfiles',
  'buildCalibrationLocationPayload',
  'buildCalibrationPhasesPayload',
  'buildCertifiedValueOptions',
  'buildEnvironmentPayload',
  'buildEnvironmentWarnings',
  'buildExecutionMutationPayload',
  'buildExecutionSources',
  'buildMassCompositionOptions',
  'buildSelectedStandardPayload',
  'buildStandardCertifiedValueOptions',
  'canSubmitExecution',
  'classOfStandard',
  'collectPhaseBlocks',
  'criteriaResultsOf',
  'defaultCalibrationPhases',
  'executionResultsSource',
  'filterActiveCalculationItems',
  'findMissingNotPerformedPhaseReasons',
  'formatLabAddress',
  'formulaResultsOf',
  'getAssetIndicatorPosition',
  'getCalculationCriteria',
  'getCalculationFormulas',
  'getCircularEccentricityLoadPositions',
  'getDisplayedFormulaResults',
  'getEccentricityIndicatorVariant',
  'getOfficialCompiledExecution',
  'isAwaitingInputResult',
  'isBlockPhaseActive',
  'isExecutionEditable',
  'isPhaseActive',
  'normalizeExecutionFormData',
  'parsePastedReadings',
  'phaseBlockKey',
  'phaseBlockLabel',
  'phaseModeLabel',
  'previewFormulaErrorMessage',
  'readCompiledMethodSnapshot',
  'resolveFieldForDisplay',
  'resolveSelectedIndicatorPosition',
  'modelKeyOf',
]

describe('execution index', () => {
  it('REQ-SPLIT-2 re-exports exactly the original runtime surface', () => {
    expect(Object.keys(execution).sort()).toEqual([...SURFACE].sort())
  })

  it('REQ-SPLIT-2 keeps the constants and functions usable', () => {
    expect(execution.DEFAULT_PHASE_MODE).toBe('before_and_after')
    for (const [name, value] of Object.entries(execution)) {
      if (name === 'DEFAULT_PHASE_MODE') continue
      expect(typeof value, name).toBe('function')
    }
  })
})
