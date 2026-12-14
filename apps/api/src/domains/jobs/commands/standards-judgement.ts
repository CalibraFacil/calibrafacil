import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { readLabTimeZone } from "../../../lib/lab-time-zone";
import {
  referenceStandard,
  referenceStandardCalibration,
  type StandardSnapshot,
} from "@calibra-facil/db/schema";
import {
  judgeDraftExecutionStandards,
  judgeExecutionStandards,
  type DraftStandardsJudgement,
  type JudgedStandardFacts,
  type StandardsJudgement,
  type StandardsJudgementMode,
  type StandardsJudgementRefusalCode,
} from "@calibra-facil/schemas";
import { and, eq, inArray, type SQL } from "drizzle-orm";
import type { ApiErrorCode } from "@calibra-facil/contracts";
import { invalid } from "../../../lib/domain-errors";

export type StandardsRefusal = Extract<StandardsJudgement, { ok: false }>;

export function snapshotStandardIds(
  snapshot: StandardSnapshot[] | null | undefined,
): number[] {
  return [...new Set((snapshot ?? []).map((standard) => standard.id))];
}

async function loadStandardFacts(
  input: {
    standardIds: readonly number[];
    organizationId: string;
    unitScope?: SQL;
  },
  executor: Pick<OrgExecutor, "select">,
): Promise<JudgedStandardFacts[]> {
  if (input.standardIds.length === 0) return [];
  const rows = await executor
    .select({
      id: referenceStandard.id,
      name: referenceStandard.name,
      status: referenceStandard.status,
      deletedAt: referenceStandard.deletedAt,
      certificateNumber: referenceStandard.certificateNumber,
      calibrationDate: referenceStandard.calibrationDate,
      nextCalibrationDate: referenceStandard.nextCalibrationDate,
    })
    .from(referenceStandard)
    .where(
      and(
        inArray(referenceStandard.id, [...input.standardIds]),
        eq(referenceStandard.organizationId, input.organizationId),
        input.unitScope,
      ),
    );
  if (rows.length === 0) return [];
  const history = await executor
    .select({
      standardId: referenceStandardCalibration.standardId,
      certificateNumber: referenceStandardCalibration.certificateNumber,
      source: referenceStandardCalibration.source,
      calibrationDate: referenceStandardCalibration.calibrationDate,
      nextCalibrationDate: referenceStandardCalibration.nextCalibrationDate,
    })
    .from(referenceStandardCalibration)
    .where(
      and(
        eq(referenceStandardCalibration.organizationId, input.organizationId),
        inArray(
          referenceStandardCalibration.standardId,
          rows.map((row) => row.id),
        ),
      ),
    );
  const byStandard = new Map<
    number,
    Array<{
      certificateNumber: string;
      source: string;
      calibrationDate: Date;
      nextCalibrationDate: Date;
    }>
  >();
  for (const entry of history) {
    const list = byStandard.get(entry.standardId) ?? [];
    list.push(entry);
    byStandard.set(entry.standardId, list);
  }
  return rows.map(({ certificateNumber, calibrationDate, ...row }) => {
    const entries = byStandard.get(row.id) ?? [];
    const currentRecorded = entries.some(
      (entry) =>
        entry.certificateNumber === certificateNumber &&
        entry.source !== "backfill",
    );
    return {
      ...row,
      inScope: true,
      calibrations: [
        ...entries
          .filter((entry) => entry.certificateNumber !== certificateNumber)
          .map((entry) => ({
            calibrationDate:
              entry.source === "backfill" ? null : entry.calibrationDate,
            nextCalibrationDate: entry.nextCalibrationDate,
          })),
        {
          calibrationDate: currentRecorded ? calibrationDate : null,
          nextCalibrationDate: row.nextCalibrationDate,
        },
      ],
    };
  });
}

