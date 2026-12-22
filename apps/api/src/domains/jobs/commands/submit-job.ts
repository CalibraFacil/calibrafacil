import { nominalBoundWeightRefusal } from "./weight-fitness-refusal";
import type { CertificateLayoutGap } from "@calibra-facil/contracts/certificate-render-failure";
import { certificateResultGapsOfJob } from "@calibra-facil/jobs-core/certificate-input";
import { engineCoverageFactorOf } from "@calibra-facil/method-definition";
import { certificateRefusedError } from "./certificate-refusal";
import type { OutboxRejectionCode } from "@calibra-facil/contracts/outbox-rejections";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  appendJobEvent,
  type JobExecutionChanges,
} from "@calibra-facil/db/job-events";
import {
  calibrationJob,
  referenceStandard,
  type AssetSnapshot,
  type CalibrationLocationSnapshot,
  type CalibrationPhaseSnapshot,
  type EnvironmentalSnapshot,
  type JobStatus,
  type StandardSnapshot,
} from "@calibra-facil/db/schema";
import {
  resolveExecutionPerformedAt,
  validateCalibrationRecordForSubmit,
  type CalibrationLocationInput,
  type CalibrationPhaseInput,
  type EnvironmentalDataInput,
  type StandardsDraftWarning,
  type StandardsJudgement,
  type StandardsJudgementMode,
} from "@calibra-facil/schemas";
import { targetOf } from "@calibra-facil/schemas/job-transitions";
import { normalizeMethodDataForStorage } from "@calibra-facil/shared/units";
import {
  buildCalibrationLocationSnapshot,
  buildCalibrationPhaseSnapshot,
  type MethodDiagnostic,
  type MethodEngine,
} from "@calibra-facil/method-definition";
import { and, eq, sql } from "drizzle-orm";
import {
  invalid,
  type DomainError,
  unprocessable,
} from "../../../lib/domain-errors";
import { syncJobStandardLinks } from "../job-standards";
import { orgDb } from "../../../lib/org-db";
import { withOrg, type OrgContext } from "../../../lib/org-context";
import { reconcileMethodSnapshotEngine } from "../method-snapshot-engine";
import { classifyJobScopeCompliance } from "../../quality";
import { buildUnitScopeCondition } from "../../../lib/units";
import { syncVisitStatusFromJobs } from "../visit-status-sync";
import {
  buildEnvironmentalSnapshot,
  buildStandardsSnapshot,
  replaceStaleFrozenStandards,
  resolveAssetSnapshot,
  standardsPerformedAt,
} from "./execution-snapshots";
import {
  jobActorAuditFields,
  loadScopedJob,
  type JobActor,
  type JobRow,
  type UnitScope,
} from "./job-actor";
import { technicianHasCompetence } from "./technician-assignment";
import { methodInputFieldsFromSnapshot, stripAssetSpecData } from "./helpers";
import {
  executeOfficialCompiledSnapshot,
  type CompiledSnapshotFailureKind,
} from "./official-execution";
import {
  judgeDraftSnapshotStandards,
  judgeSnapshotStandards,
  snapshotStandardIds,
  standardsRefusalDomainError,
  type StandardsRefusal,
} from "./standards-judgement";
import { reportServerError } from "../../../lib/observability";

export type JobExecutionActor = JobActor;

export type FrozenExecutionSnapshots = {
  standards?: { value: StandardSnapshot[] | null };
  environmental?: { value: EnvironmentalSnapshot | null };
  calibrationLocation?: { value: CalibrationLocationSnapshot | null };
  calibrationPhases?: { value: CalibrationPhaseSnapshot | null };
};

export type JobExecutionCommand = {
  engine: MethodEngine;
  actor: JobExecutionActor;
  jobId: number;
  organizationId: string;
  timeZone?: string;
  unitScope: UnitScope | null;
  data: Record<string, unknown>;
  clientResults?: Record<string, unknown> | null;
  performedAt?: string | null;
  backdateReason?: string | null;
  recordedAt?: Date;
  methodDeviations?: string | null;
  selectedStandardIds?: number[];
  environment?: EnvironmentalDataInput;
  calibrationLocation?: CalibrationLocationInput;
  calibrationPhases?: CalibrationPhaseInput;
  frozen?: FrozenExecutionSnapshots;
  claimedStatus?: JobStatus | null;
  requireUnchangedSinceRead?: boolean;
  precondition?: (
    job: JobRow,
  ) => { code: OutboxRejectionCode; reason: string } | null;
};

