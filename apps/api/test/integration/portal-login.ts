import { systemDb } from "@calibra-facil/db";
import {
  customer,
  customerGroup,
  customerPortalAccess,
  portalUser,
  user,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";

export async function ensureLegacyPortalAccess(
  userId: string,
  clientOrganizationId: string,
): Promise<number | null> {
  const [direct] = await systemDb
    .select({ id: customer.id, labOrganizationId: customer.labOrganizationId })
    .from(customer)
    .where(eq(customer.authOrganizationId, clientOrganizationId))
    .limit(1);
  const [group] = direct
    ? []
    : await systemDb
        .select({
          id: customerGroup.id,
          labOrganizationId: customerGroup.labOrganizationId,
        })
        .from(customerGroup)
        .where(eq(customerGroup.authOrganizationId, clientOrganizationId))
        .limit(1);
  const target = direct ?? group;
  if (!target) return null;

  const [person] = await systemDb
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  await systemDb
    .insert(portalUser)
    .values({
      id: userId,
      name: person?.name ?? userId,
      email: (person?.email ?? `${userId}@portal.test`).toLowerCase(),
      emailVerified: true,
    })
    .onConflictDoNothing();

  const targetCondition = direct
    ? eq(customerPortalAccess.customerId, target.id)
    : eq(customerPortalAccess.customerGroupId, target.id);
  const [existing] = await systemDb
    .select({ id: customerPortalAccess.id })
    .from(customerPortalAccess)
    .where(
      and(
        eq(customerPortalAccess.portalUserId, userId),
        eq(customerPortalAccess.status, "active"),
        targetCondition,
      ),
    )
    .limit(1);
  if (existing) return existing.id;

  const [created] = await systemDb
    .insert(customerPortalAccess)
    .values({
      labOrganizationId: target.labOrganizationId,
      customerId: direct ? target.id : null,
      customerGroupId: direct ? null : target.id,
      portalUserId: userId,
      status: "active",
      acceptedAt: new Date("2026-01-01T00:00:00.000Z"),
    })
    .returning({ id: customerPortalAccess.id });
  return created?.id ?? null;
}
