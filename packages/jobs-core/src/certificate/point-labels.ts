import type { CertificateReportedPoint } from "@calibra-facil/contracts/certificate-render-failure";
import type { CertificateJobData } from "@calibra-facil/certificate-data";
import { convertDecimal } from "@calibra-facil/shared/units";
import {
  readReportValue,
  type ReportGrid,
} from "@calibra-facil/shared/decimal";
import {
  pointColumnUnitOf,
  reportedPoint,
} from "@calibra-facil/shared/measurement-report";

type PointSource = Pick<
  CertificateJobData,
  "methodSnapshot" | "data" | "assetSnapshot"
>;

export function tableFieldOf(job: PointSource, tableKey: string) {
  return (job.methodSnapshot.dataFields ?? []).find(
    (field) => field.key === tableKey,
  );
}

export function tableLabelOf(job: PointSource, tableKey: string): string {
  return tableFieldOf(job, tableKey)?.label?.trim() || tableKey;
}

export function assetResolutionIn(
  job: PointSource,
  unit: string | null | undefined,
): number | string | null {
  const specifications = job.assetSnapshot?.specifications ?? {};
  const written = specifications.resolution;
  if (
    (typeof written !== "number" && typeof written !== "string") ||
    readReportValue(written) === null
  ) {
    return null;
  }
  const resolutionUnit =
    typeof specifications.resolutionUnit === "string"
      ? specifications.resolutionUnit
      : job.assetSnapshot?.baseMeasurementUnit;
  if (!unit || !resolutionUnit || resolutionUnit === unit) return written;
  return convertDecimal(written, resolutionUnit, unit, "delta");
}

export function tableRowsOf(job: PointSource, tableKey: string): unknown[] {
  const table = job.data?.[tableKey];
  return Array.isArray(table) ? table : [];
}

export function pointOfRow(
  job: PointSource,
  tableKey: string,
  row: number,
  grid: ReportGrid | null,
): CertificateReportedPoint | null {
  const field = tableFieldOf(job, tableKey);
  return reportedPoint(field, tableRowsOf(job, tableKey)[row], {
    grid,
    fallbackResolution: assetResolutionIn(job, pointColumnUnitOf(field)),
  });
}
