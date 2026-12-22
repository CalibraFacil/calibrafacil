import type { AuditFact } from "@calibra-facil/contracts/audit-facts";
import { nominalBoundWeightRefusal } from "./weight-fitness-refusal";
import type { DomainError } from "../../../lib/domain-errors";
import type { CertificateLayoutGap } from "@calibra-facil/contracts/certificate-render-failure";
import {
  engineCoverageFactorOf,
  type FirstOrderDoubtCode,
} from "@calibra-facil/method-definition";
import { methodEngine } from "../../../lib/method-engine";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import { canPerformCalibrationAction } from "@calibra-facil/auth/access";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  appendJobEvent,
  type JobApprovedChanges,
} from "@calibra-facil/db/job-events";
import { calibrationJob } from "@calibra-facil/db/schema";
import {
  notificationJob,
  type ApproveJobSchema,
  type QueueMessage,
} from "@calibra-facil/schemas";
import {
  allowedFrom,
  canTransition,
  requireTargetOf,
} from "@calibra-facil/schemas/job-transitions";
import { and, eq, inArray } from "drizzle-orm";
import type { z } from "zod";
import {
  getCalibrationAuthorizationRole,
  type MemberData,
} from "../../../middleware/permission";
import { enqueueBackgroundJob } from "../../../lib/background-jobs";
import { stageBackgroundJob } from "../../../lib/background-job-outbox";
import { buildAsFoundReliabilityVerdict } from "../as-found-reliability-verdict";
import {
  classifyJobScopeCompliance,
  checkApproverIsAuthorizedSignatory,
} from "../../quality";
import type {
  ScopeComplianceResult,
  ScopeVerdict,
} from "@calibra-facil/shared";
import {
  recordAssetOotEvent,
  withdrawAssetOotEvent,
} from "../oot/asset-oot-events";
import {
  advanceAssetCalibrationDates,
  revertAssetCalibrationAdvance,
  type AssetCalibrationAdvanceApplied,
} from "../../assets";
import {
  laboratoryIsAccredited,
  selfApprovalBlocked,
  standardsRefusalAtApproval,
  unexaminedDoubtsAtApproval,
} from "./approval-gates";
import type { StandardsRefusal } from "./standards-judgement";
import {
  CertificateImagesChangedError,
  CertificateLayoutRefusedError,
  certificateResultGapsOfJob,
  type CertificateImageKeys,
  discardUnreleasedCertificateInput,
  findCertificateImageKeys,
  freezeCertificateInput,
  lockJobForApproval,
  readCertificateImages,
} from "@calibra-facil/jobs-core/certificate-input";
import { readCertificateImage } from "../certificates/certificate-input-images";
import {
  fireCertificateIssuedMilestone,
  type IntegrationsEnv,
} from "../../finance";
import { orgDb } from "../../../lib/org-db";
import { reportServerError } from "../../../lib/observability";
import { orgTransactionWithExecutor } from "../../../lib/org-transaction";
import { buildUnitScopeCondition } from "../../../lib/units";

type JobRow = typeof calibrationJob.$inferSelect;
type ApproveJobInput = z.infer<typeof ApproveJobSchema>;

type ApprovalActor =
  | { kind: "user"; member: MemberData }
  | {
      kind: "api_key";
      apiKey: { id: string; name: string; keyPrefix: string };
      member: MemberData | null;
    };

type ApprovalCompletion = {
  kind: "generate_certificate_pdf";
  integrationsEnv: IntegrationsEnv;
};

export type ApproveJobResult =
  | { status: "not_found" }
  | { status: "invalid_status"; currentStatus: JobRow["status"] }
  | { status: "approval_requires_signatory" }
  | { status: "role_not_permitted" }
  | { status: "self_approval_blocked" }
  | { status: "not_authorized_signatory" }
  | { status: "signatory_roster_empty" }
  | { status: "standards_refused"; refusal: StandardsRefusal }
  | { status: "certificate_refused"; gaps: CertificateLayoutGap[] }
  | {
      status: "dispatch_failed";
    }
  | {
      status: "concurrent_approval";
    }
  | {
      status: "environmental_justification_required";
      environmentalSnapshot: JobRow["environmentalSnapshot"];
    }
  | {
      status: "scope_violation";
      scopeCompliance: ScopeComplianceResult;
      scopeVerdict: ScopeVerdict;
    }
  | { status: "unexamined_doubts"; doubts: FirstOrderDoubtCode[] }
  | { status: "weight_unfit"; error: DomainError }
  | {
      status: "approved";
      job: JobRow;
      scopeCompliance: JobRow["scopeComplianceStatus"];
    };

