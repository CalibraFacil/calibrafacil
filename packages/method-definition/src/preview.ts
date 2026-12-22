import type { DecimalText, ModelResult } from "@calibra-facil/math-engine";
import { criterionHolds } from "./criteria";
import { roundsToWrittenFigure } from "@calibra-facil/shared/decimal";
import { writtenFigureOf } from "./decimal";
import { errorDiagnostic } from "./diagnostics";
import type { MethodEngine } from "./engine";
import {
  evaluatePlan,
  failureDiagnostic,
  rowName,
  tableIndexes,
  type PlanEvaluation,
} from "./evaluation";
import { evaluateCurveFits } from "./curve-fit";
import { collectEvaluationValues } from "./inputs";
import { statedResult, type StatedResult } from "./stated-result";
import { isActive } from "./plan";
import { missingFailure, type StepOutcome } from "./worksheet";
import type {
  AcceptanceCriterionPreviewResult,
  CalibrationPhaseSnapshot,
  CompiledMeasurementModelDefinition,
  DominantDistributionCoverage,
  CompiledMethod,
  CurveFitResult,
  EngineCallRecord,
  ExpectedFigure,
  FormulaOutput,
  FormulaPreviewResult,
  JointModelResult,
  MeasurementModelPreviewResult,
  MethodDiagnostic,
  MethodPreviewResult,
  MethodPreviewScenario,
  RunMethodPreviewOptions,
} from "./types";

export type MethodEvaluation = {
  formulaResults: FormulaPreviewResult[];
  measurementModelResults: MeasurementModelPreviewResult[];
  jointResults: readonly JointModelResult[];
  fitResults: readonly CurveFitResult[];
  acceptanceCriteriaResults: AcceptanceCriterionPreviewResult[];
  diagnostics: MethodDiagnostic[];
  outputs: Record<string, FormulaOutput>;
  calls: EngineCallRecord[];
};

type Expected = MethodPreviewScenario["expected"];

const INFINITE_FIGURE = "Infinity";

function claimedCoverage(
  model: CompiledMeasurementModelDefinition,
): Pick<
  MeasurementModelPreviewResult,
  "coverageFactorProbability" | "degreesOfFreedomRule"
> {
  return model.coverage.kind === "factor"
    ? { coverageFactorProbability: model.coverage.probability }
    : { degreesOfFreedomRule: model.coverage.degreesOfFreedomRule };
}

function rowOutcomes(
  evaluation: PlanEvaluation,
  outcomes: ReadonlyMap<string, StepOutcome>,
  tableIndex: number,
  table: string,
  name: string,
): StepOutcome[] {
  const rows = evaluation.rowCounts.get(table) ?? 0;
  return Array.from({ length: rows }, (_, row) => {
    const outcome = outcomes.get(rowName(tableIndex, row, name));
    return outcome ?? { ok: false, failure: missingFailure(name) };
  });
}

