import { calibrationJob, type JobStatus } from "@calibra-facil/db/schema";
import { CERTIFICATE_ISSUED_JOB_STATUSES } from "@calibra-facil/schemas";
import { and, eq, inArray } from "drizzle-orm";
import { orgSetDb } from "../../../lib/org-db";

export type AmendmentChainJob = {
  id: number;
  jobId: string;
  status: JobStatus;
  supersedesId: number | null;
  supersededById: number | null;
  amendmentNumber: number | null;
  amendmentReason: string | null;
  approvedAt: Date | null;
  supersededAt: Date | null;
};

export type AmendmentChainLoader = (
  id: number,
) => Promise<AmendmentChainJob | null>;

type PortalAmendmentChainMember = {
  id: number;
  jobId: string;
  amendmentNumber: number | null;
  approvedAt: Date | null;
  isCurrent: boolean;
};

export type PortalAmendmentInfo = {
  isAmendment: boolean;
  isSuperseded: boolean;
  amendmentNumber: number | null;
  amendmentReason: string | null;
  supersededAt: Date | null;
  supersedes: { id: number; jobId: string } | null;
  supersededBy: {
    id: number;
    jobId: string;
    amendmentNumber: number | null;
    approvedAt: Date | null;
  } | null;
  chain: PortalAmendmentChainMember[];
};

const MAX_CHAIN_WALK = 25;

export async function resolvePortalAmendmentInfo(
  job: AmendmentChainJob,
  loadChainJob: AmendmentChainLoader,
): Promise<PortalAmendmentInfo> {
  const seen = new Set<number>([job.id]);

  const ancestors: AmendmentChainJob[] = [];
  let cursor = job.supersedesId;
  while (cursor !== null && !seen.has(cursor) && seen.size <= MAX_CHAIN_WALK) {
    const member = await loadChainJob(cursor);
    if (!member) break;
    seen.add(member.id);
    ancestors.unshift(member);
    cursor = member.supersedesId;
  }

  const successors: AmendmentChainJob[] = [];
  cursor = job.supersededById;
  while (cursor !== null && !seen.has(cursor) && seen.size <= MAX_CHAIN_WALK) {
    const member = await loadChainJob(cursor);
    if (!member) break;
    seen.add(member.id);
    successors.push(member);
    cursor = member.supersededById;
  }

  const supersedes = ancestors.at(-1) ?? null;
  const supersededBy = successors.at(0) ?? null;

  const chain = [...ancestors, job, ...successors].map((member) => ({
    id: member.id,
    jobId: member.jobId,
    amendmentNumber: member.amendmentNumber,
    approvedAt: member.approvedAt,
    isCurrent: member.supersededById === null && member.status === "APPROVED",
  }));

  return {
    isAmendment: job.supersedesId !== null,
    isSuperseded: job.supersededById !== null || job.status === "SUPERSEDED",
    amendmentNumber: job.amendmentNumber,
    amendmentReason: job.amendmentReason,
    supersededAt: job.supersededAt,
    supersedes: supersedes
      ? { id: supersedes.id, jobId: supersedes.jobId }
      : null,
    supersededBy: supersededBy
      ? {
          id: supersededBy.id,
          jobId: supersededBy.jobId,
          amendmentNumber: supersededBy.amendmentNumber,
          approvedAt: supersededBy.approvedAt,
        }
      : null,
    chain,
  };
}

export function createPortalAmendmentChainLoader(params: {
  customerIds: number[];
  organizationIds: readonly string[];
}): AmendmentChainLoader {
  const o = orgSetDb(params.organizationIds);
  return async (id) => {
    if (params.customerIds.length === 0) return null;
    const [row] = await o
      .select({
        id: calibrationJob.id,
        jobId: calibrationJob.jobId,
        status: calibrationJob.status,
        supersedesId: calibrationJob.supersedesId,
        supersededById: calibrationJob.supersededById,
        amendmentNumber: calibrationJob.amendmentNumber,
        amendmentReason: calibrationJob.amendmentReason,
        approvedAt: calibrationJob.approvedAt,
        supersededAt: calibrationJob.supersededAt,
      })
      .from(calibrationJob)
      .where(
        and(
          eq(calibrationJob.id, id),
          inArray(calibrationJob.customerId, params.customerIds),
          inArray(calibrationJob.status, CERTIFICATE_ISSUED_JOB_STATUSES),
        ),
      )
      .limit(1);
    return row ?? null;
  };
}
