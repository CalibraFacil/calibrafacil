import { createHash, hkdfSync } from "node:crypto";
import { getSystemDb } from "@calibra-facil/db";
import {
  customer,
  customerGroup,
  customerPortalAccess,
  portalInvitation,
  portalUser,
  user,
} from "@calibra-facil/db/schema";
import { and, asc, eq, gt } from "drizzle-orm";

const PORTAL_ACTOR_EMAIL_DOMAIN = "portal-actor.invalid";

function portalActorEmail(portalUserId: string): string {
  return `${portalUserId}@${PORTAL_ACTOR_EMAIL_DOMAIN}`;
}

export function isUndeliverableAddress(email: string): boolean {
  return email.trim().toLowerCase().endsWith(".invalid");
}

export function derivePortalSecret(
  labSecret: string,
  explicit: string | undefined,
): string {
  if (explicit && explicit.length >= 32) return explicit;
  return Buffer.from(
    hkdfSync(
      "sha256",
      labSecret,
      createHash("sha256").update("calibra-facil").digest(),
      "calibra-facil/portal-auth",
      32,
    ),
  ).toString("base64");
}

export type PendingPortalInvitation = {
  id: string;
  email: string;
  labOrganizationId: string;
  targetName: string;
  customerCertificateLanguage: string | null;
};

export async function findPendingPortalInvitation(
  email: string,
  invitationId?: string | null,
): Promise<PendingPortalInvitation | null> {
  const conditions = [
    eq(portalInvitation.email, email.trim().toLowerCase()),
    eq(portalInvitation.status, "pending"),
    gt(portalInvitation.expiresAt, new Date()),
  ];
  if (invitationId) conditions.push(eq(portalInvitation.id, invitationId));
  const [row] = await getSystemDb()
    .select({
      id: portalInvitation.id,
      email: portalInvitation.email,
      labOrganizationId: portalInvitation.labOrganizationId,
      customerName: customer.name,
      customerCertificateLanguage: customer.certificateLanguage,
      groupName: customerGroup.name,
    })
    .from(portalInvitation)
    .leftJoin(customer, eq(customer.id, portalInvitation.customerId))
    .leftJoin(
      customerGroup,
      eq(customerGroup.id, portalInvitation.customerGroupId),
    )
    .where(and(...conditions))
    .orderBy(asc(portalInvitation.createdAt))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    labOrganizationId: row.labOrganizationId,
    targetName: row.customerName ?? row.groupName ?? "",
    customerCertificateLanguage: row.customerCertificateLanguage,
  };
}

export async function findPortalAccessLabsForEmail(
  email: string,
): Promise<string[]> {
  const rows = await getSystemDb()
    .selectDistinct({
      labOrganizationId: customerPortalAccess.labOrganizationId,
    })
    .from(customerPortalAccess)
    .innerJoin(portalUser, eq(portalUser.id, customerPortalAccess.portalUserId))
    .where(
      and(
        eq(portalUser.email, email.trim().toLowerCase()),
        eq(customerPortalAccess.status, "active"),
      ),
    );
  return rows.map((row) => row.labOrganizationId);
}

export async function findDefaultPortalAccessId(
  portalUserId: string,
): Promise<number | null> {
  const [row] = await getSystemDb()
    .select({ id: customerPortalAccess.id })
    .from(customerPortalAccess)
    .where(
      and(
        eq(customerPortalAccess.portalUserId, portalUserId),
        eq(customerPortalAccess.status, "active"),
      ),
    )
    .orderBy(asc(customerPortalAccess.createdAt), asc(customerPortalAccess.id))
    .limit(1);
  return row?.id ?? null;
}

export async function isPortalActor(userId: string): Promise<boolean> {
  const [row] = await getSystemDb()
    .select({ id: portalUser.id })
    .from(portalUser)
    .where(eq(portalUser.id, userId))
    .limit(1);
  return Boolean(row);
}

export async function ensurePortalActorRow(input: {
  id: string;
  name: string;
}): Promise<void> {
  await getSystemDb()
    .insert(user)
    .values({
      id: input.id,
      name: input.name.trim() || "Portal",
      email: portalActorEmail(input.id),
      emailVerified: true,
    })
    .onConflictDoNothing({ target: user.id });
}
