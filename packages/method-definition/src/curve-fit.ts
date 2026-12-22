import type {
  DecimalText,
  FitInput,
  FitPoint,
  FitResult,
  ModelResult,
} from "@calibra-facil/math-engine";
import {
  addDecimals,
  canonicalDecimalText,
  compareDecimals,
  toExactDecimal,
  type ExactDecimal,
} from "@calibra-facil/shared/decimal";

import { decimalOf } from "./decimal";
import {
  errorDiagnostic,
  infoDiagnostic,
  warningDiagnostic,
} from "./diagnostics";
import { engineFailureOf, type MethodEngine } from "./engine";
import { curveFitScatter } from "./curve-fit-scatter";
import {
  sharedCorrelationApplies,
  withSharedCorrelation,
} from "./curve-fit-shared";
import { rowName, type PlanEvaluation } from "./evaluation";
import type { EvaluationValues } from "./inputs";
import type {
  CompiledCurveFit,
  CompiledMethod,
  CurveFitPoint,
  CurveFitRefit,
  CurveFitResult,
  CurveFitSource,
  EngineCallRecord,
  MethodCurveFit,
  MethodDiagnostic,
  MethodDraft,
} from "./types";

export const CURVE_FIT_MAX_DEGREE = 10;
const MAX_PREDICTIONS = 64;
const MIN_POINTS = 2;

function tableOf(draft: MethodDraft, key: string) {
  const input = draft.inputs.find((candidate) => candidate.key === key);
  return input?.kind === "table" ? input : undefined;
}

function sourceIsOnTable(
  draft: MethodDraft,
  tableKey: string,
  source: CurveFitSource,
): boolean {
  switch (source.kind) {
    case "column":
      return (
        tableOf(draft, tableKey)?.columns.some(
          (column) => column.key === source.columnKey,
        ) ?? false
      );
    case "formula":
      return draft.formulas.some(
        (formula) =>
          formula.key === source.key &&
          formula.scope?.kind === "table_row" &&
          formula.scope.tableKey === tableKey,
      );
    case "model":
      return draft.measurementModels.some(
        (model) =>
          model.key === source.key &&
          model.scope?.kind === "table_row" &&
          model.scope.tableKey === tableKey,
      );
  }
}

function sourceName(source: CurveFitSource): string {
  return source.kind === "column" ? source.columnKey : source.key;
}

export function compileCurveFits(draft: MethodDraft): {
  fits: CompiledCurveFit[];
  diagnostics: MethodDiagnostic[];
} {
  const diagnostics: MethodDiagnostic[] = [];
  const fits: CompiledCurveFit[] = [];
  for (const fit of draft.curveFits ?? []) {
    const compiled = compileCurveFit(draft, fit, diagnostics);
    if (compiled) fits.push(compiled);
  }
  return { fits, diagnostics };
}

