import { and, eq, isNull } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  customerPortalAccess,
  portalUser,
  user,
} from "@calibra-facil/db/schema";
import type { PortalAccessData } from "../../src/lib/portal-access";
import { loginAsPortal } from "./setup";

export async function ensurePortalUserRow(portalUserId: string) {
  await db
    .insert(portalUser)
    .values({
      id: portalUserId,
      name: `Portal ${portalUserId}`,
      email: `${portalUserId.toLowerCase()}@portal.test`,
      emailVerified: true,
    })
    .onConflictDoNothing();
  await db
    .insert(user)
    .values({
      id: portalUserId,
      name: `Portal ${portalUserId}`,
      email: `${portalUserId}@portal-actor.invalid`,
      emailVerified: true,
    })
    .onConflictDoNothing();
}

const accessColumns = {
  id: customerPortalAccess.id,
  portalUserId: customerPortalAccess.portalUserId,
  labOrganizationId: customerPortalAccess.labOrganizationId,
  customerId: customerPortalAccess.customerId,
  customerGroupId: customerPortalAccess.customerGroupId,
};

export async function seedAccessFor(params: {
  portalUserId: string;
  labOrganizationId: string;
  customerId?: number;
  customerGroupId?: number;
  status?: "active" | "revoked";
}): Promise<PortalAccessData> {
  await ensurePortalUserRow(params.portalUserId);
  const revoked = params.status === "revoked";
  if (!revoked) {
    const [existing] = await db
      .select(accessColumns)
      .from(customerPortalAccess)
      .where(
        and(
          eq(customerPortalAccess.portalUserId, params.portalUserId),
          eq(customerPortalAccess.labOrganizationId, params.labOrganizationId),
          eq(customerPortalAccess.status, "active"),
          params.customerId === undefined
            ? isNull(customerPortalAccess.customerId)
            : eq(customerPortalAccess.customerId, params.customerId),
          params.customerGroupId === undefined
            ? isNull(customerPortalAccess.customerGroupId)
            : eq(customerPortalAccess.customerGroupId, params.customerGroupId),
        ),
      )
      .limit(1);
    if (existing) return existing;
  }
  const [row] = await db
    .insert(customerPortalAccess)
    .values({
      labOrganizationId: params.labOrganizationId,
      portalUserId: params.portalUserId,
      customerId: params.customerId ?? null,
      customerGroupId: params.customerGroupId ?? null,
      status: params.status ?? "active",
      acceptedAt: new Date("2026-01-01T00:00:00.000Z"),
      revokedAt: revoked ? new Date("2026-01-02T00:00:00.000Z") : null,
    })
    .returning(accessColumns);
  if (!row) throw new Error("seedAccessFor: no row");
  return row;
}

export function loginAsPortalUser(portalUserId: string, accessId?: number) {
  loginAsPortal({ userId: portalUserId, accessId });
}