export type ApproveJobCommand = {
  jobId: number;
  actor: ApprovalActor;
  values: ApproveJobInput;
  metadata: { ipAddress?: string | null };
  completion: ApprovalCompletion;
};

type PreparedApproval =
  | { kind: "refused"; result: ApproveJobResult }
  | {
      kind: "ready";
      existing: JobRow;
      approvedAt: Date;
      evaluation: Extract<ReleaseEvaluation, { status: "ok" }>;
      imageKeys: CertificateImageKeys;
      unexaminedDoubts: FirstOrderDoubtCode[];
    };

type ReleaseEvaluation =
  | {
      status: "scope_violation";
      scopeCompliance: ScopeComplianceResult;
      scopeVerdict: ScopeVerdict;
    }
  | {
      status: "ok";
      asFound: ReturnType<typeof buildAsFoundReliabilityVerdict>;
      scopeCompliance: {
        status: JobRow["scopeComplianceStatus"];
        findings: JobRow["scopeComplianceFindings"];
        pointsTotal: number | null;
        matchedScopeLineIds: number[];
      };
      scopeVerdict: ScopeVerdict;
      outsideScopeConfirmed: boolean;
      appliedScopeOverride: string | null;
      environmentalSnapshot: JobRow["environmentalSnapshot"] | undefined;
    };

async function evaluateRelease(
  params: {
    existing: JobRow;
    organizationId: string;
    values: ApproveJobInput;
    approvedAt: Date;
  },
  o: OrgDb,
): Promise<ReleaseEvaluation> {
  const { existing, values } = params;

  const environmentalSnapshot =
    values.environmentalJustification &&
    existing.environmentalSnapshot &&
    !existing.environmentalSnapshot.withinLimits
      ? {
          ...existing.environmentalSnapshot,
          outOfLimitsJustification: values.environmentalJustification,
        }
      : undefined;

  const asFound = buildAsFoundReliabilityVerdict({
    results: existing.results,
  });

  const { compliance, verdict, matchedScopeLineIds } =
    await classifyJobScopeCompliance(
      {
        organizationId: params.organizationId,
        unitId: existing.unitId,
        methodSnapshot: existing.methodSnapshot,
        assetSnapshot: existing.assetSnapshot,
        data: existing.data,
        results: existing.results,
        atDate: params.approvedAt,
      },
      o,
    );

  const scopeNote = values.scopeOverrideJustification?.trim() || null;
  const outsideScope = needsOutsideScopeConfirmation(verdict);
  const confirmed = values.outsideScopeConfirmed === true || scopeNote !== null;
  if (outsideScope && compliance && !confirmed) {
    return {
      status: "scope_violation",
      scopeCompliance: compliance,
      scopeVerdict: verdict,
    };
  }

  return {
    status: "ok",
    asFound,
    scopeCompliance: {
      status: compliance?.status ?? null,
      findings: compliance?.findings ?? null,
      pointsTotal: compliance?.pointsTotal ?? null,
      matchedScopeLineIds,
    },
    scopeVerdict: verdict,
    outsideScopeConfirmed: outsideScope,
    appliedScopeOverride: outsideScope ? scopeNote : null,
    environmentalSnapshot,
  };
}

function needsOutsideScopeConfirmation(verdict: ScopeVerdict): boolean {
  return (
    verdict === "outside" ||
    verdict === "partly_outside" ||
    verdict === "unverified"
  );
}