function compileCurveFit(
  draft: MethodDraft,
  fit: MethodCurveFit,
  diagnostics: MethodDiagnostic[],
): CompiledCurveFit | null {
  const path = `curveFits.${fit.key}`;
  const before = diagnostics.length;
  if (!tableOf(draft, fit.tableKey)) {
    diagnostics.push(
      errorDiagnostic(
        "CURVE_FIT_TABLE_UNKNOWN",
        `The fit ${fit.key} reads the rows of ${fit.tableKey}, which is not a table of the method`,
        `${path}.tableKey`,
        { table: fit.tableKey },
      ),
    );
    return null;
  }
  for (const [axis, source] of [
    ["x", fit.x],
    ["y", fit.y],
  ] as const) {
    if (!sourceIsOnTable(draft, fit.tableKey, source)) {
      diagnostics.push(
        errorDiagnostic(
          "CURVE_FIT_SOURCE_UNKNOWN",
          `The fit ${fit.key} takes its ${axis} from ${sourceName(source)}, which is not a column, a row formula or a row model of ${fit.tableKey}`,
          `${path}.${axis}`,
          { axis, source: sourceName(source), table: fit.tableKey },
        ),
      );
    }
  }
  if (fit.uncertainty === "stated" && fit.y.kind !== "model") {
    diagnostics.push(
      errorDiagnostic(
        "CURVE_FIT_STATED_REQUIRES_MODEL",
        `The fit ${fit.key} states the uncertainty of each point, which only a measurement model's result has: take y from a model, or estimate the uncertainty from the residuals`,
        `${path}.uncertainty`,
      ),
    );
  }
  if (
    fit.degree < 0 ||
    fit.degree > CURVE_FIT_MAX_DEGREE ||
    (fit.degree === 0 && !fit.intercept)
  ) {
    diagnostics.push(
      errorDiagnostic(
        "CURVE_FIT_DEGREE_INVALID",
        `The fit ${fit.key} has degree ${fit.degree}: a polynomial of degree 0 to ${CURVE_FIT_MAX_DEGREE}, at least 1 without the constant term`,
        `${path}.degree`,
        { degree: fit.degree, maximum: CURVE_FIT_MAX_DEGREE },
      ),
    );
  }
  const center = decimalOf(fit.center ?? "0");
  const evaluateAt = (fit.evaluateAt ?? []).map(decimalOf);
  const coverageProbability = decimalOf(fit.coverageProbability);
  if (
    center === null ||
    coverageProbability === null ||
    evaluateAt.some((value) => value === null)
  ) {
    diagnostics.push(
      errorDiagnostic(
        "CURVE_FIT_VALUE_INVALID",
        `The fit ${fit.key} states a centre, a point to evaluate or a coverage probability that is not a number`,
        path,
      ),
    );
  }
  if (evaluateAt.length > MAX_PREDICTIONS) {
    diagnostics.push(
      errorDiagnostic(
        "CURVE_FIT_VALUE_INVALID",
        `The fit ${fit.key} asks for ${evaluateAt.length} points to evaluate: at most ${MAX_PREDICTIONS}`,
        `${path}.evaluateAt`,
      ),
    );
  }
  const ySource = fit.y;
  const yModel =
    ySource.kind === "model"
      ? draft.measurementModels.find((model) => model.key === ySource.key)
      : undefined;
  for (const symbol of fit.sharedQuantities ?? []) {
    if (!yModel?.quantities.some((quantity) => quantity.symbol === symbol)) {
      diagnostics.push(
        errorDiagnostic(
          "CURVE_FIT_SHARED_QUANTITY_UNKNOWN",
          `The fit ${fit.key} names ${symbol} as an influence its points share, which is not a quantity of the model that gives y`,
          `${path}.sharedQuantities`,
          { quantity: symbol },
        ),
      );
    }
  }
  if (diagnostics.length > before) return null;
  if (center === null || coverageProbability === null) return null;
  return {
    key: fit.key,
    label: fit.label,
    tableKey: fit.tableKey,
    x: fit.x,
    y: fit.y,
    uncertainty: fit.uncertainty,
    degree: fit.degree,
    intercept: fit.intercept,
    center,
    evaluateAt: evaluateAt.filter(
      (value): value is DecimalText => value !== null,
    ),
    coverageProbability,
    degreesOfFreedomRule: fit.degreesOfFreedomRule,
    sharedQuantities: fit.sharedQuantities ?? [],
    ...(fit.xUnit ? { xUnit: fit.xUnit } : {}),
    ...(fit.outputUnit ? { outputUnit: fit.outputUnit } : {}),
    ...(fit.reporting ? { reporting: fit.reporting } : {}),
    ...(fit.metadata ? { metadata: fit.metadata } : {}),
  };
}

type RowValue = { value: DecimalText; model?: ModelResult };

function rowValue(
  method: CompiledMethod,
  values: EvaluationValues,
  evaluation: PlanEvaluation,
  tableIndex: number,
  tableKey: string,
  row: number,
  source: CurveFitSource,
): RowValue | null {
  switch (source.kind) {
    case "column": {
      const value = values.tables
        .get(tableKey)
        ?.rows[row]?.get(source.columnKey);
      return value === undefined ? null : { value };
    }
    case "formula": {
      const outcome = evaluation.steps.get(
        rowName(tableIndex, row, source.key),
      );
      return outcome?.ok ? { value: outcome.value } : null;
    }
    case "model": {
      const outcome = evaluation.models.get(source.key)?.[row];
      const known = method.measurementModels.some(
        (model) => model.key === source.key,
      );
      return known && outcome?.ok
        ? { value: outcome.result.value, model: outcome.result }
        : null;
    }
  }
}

