import type { CertificateRenderFailure } from "@calibra-facil/contracts/certificate-render-failure";
import { jobAuditLog } from "./schema.js";

type Change<T = unknown> = { old: T; new: T };

export type JobActorAuditFields = {
  source?: "desktop_sync" | "public_api";
  deviceClockSkewMs?: number;
  channel?: "api_key";
  apiKeyId?: string;
  apiKeyName?: string;
  apiKeyPrefix?: string;
};

export type JobEventActor =
  | { kind: "user"; userId: string }
  | {
      kind: "system";
      source: "worker" | "queue-backstop";
      onBehalfOf: string;
    };

export type SubmissionScopeVerdict =
  | "outside"
  | "partly_outside"
  | "unverified";

export type JobSubmissionFacts = {
  environmentOutOfLimits: boolean;
  scopeVerdict: SubmissionScopeVerdict | null;
  belowCmc: boolean;
  backdateDays: number | null;
};

type JobEventBase = {
  organizationId: string;
  jobId: number;
  actor: JobEventActor;
  ipAddress?: string | null;
  reason?: string | null;
  performedAt?: Date;
};

type JobCreatedChanges = {
  initial: {
    assetId: number;
    serviceId: number;
    technicianId?: string | null;
    dueDate?: string;
    methodSnapshot: {
      methodId: number;
      methodName: string;
      methodVersion: number;
    };
    sourceRequestId?: number;
    sourceRequestItemId?: number;
    sourceServiceOrderId: number | null;
  };
};

export type JobUpdatedChanges = JobActorAuditFields & {
  technicianId?: Change;
  dueDate?: Change;
};

export type OfficialExecutionEngine = {
  engineVersion: string;
  contractVersion: string;
  moduleSha256: string;
  moduleVerified: boolean;
};

export type OfficialExecutionCall =
  | {
      op: string;
      inputFingerprint: string;
      resultFingerprint: string;
    }
  | {
      op: string;
      refused: {
        readonly code: string;
        readonly path: string;
        readonly params: unknown;
      };
    };

export type JobExecutionChanges = JobActorAuditFields & {
  submission?: JobSubmissionFacts;
  methodSnapshotEngine?: Change<{
    engineVersion?: string | null;
    methodFingerprint?: string | null;
  }>;
  status?: Change<string>;
  data: Change;
  results: Change;
  desktopSubmittedResults?: Record<string, unknown>;
  clientSubmittedResults?: Record<string, unknown>;
  methodDeviations?: Change;
  officialExecution: {
    methodFingerprint: string;
    engine: OfficialExecutionEngine;
    calls: readonly OfficialExecutionCall[];
    inputFingerprint: string;
    resultFingerprint: string;
  };
  standardsSnapshot?: Change;
  environmentalSnapshot?: Change;
  calibrationLocationSnapshot?: Change;
  calibrationPhaseSnapshot?: Change;
  unitConversions?: unknown;
  assetSnapshot?: Change;
  standardsJudgedAt?: {
    performedAt: string;
    standardIds: number[];
    validOnlyBecauseBackdated: string[];
  };
};

type JobExecuteChanges = JobExecutionChanges & {
  standardsWarnings?: Array<{
    code: "standard_no_longer_valid";
    reason: "standard_deleted" | "standard_inactive" | "standard_expired";
    standardIds: number[];
    standardNames: string[];
  }>;
};

export type JobApprovedChanges = {
  status: Change<string>;
  approvedVia?: {
    channel: "api_key";
    apiKeyId: string;
    apiKeyName: string;
    apiKeyPrefix: string;
  };
  scopeComplianceStatus?: Change;
  scopeOverrideJustification?: Change;
  scopeVerdict?: string;
  outsideScopeConfirmed?: boolean;
  certificateInputSha256?: string;
};

export type SignatureAudit =
  | { signed: true; signerName: string }
  | {
      signed: false;
      unsignedByPolicy?: string;
    };