export async function approveJob(
  input: ApproveJobCommand,
): Promise<ApproveJobResult> {
  const { jobId, actor, values, completion } = input;

  const memberData = actor.member;
  if (!memberData) {
    return { status: "approval_requires_signatory" };
  }
  const approverId = memberData.userId;

  if (
    !canPerformCalibrationAction(
      getCalibrationAuthorizationRole(memberData),
      "REVIEW",
      "approve",
    )
  ) {
    return { status: "role_not_permitted" };
  }

  const prepared = await orgDb(memberData.organizationId).transaction(
    async (o): Promise<PreparedApproval> => {
      const [existing] = await o
        .select()
        .from(calibrationJob)
        .where(
          and(
            eq(calibrationJob.id, jobId),
            eq(calibrationJob.organizationId, memberData.organizationId),
            buildUnitScopeCondition(calibrationJob.unitId, memberData),
          ),
        )
        .limit(1);

      if (!existing) {
        return { kind: "refused", result: { status: "not_found" } };
      }

      if (!canTransition(existing.status, "approve")) {
        return {
          kind: "refused",
          result: { status: "invalid_status", currentStatus: existing.status },
        };
      }

      const accredited = await laboratoryIsAccredited(
        memberData.organizationId,
        o,
      );

      if (
        await selfApprovalBlocked(
          {
            job: existing,
            organizationId: memberData.organizationId,
            approverId,
            accredited,
          },
          o,
        )
      ) {
        return {
          kind: "refused",
          result: { status: "self_approval_blocked" },
        };
      }

      const signatoryGate = await checkApproverIsAuthorizedSignatory(
        {
          organizationId: memberData.organizationId,
          approverId,
          assetId: existing.assetId,
          mandatory: accredited,
        },
        o,
      );
      if (!signatoryGate.ok) {
        return {
          kind: "refused",
          result:
            signatoryGate.reason === "empty_roster"
              ? { status: "signatory_roster_empty" }
              : { status: "not_authorized_signatory" },
        };
      }

      const standardsRefusal = await standardsRefusalAtApproval(
        {
          job: existing,
          organizationId: memberData.organizationId,
          now: new Date(),
        },
        o,
      );
      if (standardsRefusal) {
        return {
          kind: "refused",
          result: { status: "standards_refused", refusal: standardsRefusal },
        };
      }

      const certificateGaps = certificateResultGapsOfJob(
        existing,
        engineCoverageFactorOf(methodEngine()),
      );
      if (certificateGaps.length > 0) {
        return {
          kind: "refused",
          result: { status: "certificate_refused", gaps: certificateGaps },
        };
      }

      if (
        existing.environmentalSnapshot &&
        !existing.environmentalSnapshot.withinLimits &&
        !existing.environmentalSnapshot.outOfLimitsJustification &&
        !values.environmentalJustification
      ) {
        return {
          kind: "refused",
          result: {
            status: "environmental_justification_required",
            environmentalSnapshot: existing.environmentalSnapshot,
          },
        };
      }

      const unfitWeight = nominalBoundWeightRefusal(
        existing.methodSnapshot.dataFields,
        existing.data,
      );
      if (unfitWeight) {
        return {
          kind: "refused",
          result: { status: "weight_unfit", error: unfitWeight },
        };
      }

      const unexaminedDoubts = await unexaminedDoubtsAtApproval(existing, o);
      if (
        unexaminedDoubts.length > 0 &&
        values.unexaminedDoubtsConfirmed !== true
      ) {
        return {
          kind: "refused",
          result: { status: "unexamined_doubts", doubts: unexaminedDoubts },
        };
      }

      const approvedAt = new Date();
      const evaluation = await evaluateRelease(
        {
          existing,
          organizationId: memberData.organizationId,
          values,
          approvedAt,
        },
        o,
      );
      if (evaluation.status === "scope_violation") {
        return { kind: "refused", result: evaluation };
      }

      const imageKeys = await findCertificateImageKeys(o, {
        organizationId: memberData.organizationId,
      });

      return {
        kind: "ready",
        existing,
        approvedAt,
        evaluation,
        imageKeys,
        unexaminedDoubts,
      };
    },
  );
  if (prepared.kind === "refused") return prepared.result;
  const { existing, approvedAt, evaluation, imageKeys, unexaminedDoubts } =
    prepared;

  const scopeChanges =
    existing.scopeComplianceStatus !== evaluation.scopeCompliance.status
      ? {
          scopeComplianceStatus: {
            old: existing.scopeComplianceStatus,
            new: evaluation.scopeCompliance.status,
          },
        }
      : {};
  const appliedScopeOverride = evaluation.appliedScopeOverride;

  const approvedVia: Pick<JobApprovedChanges, "approvedVia"> =
    actor.kind === "api_key"
      ? {
          approvedVia: {
            channel: "api_key",
            apiKeyId: actor.apiKey.id,
            apiKeyName: actor.apiKey.name,
            apiKeyPrefix: actor.apiKey.keyPrefix,
          },
        }
      : {};

  const approvedStatus = requireTargetOf(existing.status, "approve");

  const images = await readCertificateImages(imageKeys, readCertificateImage);

  const outcome = await orgTransactionWithExecutor(
    memberData.organizationId,
    async (o, tx) => {
      const locked = await lockJobForApproval(tx, {
        jobId,
        organizationId: memberData.organizationId,
        status: existing.status,
      });
      if (!locked) {
        return null;
      }

      const [updated] = await tx
        .update(calibrationJob)
        .set({
          status: approvedStatus,
          approvedBy: approverId,
          approvedAt,
          ...(evaluation.environmentalSnapshot
            ? { environmentalSnapshot: evaluation.environmentalSnapshot }
            : {}),
          asFoundConformity: evaluation.asFound.conformity,
          asFoundMargins: evaluation.asFound.margins,
          scopeComplianceStatus: evaluation.scopeCompliance.status,
          scopeComplianceFindings: evaluation.scopeCompliance.findings,
          scopeOverrideJustification: evaluation.appliedScopeOverride,
          rejectedBy: null,
          rejectedAt: null,
          rejectionReason: null,
          renderFailure: null,
        })
        .where(
          and(
            eq(calibrationJob.id, jobId),
            eq(calibrationJob.organizationId, memberData.organizationId),
            eq(calibrationJob.status, existing.status),
          ),
        )
        .returning();

      if (!updated) {
        return null;
      }

      const frozen = await freezeCertificateInput(
        tx,
        updated,
        images,
        {
          pointsTotal: evaluation.scopeCompliance.pointsTotal,
          matchedScopeLineIds: evaluation.scopeCompliance.matchedScopeLineIds,
        },
        engineCoverageFactorOf(methodEngine()),
      );

      await appendJobEvent(tx, {
        action: "approve",
        organizationId: memberData.organizationId,
        jobId,
        actor: { kind: "user", userId: approverId },
        changes: {
          status: { old: existing.status, new: approvedStatus },
          ...approvedVia,
          certificateInputSha256: frozen.sha256,
          scopeVerdict: evaluation.scopeVerdict,
          ...(evaluation.outsideScopeConfirmed
            ? { outsideScopeConfirmed: true }
            : {}),
          ...(unexaminedDoubts.length > 0
            ? { unexaminedDoubtsConfirmed: unexaminedDoubts }
            : {}),
          ...scopeChanges,
          ...(appliedScopeOverride
            ? {
                scopeOverrideJustification: {
                  old: existing.scopeOverrideJustification,
                  new: appliedScopeOverride,
                },
              }
            : {}),
        },
        ipAddress: input.metadata.ipAddress ?? null,
        reason: values.reason?.trim() || null,
      });

      const ootEvent =
        evaluation.asFound.conformity === "NON_CONFORMING"
          ? await recordAssetOotEvent(o, {
              jobId,
              assetId: existing.assetId,
              customerId: existing.customerId,
              labOrganizationId: memberData.organizationId,
              detectedAt: updated.approvedAt ?? approvedAt,
              actorUserId: approverId,
              decisionRule: evaluation.asFound.decisionRule,
            })
          : null;
      const dateAdvance = await advanceAssetCalibrationDates(o, {
        assetId: existing.assetId,
        calibrationDate: existing.performedAt ?? updated.approvedAt ?? null,
        performedBy: approverId,
        source: "job_approval",
      });

      const staged = await stageBackgroundJob(tx, {
        jobId,
        userId: approverId,
      });
      const approvedNotification = notificationJob("JOB_APPROVED", {
        jobId,
        approvedByUserId: approverId,
      });
      const effects: StagedEffect[] = [
        {
          message: approvedNotification,
          staged: await stageBackgroundJob(tx, approvedNotification),
        },
      ];
      if (ootEvent) {
        const ootNotification: QueueMessage = {
          type: "ASSET_OOT_NOTIFICATION",
          eventId: ootEvent.eventId,
          organizationId: memberData.organizationId,
          userId: approverId,
        };
        effects.push({
          message: ootNotification,
          staged: await stageBackgroundJob(tx, ootNotification),
        });
      }

      return {
        updated,
        staged,
        effects,
        ootEventId: ootEvent?.eventId ?? null,
        dateAdvance,
      };
    },
  ).catch((error: unknown) => {
    if (error instanceof CertificateImagesChangedError) return null;
    if (error instanceof CertificateLayoutRefusedError) {
      return { refused: error.gaps };
    }
    throw error;
  });

  if (!outcome) {
    return { status: "concurrent_approval" };
  }
  if ("refused" in outcome) {
    return { status: "certificate_refused", gaps: [...outcome.refused] };
  }
  const { updated, staged, effects, ootEventId, dateAdvance } = outcome;

  if (!staged) {
    try {
      await enqueueBackgroundJob(
        { jobId, userId: approverId },
        {
          afterLocalRun: async () => {
            await fireCertificateIssuedMilestone({
              organizationId: memberData.organizationId,
              jobId,
              actorUserId: approverId,
              env: completion.integrationsEnv,
            });
          },
        },
      );
    } catch (error) {
      await revertApprovalAfterDispatchFailure({
        existing,
        approverId,
        error,
        ipAddress: input.metadata.ipAddress ?? null,
        ootEventId,
        dateAdvance,
      });
      return { status: "dispatch_failed" };
    }
  }

  await dispatchUnstagedEffects(effects);

  return {
    status: "approved",
    job: updated,
    scopeCompliance: evaluation.scopeCompliance.status,
  };
}

