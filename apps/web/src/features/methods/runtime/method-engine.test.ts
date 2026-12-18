import { describe, expect, it } from 'vitest'

import { MathEngineLoadError } from '@calibra-facil/math-engine/client'

import { isRefusedByContentSecurityPolicy } from './method-engine'

describe('isRefusedByContentSecurityPolicy', () => {
  it('reads the reason the engine client gives a load failure', () => {
    expect(
      isRefusedByContentSecurityPolicy(
        new MathEngineLoadError('policy', 'refused'),
      ),
    ).toBe(true)
    for (const reason of [
      'fetch',
      'digest',
      'compile',
      'protocol',
      'source',
    ] as const) {
      expect(
        isRefusedByContentSecurityPolicy(
          new MathEngineLoadError(reason, "'wasm-unsafe-eval' CSP"),
        ),
      ).toBe(false)
    }
  })

  it('does not read messages', () => {
    expect(
      isRefusedByContentSecurityPolicy(
        new Error(
          "Refused to compile WebAssembly: 'wasm-unsafe-eval' is not allowed by the Content Security Policy",
        ),
      ),
    ).toBe(false)
    expect(isRefusedByContentSecurityPolicy('policy')).toBe(false)
  })
})
