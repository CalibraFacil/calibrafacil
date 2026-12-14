import { db, systemDb } from "@calibra-facil/db";
import { forOrg, type OrgDb } from "@calibra-facil/db/for-org";
import {
  calibrationJob,
  calibrationRequest,
  calibrationVisit,
  customer,
  customerGroup,
  member,
  notificationPreference,
  organization,
  portalExportJob,
  user,
} from "@calibra-facil/db/schema";
import type { PortalDigestFrequency } from "@calibra-facil/shared";
import { and, eq, inArray } from "drizzle-orm";

export function inOrg<R>(
  organizationId: string,
  run: (o: OrgDb) => Promise<R>,
): Promise<R> {
  return forOrg(db, organizationId).transaction(run);
}

export async function findJobLaboratory(jobId: number): Promise<string | null> {
  const [row] = await systemDb
    .select({ organizationId: calibrationJob.organizationId })
    .from(calibrationJob)
    .where(eq(calibrationJob.id, jobId))
    .limit(1);
  return row?.organizationId ?? null;
}

export async function findCalibrationRequestLaboratory(
  requestId: number,
): Promise<string | null> {
  const [row] = await systemDb
    .select({ organizationId: calibrationRequest.organizationId })
    .from(calibrationRequest)
    .where(eq(calibrationRequest.id, requestId))
    .limit(1);
  return row?.organizationId ?? null;
}

export async function findVisitLaboratory(
  visitId: number,
): Promise<string | null> {
  const [row] = await systemDb
    .select({ organizationId: calibrationVisit.organizationId })
    .from(calibrationVisit)
    .where(eq(calibrationVisit.id, visitId))
    .limit(1);
  return row?.organizationId ?? null;
}

export async function findAuditPackLaboratory(
  exportId: number,
): Promise<string | null> {
  const [row] = await systemDb
    .select({ organizationId: portalExportJob.labOrganizationId })
    .from(portalExportJob)
    .where(eq(portalExportJob.id, exportId))
    .limit(1);
  return row?.organizationId ?? null;
}

export async function listPortalDigestRecipients(
  frequencies: PortalDigestFrequency[],
  labOrganizationId?: string,
) {
  const optedInWhere = and(
    eq(organization.type, "CLIENT"),
    eq(member.role, "client_user"),
    inArray(notificationPreference.digestFrequency, frequencies),
    eq(notificationPreference.emailEnabled, true),
  );

  const customerRecipients = await systemDb
    .selectDistinct({
      userId: user.id,
      email: user.email,
      name: user.name,
      frequency: notificationPreference.digestFrequency,
      customerId: customer.id,
      labOrganizationId: customer.labOrganizationId,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .innerJoin(customer, eq(customer.authOrganizationId, organization.id))
    .innerJoin(user, eq(member.userId, user.id))
    .innerJoin(
      notificationPreference,
      eq(notificationPreference.userId, member.userId),
    )
    .where(
      labOrganizationId
        ? and(optedInWhere, eq(customer.labOrganizationId, labOrganizationId))
        : optedInWhere,
    );

  const groupRecipients = await systemDb
    .selectDistinct({
      userId: user.id,
      email: user.email,
      name: user.name,
      frequency: notificationPreference.digestFrequency,
      groupId: customerGroup.id,
      labOrganizationId: customerGroup.labOrganizationId,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .innerJoin(
      customerGroup,
      eq(customerGroup.authOrganizationId, organization.id),
    )
    .innerJoin(user, eq(member.userId, user.id))
    .innerJoin(
      notificationPreference,
      eq(notificationPreference.userId, member.userId),
    )
    .where(
      labOrganizationId
        ? and(
            optedInWhere,
            eq(customerGroup.labOrganizationId, labOrganizationId),
          )
        : optedInWhere,
    );

  const branchesByGroup = new Map<number, number[]>();
  const groupIds = [...new Set(groupRecipients.map((row) => row.groupId))];
  if (groupIds.length > 0) {
    const branches = await systemDb
      .select({ id: customer.id, groupId: customer.groupId })
      .from(customer)
      .where(inArray(customer.groupId, groupIds));
    for (const branch of branches) {
      if (branch.groupId === null) continue;
      const list = branchesByGroup.get(branch.groupId) ?? [];
      list.push(branch.id);
      branchesByGroup.set(branch.groupId, list);
    }
  }

  return { customerRecipients, groupRecipients, branchesByGroup };
}
