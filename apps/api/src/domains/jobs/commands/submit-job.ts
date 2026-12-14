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
  createMethodExecutionEngine,
  type MethodDiagnostic,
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

/**
 * Submit and execute (save the worksheet / record results) a calibration job:
 * the ONE implementation behind every entry point (cloud routes, public API
 * v2, desktop sync apply). Route adapters only build the actor, translate the
 * transport's payload into this command and map each result status back to a
 * response. Everything that decides whether the job may move is here:
 *
 *   1. load the job (organization + unit scope)
 *   2. the transition table (`submit` / `execute`) and, for the desktop, the
 *      status its payload claims (the server derives the target)
 *   3. when the work was performed (`resolveExecutionPerformedAt`: not in the
 *      future, a written reason beyond 7 days)
 *   4. the reference standards (`judgeSnapshotStandards`, the one judgement).
 *      A submit refuses any invalid standard; a draft save still refuses one
 *      it ADDS but accepts, with a warning, one already in the saved snapshot
 *      that went stale, so autosave never loses the readings
 *   5. the asset snapshot (and its required specifications)
 *   6. environment, calibration location and phases
 *   7. the official compiled execution: `results` are RECOMPUTED from `data`;
 *      the server never stores results a client computed
 *   8. a submit only: the technician's competence and the accredited-scope
 *      (CMC) classification
 *   9. the compare-and-set write and its audit row, in one transaction
 *
 * A refusal writes nothing. Concurrency: the write carries
 * `WHERE id AND organization_id AND status = <status read>`, so a job that
 * moved (or left the organization) between the read and the write matches no
 * row and yields `concurrent_update`.
 */

const SUBMIT_BACKDATE_NOTE = "Registro retroativo";

/** WHO is submitting / saving: see `JobActor`. */
export type JobExecutionActor = JobActor;

/**
 * Snapshots a desktop froze offline and sends whole. A key that is present
 * replaces the job's value (null clears it); an absent key leaves it alone.
 * Cloud callers send the inputs the snapshots are built from instead.
 */
export type FrozenExecutionSnapshots = {
  standards?: { value: StandardSnapshot[] | null };
  environmental?: { value: EnvironmentalSnapshot | null };
  calibrationLocation?: { value: CalibrationLocationSnapshot | null };
  calibrationPhases?: { value: CalibrationPhaseSnapshot | null };
};