function sharedVariance(
  model: ModelResult,
  quantities: readonly string[],
): DecimalText | undefined {
  if (quantities.length === 0) return undefined;
  let total: ExactDecimal | null = toExactDecimal("0");
  for (const entry of model.budget) {
    if (!quantities.includes(entry.symbol) || entry.share === null) continue;
    const share = toExactDecimal(entry.share);
    if (total === null || share === null) return undefined;
    total = addDecimals(total, share);
  }
  if (total === null) return undefined;
  return decimalOf(canonicalDecimalText(total)) ?? undefined;
}

function decimalMin(values: readonly DecimalText[], sign: 1 | -1): DecimalText {
  return values.reduce((best, value) => {
    const a = toExactDecimal(value);
    const b = toExactDecimal(best);
    if (a === null || b === null) return best;
    return compareDecimals(a, b) * sign < 0 ? value : best;
  });
}

function atMost(left: DecimalText, right: DecimalText): boolean {
  const a = toExactDecimal(left);
  const b = toExactDecimal(right);
  return a !== null && b !== null && compareDecimals(a, b) <= 0;
}

export type CurveFitEvaluation = {
  readonly results: CurveFitResult[];
  readonly diagnostics: MethodDiagnostic[];
};

export function curveFitRequest(
  fit: CompiledCurveFit,
  points: readonly CurveFitPoint[],
  evaluateAt: readonly DecimalText[] = [
    ...points.map((point) => point.x),
    ...fit.evaluateAt,
  ],
): FitInput {
  const enginePoints: FitPoint[] = points.map((point) => {
    const weight = point.refitStandardUncertainty ?? point.standardUncertainty;
    return weight === undefined
      ? { x: point.x, y: point.y }
      : { x: point.x, y: point.y, standardUncertainty: weight };
  });
  return {
    model: {
      kind: "polynomial",
      degree: fit.degree,
      intercept: fit.intercept,
      ...(fit.center === "0" ? {} : { center: fit.center }),
    },
    points: enginePoints,
    evaluateAt: [...evaluateAt],
    coverageProbability: fit.coverageProbability,
    degreesOfFreedomRule: fit.degreesOfFreedomRule,
  };
}

export function curveFitRequests(
  fit: CompiledCurveFit,
  points: readonly CurveFitPoint[],
): FitInput[] {
  const evaluateAt = [...points.map((point) => point.x), ...fit.evaluateAt];
  const requests: FitInput[] = [];
  for (let start = 0; start < evaluateAt.length; start += MAX_PREDICTIONS) {
    requests.push(
      curveFitRequest(
        fit,
        points,
        evaluateAt.slice(start, start + MAX_PREDICTIONS),
      ),
    );
  }
  return requests.length > 0 ? requests : [curveFitRequest(fit, points, [])];
}

function sameFit(first: FitResult, other: FitResult): boolean {
  const same = (a: readonly unknown[], b: readonly unknown[]) =>
    JSON.stringify(a) === JSON.stringify(b);
  return (
    same(first.parameters, other.parameters) &&
    same(first.covariance, other.covariance) &&
    first.degreesOfFreedom === other.degreesOfFreedom &&
    first.residualSumOfSquares === other.residualSumOfSquares
  );
}

function mergedFit(results: readonly FitResult[]): FitResult | null {
  const [first, ...rest] = results;
  if (first === undefined) return null;
  if (!rest.every((other) => sameFit(first, other))) return null;
  return {
    ...first,
    predictions: results.flatMap((result) => result.predictions),
  };
}