export function evaluateCompiledMethod(
  method: CompiledMethod,
  rawInputs: Record<string, unknown>,
  phases: CalibrationPhaseSnapshot | undefined,
  engine: MethodEngine,
  expected?: Expected,
): MethodEvaluation {
  const diagnostics: MethodDiagnostic[] = [];
  const values = collectEvaluationValues(
    method.inputs,
    rawInputs,
    phases,
    diagnostics,
  );
  const evaluation = evaluatePlan(engine, method, values, phases);
  const tableIndex = tableIndexes(method);
  const formulaResults: FormulaPreviewResult[] = [];
  const measurementModelResults: MeasurementModelPreviewResult[] = [];
  const acceptanceCriteriaResults: AcceptanceCriterionPreviewResult[] = [];
  const outputs: Record<string, FormulaOutput> = {};

  for (const formula of method.formulas) {
    const step = method.plan.formulaSteps.find(
      (item) =>
        item.origin.kind === "formula" && item.origin.key === formula.key,
    );
    if (!step || !isActive(step.activation, phases)) continue;
    const path = `formulas.${formula.key}`;
    let value: FormulaOutput | undefined;
    if (step.scope.kind === "row") {
      const table = step.scope.table;
      if (evaluation.missingTables.has(table)) {
        diagnostics.push(
          failureDiagnostic(
            "ROW_FORMULA_TABLE_INPUT_MISSING",
            `Row formula ${formula.key} requires table input ${table}`,
            `inputs.${table}`,
            missingFailure(table),
          ),
        );
        continue;
      }
      const outcomes = rowOutcomes(
        evaluation,
        evaluation.steps,
        tableIndex.get(table) ?? 0,
        table,
        formula.key,
      );
      const rowValues: DecimalText[] = [];
      outcomes.forEach((outcome, row) => {
        if (outcome.ok) {
          rowValues.push(outcome.value);
          return;
        }
        diagnostics.push(
          failureDiagnostic(
            "ROW_FORMULA_PREVIEW_FAILED",
            `Formula ${formula.key} failed for row ${row}`,
            `${path}.${row}`,
            outcome.failure,
            { row },
          ),
        );
      });
      if (rowValues.length === outcomes.length) value = rowValues;
    } else {
      const outcome = evaluation.steps.get(formula.key);
      if (outcome?.ok) value = outcome.value;
      else if (outcome) {
        diagnostics.push(
          failureDiagnostic(
            "FORMULA_PREVIEW_FAILED",
            `Formula ${formula.key} failed`,
            path,
            outcome.failure,
          ),
        );
      }
    }
    if (value === undefined) continue;
    outputs[formula.key] = value;
    formulaResults.push({
      key: formula.key,
      value,
      normalForm: formula.normalForm,
      formulaFingerprint: formula.formulaFingerprint,
    });
    validateExpected(
      value,
      expected?.formulas?.[formula.key],
      path,
      diagnostics,
    );
  }

  for (const model of method.measurementModels) {
    const outcomes = evaluation.models.get(model.key);
    if (!outcomes) continue;
    const path = `measurementModels.${model.key}`;
    const rowScoped = model.scope?.kind === "table_row";
    if (rowScoped && model.scope?.kind === "table_row") {
      const table = model.scope.tableKey;
      if (evaluation.missingTables.has(table)) {
        diagnostics.push(
          failureDiagnostic(
            "ROW_MEASUREMENT_MODEL_TABLE_INPUT_MISSING",
            `Measurement model ${model.key} requires table input ${table}`,
            `inputs.${table}`,
            missingFailure(table),
          ),
        );
        continue;
      }
    }
    const results: ModelResult[] = [];
    const stated: StatedResult[] = [];
    const dominant: (DominantDistributionCoverage | null)[] = [];
    outcomes.forEach((outcome, row) => {
      if (outcome.ok) {
        results.push(outcome.result);
        stated.push(statedResult(outcome.result, outcome.request));
        dominant.push(outcome.dominant ?? null);
        return;
      }
      diagnostics.push(
        rowScoped
          ? failureDiagnostic(
              "ROW_MEASUREMENT_MODEL_PREVIEW_FAILED",
              `Measurement model ${model.key} failed for row ${row}`,
              `${path}.${row}`,
              outcome.failure,
              { row },
            )
          : failureDiagnostic(
              "MEASUREMENT_MODEL_PREVIEW_FAILED",
              `Measurement model ${model.key} failed`,
              path,
              outcome.failure,
            ),
      );
    });
    if (results.length !== outcomes.length) continue;
    const expectedModel = expected?.measurementModels?.[model.key];
    if (rowScoped) {
      measurementModelResults.push({
        key: model.key,
        result: results,
        stated,
        ...claimedCoverage(model),
        ...(dominant.some((entry) => entry !== null)
          ? { dominantDistribution: dominant }
          : {}),
      });
      outputs[model.key] = results.map((result) => result.value);
      validateExpected(
        results.map((result) => result.value),
        expectedModel?.estimate,
        `${path}.estimate`,
        diagnostics,
      );
      validateExpected(
        results.map((result) => result.combinedStandardUncertainty),
        expectedModel?.standardUncertainty,
        `${path}.standardUncertainty`,
        diagnostics,
      );
      validateExpected(
        results.map((result) => result.expandedUncertainty),
        expectedModel?.expandedUncertainty,
        `${path}.expandedUncertainty`,
        diagnostics,
      );
      validateExpected(
        results.map((result) => result.coverageFactor),
        expectedModel?.coverageFactor,
        `${path}.coverageFactor`,
        diagnostics,
      );
      validateExpected(
        results.map((result) => result.effectiveDegreesOfFreedom),
        expectedModel?.effectiveDegreesOfFreedom,
        `${path}.effectiveDegreesOfFreedom`,
        diagnostics,
      );
      continue;
    }
    const [result] = results;
    const [scalarStated] = stated;
    if (!result || !scalarStated) continue;
    const [scalarDominant] = dominant;
    measurementModelResults.push({
      key: model.key,
      result,
      stated: scalarStated,
      ...claimedCoverage(model),
      ...(scalarDominant ? { dominantDistribution: scalarDominant } : {}),
    });
    outputs[model.key] = result.value;
    validateExpected(
      result.value,
      expectedModel?.estimate,
      `${path}.estimate`,
      diagnostics,
    );
    validateExpected(
      result.combinedStandardUncertainty,
      expectedModel?.standardUncertainty,
      `${path}.standardUncertainty`,
      diagnostics,
    );
    validateExpected(
      result.expandedUncertainty,
      expectedModel?.expandedUncertainty,
      `${path}.expandedUncertainty`,
      diagnostics,
    );
    validateExpected(
      result.coverageFactor,
      expectedModel?.coverageFactor,
      `${path}.coverageFactor`,
      diagnostics,
    );
    validateExpected(
      result.effectiveDegreesOfFreedom,
      expectedModel?.effectiveDegreesOfFreedom,
      `${path}.effectiveDegreesOfFreedom`,
      diagnostics,
    );
  }

  for (const planCriterion of method.plan.criteria) {
    if (!isActive(planCriterion.activation, phases)) continue;
    const criterion = method.acceptanceCriteria.find(
      (item) => item.key === planCriterion.key,
    );
    if (!criterion) continue;
    const outcomes =
      planCriterion.stage === "formulas"
        ? evaluation.steps
        : evaluation.criterionSteps;
    const left = outcomes.get(planCriterion.left);
    const right = outcomes.get(planCriterion.right);
    const path = `acceptanceCriteria.${criterion.key}`;
    const failed = [left, right].find(
      (outcome) => outcome !== undefined && !outcome.ok,
    );
    if (failed && !failed.ok) {
      diagnostics.push(
        failureDiagnostic(
          "ACCEPTANCE_CRITERION_PREVIEW_FAILED",
          `Acceptance criterion ${criterion.key} failed`,
          path,
          failed.failure,
        ),
      );
      continue;
    }
    if (!left?.ok || !right?.ok) continue;
    const passed = criterionHolds(
      left.value,
      planCriterion.operator,
      right.value,
    );
    acceptanceCriteriaResults.push({
      key: criterion.key,
      passed,
      severity: criterion.severity,
      message: criterion.message,
      left: left.value,
      right: right.value,
    });
    if (!passed && criterion.severity === "blocking") {
      diagnostics.push(
        errorDiagnostic(
          "BLOCKING_ACCEPTANCE_CRITERION_FAILED",
          criterion.message,
          path,
        ),
      );
    }
  }

  const fits = evaluateCurveFits(
    engine,
    method,
    values,
    evaluation,
    tableIndex,
    evaluation.calls,
  );
  diagnostics.push(...fits.diagnostics);

  return {
    formulaResults,
    measurementModelResults,
    jointResults: evaluation.joint,
    fitResults: fits.results,
    acceptanceCriteriaResults,
    diagnostics,
    outputs,
    calls: evaluation.calls,
  };
}

