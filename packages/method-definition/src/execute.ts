import { errorDiagnostic } from "./diagnostics";
import { methodEngineIdentity, type MethodEngine } from "./engine";
import { canonicalJson, fingerprintJson } from "./fingerprint";
import { evaluateCompiledMethod, type MethodEvaluation } from "./preview";
import type {
  CompiledMethod,
  CompiledMethodExecutionInput,
  CompiledMethodExecutionResult,
  EngineCallRecord,
  ExecuteCompiledMethodOptions,
  MethodDiagnostic,
} from "./types";

function callInput(call: EngineCallRecord): unknown {
  return "refused" in call
    ? { op: call.op, refused: call.refused }
    : call.inputFingerprint;
}

function callResult(call: EngineCallRecord): unknown {
  return "refused" in call
    ? { op: call.op, refused: call.refused }
    : call.resultFingerprint;
}

function diagnosticFacts(diagnostics: readonly MethodDiagnostic[]): unknown[] {
  return diagnostics
    .map((item) => ({
      code: item.code,
      path: item.path ?? "",
      ...(item.engine
        ? { engine: { code: item.engine.code, params: item.engine.params } }
        : {}),
      ...(item.cause
        ? {
            cause:
              item.cause.kind === "missing"
                ? item.cause
                : {
                    code: item.cause.error.code,
                    params: item.cause.error.params,
                  },
          }
        : {}),
    }))
    .map((fact) => ({ fact, text: canonicalJson(fact) }))
    .sort((left, right) =>
      left.text < right.text ? -1 : left.text > right.text ? 1 : 0,
    )
    .map((entry) => entry.fact);
}

export function executionFingerprints(
  method: CompiledMethod,
  evaluation: Pick<
    MethodEvaluation,
    "calls" | "acceptanceCriteriaResults" | "diagnostics"
  >,
): { inputFingerprint: string; resultFingerprint: string } {
  const inputFingerprint = fingerprintJson(
    {
      contract: method.engine.contractVersion,
      methodFingerprint: method.methodFingerprint,
      calls: evaluation.calls.map(callInput),
    },
    "execution-input",
  );
  const resultFingerprint = fingerprintJson(
    {
      inputFingerprint,
      calls: evaluation.calls.map(callResult),
      criteria: evaluation.acceptanceCriteriaResults.map((item) => ({
        key: item.key,
        passed: item.passed,
      })),
      diagnostics: diagnosticFacts(evaluation.diagnostics),
    },
    "execution-result",
  );
  return { inputFingerprint, resultFingerprint };
}

function contractMismatch(
  method: CompiledMethod,
  engine: MethodEngine,
): { compiled: string; running: string } | undefined {
  const running = engine.identity.contractVersion;
  return method.engine.contractVersion === running
    ? undefined
    : { compiled: method.engine.contractVersion, running };
}

function methodIdentityWithoutEngine(method: CompiledMethod): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(method.normalizedMethodJson);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const entries = Object.entries(parsed).filter(
    ([key]) => key !== "engineContract",
  );
  return canonicalJson(Object.fromEntries(entries));
}

export function reconcileCompiledMethodEngine(params: {
  readonly snapshot: CompiledMethod;
  readonly current: CompiledMethod | null | undefined;
  readonly engine: MethodEngine;
}): { readonly compiledMethod: CompiledMethod; readonly adopted: boolean } {
  const { snapshot, current, engine } = params;
  if (contractMismatch(snapshot, engine) === undefined) {
    return { compiledMethod: snapshot, adopted: false };
  }
  if (!current || contractMismatch(current, engine) !== undefined) {
    return { compiledMethod: snapshot, adopted: false };
  }
  const snapshotIdentity = methodIdentityWithoutEngine(snapshot);
  const currentIdentity = methodIdentityWithoutEngine(current);
  if (snapshotIdentity === null || snapshotIdentity !== currentIdentity) {
    return { compiledMethod: snapshot, adopted: false };
  }
  return { compiledMethod: current, adopted: true };
}

export function executeCompiledMethod(
  method: CompiledMethod,
  input: CompiledMethodExecutionInput,
  options: ExecuteCompiledMethodOptions,
): CompiledMethodExecutionResult {
  const engine = methodEngineIdentity(options.engine);
  const mismatch = contractMismatch(method, options.engine);
  if (mismatch !== undefined) {
    const diagnostics = [
      errorDiagnostic(
        "ENGINE_CONTRACT_MISMATCH",
        `The method was compiled against the engine contract ${mismatch.compiled}, but the engine answers contract ${mismatch.running}; recompile the method before executing it`,
        "engine.contractVersion",
        {
          compiledContractVersion: mismatch.compiled,
          runningContractVersion: mismatch.running,
        },
      ),
    ];
    const evaluation = {
      calls: [],
      acceptanceCriteriaResults: [],
      diagnostics,
    };
    return {
      ok: false,
      methodFingerprint: method.methodFingerprint,
      engine,
      ...(method.coverage ? { coverage: method.coverage } : {}),
      calls: [],
      ...executionFingerprints(method, evaluation),
      formulaResults: [],
      measurementModelResults: [],
      acceptanceCriteriaResults: [],
      diagnostics,
      outputs: {},
    };
  }

  const evaluation = evaluateCompiledMethod(
    method,
    input.inputs,
    input.calibrationPhases,
    options.engine,
  );
  return {
    ok: !evaluation.diagnostics.some((item) => item.severity === "error"),
    methodFingerprint: method.methodFingerprint,
    engine,
    ...(method.coverage ? { coverage: method.coverage } : {}),
    calls: evaluation.calls,
    ...executionFingerprints(method, evaluation),
    formulaResults: evaluation.formulaResults,
    measurementModelResults: evaluation.measurementModelResults,
    ...(evaluation.jointResults.length > 0
      ? { jointResults: [...evaluation.jointResults] }
      : {}),
    ...(evaluation.fitResults.length > 0
      ? { fitResults: [...evaluation.fitResults] }
      : {}),
    acceptanceCriteriaResults: evaluation.acceptanceCriteriaResults,
    diagnostics: evaluation.diagnostics,
    outputs: evaluation.outputs,
  };
}