async function revertApprovalAfterDispatchFailure(params: {
  existing: JobRow;
  approverId: string;
  error: unknown;
  ipAddress: string | null;
  ootEventId: number | null;
  dateAdvance: AssetCalibrationAdvanceApplied | null;
}) {
  const { existing, approverId } = params;
  const message = errorMessage(params.error);
  try {
    const approvedStatus = requireTargetOf(existing.status, "approve");
    const revertedStatus = requireTargetOf(approvedStatus, "revert_approval");
    await orgTransactionWithExecutor(existing.organizationId, async (o, tx) => {
      const [reverted] = await tx
        .update(calibrationJob)
        .set({
          status: revertedStatus,
          approvedBy: existing.approvedBy,
          approvedAt: existing.approvedAt,
          environmentalSnapshot: existing.environmentalSnapshot,
          asFoundConformity: existing.asFoundConformity,
          asFoundMargins: existing.asFoundMargins,
          scopeComplianceStatus: existing.scopeComplianceStatus,
          scopeComplianceFindings: existing.scopeComplianceFindings,
          scopeOverrideJustification: existing.scopeOverrideJustification,
          rejectedBy: existing.rejectedBy,
          rejectedAt: existing.rejectedAt,
          rejectionReason: existing.rejectionReason,
          renderFailure: existing.renderFailure,
        })
        .where(
          and(
            eq(calibrationJob.id, existing.id),
            eq(calibrationJob.organizationId, existing.organizationId),
            inArray(calibrationJob.status, allowedFrom("revert_approval")),
            eq(calibrationJob.approvedBy, approverId),
          ),
        )
        .returning();

      if (!reverted) return;

      await discardUnreleasedCertificateInput(tx, {
        jobId: existing.id,
        organizationId: existing.organizationId,
      });

      await appendJobEvent(tx, {
        action: "approve_reverted",
        organizationId: existing.organizationId,
        jobId: existing.id,
        actor: { kind: "user", userId: approverId },
        changes: {
          status: { old: approvedStatus, new: revertedStatus },
          dispatchError: message,
        },
        ipAddress: params.ipAddress,
      });

      const undone = {
        key: "job_approval_reverted",
        jobCode: existing.jobId,
      } satisfies AuditFact;
      if (params.ootEventId !== null) {
        await withdrawAssetOotEvent(o, {
          eventId: params.ootEventId,
          jobId: existing.id,
          labOrganizationId: existing.organizationId,
          actorUserId: approverId,
          fact: undone,
        });
      }
      if (params.dateAdvance) {
        await revertAssetCalibrationAdvance(o, params.dateAdvance, {
          performedBy: approverId,
          fact: undone,
        });
      }
    });
  } catch (revertError) {
    reportServerError(revertError, {
      surface: "approve-job",
      tags: {
        step: "revert-after-dispatch-failure",
        jobId: String(existing.id),
      },
    });
  }
}

type StagedEffect = {
  message: QueueMessage;
  staged: Awaited<ReturnType<typeof stageBackgroundJob>>;
};

async function dispatchUnstagedEffects(
  effects: readonly StagedEffect[],
): Promise<void> {
  await Promise.all(
    effects
      .filter((effect) => !effect.staged)
      .map(async (effect) => {
        try {
          await enqueueBackgroundJob(effect.message);
        } catch (error) {
          reportServerError(error, {
            surface: "approve-job",
            tags: {
              step: "dispatch-notification",
              type: effect.message.type ?? "CERTIFICATE_RENDER",
            },
          });
        }
      }),
  );
}
