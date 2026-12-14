import type { JobActivityResponse } from "@calibra-facil/contracts";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { jobAuditLog, user } from "@calibra-facil/db/schema";
import { and, asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  judgeJobAuditChain,
  summarizeJobAuditChanges,
} from "./job-activity-summary";

const previousLink = alias(jobAuditLog, "previous_link");

function isoOf(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

export async function loadJobActivity(
  o: Pick<OrgExecutor, "select">,
  organizationId: string,
  jobId: number,
): Promise<JobActivityResponse> {
  const rows = await o
    .select({
      id: jobAuditLog.id,
      chainSeq: jobAuditLog.chainSeq,
      action: jobAuditLog.action,
      changes: jobAuditLog.changes,
      performedAt: jobAuditLog.performedAt,
      performedBy: jobAuditLog.performedBy,
      performerName: user.name,
      reason: jobAuditLog.reason,
      prevHash: sql<string | null>`encode(${jobAuditLog.prevHash}, 'hex')`,
      rowHash: sql<string | null>`encode(${jobAuditLog.rowHash}, 'hex')`,
      recomputed: sql<
        string | null
      >`encode(calibra_audit_chain_hash('job_audit_log', ${jobAuditLog.chainSeq}, ${jobAuditLog.prevHash}, to_jsonb(${jobAuditLog})), 'hex')`,
      previousLinkHash: sql<
        string | null
      >`encode(${previousLink.rowHash}, 'hex')`,
    })
    .from(jobAuditLog)
    .leftJoin(user, eq(user.id, jobAuditLog.performedBy))
    .leftJoin(
      previousLink,
      and(
        eq(previousLink.organizationId, jobAuditLog.organizationId),
        eq(previousLink.chainSeq, sql`${jobAuditLog.chainSeq} - 1`),
      ),
    )
    .where(
      and(
        eq(jobAuditLog.organizationId, organizationId),
        eq(jobAuditLog.jobId, jobId),
      ),
    )
    .orderBy(asc(jobAuditLog.performedAt), asc(jobAuditLog.id));

  return {
    data: rows.map((row) => ({
      id: row.id,
      chainSeq: row.chainSeq,
      action: row.action,
      performedAt: isoOf(row.performedAt),
      actor: { id: row.performedBy, name: row.performerName },
      reason: row.reason,
      ...summarizeJobAuditChanges(row.changes),
    })),
    chain: judgeJobAuditChain(rows),
  };
}