function fitResultOf(
  fit: CompiledCurveFit,
  points: readonly CurveFitPoint[],
  result: FitResult,
): CurveFitResult {
  const firstPower = fit.intercept ? 0 : 1;
  return {
    key: fit.key,
    inputFingerprint: result.inputFingerprint,
    resultFingerprint: result.resultFingerprint,
    points: [...points],
    parameters: result.parameters.map((parameter, index) => ({
      name: parameter.name,
      power: firstPower + index,
      value: parameter.value,
      standardUncertainty: parameter.standardUncertainty,
    })),
    covariance: result.covariance.map((row) => [...row]),
    correlation: result.correlation.map((row) => [...row]),
    degreesOfFreedom: result.degreesOfFreedom,
    residualDegreesOfFreedom: result.residualDegreesOfFreedom,
    residualSumOfSquares: result.residualSumOfSquares,
    ...(result.residualStandardDeviation !== undefined
      ? { residualStandardDeviation: result.residualStandardDeviation }
      : {}),
    ...(result.rSquared !== undefined ? { rSquared: result.rSquared } : {}),
    consistent:
      fit.uncertainty === "stated"
        ? atMost(result.residualSumOfSquares, result.residualDegreesOfFreedom)
        : null,
    predictions: result.predictions.flatMap((prediction, index) =>
      "x" in prediction
        ? [
            {
              x: prediction.x,
              value: prediction.value,
              standardUncertainty: prediction.standardUncertainty,
              ...(prediction.coverageFactor !== undefined
                ? { coverageFactor: prediction.coverageFactor }
                : {}),
              ...(prediction.expandedUncertainty !== undefined
                ? { expandedUncertainty: prediction.expandedUncertainty }
                : {}),
              atPoint: index < points.length,
            },
          ]
        : [],
    ),
    range: {
      low: decimalMin(
        points.map((point) => point.x),
        1,
      ),
      high: decimalMin(
        points.map((point) => point.x),
        -1,
      ),
    },
    diagnostics: [...result.diagnostics],
  };
}

function madeFit(
  engine: MethodEngine,
  fit: CompiledCurveFit,
  points: readonly CurveFitPoint[],
  calls: EngineCallRecord[],
  path: string,
  diagnostics: MethodDiagnostic[],
): FitResult | null {
  const requests = curveFitRequests(fit, points);
  const outcomes = engine.batch(
    requests.map((input) => ({ op: "curve.fit" as const, input })),
  );
  const refused = outcomes.find((candidate) => !candidate.ok);
  const outcome = refused ?? outcomes[0];
  if (!outcome?.ok) {
    const failure = outcome ? engineFailureOf(outcome.error) : undefined;
    if (failure) {
      calls.push({
        op: "curve.fit",
        refused: {
          code: failure.code,
          path: failure.path,
          params: failure.params,
        },
      });
    }
    diagnostics.push({
      ...errorDiagnostic(
        "CURVE_FIT_FAILED",
        `The fit ${fit.key} could not be made: ${failure?.message ?? "no result"}`,
        path,
      ),
      ...(failure ? { engine: failure } : {}),
    });
    return null;
  }
  const fitted = outcomes.flatMap((candidate) =>
    candidate.ok ? [candidate.result] : [],
  );
  for (const chunk of fitted) {
    calls.push({
      op: "curve.fit",
      inputFingerprint: chunk.inputFingerprint,
      resultFingerprint: chunk.resultFingerprint,
    });
  }
  const merged = mergedFit(fitted);
  if (merged === null) {
    diagnostics.push(
      errorDiagnostic(
        "CURVE_FIT_FAILED",
        `The fit ${fit.key} gave different parameters in the requests its ${points.length} points were evaluated in`,
        path,
      ),
    );
  }
  return merged;
}

function refitWithScatter(
  engine: MethodEngine,
  fit: CompiledCurveFit,
  first: CurveFitResult,
  calls: EngineCallRecord[],
  path: string,
):
  | { result: CurveFitResult; refit: CurveFitRefit }
  | { failure: MethodDiagnostic } {
  const scatter = curveFitScatter(engine, first, calls);
  if (scatter === null) {
    return {
      failure: errorDiagnostic(
        "CURVE_FIT_FAILED",
        `The fit ${fit.key} could not compute the standard deviation of its points about the curve`,
        path,
      ),
    };
  }
  const failures: MethodDiagnostic[] = [];
  const refitted = madeFit(engine, fit, scatter.points, calls, path, failures);
  const [failure] = failures;
  if (refitted === null) {
    return {
      failure:
        failure ??
        errorDiagnostic(
          "CURVE_FIT_FAILED",
          `The fit ${fit.key} could not be made again`,
          path,
        ),
    };
  }
  const refit: CurveFitRefit = {
    standardDeviation: scatter.standardDeviation,
    firstChiSquared: first.residualSumOfSquares,
    chiSquared: refitted.residualSumOfSquares,
    firstInputFingerprint: first.inputFingerprint,
    firstResultFingerprint: first.resultFingerprint,
  };
  return {
    result: {
      ...fitResultOf(fit, scatter.points, refitted),
      consistent: false,
      refit,
    },
    refit,
  };
}

