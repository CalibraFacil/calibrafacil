import { systemDb } from "@calibra-facil/db";
import {
  customer,
  customerGroup,
  customerPortalAccess,
  organization,
  organizationEventLog,
  portalInvitation,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { orgDb } from "../../lib/org-db";

export type PortalInvitationRecord = {
  id: string;
  email: string;
  status: "pending" | "accepted" | "cancelled" | "expired";
  expiresAt: Date;
  labOrganizationId: string;
  labName: string;
  customerId: number | null;
  customerGroupId: number | null;
  targetName: string;
};

export async function findPortalInvitation(
  id: string,
): Promise<PortalInvitationRecord | null> {
  const [row] = await systemDb
    .select({
      id: portalInvitation.id,
      email: portalInvitation.email,
      status: portalInvitation.status,
      expiresAt: portalInvitation.expiresAt,
      labOrganizationId: portalInvitation.labOrganizationId,
      labName: organization.name,
      customerId: portalInvitation.customerId,
      customerGroupId: portalInvitation.customerGroupId,
      customerName: customer.name,
      groupName: customerGroup.name,
    })
    .from(portalInvitation)
    .innerJoin(
      organization,
      eq(organization.id, portalInvitation.labOrganizationId),
    )
    .leftJoin(customer, eq(customer.id, portalInvitation.customerId))
    .leftJoin(
      customerGroup,
      eq(customerGroup.id, portalInvitation.customerGroupId),
    )
    .where(eq(portalInvitation.id, id))
    .limit(1);
  if (!row) return null;
  const expired = row.status === "pending" && row.expiresAt <= new Date();
  return {
    id: row.id,
    email: row.email,
    status: expired ? "expired" : row.status,
    expiresAt: row.expiresAt,
    labOrganizationId: row.labOrganizationId,
    labName: row.labName,
    customerId: row.customerId,
    customerGroupId: row.customerGroupId,
    targetName: row.customerName ?? row.groupName ?? "",
  };
}

export async function acceptPortalInvitation(params: {
  invitation: PortalInvitationRecord;
  portalUserId: string;
}): Promise<number | null> {
  const { invitation, portalUserId } = params;
  return orgDb(invitation.labOrganizationId).transaction(async (tx) => {
    const [claimed] = await tx
      .update(portalInvitation)
      .set({
        status: "accepted",
        acceptedPortalUserId: portalUserId,
        acceptedAt: new Date(),
      })
      .where(
        and(
          eq(portalInvitation.id, invitation.id),
          eq(portalInvitation.labOrganizationId, invitation.labOrganizationId),
          eq(portalInvitation.status, "pending"),
        ),
      )
      .returning({ id: portalInvitation.id });
    if (!claimed) return null;

    const target =
      invitation.customerId !== null
        ? eq(customerPortalAccess.customerId, invitation.customerId)
        : eq(
            customerPortalAccess.customerGroupId,
            invitation.customerGroupId ?? -1,
          );
    const [existing] = await tx
      .select({ id: customerPortalAccess.id })
      .from(customerPortalAccess)
      .where(
        and(
          eq(
            customerPortalAccess.labOrganizationId,
            invitation.labOrganizationId,
          ),
          eq(customerPortalAccess.portalUserId, portalUserId),
          eq(customerPortalAccess.status, "active"),
          target,
        ),
      )
      .limit(1);
    const accessId =
      existing?.id ??
      (
        await tx
          .insert(customerPortalAccess)
          .values({
            labOrganizationId: invitation.labOrganizationId,
            customerId: invitation.customerId,
            customerGroupId: invitation.customerGroupId,
            portalUserId,
            status: "active",
            acceptedAt: new Date(),
          })
          .returning({ id: customerPortalAccess.id })
      )[0]?.id;
    if (accessId === undefined) return null;

    await tx.insert(organizationEventLog).values({
      organizationId: invitation.labOrganizationId,
      actorUserId: portalUserId,
      action: "portal_access.accepted",
      entityType: "customer_portal_access",
      entityId: String(accessId),
      details: {
        invitationId: invitation.id,
        customerId: invitation.customerId,
        customerGroupId: invitation.customerGroupId,
      },
    });
    return accessId;
  });
}
