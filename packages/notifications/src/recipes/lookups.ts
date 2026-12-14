import {
  asset,
  calibrationJob,
  customer,
  customerPortalAccess,
  member,
  organization,
  user,
} from "@calibra-facil/db/schema";
import { and, eq, or } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { labDaysUntil, resolveLabTimeZone } from "@calibra-facil/shared";
import { getRecipientsByRole } from "../delivery";
import { findJobLaboratory, inOrg } from "../lab-scope";

export async function getJobDetails(jobId: number): Promise<{
  jobIdentifier: string;
  organizationId: string;
  technicianId: string | null;
  customerId: number;
  assetId: number;
  createdBy: string;
} | null> {
  const laboratoryId = await findJobLaboratory(jobId);
  if (!laboratoryId) return null;

  const [job] = await inOrg(laboratoryId, (o) =>
    o
      .select({
        jobIdentifier: calibrationJob.jobId,
        organizationId: calibrationJob.organizationId,
        technicianId: calibrationJob.technicianId,
        customerId: calibrationJob.customerId,
        assetId: calibrationJob.assetId,
        createdBy: calibrationJob.createdBy,
      })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, jobId))
      .limit(1),
  );

  return job ?? null;
}

export async function getAssetDetails(
  organizationId: string,
  assetId: number,
): Promise<{
  name: string;
  tag: string;
  manufacturer: string | null;
  model: string | null;
} | null> {
  const [assetData] = await inOrg(organizationId, (o) =>
    o
      .select({
        name: asset.name,
        tag: asset.tag,
        manufacturer: asset.manufacturer,
        model: asset.model,
      })
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1),
  );

  return assetData ?? null;
}

export async function getUserName(
  userId: string,
  fallback: string,
): Promise<string> {
  const [row] = await db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  return row?.name ?? fallback;
}

export function adminsAndOwners(organizationId: string): Promise<string[]> {
  return getRecipientsByRole(organizationId, ["admin", "owner"]);
}

export async function listPortalRecipientIds(
  laboratoryId: string,
  target: { customerId: number } | { customerGroupId: number },
): Promise<string[]> {
  const rows = await inOrg(laboratoryId, async (o) => {
    if ("customerGroupId" in target) {
      return o
        .select({ portalUserId: customerPortalAccess.portalUserId })
        .from(customerPortalAccess)
        .where(
          and(
            eq(customerPortalAccess.labOrganizationId, laboratoryId),
            eq(customerPortalAccess.status, "active"),
            eq(customerPortalAccess.customerGroupId, target.customerGroupId),
          ),
        );
    }
    const [owner] = await o
      .select({ groupId: customer.groupId })
      .from(customer)
      .where(eq(customer.id, target.customerId))
      .limit(1);
    return o
      .select({ portalUserId: customerPortalAccess.portalUserId })
      .from(customerPortalAccess)
      .where(
        and(
          eq(customerPortalAccess.labOrganizationId, laboratoryId),
          eq(customerPortalAccess.status, "active"),
          owner?.groupId
            ? or(
                eq(customerPortalAccess.customerId, target.customerId),
                eq(customerPortalAccess.customerGroupId, owner.groupId),
              )
            : eq(customerPortalAccess.customerId, target.customerId),
        ),
      );
  });
  return [...new Set(rows.map((row) => row.portalUserId))];
}

export async function getCustomerPortalContact(
  laboratoryId: string,
  customerId: number,
): Promise<{ name: string } | undefined> {
  const [row] = await inOrg(laboratoryId, (o) =>
    o
      .select({ name: customer.name })
      .from(customer)
      .where(eq(customer.id, customerId))
      .limit(1),
  );
  return row;
}

export function getDaysRemaining(dueDate: Date, timeZone?: string): number {
  return labDaysUntil(dueDate, new Date(), timeZone);
}

export async function getLabTimeZone(organizationId: string): Promise<string> {
  const [row] = await db
    .select({ timeZone: organization.timeZone })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return resolveLabTimeZone(row?.timeZone);
}
