import type { CertificateLayoutGap } from "@calibra-facil/contracts/certificate-render-failure";
import type { CertificateJobData } from "@calibra-facil/certificate-data";
import {
  fillMessage,
  type CalibrationCertificateData,
  type CertificateMessages,
} from "@calibra-facil/documents";
import {
  approximateCoveragePercent,
  formatAsRecorded,
  formatCoverageFactor,
  formatSharePercent,
  readReportValue,
  roundMeasurementForReport,
  roundParameterForReport,
  compareDecimals,
} from "@calibra-facil/shared/decimal";
import { isRecord } from "@calibra-facil/shared/record";
import {
  curveFitEquation,
  curveFitParameterSymbol,
  recordedFitResults,
  type RecordedFitResult,
} from "@calibra-facil/shared/measurement-report";

type CurveFitDeclaration = NonNullable<
  NonNullable<CertificateJobData["methodSnapshot"]>["curveFits"]
>[number];

type CertificateCurveFit = NonNullable<
  CalibrationCertificateData["curveFits"]
>[number];

function centerText(center: unknown): string | null {
  const exact = readReportValue(center ?? "0");
  if (exact === null || exact.coefficient === 0n) return null;
  return formatAsRecorded(center);
}

function sourceLabel(
  job: CertificateJobData,
  fit: CurveFitDeclaration,
): string {
  const snapshot = job.methodSnapshot;
  const source = fit.x;
  if (source.kind === "column") {
    const table = snapshot?.dataFields?.find(
      (field) => field.key === fit.tableKey,
    );
    const column = table?.columns?.find(
      (candidate) => candidate.key === source.columnKey,
    );
    return column?.label ?? source.columnKey;
  }
  if (source.kind === "formula") {
    return (
      snapshot?.formulas?.find((formula) => formula.outputKey === source.key)
        ?.label ?? source.key
    );
  }
  return (
    snapshot?.measurementModels?.find((model) => model.key === source.key)
      ?.label ?? source.key
  );
}

function sharedLabels(
  job: CertificateJobData,
  fit: CurveFitDeclaration,
): string[] {
  const source = fit.y;
  if (source.kind !== "model") return [];
  const model = job.methodSnapshot?.measurementModels?.find(
    (candidate) => candidate.key === source.key,
  );
  const quantities = model?.quantities ?? [];
  return (fit.sharedQuantities ?? []).map((symbol) => {
    const quantity = quantities.find(
      (candidate) => isRecord(candidate) && candidate.symbol === symbol,
    );
    return isRecord(quantity) && typeof quantity.label === "string"
      ? quantity.label
      : symbol;
  });
}

function largestShare(result: RecordedFitResult): string | null {
  let largest: string | null = null;
  for (const point of result.points) {
    const share = readReportValue(point.sharedVariance);
    const known = readReportValue(largest);
    if (share === null) continue;
    if (known === null || compareDecimals(share, known) > 0) {
      largest = point.sharedVariance;
    }
  }
  return largest;
}

function withUnit(text: string | null, unit: string | null | undefined) {
  return text === null ? "" : unit ? `${text} ${unit}` : text;
}

function statementsOf(
  job: CertificateJobData,
  fit: CurveFitDeclaration,
  result: RecordedFitResult,
  m: CertificateMessages,
): string[] {
  const equation = curveFitEquation(
    result.parameters.map((parameter) => parameter.power),
    centerText(fit.center),
  );
  const range = result.range;
  const base = {
    equation,
    count: String(result.points.length),
    x: sourceLabel(job, fit),
    low: withUnit(range ? formatAsRecorded(range.low) : null, fit.xUnit),
    high: withUnit(range ? formatAsRecorded(range.high) : null, fit.xUnit),
  };
  const statements = [
    fit.uncertainty === "stated"
      ? fillMessage(m.curveFitStated, base)
      : fillMessage(m.curveFitResiduals, {
          ...base,
          dof: result.residualDegreesOfFreedom ?? "",
        }),
  ];
  const [first] = result.predictions;
  const percent = approximateCoveragePercent(fit.coverageProbability);
  if (first?.coverageFactor && percent !== null) {
    statements.push(
      fillMessage(m.curveFitCoverage, {
        k: formatCoverageFactor(first.coverageFactor) ?? "",
        percent,
      }),
    );
  }
  const shared = sharedLabels(job, fit);
  const share = largestShare(result);
  if (shared.length > 0 && share !== null) {
    statements.push(
      fillMessage(m.curveFitShared, {
        quantities: shared.join(", "),
        share: formatSharePercent(share) ?? "",
      }),
    );
  }
  return statements;
}

export function buildCurveFits(
  job: CertificateJobData,
  m: CertificateMessages,
  m2: CertificateMessages | null,
): { fits: CertificateCurveFit[]; gaps: CertificateLayoutGap[] } {
  const declared = (job.methodSnapshot?.curveFits ?? []).filter(
    (fit) => fit.reporting?.includeInCertificate === true,
  );
  if (declared.length === 0) return { fits: [], gaps: [] };
  const recorded = recordedFitResults(job.results);
  const fits: CertificateCurveFit[] = [];
  const gaps: CertificateLayoutGap[] = [];
  for (const fit of declared) {
    const result = recorded.find((candidate) => candidate.key === fit.key);
    if (!result || result.parameters.length === 0) continue;
    if (result.consistent === false) {
      gaps.push({
        gap: "curve_fit_inconsistent",
        fit: fit.label,
        chiSquared: result.residualSumOfSquares ?? "",
        degreesOfFreedom: result.residualDegreesOfFreedom ?? "",
      });
      continue;
    }
    const statements = statementsOf(job, fit, result, m);
    fits.push({
      title: fit.label,
      statements,
      ...(m2
        ? { secondaryStatements: statementsOf(job, fit, result, m2) }
        : {}),
      xLabel: sourceLabel(job, fit),
      xUnit: fit.xUnit ?? null,
      unit: fit.outputUnit ?? null,
      parameters: result.parameters.flatMap((parameter) => {
        const rounded = roundParameterForReport(
          parameter.value,
          parameter.standardUncertainty,
        );
        return rounded
          ? [
              {
                symbol: curveFitParameterSymbol(parameter.power),
                value: rounded.value,
                standardUncertainty: rounded.standardUncertainty,
              },
            ]
          : [];
      }),
      points: result.predictions
        .filter((prediction) => prediction.atPoint)
        .map((prediction) => {
          const rounded = roundMeasurementForReport(
            prediction.value,
            prediction.expandedUncertainty,
          );
          return {
            x: formatAsRecorded(prediction.x) ?? prediction.x,
            value: rounded?.value ?? prediction.value,
            expandedUncertainty: rounded?.uncertainty ?? null,
          };
        }),
    });
  }
  return { fits, gaps };
}