function scatterDiagnostic(
  fit: CompiledCurveFit,
  refit: CurveFitRefit,
  degreesOfFreedom: DecimalText,
  path: string,
): MethodDiagnostic {
  const unit = fit.outputUnit ? ` ${fit.outputUnit}` : "";
  return infoDiagnostic(
    "CURVE_FIT_SCATTER_ADDED",
    `The points of the fit ${fit.key} scatter about the curve more than their stated uncertainties explain (chi-squared ${refit.firstChiSquared} for ${degreesOfFreedom} degrees of freedom): their standard deviation about the curve, ${refit.standardDeviation}${unit}, was added to each point's uncertainty and the curve fitted again; if it is large, another degree may describe the points better`,
    path,
    {
      chiSquared: refit.firstChiSquared,
      degreesOfFreedom,
      standardDeviation: refit.standardDeviation,
      ...(fit.outputUnit ? { unit: fit.outputUnit } : {}),
    },
  );
}

export function evaluateCurveFits(
  engine: MethodEngine,
  method: CompiledMethod,
  values: EvaluationValues,
  evaluation: PlanEvaluation,
  tableIndex: ReadonlyMap<string, number>,
  calls: EngineCallRecord[],
): CurveFitEvaluation {
  const results: CurveFitResult[] = [];
  const diagnostics: MethodDiagnostic[] = [];
  for (const fit of method.curveFits ?? []) {
    const path = `curveFits.${fit.key}`;
    const index = tableIndex.get(fit.tableKey);
    const rows = values.tables.get(fit.tableKey)?.rows.length ?? 0;
    if (index === undefined || rows === 0) continue;
    const points: CurveFitPoint[] = [];
    const leftOut: number[] = [];
    for (let row = 0; row < rows; row += 1) {
      const x = rowValue(
        method,
        values,
        evaluation,
        index,
        fit.tableKey,
        row,
        fit.x,
      );
      const y = rowValue(
        method,
        values,
        evaluation,
        index,
        fit.tableKey,
        row,
        fit.y,
      );
      if (x === null || y === null) {
        leftOut.push(row);
        continue;
      }
      const stated =
        fit.uncertainty === "stated"
          ? y.model?.combinedStandardUncertainty
          : undefined;
      const shared =
        y.model === undefined
          ? undefined
          : sharedVariance(y.model, fit.sharedQuantities);
      points.push({
        row,
        x: x.value,
        y: y.value,
        ...(stated !== undefined ? { standardUncertainty: stated } : {}),
        ...(shared !== undefined ? { sharedVariance: shared } : {}),
      });
    }
    if (leftOut.length > 0) {
      diagnostics.push(
        warningDiagnostic(
          "CURVE_FIT_POINTS_LEFT_OUT",
          `The fit ${fit.key} leaves out the rows ${leftOut.map((row) => row + 1).join(", ")} of ${fit.tableKey}, which have no x or no y`,
          path,
          { rows: leftOut.map((row) => row + 1).join(", ") },
        ),
      );
    }
    const parameters = fit.degree + (fit.intercept ? 1 : 0);
    const needed = Math.max(
      MIN_POINTS,
      parameters + (fit.uncertainty === "residuals" ? 1 : 0),
    );
    if (points.length < needed) {
      diagnostics.push(
        warningDiagnostic(
          "CURVE_FIT_TOO_FEW_POINTS",
          `The fit ${fit.key} needs at least ${needed} points with x and y, and has ${points.length}: it is not made`,
          path,
          { points: points.length, minimum: needed },
        ),
      );
      continue;
    }
    const first = madeFit(engine, fit, points, calls, path, diagnostics);
    if (first === null) continue;
    let own = fitResultOf(fit, points, first);
    if (own.consistent === false) {
      const refitted = refitWithScatter(engine, fit, own, calls, path);
      if ("failure" in refitted) {
        diagnostics.push(refitted.failure);
        continue;
      }
      own = refitted.result;
      diagnostics.push(
        scatterDiagnostic(
          fit,
          refitted.refit,
          own.residualDegreesOfFreedom,
          path,
        ),
      );
    }
    const result = sharedCorrelationApplies(fit, own)
      ? withSharedCorrelation(engine, fit, own, calls)
      : own;
    if (result === null) {
      diagnostics.push(
        errorDiagnostic(
          "CURVE_FIT_FAILED",
          `The fit ${fit.key} could not add back the variance its points share`,
          path,
        ),
      );
      continue;
    }
    results.push(result);
  }
  return { results, diagnostics };
}
