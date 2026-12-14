import {
  createCalculationEngine,
  METHOD_ENGINE_OPTIONS,
  normalizeEngineOptions,
  type CalculationEngineOptions,
} from "@calibra-facil/math-engine";
import {
  isCalibrationPhaseMode,
  normalizeStandardsForOfficialExecution,
  type CalibrationLocationInput,
  type CalibrationLocationSnapshot,
  type CalibrationPhaseInput,
  type CalibrationPhaseSnapshot as FrozenCalibrationPhaseSnapshot,
  type NormalizableStandardSnapshot,
} from "@calibra-facil/shared";
import { isRecord, toRecord } from "@calibra-facil/shared/record";
import { executeCompiledMethod } from "./execute";
import { fingerprintJson } from "./fingerprint";
import {
  METHOD_ENGINE_PACKAGE_NAME,
  type CalculationEngineLike,
  type CalibrationPhaseSnapshot,
  type CompiledMethod,
  type CompiledMethodExecutionResult,
  type EngineMetadata,
} from "./types";

export function createMethodExecutionEngine(
  options: CalculationEngineOptions = METHOD_ENGINE_OPTIONS,
): CalculationEngineLike {
  return createCalculationEngine(options);
}

export function methodEngineMetadata(
  options: CalculationEngineOptions = METHOD_ENGINE_OPTIONS,
): EngineMetadata {
  const normalized = normalizeEngineOptions(options);
  return {
    packageName: METHOD_ENGINE_PACKAGE_NAME,
    version: normalized.engineVersion,
    optionsFingerprint: fingerprintJson(normalized, "engine-options"),
  };
}

export function buildCalibrationLocationSnapshot(
  input: CalibrationLocationInput | undefined,
  existing: CalibrationLocationSnapshot | null | undefined,
  actorUserId: string,
): CalibrationLocationSnapshot | undefined {
  if (!input) return existing ?? undefined;

  return {
    type: input.type,
    addressText: input.addressText.trim(),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    recordedAt: new Date().toISOString(),
    recordedBy: actorUserId,
  };
}

export function buildCalibrationPhaseSnapshot(
  input: CalibrationPhaseInput | undefined,
  existing: FrozenCalibrationPhaseSnapshot | null | undefined,
  actorUserId: string,
): FrozenCalibrationPhaseSnapshot | undefined {
  if (!input) return existing ?? undefined;

  const blocks: FrozenCalibrationPhaseSnapshot["blocks"] = {};
  for (const [key, block] of Object.entries(input.blocks ?? {})) {
    if (!key.trim()) continue;
    if (!isCalibrationPhaseMode(block.mode)) continue;
    blocks[key] = {
      mode: block.mode,
      ...(block.reason?.trim() ? { reason: block.reason.trim() } : {}),
    };
  }

  return {
    blocks,
    recordedAt: new Date().toISOString(),
    recordedBy: actorUserId,
  };
}

export function isCalibrationLocationSnapshot(
  value: unknown,
): value is CalibrationLocationSnapshot {
  return (
    isRecord(value) &&
    (value.type === "customer_site" ||
      value.type === "lab" ||
      value.type === "other") &&
    typeof value.addressText === "string" &&
    typeof value.recordedAt === "string" &&
    typeof value.recordedBy === "string"
  );
}

export function isCalibrationPhaseSnapshot(
  value: unknown,
): value is FrozenCalibrationPhaseSnapshot {
  return (
    isRecord(value) &&
    typeof value.recordedAt === "string" &&
    typeof value.recordedBy === "string" &&
    isRecord(value.blocks) &&
    Object.values(value.blocks).every(
      (block) => isRecord(block) && isCalibrationPhaseMode(block.mode),
    )
  );
}

export const COMPILED_EXECUTION_KEY = "__compiledExecution";

export type CompiledExecutionEnvelope = Pick<
  CompiledMethodExecutionResult,
  | "methodFingerprint"
  | "engineVersion"
  | "engineOptionsFingerprint"
  | "inputFingerprint"
  | "calculationFingerprint"
  | "resultFingerprint"
  | "canonicalResultJson"
  | "formulaResults"
  | "measurementModelResults"
  | "acceptanceCriteriaResults"
  | "diagnostics"
>;

export function buildOfficialExecutionResults(
  execution: CompiledMethodExecutionResult,
): Record<string, unknown> {
  const envelope: CompiledExecutionEnvelope = {
    methodFingerprint: execution.methodFingerprint,
    engineVersion: execution.engineVersion,
    engineOptionsFingerprint: execution.engineOptionsFingerprint,
    inputFingerprint: execution.inputFingerprint,
    calculationFingerprint: execution.calculationFingerprint,
    resultFingerprint: execution.resultFingerprint,
    canonicalResultJson: execution.canonicalResultJson,
    formulaResults: execution.formulaResults,
    measurementModelResults: execution.measurementModelResults,
    acceptanceCriteriaResults: execution.acceptanceCriteriaResults,
    diagnostics: execution.diagnostics,
  };
  return { ...execution.outputs, [COMPILED_EXECUTION_KEY]: envelope };
}

export type OfficialExecutionSources = {
  data: Record<string, unknown>;
  dataFields?: unknown;
  assetSpecifications?: unknown;
  environmental?: unknown;
  standards?: readonly NormalizableStandardSnapshot[] | null;
};

export function buildOfficialExecutionInputs(
  sources: OfficialExecutionSources,
): Record<string, unknown> {
  const inputs: Record<string, unknown> = { ...sources.data };
  const dataFields = Array.isArray(sources.dataFields)
    ? sources.dataFields
    : [];
  const specifications = toRecord(sources.assetSpecifications);

  for (const field of dataFields) {
    if (!isRecord(field)) continue;
    if (
      field.source === "asset_spec" &&
      typeof field.key === "string" &&
      typeof field.assetSpecKey === "string" &&
      field.assetSpecKey &&
      specifications[field.assetSpecKey] !== undefined
    ) {
      inputs[field.key] = specifications[field.assetSpecKey];
    }
  }

  if (sources.environmental) {
    const environment = toRecord(sources.environmental);
    inputs.environment = {
      temperature: environment.temperature,
      humidity: environment.humidity,
      pressure: environment.pressure,
    };
  }

  if (sources.standards !== undefined) {
    inputs.standards =
      normalizeStandardsForOfficialExecution(sources.standards) ?? [];
  }

  return inputs;
}

export function runOfficialExecution(
  compiledMethod: CompiledMethod,
  sources: OfficialExecutionSources & {
    calibrationPhases?: CalibrationPhaseSnapshot | null;
    engine?: CalculationEngineLike;
  },
): {
  execution: CompiledMethodExecutionResult;
  results: Record<string, unknown>;
} {
  const execution = executeCompiledMethod(
    compiledMethod,
    {
      inputs: buildOfficialExecutionInputs(sources),
      calibrationPhases: sources.calibrationPhases ?? undefined,
    },
    { engine: sources.engine ?? createMethodExecutionEngine() },
  );
  return { execution, results: buildOfficialExecutionResults(execution) };
}