export type JobExecutionCommand = {
  actor: JobExecutionActor;
  jobId: number;
  organizationId: string;
  timeZone?: string;
  /**
   * The units the caller may act in; `null` is organization-wide (an API key
   * has no unit scope). Never a client-supplied value.
   */
  unitScope: UnitScope | null;
  /** The worksheet data. Results are computed from it, never taken. */
  data: Record<string, unknown>;
  /** What the client says the results are: ignored, kept in the audit row. */
  clientResults?: Record<string, unknown> | null;
  performedAt?: string | null;
  backdateReason?: string | null;
  /**
   * When the caller recorded the work, if that is not now (an offline
   * submission recorded days before it synced). The backdate rule is measured
   * from it. Defaults to now.
   */
  recordedAt?: Date;
  /** §7.8.2.1(n). `undefined` leaves the stored value untouched. */
  methodDeviations?: string | null;
  selectedStandardIds?: number[];
  environment?: EnvironmentalDataInput;
  calibrationLocation?: CalibrationLocationInput;
  calibrationPhases?: CalibrationPhaseInput;
  frozen?: FrozenExecutionSnapshots;
  /**
   * A desktop submit written by a build that predates the offline calibration
   * record rule (no location, no phase reasons collected): the only submit that
   * is not held to it. Ignored for every other actor.
   */
  legacyUnvalidatedRecord?: boolean;
  /**
   * The status the caller's payload says the job lands in (the desktop sends
   * its own). It is only checked against the transition table, never written:
   * a payload that disagrees is refused.
   */
  claimedStatus?: JobStatus | null;
  /**
   * The write also requires the job's `updated_at` to be what this command
   * read (to the millisecond, the precision the job was read at). A job that
   * changed after the read without changing status (someone else saved the
   * worksheet) matches no row and yields `concurrent_update`, like a status
   * change does. The desktop sets it when it carries a base version, so a
   * stale-base check that passed is still true when the write happens.
   */
  requireUnchangedSinceRead?: boolean;
  /**
   * A caller-specific check on the loaded job, run once its transition is
   * known to be legal and before anything else is read or written (the desktop
   * uses it for payload integrity that depends on the job's stored snapshots).
   * The command does not interpret the code; it is handed back unchanged, and
   * it is a sync rejection code because the desktop push is the only caller.
   */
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
      /**
       * A draft save accepted standards of the saved snapshot that have since
       * gone stale (deleted, inactive, expired): the submit will refuse until
       * they are replaced. Always empty for a submit, which never accepts one.
       */
      warnings: StandardsDraftWarning[];
    }
  | { status: "not_found" }
  | {
      status: "illegal_transition";
      currentStatus: JobStatus;
      /** The job as read, for a caller that reports it back (a sync conflict). */
      job: JobRow;
      error: DomainError;
    }
  | {
      /** The payload's status is not where the transition table lands the job. */
      status: "status_payload_mismatch";
      currentStatus: JobStatus;
      job: JobRow;
      claimedStatus: JobStatus;
      expectedStatus: JobStatus;
      error: DomainError;
    }
  | {
      /** The caller's own precondition on the loaded job refused (`precondition`). */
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
  | {
      status: "official_execution_failed";
      failure: OfficialExecutionFailure;
      error: DomainError;
    }
  | { status: "competence_missing"; error: DomainError }
  /**
   * Compare-and-set lost: the job left the status (or organization) this
   * command was evaluated against between the read and the write. Nothing was
   * written.
   */
  | { status: "concurrent_update" };

/** Save the worksheet / record results. A REJECTED job stays REJECTED. */
export function executeJob(
  command: JobExecutionCommand,
): Promise<JobExecutionResult> {
  return runJobExecution({ ...command, command: "execute" });
}

/** Submit the job for review: results recomputed, every release gate run. */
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

/**
 * When the calibration was performed. A submit records it under
 * `resolveExecutionPerformedAt`; a draft save only remembers a parseable date
 * (the strict rules gate the submit, so autosave never loses readings).
 */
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

  // The backdate rule counts from when the work was recorded; an entry later
  // than that but not in the future is taken as recorded then.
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
  // One transaction that names the laboratory (row-level security): every read
  // the gates make, the compare-and-set write and its audit row. The write
  // still matches on the status it read, so a job that moved before it is
  // `concurrent_update`, and a failing audit insert rolls the write back. The
  // derived bookkeeping (the job_standard projection, the visit roll-forward)
  // reads what the write committed, so it waits for the commit.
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
  { o, afterCommit }: Pick<OrgContext, "o" | "afterCommit">,
  command: RunCommand,
): Promise<JobExecutionResult> {
  const { actor, organizationId } = command;
  const isSubmit = command.command === "submit";
  const isDesktop = actor.kind === "desktop_session";

  // 1. Facts: the job, inside the caller's organization and unit scope.
  const existing = await loadScopedJob(
    {
      jobId: command.jobId,
      organizationId,
      unitScope: command.unitScope,
    },
    o,
  );
  if (!existing) return { status: "not_found" };

  // 2. The transition table.
  const nextStatus = targetOf(existing.status, command.command);
  if (nextStatus === null) {
    return {
      status: "illegal_transition",
      currentStatus: existing.status,
      job: existing,
      error: isSubmit
        ? invalid(
            "job_not_submittable",
            `Nao e possivel submeter um job com status ${existing.status}`,
          )
        : invalid(
            "job_not_executable",
            `Nao e possivel executar um job com status ${existing.status}`,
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
        `O status enviado (${command.claimedStatus}) diverge do status que a operacao produz (${nextStatus}) para um job em ${existing.status}`,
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

  // 3. When the work was performed.
  const now = new Date();
  const recordedAt = command.recordedAt ?? now;
  const performed = resolvePerformedAt(command, now, recordedAt);
  if (!performed.ok) return performed.refusal;
  const performedAt = performed.performedAt;
  const backdateReason = command.backdateReason?.trim() || null;

  // 4. Reference standards.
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
      // The date the work is recorded at (a draft keeps the one already
      // saved): a standard is valid through its certificate day, judged on the
      // laboratory day the calibration was performed.
      standardsPerformedAt(
        command.performedAt,
        isSubmit ? null : existing.performedAt,
      ),
      // Only a draft save is lenient about a standard it already carries.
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

  // A submit re-judges EVERY standard of the final snapshot (whether or not
  // this request names standards), at the final performed day, from the
  // standards table. A desktop save is judged too: it sends the whole snapshot,
  // and, like the cloud's draft save, accepts with a warning a standard of the
  // saved snapshot that went stale.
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
      // Only an EXPLICIT performed date moves a desktop judgement off the
      // sync day.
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
          // A submission must justify a standard that is valid only because the
          // work is back-dated.
          requireBackdateReason: true,
        },
        o,
      );
    } else {
      // A desktop draft carries every standard of its own snapshot: the
      // desktop judged each one strictly when the technician added it, and a
      // standard that went stale before the first sync must not strand the
      // readings. Anything else is judged as the cloud's saved snapshot says.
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
          // Never store the desktop's copy of a stale standard's entry.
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

  // 5. The asset snapshot. Built from the asset when the job has none yet; it
  //    is persisted by the command's own write, so a refusal leaves no trace.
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

  // 6. Environment, calibration location and phases.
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

  // Every submit carries its calibration location and phase justifications,
  // the desktop's too (its frozen snapshots are what it recorded offline). The
  // one exception is an event a desktop build wrote before it enforced this
  // offline (`legacyUnvalidatedRecord`): applied as before, not dead-lettered.
  const recordCheckExempt = isDesktop && command.legacyUnvalidatedRecord;
  if (isSubmit && !recordCheckExempt) {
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

  // 7. The official execution. An engine release recompiles the published
  //    method but never rewrites the copies frozen into open jobs; adopt the
  //    recompiled method here when it is provably the same definition, or the
  //    job could never be saved or submitted again.
  const reconciledMethod = await reconcileMethodSnapshotEngine({
    methodSnapshot: existing.methodSnapshot,
    organizationId,
    engine: createMethodExecutionEngine(),
    executor: o,
  });
  const nextMethodSnapshot = reconciledMethod.methodSnapshot;
  const officialExecution = executeOfficialCompiledSnapshot({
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

  // 8. A submit only: competence, then the accredited-scope (CMC) guard.
  let scopeCompliance: Awaited<
    ReturnType<typeof classifyJobScopeCompliance>
  >["compliance"] = null;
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

    // ISO/IEC 17025 §7.6/§7.8.3, ILAC P14. Classified here so
    // the technician and the signer see the warning during review; approval
    // re-classifies at the emission date and is authoritative. Warn-only:
    // never blocks the submit. `now`, not performedAt: it predicts the seal
    // decision approval will make at the emission date.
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
    scopeCompliance = classified.compliance;
  }

  // 9. The compare-and-set write and its audit row, in one transaction.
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
              // A re-submission restarts the release flow: any override
              // recorded by a previous approval attempt no longer applies.
              scopeOverrideJustification: null,
            }
          : {}),
        assetSnapshot: nextAssetSnapshot,
        standardsSnapshot: nextStandardsSnapshot,
        environmentalSnapshot: nextEnvironmentalSnapshot,
        calibrationLocationSnapshot: nextCalibrationLocationSnapshot,
        calibrationPhaseSnapshot: nextCalibrationPhaseSnapshot,
        status: nextStatus,
        // A draft save without a usable date leaves the stored one alone.
        ...(performedAt ? { performedAt } : {}),
        // Who moved the job to REVIEW, and when (ISO/IEC 17025 §6.2.4): the
        // person whose work approval must be independent of. Whatever the
        // entry point (cloud route, public API key's creator, desktop sync
        // session user), `actor.userId` is the accountable person. A
        // resubmission overwrites it; a draft save never touches it.
        ...(isSubmit ? { submittedBy: actor.userId, submittedAt: now } : {}),
        // Absent = untouched: the worksheet auto-saves and a partial payload
        // must not wipe a deviation already recorded.
        ...(nextDeviations === undefined
          ? {}
          : { methodDeviations: nextDeviations }),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(calibrationJob.id, existing.id),
          eq(calibrationJob.organizationId, organizationId),
          // Compare-and-set on the status this command validated: a
          // concurrent transition (approve, reject, cancel...) makes this
          // match zero rows instead of silently overwriting it.
          eq(calibrationJob.status, existing.status),
          // Compared as epoch milliseconds in the database: the column holds
          // microseconds, the Date this command read does not, and a JS round
          // trip of the stored value would compare unequal.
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
      // Evidence that the frozen compiled method was re-pointed at the
      // method's current compilation (same definition, new engine).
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
      // What the client claimed its results were; they were not used.
      ...(command.clientResults
        ? actor.kind === "desktop_session"
          ? { desktopSubmittedResults: command.clientResults }
          : { clientSubmittedResults: command.clientResults }
        : {}),
      // §7.8.2.1(n) is printed on the certificate, so a change to it is
      // evidence an assessor may ask about. Logged only when it moved.
      methodDeviations:
        nextDeviations !== undefined &&
        nextDeviations !== existing.methodDeviations
          ? { old: existing.methodDeviations, new: nextDeviations }
          : undefined,
      officialExecution: {
        methodFingerprint: officialExecution.execution.methodFingerprint,
        inputFingerprint: officialExecution.execution.inputFingerprint,
        calculationFingerprint:
          officialExecution.execution.calculationFingerprint,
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
      // Every standard of the final snapshot was judged at the day the work
      // is recorded as performed, not at the day it is submitted.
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
      reason: isSubmit
        ? [
            nextEnvironmentalSnapshot && !nextEnvironmentalSnapshot.withinLimits
              ? "Submetido com condições ambientais fora dos limites"
              : null,
            scopeCompliance?.status === "OUT_OF_SCOPE"
              ? "Submetido com ponto fora do escopo acreditado (CMC)"
              : scopeCompliance?.status === "U_BELOW_CMC"
                ? "Submetido com incerteza menor que a CMC acreditada"
                : scopeCompliance?.status === "PARTIALLY_EVALUATED" ||
                    scopeCompliance?.status === "NOT_EVALUATED" ||
                    scopeCompliance?.status === "NO_SCOPE_LINES"
                  ? "Escopo acreditado (CMC) não verificado por completo: o certificado será emitido sem o selo de acreditação"
                  : null,
            backdated
              ? `${SUBMIT_BACKDATE_NOTE} (${performed.backdateDays} dias): ${backdateReason}`
              : null,
            standardsJudgement?.reasonRequired
              ? `Padroes julgados na data de execucao (${(performedAt ?? now).toISOString()}): ${backdatedStandardNames.join(", ")} venceu apos essa data`
              : null,
          ]
            .filter(Boolean)
            .join(" | ") || undefined
        : undefined,
    };
    if (isSubmit) {
      await appendJobEvent(tx, {
        action: "submit",
        ...eventBase,
        changes: {
          ...executionChanges,
          // Whether the calibration location and phase reasons were validated
          // at this submit; "legacy_exempt" is a desktop submit from a build
          // that predates the rule (see `recordCheckExempt`).
          calibrationRecordCheck: recordCheckExempt
            ? "legacy_exempt"
            : "enforced",
        },
      });
    } else {
      await appendJobEvent(tx, {
        action: "execute",
        ...eventBase,
        changes: {
          ...executionChanges,
          // A draft accepted standards that are no longer valid: the evidence
          // that the save knew, and what the submit will refuse.
          standardsWarnings:
            standardsWarnings.length > 0 ? standardsWarnings : undefined,
        },
      });
    }
    return row;
  })(o);
  if (!updated) return { status: "concurrent_update" };

  // Reverse traceability: mirror the frozen snapshot into the
  // indexed job_standard projection, in the same transaction as the write that
  // froze it: a failure rolls the submit (or save) back instead of leaving the
  // index missing.
  await syncJobStandardLinks(
    existing.id,
    nextStandardsSnapshot,
    updated.performedAt ?? existing.performedAt,
    organizationId,
    o,
  );

  // On-site visits roll forward to IN_PROGRESS once any of their jobs starts.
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