type RunCommand = JobExecutionCommand & { command: "submit" | "execute" };

export type OfficialExecutionFailure = {
  kind: CompiledSnapshotFailureKind | "execution_failed";
  message: string;
  diagnostics: MethodDiagnostic[];
};

export type JobExecutionResult =
  | {
      status: "ok";
      job: JobRow;
      previousStatus: JobStatus;
      warnings: StandardsDraftWarning[];
    }
  | { status: "not_found" }
  | {
      status: "illegal_transition";
      currentStatus: JobStatus;
      job: JobRow;
      error: DomainError;
    }
  | {
      status: "status_payload_mismatch";
      currentStatus: JobStatus;
      job: JobRow;
      claimedStatus: JobStatus;
      expectedStatus: JobStatus;
      error: DomainError;
    }
  | {
      status: "precondition_failed";
      code: OutboxRejectionCode;
      reason: string;
    }
  | {
      status: "invalid_performed_at";
      reason: "invalid" | "future" | "reason_required";
      error: DomainError;
    }
  | {
      status: "standards_refused";
      refusal: StandardsRefusal;
      error: DomainError;
    }
  | { status: "asset_unavailable"; error: DomainError }
  | { status: "record_incomplete"; error: DomainError }
  | { status: "weight_unfit"; error: DomainError }
  | {
      status: "official_execution_failed";
      failure: OfficialExecutionFailure;
      error: DomainError;
    }
  | { status: "competence_missing"; error: DomainError }
  | {
      status: "certificate_refused";
      gaps: CertificateLayoutGap[];
      error: DomainError;
    }
  | { status: "concurrent_update" };

export function executeJob(
  command: JobExecutionCommand,
): Promise<JobExecutionResult> {
  return runJobExecution({ ...command, command: "execute" });
}

export function submitJob(
  command: JobExecutionCommand,
): Promise<JobExecutionResult> {
  return runJobExecution({ ...command, command: "submit" });
}

function jobExecutionStandardsMode(
  actor: JobExecutionActor,
  explicitPerformedAt: boolean,
): StandardsJudgementMode {
  if (actor.kind === "desktop_session") {
    return explicitPerformedAt ? "desktop_explicit" : "desktop_legacy";
  }
  return "cloud";
}

type PerformedAtResolution =
  | { ok: true; performedAt: Date | null; backdateDays: number }
  | { ok: false; refusal: JobExecutionResult };

function resolvePerformedAt(
  command: RunCommand,
  now: Date,
  recordedAt: Date,
): PerformedAtResolution {
  const raw = command.performedAt?.trim() || null;

  if (command.command !== "submit") {
    const parsed = raw ? new Date(raw) : null;
    return {
      ok: true,
      performedAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed : null,
      backdateDays: 0,
    };
  }

  if (!raw) {
    return { ok: true, performedAt: recordedAt, backdateDays: 0 };
  }

  const parsed = new Date(raw);
  const reference =
    parsed.getTime() > recordedAt.getTime() && parsed.getTime() <= now.getTime()
      ? parsed
      : recordedAt;
  const resolved = resolveExecutionPerformedAt({
    performedAt: raw,
    backdateReason: command.backdateReason,
    now: reference,
  });
  if (resolved.ok) {
    return {
      ok: true,
      performedAt: resolved.performedAt,
      backdateDays: resolved.backdateDays,
    };
  }

  const error =
    resolved.code === "invalid"
      ? invalid("performed_at_invalid", resolved.message)
      : resolved.code === "future"
        ? invalid("performed_at_future", resolved.message)
        : invalid("backdate_reason_required", resolved.message);
  return {
    ok: false,
    refusal: { status: "invalid_performed_at", reason: resolved.code, error },
  };
}

async function runJobExecution(
  command: RunCommand,
): Promise<JobExecutionResult> {
  return withOrg(
    command.organizationId,
    {
      userId: command.actor.userId,
      ipAddress: command.actor.ipAddress ?? null,
    },
    (ctx) => runJobExecutionIn(ctx, command),
  );
}