export function runMethodPreview(
  method: CompiledMethod,
  scenario: MethodPreviewScenario,
  options: RunMethodPreviewOptions,
): MethodPreviewResult {
  const evaluation = evaluateCompiledMethod(
    method,
    scenario.inputs,
    options.calibrationPhases ?? scenario.calibrationPhases,
    options.engine,
    scenario.expected,
  );
  const hasErrors = evaluation.diagnostics.some(
    (item) => item.severity === "error",
  );
  return {
    scenarioKey: scenario.key,
    passed: scenario.expectFailure ? hasErrors : !hasErrors,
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
    calls: evaluation.calls,
  };
}

function validateExpected(
  actual: string | readonly string[],
  expected: ExpectedFigure | undefined,
  path: string,
  diagnostics: MethodDiagnostic[],
): void {
  if (expected === undefined) return;
  if (typeof actual !== "string" || Array.isArray(expected)) {
    if (typeof actual === "string" || !Array.isArray(expected)) {
      diagnostics.push(
        errorDiagnostic(
          "PREVIEW_EXPECTED_VALUE_MISMATCH",
          `Preview expected ${path} to be ${Array.isArray(expected) ? "an array" : "a single value"}`,
          path,
        ),
      );
      return;
    }
    if (actual.length !== expected.length) {
      diagnostics.push(
        errorDiagnostic(
          "PREVIEW_EXPECTED_VALUE_MISMATCH",
          `Preview expected ${expected.length} values at ${path} but got ${actual.length}`,
          path,
        ),
      );
      return;
    }
    actual.forEach((item, index) => {
      validateExpected(item, expected[index], `${path}.${index}`, diagnostics);
    });
    return;
  }
  if (actual === INFINITE_FIGURE || expected === INFINITE_FIGURE) {
    if (actual !== expected) {
      diagnostics.push(
        errorDiagnostic(
          "PREVIEW_EXPECTED_VALUE_MISMATCH",
          `Preview expected ${String(expected)} but got ${actual}`,
          path,
          { expected: String(expected), actual },
        ),
      );
    }
    return;
  }
  const figure = writtenFigureOf(expected);
  if (figure === null) {
    diagnostics.push(
      errorDiagnostic(
        "PREVIEW_EXPECTED_VALUE_INVALID",
        `Preview expected value at ${path} is not a decimal number`,
        path,
      ),
    );
    return;
  }
  if (!roundsToWrittenFigure(actual, figure)) {
    diagnostics.push(
      errorDiagnostic(
        "PREVIEW_EXPECTED_VALUE_MISMATCH",
        `Preview expected ${figure} but got ${actual}, which does not round to it at the digits written`,
        path,
        { expected: figure, actual },
      ),
    );
  }
}