export type JobEvent =
  | (JobEventBase & { action: "create"; changes: JobCreatedChanges })
  | (JobEventBase & { action: "update"; changes: JobUpdatedChanges })
  | (JobEventBase & { action: "submit"; changes: JobExecutionChanges })
  | (JobEventBase & { action: "execute"; changes: JobExecuteChanges })
  | (JobEventBase & { action: "approve"; changes: JobApprovedChanges })
  | (JobEventBase & {
      action: "approve_reverted";
      changes: { status: Change<string>; dispatchError: string };
    })
  | (JobEventBase & {
      action: "reject";
      changes: JobActorAuditFields & { status: Change<string> };
    })
  | (JobEventBase & {
      action: "cancel";
      changes: JobActorAuditFields & {
        status: Change<string>;
        removedFromVisitId?: number;
      };
    })
  | (JobEventBase & {
      action: "assign";
      changes: JobActorAuditFields & {
        technicianId: Change<string | null>;
        technicianName: Change<string | null>;
      };
    })
  | (JobEventBase & {
      action: "supersede";
      changes: JobActorAuditFields & {
        status: Change<string>;
        supersededById: number;
        supersededByJobCode: string;
      };
    })
  | (JobEventBase & {
      action: "create_amendment";
      changes: JobActorAuditFields & {
        supersedesId: number;
        amendmentNumber: number;
        reason: string;
        certificateLanguage?: string;
        originalCertificateLanguage?: string;
      };
    })
  | (JobEventBase & {
      action: "amendment_started";
      changes: JobActorAuditFields & {
        amendedJobId: number;
        amendedJobCode: string;
        amendmentNumber: number;
        reason: string;
      };
    })
  | (JobEventBase & {
      action: "amendment_canceled";
      changes: JobActorAuditFields & {
        amendedJobId: number;
        amendedJobCode: string;
        amendmentStatus: Change<string>;
        removedFromVisitId?: number;
      };
    })
  | (JobEventBase & {
      action: "certificate_withdrawn";
      changes: JobActorAuditFields & {
        certificateStatus: Change<string>;
        reason: string;
      };
    })
  | (JobEventBase & {
      action: "certificate_generated";
      changes: {
        status: Change<string | null>;
        certificateUrl: Change<string | null>;
        signatureMetadata: SignatureAudit;
      };
    })
  | (JobEventBase & {
      action: "certificate_watermarked";
      changes: {
        status: "SUPERSEDED (watermark added)";
        certificateUrl: Change<string | null>;
        signatureMetadata: SignatureAudit;
      };
    })
  | (JobEventBase & {
      action: "certificate_error";
      changes: {
        status: Change<string>;
        failure: CertificateRenderFailure;
        source?: "queue-backstop";
        queueJobId?: number;
      };
    })
  | (JobEventBase & {
      action: "render_retried";
      changes: JobActorAuditFields & {
        status: Change<string>;
        previousFailure: CertificateRenderFailure | null;
      };
    })
  | (JobEventBase & {
      action: "label_generated";
      changes: { labelUrl: Change<string | null> };
    })
  | (JobEventBase & {
      action: "comment";
      changes: { commentId: number; bodySha256: string };
    });

export type JobEventTransaction = {
  insert(table: typeof jobAuditLog): {
    values(row: typeof jobAuditLog.$inferInsert): PromiseLike<unknown>;
  };
};

function performedByOf(actor: JobEventActor): string {
  return actor.kind === "user" ? actor.userId : actor.onBehalfOf;
}

export async function appendJobEvent(
  tx: JobEventTransaction,
  event: JobEvent,
): Promise<void> {
  if (event.organizationId.length === 0) {
    throw new Error(
      `Job ${event.jobId}: a job event needs its organizationId (job_audit_log rows are tenant rows)`,
    );
  }
  const performedBy = performedByOf(event.actor);
  if (performedBy.length === 0) {
    throw new Error(
      `Job ${event.jobId}: a job event needs the actor it is recorded against`,
    );
  }

  await tx.insert(jobAuditLog).values({
    organizationId: event.organizationId,
    jobId: event.jobId,
    action: event.action,
    changes: event.changes,
    performedBy,
    ...(event.performedAt ? { performedAt: event.performedAt } : {}),
    ipAddress: event.ipAddress,
    reason: event.reason,
  });
}