async function runJobExecutionIn(
  { o, afterCommit, notify }: Pick<OrgContext, "o" | "afterCommit" | "notify">,
  command: RunCommand,
): Promise<JobExecutionResult> {
  const { actor, organizationId } = command;
  const isSubmit = command.command === "submit";
  const isDesktop = actor.kind === "desktop_session";

  const existing = await loadScopedJob(
    {
      jobId: command.jobId,
      organizationId,
      unitScope: command.unitScope,
    },
    o,
  );
  if (!existing) return { status: "not_found" };

  const nextStatus = targetOf(existing.status, command.command);
  if (nextStatus === null) {
    return {
      status: "illegal_transition",
      currentStatus: existing.status,
      job: existing,
      error: isSubmit
        ? invalid(
            "job_not_submittable",
            `Não é possível submeter um job com status ${existing.status}`,
          )
        : invalid(
            "job_not_executable",
            `Não é possível executar um job com status ${existing.status}`,
          ),
    };
  }
  if (command.claimedStatus && command.claimedStatus !== nextStatus) {
    return {
      status: "status_payload_mismatch",
      currentStatus: existing.status,
      job: existing,
      claimedStatus: command.claimedStatus,
      expectedStatus: nextStatus,
      error: invalid(
        "job_status_payload_mismatch",
        `O status enviado (${command.claimedStatus}) diverge do status que a operação produz (${nextStatus}) para um job em ${existing.status}`,
      ),
    };
  }

  const unmet = command.precondition?.(existing);
  if (unmet) {
    return {
      status: "precondition_failed",
      code: unmet.code,
      reason: unmet.reason,
    };
  }

  const now = new Date();
  const recordedAt = command.recordedAt ?? now;
  const performed = resolvePerformedAt(command, now, recordedAt);
  if (!performed.ok) return performed.refusal;
  const performedAt = performed.performedAt;
  const backdateReason = command.backdateReason?.trim() || null;

  let nextStandardsSnapshot: StandardSnapshot[] | null | undefined =
    existing.standardsSnapshot;
  let standardsTouched = false;
  let standardsWarnings: StandardsDraftWarning[] = [];
  if (command.frozen?.standards) {
    nextStandardsSnapshot = command.frozen.standards.value;
    standardsTouched = true;
  } else {
    const built = await buildStandardsSnapshot(
      command.selectedStandardIds,
      organizationId,
      existing.unitId,
      standardsPerformedAt(
        command.performedAt,
        isSubmit ? null : existing.performedAt,
      ),
      isSubmit ? null : existing.standardsSnapshot,
      o,
    );
    if (!built.ok) {
      return {
        status: "standards_refused",
        refusal: built.refusal,
        error: standardsRefusalDomainError(built.refusal),
      };
    }
    standardsWarnings = built.warnings;
    if (built.snapshot !== undefined) {
      nextStandardsSnapshot = built.snapshot;
      standardsTouched = true;
    }
  }

  let standardsJudgement: Extract<StandardsJudgement, { ok: true }> | null =
    null;
  if (isSubmit || isDesktop) {
    const explicitPerformedAt = Boolean(command.performedAt?.trim());
    const judgeInput = {
      standardIds: snapshotStandardIds(nextStandardsSnapshot),
      organizationId,
      timeZone: command.timeZone,
      unitScope:
        isDesktop && command.unitScope
          ? buildUnitScopeCondition(referenceStandard.unitId, command.unitScope)
          : undefined,
      performedAt:
        actor.kind === "desktop_session"
          ? explicitPerformedAt
            ? performedAt
            : null
          : (performedAt ?? now),
      now,
      mode: jobExecutionStandardsMode(actor, explicitPerformedAt),
    };
    let judged: StandardsJudgement;
    if (isSubmit) {
      judged = await judgeSnapshotStandards(
        {
          ...judgeInput,
          backdateReason,
          requireBackdateReason: true,
        },
        o,
      );
    } else {
      const draft = await judgeDraftSnapshotStandards(
        {
          ...judgeInput,
          savedStandardIds: [
            ...snapshotStandardIds(existing.standardsSnapshot),
            ...snapshotStandardIds(command.frozen?.standards?.value),
          ],
        },
        o,
      );
      if (draft.ok) {
        standardsWarnings = draft.warnings;
        if (command.frozen?.standards && nextStandardsSnapshot) {
          nextStandardsSnapshot = await replaceStaleFrozenStandards(
            {
              frozen: nextStandardsSnapshot,
              staleIds: new Set(
                draft.warnings.flatMap((warning) => warning.standardIds),
              ),
              savedSnapshot: existing.standardsSnapshot,
              organizationId,
            },
            o,
          );
        }
      }
      judged = draft;
    }
    if (!judged.ok) {
      return {
        status: "standards_refused",
        refusal: judged,
        error: standardsRefusalDomainError(judged),
      };
    }
    standardsJudgement = judged;
  }

  const assetResult = await resolveAssetSnapshot(
    {
      organizationId,
      assetId: existing.assetId,
      assetSnapshot: existing.assetSnapshot,
      methodSnapshot: existing.methodSnapshot,
    },
    o,
  );
  if (!assetResult.ok) {
    return {
      status: "asset_unavailable",
      error:
        assetResult.kind === "asset_not_found"
          ? invalid("asset_not_found", assetResult.error)
          : invalid("asset_specification_missing", assetResult.error),
    };
  }
  const nextAssetSnapshot: AssetSnapshot = assetResult.snapshot;

  let environmentalSnapshot: EnvironmentalSnapshot | null | undefined;
  if (command.frozen?.environmental) {
    environmentalSnapshot = command.frozen.environmental.value;
  } else {
    environmentalSnapshot = await buildEnvironmentalSnapshot(
      command.environment,
      existing,
      organizationId,
      actor.userId,
      o,
    );
  }
  const environmentalTouched = environmentalSnapshot !== undefined;
  const nextEnvironmentalSnapshot =
    environmentalSnapshot === undefined
      ? existing.environmentalSnapshot
      : environmentalSnapshot;

  const locationTouched =
    command.frozen?.calibrationLocation !== undefined ||
    command.calibrationLocation !== undefined;
  const nextCalibrationLocationSnapshot = command.frozen?.calibrationLocation
    ? command.frozen.calibrationLocation.value
    : (buildCalibrationLocationSnapshot(
        command.calibrationLocation,
        existing.calibrationLocationSnapshot,
        actor.userId,
      ) ?? null);
  const phasesTouched =
    command.frozen?.calibrationPhases !== undefined ||
    command.calibrationPhases !== undefined;
  const nextCalibrationPhaseSnapshot = command.frozen?.calibrationPhases
    ? command.frozen.calibrationPhases.value
    : (buildCalibrationPhaseSnapshot(
        command.calibrationPhases,
        existing.calibrationPhaseSnapshot,
        actor.userId,
      ) ?? null);

  if (isSubmit) {
    const incomplete = validateCalibrationRecordForSubmit({
      location: nextCalibrationLocationSnapshot,
      phases: nextCalibrationPhaseSnapshot,
    });
    if (incomplete) {
      return {
        status: "record_incomplete",
        error: invalid("calibration_record_incomplete", incomplete),
      };
    }
  }

  const normalizedData = normalizeMethodDataForStorage(
    command.data,
    methodInputFieldsFromSnapshot(existing.methodSnapshot),
    nextAssetSnapshot.baseMeasurementUnit ?? null,
  );
  const nextData = stripAssetSpecData(
    normalizedData.data,
    existing.methodSnapshot,
  );

  if (isSubmit) {
    const unfit = nominalBoundWeightRefusal(
      existing.methodSnapshot.dataFields,
      nextData,
    );
    if (unfit) return { status: "weight_unfit", error: unfit };
  }

  const reconciledMethod = await reconcileMethodSnapshotEngine({
    methodSnapshot: existing.methodSnapshot,
    organizationId,
    engine: command.engine,
    executor: o,
  });
  const nextMethodSnapshot = reconciledMethod.methodSnapshot;
  const officialExecution = executeOfficialCompiledSnapshot({
    engine: command.engine,
    methodSnapshot: nextMethodSnapshot,
    data: normalizedData.data ?? {},
    assetSnapshot: nextAssetSnapshot,
    standardsSnapshot: nextStandardsSnapshot,
    environmentalSnapshot: nextEnvironmentalSnapshot,
    calibrationPhaseSnapshot: nextCalibrationPhaseSnapshot,
    requireSuccess: isSubmit,
  });
  if (!officialExecution.ok) {
    return {
      status: "official_execution_failed",
      failure: {
        kind: officialExecution.kind,
        message: officialExecution.message,
        diagnostics: officialExecution.diagnostics,
      },
      error: unprocessable(
        "official_execution_failed",
        officialExecution.message,
      ),
    };
  }
  const nextResults = officialExecution.results;

  let scopeClassification: Awaited<
    ReturnType<typeof classifyJobScopeCompliance>
  > | null = null;
  if (isSubmit) {
    const competent = await technicianHasCompetence(
      {
        organizationId,
        technicianId: existing.technicianId,
        assetTypeId: nextAssetSnapshot.assetTypeId,
        performedAt: performedAt ?? now,
      },
      o,
    );
    if (!competent) {
      return {
        status: "competence_missing",
        error: unprocessable(
          "technician_competence_missing",
          "Técnico não possui competência ativa para este tipo de instrumento",
        ),
      };
    }

    const gaps = certificateResultGapsOfJob(
      {
        methodSnapshot: nextMethodSnapshot,
        data: nextData ?? null,
        results: nextResults,
        assetSnapshot: nextAssetSnapshot,
      },
      engineCoverageFactorOf(command.engine),
    );
    if (gaps.length > 0) {
      return {
        status: "certificate_refused",
        gaps,
        error: certificateRefusedError(gaps),
      };
    }

    const classified = await classifyJobScopeCompliance(
      {
        organizationId,
        unitId: existing.unitId,
        methodSnapshot: existing.methodSnapshot,
        assetSnapshot: nextAssetSnapshot,
        data: nextData ?? null,
        results: nextResults,
        atDate: now,
      },
      o,
    );
    scopeClassification = classified;
  }
  const scopeCompliance = scopeClassification?.compliance ?? null;
  const scopeVerdict = scopeClassification?.verdict ?? null;

  const nextDeviations =
    command.methodDeviations === undefined
      ? undefined
      : command.methodDeviations?.trim() || null;
  const backdatedStandardNames =
    standardsJudgement?.validOnlyBecauseBackdated.map(
      (standard) => standard.name,
    ) ?? [];
  const backdated =
    performed.backdateDays > 7 || (standardsJudgement?.reasonRequired ?? false);

  const updated = await (async (tx: OrgDb) => {
    const [row] = await tx
      .update(calibrationJob)
      .set({
        data: nextData,
        results: nextResults,
        ...(reconciledMethod.adopted
          ? { methodSnapshot: nextMethodSnapshot }
          : {}),
        ...(isSubmit
          ? {
              scopeComplianceStatus: scopeCompliance?.status ?? null,
              scopeComplianceFindings: scopeCompliance?.findings ?? null,
              scopeOverrideJustification: null,
            }
          : {}),
        assetSnapshot: nextAssetSnapshot,
        standardsSnapshot: nextStandardsSnapshot,
        environmentalSnapshot: nextEnvironmentalSnapshot,
        calibrationLocationSnapshot: nextCalibrationLocationSnapshot,
        calibrationPhaseSnapshot: nextCalibrationPhaseSnapshot,
        status: nextStatus,
        ...(performedAt ? { performedAt } : {}),
        ...(isSubmit ? { submittedBy: actor.userId, submittedAt: now } : {}),
        ...(nextDeviations === undefined
          ? {}
          : { methodDeviations: nextDeviations }),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(calibrationJob.id, existing.id),
          eq(calibrationJob.organizationId, organizationId),
          eq(calibrationJob.status, existing.status),
          ...(command.requireUnchangedSinceRead
            ? [
                sql`floor(extract(epoch from ${calibrationJob.updatedAt}) * 1000) = ${existing.updatedAt.getTime()}`,
              ]
            : []),
        ),
      )
      .returning();
    if (!row) return null;

    const executionChanges: JobExecutionChanges = {
      ...jobActorAuditFields(actor),
      methodSnapshotEngine: reconciledMethod.adopted
        ? {
            old: {
              engineVersion: existing.methodSnapshot.engineVersion,
              methodFingerprint: existing.methodSnapshot.methodFingerprint,
            },
            new: {
              engineVersion: nextMethodSnapshot.engineVersion,
              methodFingerprint: nextMethodSnapshot.methodFingerprint,
            },
          }
        : undefined,
      status:
        isSubmit || existing.status !== nextStatus
          ? { old: existing.status, new: nextStatus }
          : undefined,
      data: { old: existing.data, new: nextData },
      results: { old: existing.results, new: nextResults },
      ...(command.clientResults
        ? actor.kind === "desktop_session"
          ? { desktopSubmittedResults: command.clientResults }
          : { clientSubmittedResults: command.clientResults }
        : {}),
      methodDeviations:
        nextDeviations !== undefined &&
        nextDeviations !== existing.methodDeviations
          ? { old: existing.methodDeviations, new: nextDeviations }
          : undefined,
      officialExecution: {
        methodFingerprint: officialExecution.execution.methodFingerprint,
        engine: officialExecution.execution.engine,
        calls: officialExecution.execution.calls,
        inputFingerprint: officialExecution.execution.inputFingerprint,
        resultFingerprint: officialExecution.execution.resultFingerprint,
      },
      standardsSnapshot: standardsTouched
        ? { old: existing.standardsSnapshot, new: nextStandardsSnapshot }
        : undefined,
      environmentalSnapshot: environmentalTouched
        ? {
            old: existing.environmentalSnapshot,
            new: nextEnvironmentalSnapshot,
          }
        : undefined,
      calibrationLocationSnapshot: locationTouched
        ? {
            old: existing.calibrationLocationSnapshot,
            new: nextCalibrationLocationSnapshot,
          }
        : undefined,
      calibrationPhaseSnapshot: phasesTouched
        ? {
            old: existing.calibrationPhaseSnapshot,
            new: nextCalibrationPhaseSnapshot,
          }
        : undefined,
      unitConversions:
        normalizedData.conversions.length > 0
          ? normalizedData.conversions
          : undefined,
      assetSnapshot: assetResult.built
        ? { old: null, new: nextAssetSnapshot }
        : undefined,
      standardsJudgedAt:
        standardsJudgement && standardsJudgement.standardIds.length > 0
          ? {
              performedAt: (performedAt ?? now).toISOString(),
              standardIds: standardsJudgement.standardIds,
              validOnlyBecauseBackdated: backdatedStandardNames,
            }
          : undefined,
    };
    const eventBase = {
      organizationId,
      jobId: existing.id,
      actor: { kind: "user" as const, userId: actor.userId },
      ipAddress: actor.ipAddress ?? null,
      reason: isSubmit && backdated ? backdateReason : undefined,
    };
    if (isSubmit) {
      await appendJobEvent(tx, {
        action: "submit",
        ...eventBase,
        changes: {
          ...executionChanges,
          submission: {
            environmentOutOfLimits:
              nextEnvironmentalSnapshot?.withinLimits === false,
            scopeVerdict:
              scopeVerdict === "outside" ||
              scopeVerdict === "partly_outside" ||
              scopeVerdict === "unverified"
                ? scopeVerdict
                : null,
            belowCmc: scopeCompliance?.status === "U_BELOW_CMC",
            backdateDays: backdated ? performed.backdateDays : null,
          },
        },
      });
    } else {
      await appendJobEvent(tx, {
        action: "execute",
        ...eventBase,
        changes: {
          ...executionChanges,
          standardsWarnings:
            standardsWarnings.length > 0 ? standardsWarnings : undefined,
        },
      });
    }
    return row;
  })(o);
  if (!updated) return { status: "concurrent_update" };

  if (isSubmit) {
    await notify("JOB_SUBMITTED_FOR_REVIEW", {
      jobId: existing.id,
      submittedByUserId: actor.userId,
    });
  }

  await syncJobStandardLinks(
    existing.id,
    nextStandardsSnapshot,
    updated.performedAt ?? existing.performedAt,
    organizationId,
    o,
  );

  const visitId = updated.visitId;
  if (existing.status === "DRAFT" && visitId) {
    afterCommit(async () => {
      try {
        await orgDb(organizationId).transaction((tx) =>
          syncVisitStatusFromJobs(visitId, tx),
        );
      } catch (error) {
        reportServerError(error, {
          surface: "submit-job",
          tags: { step: "sync-visit-status", visitId: String(visitId) },
        });
      }
    });
  }

  return {
    status: "ok",
    job: updated,
    previousStatus: existing.status,
    warnings: standardsWarnings,
  };
}
