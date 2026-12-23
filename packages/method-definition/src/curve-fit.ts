import type {
  DecimalText,
  FitInput,
  FitPoint,
  FitResult,
} from "@calibra-facil/math-engine";
import { compareDecimals, toExactDecimal } from "@calibra-facil/shared/decimal";

import { decimalOf } from "./decimal";
import {
  errorDiagnostic,
  infoDiagnostic,
  warningDiagnostic,
} from "./diagnostics";
import { engineFailureOf, type MethodEngine } from "./engine";
import {
  curveFitScatter,
  stepValues,
  withScatterCoverage,
} from "./curve-fit-scatter";
import {
  pointParts,
  sharedQuantityName,
  sharedRequest,
  sharedStatement,
  type PointModel,
  type SharedStatement,
} from "./curve-fit-shared";
import { rowName, type PlanEvaluation } from "./evaluation";
import type { EvaluationValues } from "./inputs";
import type {
  CompiledCurveFit,
  CompiledMethod,
  CurveFitPoint,
  CurveFitPredictionResult,
  CurveFitRefit,
  CurveFitResult,
  CurveFitSource,
  EngineCallRecord,
  MethodCurveFit,
  MethodDiagnostic,
  MethodDraft,
} from "./types";
import { recordCall } from "./worksheet";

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
  const sharedSymbols = fit.sharedQuantities ?? [];
  for (const relationship of yModel?.relationships ?? []) {
    const [a, b] = relationship.between;
    const inside = [a, b].filter((symbol) => sharedSymbols.includes(symbol));
    const [named] = inside;
    if (named === undefined) continue;
    if (inside.length === 2 && relationship.kind === "correlation") continue;
    diagnostics.push(
      errorDiagnostic(
        "CURVE_FIT_SHARED_QUANTITY_RELATED",
        inside.length === 2
          ? `The fit ${fit.key} shares ${a} and ${b}, whose relationship is stated as a covariance: state it as a correlation, which is one number at every point`
          : `The fit ${fit.key} shares ${named}, which the model relates to a quantity that is not shared: name both as shared, or neither`,
        `${path}.sharedQuantities`,
        { quantity: a, other: b },
      ),
    );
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

type RowValue = { value: DecimalText; model?: PointModel };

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
        ? { value: outcome.result.value, model: outcome }
        : null;
    }
  }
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

const NOTHING_SHARED: SharedStatement = { quantities: [], relationships: [] };

export function curveFitRequest(
  fit: CompiledCurveFit,
  points: readonly CurveFitPoint[],
  shared: SharedStatement = NOTHING_SHARED,
): FitInput {
  const enginePoints: FitPoint[] = points.map((point) => {
    const weight =
      point.refitStandardUncertainty ?? point.ownStandardUncertainty;
    if (weight === undefined) return { x: point.x, y: point.y };
    const influences = Object.fromEntries(
      Object.entries(point.influences ?? {}).map(([symbol, value]) => [
        sharedQuantityName(symbol),
        value,
      ]),
    );
    return {
      x: point.x,
      y: point.y,
      standardUncertainty: weight,
      ...(Object.keys(influences).length > 0 ? { influences } : {}),
    };
  });
  return {
    model: {
      kind: "polynomial",
      degree: fit.degree,
      intercept: fit.intercept,
      ...(fit.center === "0" ? {} : { center: fit.center }),
    },
    points: enginePoints,
    ...(fit.evaluateAt.length > 0 ? { evaluateAt: [...fit.evaluateAt] } : {}),
    ...sharedRequest(shared),
    coverageProbability: fit.coverageProbability,
    degreesOfFreedomRule: fit.degreesOfFreedomRule,
  };
}

function predictionsOf(
  points: readonly CurveFitPoint[],
  result: FitResult,
): CurveFitPredictionResult[] {
  const coverageOf = (item: FitResult["fitted"][number]) => ({
    standardUncertainty: item.standardUncertainty,
    ...(item.coverageFactor !== undefined
      ? { coverageFactor: item.coverageFactor }
      : {}),
    ...(item.expandedUncertainty !== undefined
      ? { expandedUncertainty: item.expandedUncertainty }
      : {}),
  });
  const atPoints = points.flatMap((point, index) => {
    const fitted = result.fitted[index];
    return fitted === undefined
      ? []
      : [
          {
            x: point.x,
            value: fitted.value,
            ...coverageOf(fitted),
            atPoint: true,
          },
        ];
  });
  const elsewhere = result.predictions.flatMap((prediction) =>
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
            atPoint: false,
          },
        ]
      : [],
  );
  return [...atPoints, ...elsewhere];
}

function fitResultOf(
  fit: CompiledCurveFit,
  points: readonly CurveFitPoint[],
  shared: SharedStatement,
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
    predictions: predictionsOf(points, result),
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
    ...(shared.quantities.length > 0
      ? { sharedQuantities: shared.quantities }
      : {}),
  };
}

type FitContext = {
  readonly engine: MethodEngine;
  readonly fit: CompiledCurveFit;
  readonly shared: SharedStatement;
  readonly calls: EngineCallRecord[];
  readonly path: string;
};

function fitFailed(context: FitContext, reason: string): MethodDiagnostic {
  return errorDiagnostic(
    "CURVE_FIT_FAILED",
    `The fit ${context.fit.key} ${reason}`,
    context.path,
  );
}

