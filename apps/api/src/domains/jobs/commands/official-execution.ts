import type {
  AssetSnapshot,
  CalibrationPhaseSnapshot,
  EnvironmentalSnapshot,
  MethodSnapshot,
  StandardSnapshot,
} from "@calibra-facil/db/schema";
import { decisionRuleOf } from "@calibra-facil/shared/decision-rule";
import {
  CONFORMITY_RESULTS_KEY,
  evaluateConformity,
  parseCompiledMethod,
  runOfficialExecution,
  type CompiledMethod,
  type CompiledMethodExecutionResult,
  type MethodDiagnostic,
  type MethodDiagnosticCode,
  type MethodEngine,
} from "@calibra-facil/method-definition";

function executionDiagnostic(
  code: MethodDiagnosticCode,
  message: string,
  path: string,
): MethodDiagnostic {
  return { code, severity: "error", message, path };
}

export type CompiledSnapshotFailureKind =
  | "snapshot_required"
  | "snapshot_invalid"
  | "snapshot_mismatch";

type CompiledSnapshotResult =
  | { ok: true; compiledMethod: CompiledMethod }
  | {
      ok: false;
      kind: CompiledSnapshotFailureKind;
      message: string;
      diagnostics: MethodDiagnostic[];
    };

function getCompiledMethodSnapshot(
  methodSnapshot: MethodSnapshot | null | undefined,
): CompiledSnapshotResult {
  const compiledMethod = methodSnapshot?.compiledMethod;
  if (
    !methodSnapshot ||
    !compiledMethod ||
    typeof compiledMethod !== "object" ||
    !methodSnapshot.methodFingerprint ||
    !methodSnapshot.engineVersion ||
    !methodSnapshot.engineContractVersion ||
    !methodSnapshot.engineModuleSha256 ||
    !methodSnapshot.normalizedMethodJson
  ) {
    const message =
      "Snapshot compilado do método é obrigatório para execução regulada";
    return {
      ok: false,
      kind: "snapshot_required",
      message,
      diagnostics: [
        executionDiagnostic(
          "COMPILED_METHOD_SNAPSHOT_REQUIRED",
          message,
          "methodSnapshot.compiledMethod",
        ),
      ],
    };
  }

  const candidate = parseCompiledMethod(compiledMethod);
  if (!candidate) {
    const message = "Snapshot compilado do método possui formato inválido";
    return {
      ok: false,
      kind: "snapshot_invalid",
      message,
      diagnostics: [
        executionDiagnostic(
          "COMPILED_METHOD_SNAPSHOT_INVALID",
          message,
          "methodSnapshot.compiledMethod",
        ),
      ],
    };
  }

  const mismatches: MethodDiagnostic[] = [];
  if (candidate.methodFingerprint !== methodSnapshot.methodFingerprint) {
    mismatches.push(
      executionDiagnostic(
        "COMPILED_METHOD_SNAPSHOT_MISMATCH",
        "Fingerprint do método compilado diverge do snapshot do job",
        "methodSnapshot.methodFingerprint",
      ),
    );
  }
  if (candidate.engine.engineVersion !== methodSnapshot.engineVersion) {
    mismatches.push(
      executionDiagnostic(
        "COMPILED_METHOD_SNAPSHOT_MISMATCH",
        "Versão do engine compilado diverge do snapshot do job",
        "methodSnapshot.engineVersion",
      ),
    );
  }
  if (
    candidate.engine.contractVersion !== methodSnapshot.engineContractVersion
  ) {
    mismatches.push(
      executionDiagnostic(
        "COMPILED_METHOD_SNAPSHOT_MISMATCH",
        "Versão do contrato do engine compilado diverge do snapshot do job",
        "methodSnapshot.engineContractVersion",
      ),
    );
  }
  if (candidate.engine.moduleSha256 !== methodSnapshot.engineModuleSha256) {
    mismatches.push(
      executionDiagnostic(
        "COMPILED_METHOD_SNAPSHOT_MISMATCH",
        "SHA-256 do módulo do engine compilado diverge do snapshot do job",
        "methodSnapshot.engineModuleSha256",
      ),
    );
  }
  if (candidate.normalizedMethodJson !== methodSnapshot.normalizedMethodJson) {
    mismatches.push(
      executionDiagnostic(
        "COMPILED_METHOD_SNAPSHOT_MISMATCH",
        "JSON normalizado do método compilado diverge do snapshot do job",
        "methodSnapshot.normalizedMethodJson",
      ),
    );
  }
  if (mismatches.length > 0) {
    return {
      ok: false,
      kind: "snapshot_mismatch",
      message: "Snapshot compilado do método diverge dos metadados do job",
      diagnostics: mismatches,
    };
  }

  return { ok: true, compiledMethod: candidate };
}

type OfficialExecutionOutcome =
  | {
      ok: true;
      results: Record<string, unknown>;
      execution: CompiledMethodExecutionResult;
    }
  | {
      ok: false;
      kind: CompiledSnapshotFailureKind | "execution_failed";
      message: string;
      diagnostics: MethodDiagnostic[];
    };

export function executeOfficialCompiledSnapshot(params: {
  engine: MethodEngine;
  methodSnapshot: MethodSnapshot;
  data: Record<string, unknown>;
  assetSnapshot: AssetSnapshot;
  standardsSnapshot: StandardSnapshot[] | null | undefined;
  environmentalSnapshot: EnvironmentalSnapshot | null | undefined;
  calibrationPhaseSnapshot: CalibrationPhaseSnapshot | null | undefined;
  requireSuccess: boolean;
}): OfficialExecutionOutcome {
  const snapshot = getCompiledMethodSnapshot(params.methodSnapshot);
  if (!snapshot.ok) {
    return snapshot;
  }

  const { execution, results } = runOfficialExecution(snapshot.compiledMethod, {
    data: params.data,
    dataFields: params.methodSnapshot.dataFields,
    assetSpecifications: params.assetSnapshot.specifications,
    environmental: params.environmentalSnapshot,
    standards: params.standardsSnapshot,
    calibrationPhases: params.calibrationPhaseSnapshot,
    engine: params.engine,
  });

  if (!execution.ok && params.requireSuccess) {
    return {
      ok: false,
      kind: "execution_failed",
      diagnostics: execution.diagnostics,
      message:
        execution.diagnostics.find((item) => item.severity === "error")
          ?.message ?? "Execução oficial do método compilado falhou",
    };
  }

  const rule = decisionRuleOf(params.methodSnapshot);
  return {
    ok: true,
    results:
      rule === null
        ? results
        : {
            ...results,
            [CONFORMITY_RESULTS_KEY]: evaluateConformity({
              engine: params.engine,
              rule,
              method: {
                formulas: params.methodSnapshot.formulas ?? [],
                measurementModels:
                  params.methodSnapshot.measurementModels ?? [],
              },
              results,
            }),
          },
    execution,
  };
}
