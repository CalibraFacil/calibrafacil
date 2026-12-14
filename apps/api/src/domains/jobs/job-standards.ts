import {
  CERTIFICATE_ISSUED_JOB_STATUSES,
  IN_FLIGHT_JOB_STATUSES,
  type JobStatus,
} from "@calibra-facil/schemas";
import type { OrgDb, OrgExecutor } from "@calibra-facil/db/for-org";
import {
  asset,
  calibrationJob,
  customer,
  jobStandard,
  ootNotification,
  standardRecall,
  type StandardSnapshot,
  user,
} from "@calibra-facil/db/schema";
import { and, count, desc, eq, gte, inArray, lte } from "drizzle-orm";

export async function syncJobStandardLinks(
  jobId: number,
  snapshot: StandardSnapshot[] | null | undefined,
  usedAt: Date | null | undefined,
  organizationId: string,
  executor: OrgDb,
): Promise<void> {
  if (snapshot === undefined) return;

  const rewrite = async (tx: Pick<OrgExecutor, "insert" | "delete">) => {
    await tx
      .delete(jobStandard)
      .where(
        and(
          eq(jobStandard.jobId, jobId),
          eq(jobStandard.organizationId, organizationId),
        ),
      );

    const standardIds = [
      ...new Set(
        (snapshot ?? [])
          .map((entry) => entry.id)
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    ];
    if (standardIds.length === 0) return;

    await tx
      .insert(jobStandard)
      .values(
        standardIds.map((standardId) => ({
          organizationId,
          jobId,
          standardId,
          usedAt: usedAt ?? new Date(),
        })),
      )
      .onConflictDoNothing();
  };
  await executor.transaction(rewrite);
}

export type ImpactedCertificate = {
  jobId: number;
  certificateNumber: string;
  status: string;
  approvedAt: Date | null;
  performedAt: Date | null;
  customer: { id: number; name: string; email: string | null };
  supersededByJobId: number | null;
  supersededByCertificateNumber: string | null;
  alreadyNotified: boolean;
};

export async function findImpactedCertificates(
  input: {
    standardId: number;
    organizationId: string;
    from: Date;
    to: Date;
  },
  executor: Pick<OrgExecutor, "select">,
): Promise<ImpactedCertificate[]> {
  const rows = await executor
    .select({
      jobId: calibrationJob.id,
      certificateNumber: calibrationJob.jobId,
      status: calibrationJob.status,
      approvedAt: calibrationJob.approvedAt,
      performedAt: calibrationJob.performedAt,
      supersededById: calibrationJob.supersededById,
      customerId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
    })
    .from(jobStandard)
    .innerJoin(calibrationJob, eq(jobStandard.jobId, calibrationJob.id))
    .innerJoin(customer, eq(calibrationJob.customerId, customer.id))
    .where(
      and(
        eq(jobStandard.standardId, input.standardId),
        eq(calibrationJob.organizationId, input.organizationId),
        inArray(calibrationJob.status, CERTIFICATE_ISSUED_JOB_STATUSES),
        gte(calibrationJob.approvedAt, input.from),
        lte(calibrationJob.approvedAt, input.to),
      ),
    )
    .orderBy(desc(calibrationJob.approvedAt));

  if (rows.length === 0) return [];

  const jobIdsInSet = new Set(rows.map((row) => row.jobId));

  const collapsed = rows.filter(
    (row) => !(row.supersededById && jobIdsInSet.has(row.supersededById)),
  );

  const replacementIds = [
    ...new Set(
      collapsed
        .map((row) => row.supersededById)
        .filter((id): id is number => id !== null),
    ),
  ];
  const replacements = replacementIds.length
    ? await executor
        .select({ id: calibrationJob.id, jobId: calibrationJob.jobId })
        .from(calibrationJob)
        .where(inArray(calibrationJob.id, replacementIds))
    : [];
  const replacementNumberById = new Map(
    replacements.map((row) => [row.id, row.jobId]),
  );

  const collapsedJobIds = collapsed.map((row) => row.jobId);
  const notifiedRows = await executor
    .select({ jobId: ootNotification.jobId })
    .from(ootNotification)
    .innerJoin(standardRecall, eq(ootNotification.recallId, standardRecall.id))
    .where(
      and(
        eq(standardRecall.standardId, input.standardId),
        inArray(ootNotification.jobId, collapsedJobIds),
      ),
    );
  const notifiedJobIds = new Set(notifiedRows.map((row) => row.jobId));

  return collapsed.map((row) => ({
    jobId: row.jobId,
    certificateNumber: row.certificateNumber,
    status: row.status,
    approvedAt: row.approvedAt,
    performedAt: row.performedAt,
    customer: {
      id: row.customerId,
      name: row.customerName,
      email: row.customerEmail,
    },
    supersededByJobId: row.supersededById,
    supersededByCertificateNumber: row.supersededById
      ? (replacementNumberById.get(row.supersededById) ?? null)
      : null,
    alreadyNotified: notifiedJobIds.has(row.jobId),
  }));
}

export type InFlightJob = {
  jobId: number;
  certificateNumber: string;
  status: string;
  performedAt: Date | null;
  customer: { id: number; name: string };
};

export async function findInFlightJobsUsingStandard(
  input: { standardId: number; organizationId: string },
  executor: Pick<OrgExecutor, "select">,
): Promise<InFlightJob[]> {
  const rows = await executor
    .select({
      jobId: calibrationJob.id,
      certificateNumber: calibrationJob.jobId,
      status: calibrationJob.status,
      performedAt: calibrationJob.performedAt,
      customerId: customer.id,
      customerName: customer.name,
    })
    .from(jobStandard)
    .innerJoin(calibrationJob, eq(jobStandard.jobId, calibrationJob.id))
    .innerJoin(customer, eq(calibrationJob.customerId, customer.id))
    .where(
      and(
        eq(jobStandard.standardId, input.standardId),
        eq(jobStandard.organizationId, input.organizationId),
        eq(calibrationJob.organizationId, input.organizationId),
        inArray(calibrationJob.status, [...IN_FLIGHT_JOB_STATUSES]),
      ),
    )
    .orderBy(desc(calibrationJob.updatedAt));

  return rows.map((row) => ({
    jobId: row.jobId,
    certificateNumber: row.certificateNumber,
    status: row.status,
    performedAt: row.performedAt,
    customer: { id: row.customerId, name: row.customerName },
  }));
}

const STANDARD_USAGE_IN_USE_LIMIT = 50;

export type StandardUsage = {
  inUse: Array<{
    id: number;
    publicId: string;
    jobId: string;
    status: JobStatus;
    assetName: string | null;
    technicianName: string | null;
  }>;
  inUseTotal: number;
  issuedCount: number;
};

export async function findStandardUsage(
  input: { standardId: number; organizationId: string },
  executor: Pick<OrgExecutor, "select">,
): Promise<StandardUsage> {
  const usedBy = and(
    eq(jobStandard.standardId, input.standardId),
    eq(jobStandard.organizationId, input.organizationId),
    eq(calibrationJob.organizationId, input.organizationId),
  );
  const [inUse, [inUseCount], [issued]] = await Promise.all([
    executor
      .select({
        id: calibrationJob.id,
        publicId: calibrationJob.publicId,
        jobId: calibrationJob.jobId,
        status: calibrationJob.status,
        assetName: asset.name,
        technicianName: user.name,
      })
      .from(jobStandard)
      .innerJoin(calibrationJob, eq(jobStandard.jobId, calibrationJob.id))
      .leftJoin(asset, eq(calibrationJob.assetId, asset.id))
      .leftJoin(user, eq(calibrationJob.technicianId, user.id))
      .where(
        and(
          usedBy,
          inArray(calibrationJob.status, [...IN_FLIGHT_JOB_STATUSES]),
        ),
      )
      .orderBy(desc(calibrationJob.updatedAt), desc(calibrationJob.id))
      .limit(STANDARD_USAGE_IN_USE_LIMIT),
    executor
      .select({ total: count() })
      .from(jobStandard)
      .innerJoin(calibrationJob, eq(jobStandard.jobId, calibrationJob.id))
      .where(
        and(
          usedBy,
          inArray(calibrationJob.status, [...IN_FLIGHT_JOB_STATUSES]),
        ),
      ),
    executor
      .select({ total: count() })
      .from(jobStandard)
      .innerJoin(calibrationJob, eq(jobStandard.jobId, calibrationJob.id))
      .where(
        and(
          usedBy,
          inArray(calibrationJob.status, [...CERTIFICATE_ISSUED_JOB_STATUSES]),
        ),
      ),
  ]);
  return {
    inUse,
    inUseTotal: inUseCount?.total ?? 0,
    issuedCount: issued?.total ?? 0,
  };
}
