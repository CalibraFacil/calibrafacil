import { db, systemDb } from "@calibra-facil/db";
import {
  customer,
  customerGroup,
  invitation,
  labAccountSetupToken,
  member,
  organization,
  platformEventLog,
  portalInvitation,
  portalUser,
  portalVerification,
  session as sessionTable,
  ssoProvider,
  user,
  verification,
} from "@calibra-facil/db/schema";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { orgDb } from "../../lib/org-db";

const inviter = alias(user, "inviter");

export async function findUserByExactEmail(email: string) {
  const [account] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
    })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);
  return account ?? null;
}

export async function findPortalUserByExactEmail(email: string) {
  const [person] = await systemDb
    .select({
      id: portalUser.id,
      name: portalUser.name,
      email: portalUser.email,
      image: portalUser.image,
    })
    .from(portalUser)
    .where(eq(portalUser.email, email.trim().toLowerCase()))
    .limit(1);
  return person ?? null;
}

export async function findPendingPortalInvitationTarget(params: {
  invitationId: string;
  email: string;
}): Promise<{ name: string; logo: string | null } | null> {
  const [row] = await systemDb
    .select({
      email: portalInvitation.email,
      customerName: customer.name,
      groupName: customerGroup.name,
      logo: organization.logo,
    })
    .from(portalInvitation)
    .innerJoin(
      organization,
      eq(organization.id, portalInvitation.labOrganizationId),
    )
    .leftJoin(
      customer,
      and(
        eq(customer.id, portalInvitation.customerId),
        eq(customer.labOrganizationId, portalInvitation.labOrganizationId),
      ),
    )
    .leftJoin(
      customerGroup,
      and(
        eq(customerGroup.id, portalInvitation.customerGroupId),
        eq(customerGroup.labOrganizationId, portalInvitation.labOrganizationId),
      ),
    )
    .where(
      and(
        eq(portalInvitation.id, params.invitationId),
        eq(portalInvitation.status, "pending"),
        gt(portalInvitation.expiresAt, new Date()),
      ),
    )
    .limit(1);
  const name = row?.customerName ?? row?.groupName ?? null;
  if (!row || name === null) return null;
  if (row.email.trim().toLowerCase() !== params.email.trim().toLowerCase()) {
    return null;
  }
  return { name, logo: row.logo };
}

export async function findUserImage(userId: string) {
  const [current] = await db
    .select({ image: user.image })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return current?.image ?? null;
}

export async function findLiveVerificationValue(
  surface: "lab" | "portal",
  identifier: string,
) {
  const table = surface === "portal" ? portalVerification : verification;
  const [record] = await db
    .select({ value: table.value })
    .from(table)
    .where(
      and(eq(table.identifier, identifier), gt(table.expiresAt, new Date())),
    )
    .limit(1);
  return record?.value ?? null;
}

export async function revokeOwnSession(userId: string, sessionId: string) {
  const [target] = await db
    .select({ id: sessionTable.id, userId: sessionTable.userId })
    .from(sessionTable)
    .where(eq(sessionTable.id, sessionId))
    .limit(1);
  if (!target || target.userId !== userId) return false;
  await db.delete(sessionTable).where(eq(sessionTable.id, target.id));
  return true;
}

export async function findLabSsoProviderBySlug(slug: string) {
  const [row] = await systemDb
    .select({
      organizationSlug: organization.slug,
      providerId: ssoProvider.providerId,
      issuer: ssoProvider.issuer,
      domainVerified: ssoProvider.domainVerified,
    })
    .from(organization)
    .leftJoin(ssoProvider, eq(ssoProvider.organizationId, organization.id))
    .where(eq(organization.slug, slug))
    .limit(1);
  return row ?? null;
}

export async function recordPlatformEvent(
  values: typeof platformEventLog.$inferInsert,
) {
  await db.insert(platformEventLog).values(values);
}

export async function findPublicInvitation(id: string) {
  const [row] = await systemDb
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      organizationId: invitation.organizationId,
      organizationName: organization.name,
      organizationSlug: organization.slug,
      inviterEmail: inviter.email,
    })
    .from(invitation)
    .innerJoin(organization, eq(invitation.organizationId, organization.id))
    .leftJoin(inviter, eq(invitation.inviterId, inviter.id))
    .where(
      and(
        eq(invitation.id, id),
        eq(invitation.status, "pending"),
        gt(invitation.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function findLabInvitationForSetupLink(id: string) {
  const [row] = await systemDb
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      organizationId: invitation.organizationId,
      organizationName: organization.name,
    })
    .from(invitation)
    .innerJoin(organization, eq(invitation.organizationId, organization.id))
    .where(
      and(
        eq(invitation.id, id),
        eq(invitation.status, "pending"),
        gt(invitation.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function setupLinkSentSince(input: {
  organizationId: string;
  invitationId: string;
  since: Date;
}) {
  const [row] = await orgDb(input.organizationId).transaction((tx) =>
    tx
      .select({ id: labAccountSetupToken.id })
      .from(labAccountSetupToken)
      .where(
        and(
          eq(labAccountSetupToken.organizationId, input.organizationId),
          eq(labAccountSetupToken.invitationId, input.invitationId),
          gt(labAccountSetupToken.createdAt, input.since),
        ),
      )
      .limit(1),
  );
  return Boolean(row);
}

export async function findUserPrimaryOrganization(userId: string) {
  const [org] = await systemDb
    .select({ name: organization.name, logo: organization.logo })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(and(eq(member.userId, userId), isNull(organization.deletedAt)))
    .orderBy(asc(member.createdAt))
    .limit(1);
  return org ?? null;
}