export async function judgeSnapshotStandards(
  input: {
    standardIds: readonly number[];
    organizationId: string;
    timeZone?: string;
    unitScope?: SQL;
    performedAt: Date | null;
    now: Date;
    backdateReason?: string | null;
    mode: StandardsJudgementMode;
    requireBackdateReason?: boolean;
    lifecycleStatusesAfterTheWorkAreFine?: boolean;
  },
  executor: Pick<OrgExecutor, "select">,
): Promise<StandardsJudgement> {
  const loaded = await loadStandardFacts(input, executor);
  const facts = input.lifecycleStatusesAfterTheWorkAreFine
    ? loaded.map((fact) =>
        fact.status === "INACTIVE" || fact.status === "SENT_FOR_CALIBRATION"
          ? { ...fact, status: "ACTIVE" }
          : fact,
      )
    : loaded;
  return judgeExecutionStandards(
    {
      standardIds: input.standardIds,
      performedAt: input.performedAt,
      today: input.now,
      backdateReason: input.backdateReason,
      mode: input.mode,
      requireBackdateReason: input.requireBackdateReason,
      timeZone:
        input.timeZone ??
        (await readLabTimeZone(executor, input.organizationId)),
    },
    facts,
  );
}

export async function judgeDraftSnapshotStandards(
  input: {
    standardIds: readonly number[];
    savedStandardIds: readonly number[];
    organizationId: string;
    timeZone?: string;
    unitScope?: SQL;
    performedAt: Date | null;
    now: Date;
    mode: StandardsJudgementMode;
  },
  executor: Pick<OrgExecutor, "select">,
): Promise<DraftStandardsJudgement> {
  const facts = await loadStandardFacts(input, executor);
  return judgeDraftExecutionStandards(
    {
      standardIds: input.standardIds,
      savedStandardIds: input.savedStandardIds,
      performedAt: input.performedAt,
      today: input.now,
      mode: input.mode,
      timeZone: input.timeZone,
    },
    facts,
  );
}

function standardsRefusalMessage(refusal: StandardsRefusal): string {
  const names = refusal.standardNames.join(", ");
  switch (refusal.code) {
    case "standard_not_found":
      return `Padroes nao encontrados ou nao pertencem a organizacao: ${refusal.standardIds.join(", ")}`;
    case "standard_deleted":
      return `Os seguintes padroes foram excluidos: ${names}`;
    case "standard_inactive":
      return `Os seguintes padroes nao estao ativos: ${names}`;
    case "standard_expired":
      return `Os seguintes padroes estao com certificado vencido: ${names}`;
    case "standard_backdate_reason_required":
      return `O certificado de ${names} venceu apos a data de execucao; e necessario justificar o lancamento retroativo (motivo do registro retroativo)`;
  }
}

const REFUSAL_API_CODES = {
  standard_not_found: "standard_not_found",
  standard_deleted: "standard_deleted",
  standard_inactive: "standard_inactive",
  standard_expired: "standard_expired",
  standard_backdate_reason_required: "standard_backdate_reason_required",
} satisfies Record<StandardsJudgementRefusalCode, ApiErrorCode>;

export function standardsRefusalApiCode(
  refusal: StandardsRefusal,
): ApiErrorCode {
  return REFUSAL_API_CODES[refusal.code];
}

export function standardsRefusalDomainError(refusal: StandardsRefusal) {
  return invalid(
    standardsRefusalApiCode(refusal),
    standardsRefusalMessage(refusal),
    { details: { standardIds: refusal.standardIds } },
  );
}

export function approvalStandardsRefusalDomainError(refusal: StandardsRefusal) {
  return invalid(
    standardsRefusalApiCode(refusal),
    `${standardsRefusalMessage(refusal)}. A aprovação foi recusada: os padrões de referência são julgados novamente na liberação do certificado (ISO/IEC 17025 §6.4). Substitua o padrão na calibração e submeta-a novamente.`,
    { details: { standardIds: refusal.standardIds } },
  );
}
