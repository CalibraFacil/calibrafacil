import {
  loadMathEngine,
  type MathEngineIdentity,
} from '@calibra-facil/math-engine/client'
import {
  parseCompiledMethod,
  runOfficialExecution,
  type CalibrationPhaseSnapshot,
  type CompiledMethod,
  type CompiledMethodExecutionResult,
  type OfficialExecutionSources,
} from '@calibra-facil/method-definition'

export type MethodExecutionSources = OfficialExecutionSources & {
  calibrationPhases?: CalibrationPhaseSnapshot | null
}

export type MethodEvaluator = {
  readonly identity: MathEngineIdentity
  readCompiledMethod(value: unknown): CompiledMethod | null
  execute(
    method: CompiledMethod,
    sources: MethodExecutionSources,
  ): CompiledMethodExecutionResult
}

export async function loadMethodEvaluator(): Promise<MethodEvaluator> {
  const engine = await loadMathEngine()
  return {
    identity: engine.identity,
    readCompiledMethod: parseCompiledMethod,
    execute: (method, sources) =>
      runOfficialExecution(method, { ...sources, engine }).execution,
  }
}
