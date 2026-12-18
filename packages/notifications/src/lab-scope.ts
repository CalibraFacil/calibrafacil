import { db, systemDb } from "@calibra-facil/db";
import { forOrg, type OrgDb } from "@calibra-facil/db/for-org";
import {
  calibrationJob,
  calibrationRequest,
  calibrationVisit,
  customer,
  customerGroup,
  customerPortalAccess,
  member,
  notificationPreference,
  organization,
  portalExportJob,
  portalUser,
  user,
} from "@calibra-facil/db/schema";
import type { PortalDigestFrequency } from "@calibra-facil/shared";
import { and, eq, inArray, isNotNull } from "drizzle-orm";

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
  const optedIn = and(
    eq(customerPortalAccess.status, "active"),
    inArray(notificationPreference.digestFrequency, frequencies),
    eq(notificationPreference.emailEnabled, true),
    labOrganizationId
      ? eq(customerPortalAccess.labOrganizationId, labOrganizationId)
      : undefined,
  );

  const customerRecipients = (
    await systemDb
      .selectDistinct({
        userId: portalUser.id,
        email: portalUser.email,
        name: portalUser.name,
        locale: portalUser.locale,
        customerCertificateLanguage: customer.certificateLanguage,
        frequency: notificationPreference.digestFrequency,
        customerId: customerPortalAccess.customerId,
        labOrganizationId: customerPortalAccess.labOrganizationId,
      })
      .from(customerPortalAccess)
      .innerJoin(
        portalUser,
        eq(portalUser.id, customerPortalAccess.portalUserId),
      )
      .innerJoin(
        notificationPreference,
        eq(notificationPreference.userId, customerPortalAccess.portalUserId),
      )
      .leftJoin(customer, eq(customer.id, customerPortalAccess.customerId))
      .where(and(optedIn, isNotNull(customerPortalAccess.customerId)))
  ).flatMap((row) =>
    row.customerId === null ? [] : [{ ...row, customerId: row.customerId }],
  );

  const groupRecipients = (
    await systemDb
      .selectDistinct({
        userId: portalUser.id,
        email: portalUser.email,
        name: portalUser.name,
        locale: portalUser.locale,
        frequency: notificationPreference.digestFrequency,
        groupId: customerPortalAccess.customerGroupId,
        labOrganizationId: customerPortalAccess.labOrganizationId,
      })
      .from(customerPortalAccess)
      .innerJoin(
        portalUser,
        eq(portalUser.id, customerPortalAccess.portalUserId),
      )
      .innerJoin(
        notificationPreference,
        eq(notificationPreference.userId, customerPortalAccess.portalUserId),
      )
      .where(and(optedIn, isNotNull(customerPortalAccess.customerGroupId)))
  ).flatMap((row) =>
    row.groupId === null ? [] : [{ ...row, groupId: row.groupId }],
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
