import { db } from "@calibra-facil/db";
import { customerPortalAccess, portalUser } from "@calibra-facil/db/schema";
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
}

export async function seedAccessFor(params: {
  portalUserId: string;
  labOrganizationId: string;
  customerId?: number;
  customerGroupId?: number;
  status?: "active" | "revoked";
}): Promise<PortalAccessData> {
  await ensurePortalUserRow(params.portalUserId);
  const revoked = params.status === "revoked";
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
    .returning({
      id: customerPortalAccess.id,
      portalUserId: customerPortalAccess.portalUserId,
      labOrganizationId: customerPortalAccess.labOrganizationId,
      customerId: customerPortalAccess.customerId,
      customerGroupId: customerPortalAccess.customerGroupId,
    });
  if (!row) throw new Error("seedAccessFor: no row");
  return row;
}

export function loginAsPortalUser(portalUserId: string) {
  loginAsPortal({
    userId: portalUserId,
    organizationId: "portal-world-no-client-organization",
  });
}