function madeFit(
  context: FitContext,
  points: readonly CurveFitPoint[],
): { ok: true; result: FitResult } | { ok: false; failure: MethodDiagnostic } {
  const [outcome] = context.engine.batch([
    {
      op: "curve.fit",
      input: curveFitRequest(context.fit, points, context.shared),
    },
  ]);
  if (outcome === undefined) {
    return { ok: false, failure: fitFailed(context, "has no result") };
  }
  recordCall(context.calls, "curve.fit", outcome);
  if (outcome.ok) return { ok: true, result: outcome.result };
  const engine = engineFailureOf(outcome.error);
  return {
    ok: false,
    failure: {
      ...fitFailed(context, `could not be made: ${engine.message}`),
      engine,
    },
  };
}

function refitWithScatter(
  context: FitContext,
  first: CurveFitResult,
  firstFit: FitResult,
):
  | { ok: true; result: CurveFitResult; refit: CurveFitRefit }
  | { ok: false; failure: MethodDiagnostic } {
  const { engine, fit, calls } = context;
  const scatter = curveFitScatter(engine, first.points, firstFit, calls);
  if (scatter === null) {
    return {
      ok: false,
      failure: fitFailed(
        context,
        "could not compute the standard deviation of its points about the curve",
      ),
    };
  }
  const refitted = madeFit(context, scatter.points);
  if (!refitted.ok) return refitted;
  const own = fitResultOf(fit, scatter.points, context.shared, refitted.result);
  const covered = withScatterCoverage(
    engine,
    fit,
    scatter,
    refitted.result,
    own.predictions,
    calls,
  );
  if (covered === null) {
    return {
      ok: false,
      failure: fitFailed(
        context,
        "could not compute the coverage of its scatter",
      ),
    };
  }
  const refit: CurveFitRefit = {
    standardDeviation: scatter.standardDeviation,
    firstChiSquared: first.residualSumOfSquares,
    chiSquared: refitted.result.residualSumOfSquares,
    firstInputFingerprint: first.inputFingerprint,
    firstResultFingerprint: first.resultFingerprint,
    studentFactor: covered.studentFactor,
  };
  return {
    ok: true,
    result: {
      ...own,
      predictions: covered.predictions,
      consistent: false,
      refit,
    },
    refit,
  };
}

function withOwnUncertainties(
  engine: MethodEngine,
  points: readonly CurveFitPoint[],
  variances: readonly DecimalText[],
  calls: EngineCallRecord[],
): CurveFitPoint[] | null {
  const roots = stepValues(
    engine,
    {
      values: Object.fromEntries(
        variances.map((variance, j) => [`v${j}`, variance]),
      ),
      steps: variances.map((_, j) => ({
        name: `u${j}`,
        formula: `sqrt(v${j})`,
      })),
    },
    calls,
  );
  if (roots === null) return null;
  const stated: CurveFitPoint[] = [];
  for (const [j, point] of points.entries()) {
    const own = roots.get(`u${j}`);
    if (own === undefined) return null;
    stated.push({ ...point, ownStandardUncertainty: own });
  }
  return stated;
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
    let points: CurveFitPoint[] = [];
    const models: PointModel[] = [];
    const ownVariances: DecimalText[] = [];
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
      const model = fit.uncertainty === "stated" ? y.model : undefined;
      if (model === undefined) {
        points.push({ row, x: x.value, y: y.value });
        continue;
      }
      const standardUncertainty = model.result.combinedStandardUncertainty;
      const parts =
        fit.sharedQuantities.length === 0
          ? null
          : pointParts(model.result, fit.sharedQuantities);
      models.push(model);
      if (parts !== null) ownVariances.push(parts.ownVariance);
      points.push({
        row,
        x: x.value,
        y: y.value,
        standardUncertainty,
        ...(parts === null
          ? { ownStandardUncertainty: standardUncertainty }
          : {
              sharedVariance: parts.sharedVariance,
              influences: parts.influences,
            }),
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
    const shared = sharedStatement(points, models);
    const context: FitContext = {
      engine,
      fit,
      shared: shared ?? NOTHING_SHARED,
      calls,
      path,
    };
    if (shared === null) {
      diagnostics.push(
        fitFailed(
          context,
          "shares quantities whose correlation is not the same at every point",
        ),
      );
      continue;
    }
    if (ownVariances.length > 0) {
      const stated = withOwnUncertainties(engine, points, ownVariances, calls);
      if (stated === null) {
        diagnostics.push(
          fitFailed(context, "could not compute each point's own uncertainty"),
        );
        continue;
      }
      points = stated;
    }
    const first = madeFit(context, points);
    if (!first.ok) {
      diagnostics.push(first.failure);
      continue;
    }
    let result = fitResultOf(fit, points, shared, first.result);
    if (result.consistent === false) {
      const refitted = refitWithScatter(context, result, first.result);
      if (!refitted.ok) {
        diagnostics.push(refitted.failure);
        continue;
      }
      result = refitted.result;
      diagnostics.push(
        scatterDiagnostic(
          fit,
          refitted.refit,
          result.residualDegreesOfFreedom,
          path,
        ),
      );
    }
    results.push(result);
  }
  return { results, diagnostics };
}
