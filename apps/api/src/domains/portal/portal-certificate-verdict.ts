import {
  absoluteDecimal,
  compareDecimals,
  formatExpandedUncertainty as formatReportedUncertainty,
  readReportValue,
  type ExactDecimal,
} from "@calibra-facil/shared/decimal";
import {
  preferredResultSet,
  recordedResultSource,
  reportedResultSets,
  reportedValues,
  type ReportedMethodLike,
  type ReportedOutput,
  type ReportedResultSource,
} from "@calibra-facil/shared/measurement-report";

type CertificateConformity = "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";

export type PortalCertificateVerdict = {
  conformity: CertificateConformity;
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
  method: ReportedMethodLike | null | undefined;
}): PortalCertificateVerdict {
  const source = recordedResultSource(input.results);
  const sets = reportedResultSets(input.method ?? {});
  const asLeft = preferredResultSet(
    sets,
    ["after", null],
    (set) => set.outputs.conformity_margin !== undefined,
  );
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
  const marginOutput = asLeft?.outputs.conformity_margin;
  const margins = marginOutput
    ? decimalValues(reportedValues(marginOutput, source))
    : [];
  const pointsTotal = margins.length;
  const pointsWithin = margins.filter((margin) => !margin.negative).length;

  const conformity: CertificateConformity =
    pointsTotal === 0
      ? "UNKNOWN"
      : pointsWithin === pointsTotal
        ? "CONFORMING"
        : "NON_CONFORMING";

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
