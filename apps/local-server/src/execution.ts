import {
  parseCompiledMethod,
  reconcileCompiledMethodEngine,
  runRecordedOfficialExecution,
  type CalibrationPhaseSnapshot,
  type MethodEngine,
} from "@calibra-facil/method-definition";
import { LocalUnprocessableError } from "@calibra-facil/local-db";
import { toRecord } from "@calibra-facil/shared/record";

type ExecutionInput = {
  engine: MethodEngine;
  methodSnapshot: Record<string, unknown>;
  assetSnapshot: Record<string, unknown>;
  standardsSnapshot?: unknown;
  environmentalSnapshot?: unknown;
  data: Record<string, unknown>;
  fallbackResults?: Record<string, unknown> | null;
  requireSuccess?: boolean;
  calibrationPhaseSnapshot?: CalibrationPhaseSnapshot | null;
  currentCompiledMethod?: unknown;
};

export function executeLocalCompiledMethod(input: ExecutionInput) {
  const frozenCompiledMethod = input.methodSnapshot.compiledMethod;

  if (!isCompiledSnapshot(frozenCompiledMethod)) {
    return input.fallbackResults ?? null;
  }
  const snapshotCompiledMethod = parseCompiledMethod(frozenCompiledMethod);
  if (!snapshotCompiledMethod) {
    throw new LocalUnprocessableError(
      "Snapshot compilado do método possui formato inválido",
      [
        {
          code: "COMPILED_METHOD_SNAPSHOT_INVALID",
          severity: "error",
          message: "Snapshot compilado do método possui formato inválido",
          path: "methodSnapshot.compiledMethod",
        },
      ],
    );
  }

  const { engine } = input;
  const { compiledMethod } = reconcileCompiledMethodEngine({
    snapshot: snapshotCompiledMethod,
    current: parseCompiledMethod(input.currentCompiledMethod),
    engine,
  });

  const { execution, results } = runRecordedOfficialExecution(compiledMethod, {
    methodSnapshot: input.methodSnapshot,
    data: input.data,
    dataFields: input.methodSnapshot.dataFields,
    assetSpecifications: input.assetSnapshot.specifications,
    environmental: input.environmentalSnapshot,
    standards: standardsOf(input.standardsSnapshot),
    calibrationPhases: input.calibrationPhaseSnapshot,
    engine,
  });

  if (!execution.ok && input.requireSuccess) {
    const message =
      execution.diagnostics.find((item) => item.severity === "error")
        ?.message ?? "Execucao local do metodo compilado falhou";
    throw new LocalUnprocessableError(message, execution.diagnostics);
  }

  return results;
}

function standardsOf(snapshot: unknown) {
  if (snapshot === undefined) return undefined;
  return Array.isArray(snapshot) ? snapshot : null;
}

function isCompiledSnapshot(value: unknown): boolean {
  return toRecord(value).status === "compiled";
}
