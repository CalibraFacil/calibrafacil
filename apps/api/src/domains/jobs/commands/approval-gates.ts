import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  member,
  organization,
  type calibrationJob,
} from "@calibra-facil/db/schema";
import { CALIBRATION_APPROVER_ROLES } from "@calibra-facil/auth/access";
import { and, eq, inArray, ne } from "drizzle-orm";
import {
  judgeSnapshotStandards,
  snapshotStandardIds,
  type StandardsRefusal,
} from "./standards-judgement";

type Reader = Pick<OrgExecutor, "select">;
type JobRow = typeof calibrationJob.$inferSelect;

export async function laboratoryIsAccredited(
  organizationId: string,
  reader: Reader,
): Promise<boolean> {
  const [lab] = await reader
    .select({ accreditationActive: organization.accreditationActive })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return lab?.accreditationActive === true;
}

function isApproverTheWorkDoer(
  job: Pick<JobRow, "technicianId" | "createdBy" | "submittedBy">,
  approverId: string,
): boolean {
  return (
    job.technicianId === approverId ||
    job.createdBy === approverId ||
    job.submittedBy === approverId
  );
}

async function hasAlternateApprover(
  params: { organizationId: string; approverId: string },
  reader: Reader,
): Promise<boolean> {
  const [alternate] = await reader
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.organizationId, params.organizationId),
        inArray(member.role, [...CALIBRATION_APPROVER_ROLES]),
        ne(member.userId, params.approverId),
      ),
    )
    .limit(1);
  return Boolean(alternate);
}

export async function selfApprovalBlocked(
  params: {
    job: Pick<JobRow, "technicianId" | "createdBy" | "submittedBy">;
    organizationId: string;
    approverId: string;
    accredited: boolean;
  },
  reader: Reader,
): Promise<boolean> {
  if (!isApproverTheWorkDoer(params.job, params.approverId)) return false;
  if (params.accredited) return true;
  return hasAlternateApprover(params, reader);
}

export async function standardsRefusalAtApproval(
  params: {
    job: Pick<JobRow, "standardsSnapshot" | "performedAt">;
    organizationId: string;
    now: Date;
  },
  reader: Reader,
): Promise<StandardsRefusal | null> {
  const standardIds = snapshotStandardIds(params.job.standardsSnapshot);
  if (standardIds.length === 0) return null;
  const judgement = await judgeSnapshotStandards(
    {
      standardIds,
      organizationId: params.organizationId,
      performedAt: params.job.performedAt,
      now: params.now,
      mode: "cloud",
      requireBackdateReason: false,
      lifecycleStatusesAfterTheWorkAreFine: true,
    },
    reader,
  );
  return judgement.ok ? null : judgement;
}
