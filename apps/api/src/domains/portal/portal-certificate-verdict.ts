import {
  absoluteDecimal,
  compareDecimals,
  formatExpandedUncertainty as formatReportedUncertainty,
  readReportValue,
  type ExactDecimal,
} from "@calibra-facil/shared/decimal";
import {
  conformityTableIn,
  recordedConformity,
  summarizeDecisions,
  type PointsConformity,
} from "@calibra-facil/shared/decision-rule";
import {
  preferredResultSet,
  recordedResultSource,
  reportedResultSets,
  reportedValues,
  type ReportedMethodLike,
  type ReportedOutput,
  type ReportedResultSource,
} from "@calibra-facil/shared/measurement-report";

export type PortalCertificateVerdict = {
  conformity: PointsConformity;
  pointsTotal: number;
  pointsWithin: number;
  expandedUncertainty: string | null;
};

function decimalValues(values: ReadonlyArray<string | null>): ExactDecimal[] {
  return values.flatMap((value) => {
    const parsed = readReportValue(value);
    return parsed === null ? [] : [parsed];
  });
}

function formatExpandedUncertainty(
  output: ReportedOutput | undefined,
  source: ReportedResultSource,
): string | null {
  if (!output) return null;
  const magnitudes = decimalValues(reportedValues(output, source)).map(
    absoluteDecimal,
  );
  const [first, ...rest] = magnitudes;
  if (first === undefined) return null;
  const max = rest.reduce(
    (largest, value) => (compareDecimals(value, largest) > 0 ? value : largest),
    first,
  );
  const text = formatReportedUncertainty(max);
  if (text === null) return null;
  return `±${text}${output.unit ? ` ${output.unit}` : ""}`;
}

export function buildPortalCertificateVerdict(input: {
  results: Record<string, unknown> | null | undefined;
  method:
    | (ReportedMethodLike & { certificateContent?: unknown })
    | null
    | undefined;
}): PortalCertificateVerdict {
  const source = recordedResultSource(input.results);
  const sets = reportedResultSets(input.method ?? {});
  const reported = preferredResultSet(
    sets,
    ["after", null, "before"],
    (set) =>
      set.tableKey !== null &&
      set.outputs.expanded_uncertainty !== undefined &&
      reportedValues(set.outputs.expanded_uncertainty, source).some(
        (value) => value !== null,
      ),
  );
  const asLeft = conformityTableIn(recordedConformity(input.results), [
    "after",
    null,
  ]);
  const { conformity, pointsTotal, pointsWithin } = summarizeDecisions(
    asLeft?.points.map((point) => point.decision) ?? [],
  );

  return {
    conformity,
    pointsTotal,
    pointsWithin,
    expandedUncertainty: formatExpandedUncertainty(
      reported?.outputs.expanded_uncertainty,
      source,
    ),
  };
}
