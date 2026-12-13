import { appendJobEvent } from "@calibra-facil/db/job-events";
import {
  calibrationJob,
  certificateInput,
  type JobStatus,
} from "@calibra-facil/db/schema";
import {
  certificateLanguageOrDefault,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";
import {
  requireTargetOf,
  targetOf,
} from "@calibra-facil/schemas/job-transitions";
import { and, eq, ne } from "drizzle-orm";
import { generateCertificateIdentity } from "../certificates/certificate-numbering";
import { loadCertificateLifecycles } from "../certificates/certificate-lifecycle";
import {
  conflict,
  invalid,
  type DomainError,
} from "../../../lib/domain-errors";
import type { OrgContext } from "../../../lib/org-context";
import { buildUnitScopeCondition } from "../../../lib/units";
import {
  jobActorAuditFields,
  type JobLifecycleActor,
  type JobRow,
  type UnitScope,
} from "./job-actor";

export function technicalRecordOf(original: JobRow) {
  return {
    customerId: original.customerId,
    assetId: original.assetId,
    serviceId: original.serviceId,
    technicianId: original.technicianId,
    dueDate: original.dueDate,
    performedAt: original.performedAt,
    methodSnapshot: original.methodSnapshot,
    assetSnapshot: original.assetSnapshot,
    standardsSnapshot: original.standardsSnapshot,
    environmentalSnapshot: original.environmentalSnapshot,
    calibrationLocationSnapshot: original.calibrationLocationSnapshot,
    calibrationPhaseSnapshot: original.calibrationPhaseSnapshot,
    methodDeviations: original.methodDeviations,
    data: original.data,
    results: original.results,
    certificateTemplateSnapshot: original.certificateTemplateSnapshot,
  } satisfies Partial<typeof calibrationJob.$inferInsert>;
}

export type AmendJobCommand = {
  actor: JobLifecycleActor;
  jobId: number;
  organizationId: string;
  unitScope: UnitScope | null;
  reason: string;
  certificateLanguage?: CertificateLanguage;
};

export type AmendJobResult =
  | {
      status: "ok";
      originalJob: JobRow;
      amendedJob: JobRow;
      amendmentNumber: number;
    }
  | { status: "not_found" }
  | {
      status: "illegal_transition";
      currentStatus: JobStatus;
      error: DomainError;
    }
  | { status: "already_amended"; supersededById: number; error: DomainError }
  | {
      status: "amendment_in_progress";
      amendedJobId: number;
      error: DomainError;
    }
  | { status: "certificate_withdrawn"; error: DomainError };

export async function amendJob(
  { o, tx }: Pick<OrgContext, "o" | "tx">,
  command: AmendJobCommand,
): Promise<AmendJobResult> {
  const { actor, organizationId } = command;

  const [originalJob] = await tx
    .select()
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.id, command.jobId),
        eq(calibrationJob.organizationId, organizationId),
        command.unitScope
          ? buildUnitScopeCondition(calibrationJob.unitId, command.unitScope)
          : undefined,
      ),
    )
    .limit(1)
    .for("update");
  if (!originalJob) return { status: "not_found" };

  if (targetOf(originalJob.status, "amend") === null) {
    return {
      status: "illegal_transition",
      currentStatus: originalJob.status,
      error: invalid(
        "job_not_amendable",
        `Apenas certificados aprovados podem ser retificados. Status atual: ${originalJob.status}`,
      ),
    };
  }

  if (originalJob.supersededById) {
    return {
      status: "already_amended",
      supersededById: originalJob.supersededById,
      error: invalid(
        "job_already_amended",
        "Este certificado ja foi retificado",
        { legacyBody: { supersededBy: originalJob.supersededById } },
      ),
    };
  }

  const lifecycles = await loadCertificateLifecycles(o, [originalJob]);
  if (lifecycles.get(originalJob.id)?.status === "WITHDRAWN") {
    return {
      status: "certificate_withdrawn",
      error: conflict(
        "job_certificate_withdrawn",
        "Este certificado foi retirado e nao pode ser retificado",
      ),
    };
  }

  const [inProgress] = await tx
    .select({
      id: calibrationJob.id,
      jobId: calibrationJob.jobId,
      status: calibrationJob.status,
    })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.supersedesId, originalJob.id),
        eq(calibrationJob.organizationId, organizationId),
        ne(calibrationJob.status, "CANCELED"),
      ),
    )
    .limit(1);
  if (inProgress) {
    return {
      status: "amendment_in_progress",
      amendedJobId: inProgress.id,
      error: conflict(
        "job_amendment_in_progress",
        `Ja existe uma retificacao em andamento para este certificado (${inProgress.jobId}). Conclua ou cancele essa retificacao antes de iniciar outra.`,
        {
          details: {
            amendedJobId: inProgress.id,
            amendedJobNumber: inProgress.jobId,
            amendedJobStatus: inProgress.status,
          },
        },
      ),
    };
  }

  const [originalInput] = await tx
    .select({ language: certificateInput.language })
    .from(certificateInput)
    .where(
      and(
        eq(certificateInput.jobId, originalJob.id),
        eq(certificateInput.organizationId, organizationId),
      ),
    )
    .limit(1);
  const originalLanguage = certificateLanguageOrDefault(
    originalInput?.language,
  );
  const certificateLanguage = command.certificateLanguage ?? originalLanguage;

  const amendmentNumber = originalJob.supersedesId
    ? (originalJob.amendmentNumber || 0) + 1
    : 1;

  const certificateIdentity = await generateCertificateIdentity(
    {
      organizationId,
      generatedAt: new Date(),
      performedBy: actor.userId,
    },
    tx,
  );
  const [amendedJob] = await tx
    .insert(calibrationJob)
    .values({
      ...technicalRecordOf(originalJob),
      jobId: certificateIdentity.certificateNumber,
      certificateName: certificateIdentity.certificateName,
      certificateNumberingSnapshot: certificateIdentity.snapshot,
      organizationId: originalJob.organizationId,
      unitId: originalJob.unitId,
      status: requireTargetOf(null, "create"),
      supersedesId: originalJob.id,
      amendmentNumber,
      amendmentReason: command.reason,
      certificateLanguage,
      createdBy: actor.userId,
    })
    .returning();
  if (!amendedJob) {
    throw new Error("Falha ao criar retificacao");
  }

  await appendJobEvent(tx, {
    action: "amendment_started",
    organizationId,
    jobId: originalJob.id,
    actor: { kind: "user", userId: actor.userId },
    changes: {
      ...jobActorAuditFields(actor),
      amendedJobId: amendedJob.id,
      amendmentNumber,
      reason: command.reason,
    },
    ipAddress: actor.ipAddress ?? null,
    reason: `Retificacao iniciada. Nova: ${amendedJob.jobId}. O certificado original segue valido ate a emissao da retificacao. Motivo: ${command.reason}`,
  });

  await appendJobEvent(tx, {
    action: "create_amendment",
    organizationId,
    jobId: amendedJob.id,
    actor: { kind: "user", userId: actor.userId },
    changes: {
      ...jobActorAuditFields(actor),
      supersedesId: originalJob.id,
      amendmentNumber,
      reason: command.reason,
      certificateLanguage,
      ...(certificateLanguage === originalLanguage
        ? {}
        : { originalCertificateLanguage: originalLanguage }),
    },
    ipAddress: actor.ipAddress ?? null,
    reason: command.reason,
  });

  return { status: "ok", originalJob, amendedJob, amendmentNumber };
}
