import { systemDb } from "@calibra-facil/db";
import {
  customer,
  customerGroup,
  customerPortalAccess,
  organization,
  portalSession,
} from "@calibra-facil/db/schema";
import { DEFAULT_LAB_TIME_ZONE } from "@calibra-facil/shared/calendar-date";
import { and, asc, eq, isNull, ne } from "drizzle-orm";

export type PortalAccessData = {
  id: number;
  portalUserId: string;
  labOrganizationId: string;
  customerId: number | null;
  customerGroupId: number | null;
};

const accessColumns = {
  id: customerPortalAccess.id,
  portalUserId: customerPortalAccess.portalUserId,
  labOrganizationId: customerPortalAccess.labOrganizationId,
  customerId: customerPortalAccess.customerId,
  customerGroupId: customerPortalAccess.customerGroupId,
};

const laboratoryIsOpen = and(
  ne(organization.status, "SUSPENDED"),
  isNull(organization.deletedAt),
);

export async function resolveActivePortalAccess(params: {
  portalUserId: string;
  preferredAccessId: number | null;
  labScope: string | null;
}): Promise<PortalAccessData | null> {
  const rows = await systemDb
    .select(accessColumns)
    .from(customerPortalAccess)
    .innerJoin(
      organization,
      eq(organization.id, customerPortalAccess.labOrganizationId),
    )
    .where(
      and(
        eq(customerPortalAccess.portalUserId, params.portalUserId),
        eq(customerPortalAccess.status, "active"),
        laboratoryIsOpen,
        params.labScope
          ? eq(customerPortalAccess.labOrganizationId, params.labScope)
          : undefined,
      ),
    )
    .orderBy(asc(customerPortalAccess.createdAt), asc(customerPortalAccess.id));
  return (
    rows.find((row) => row.id === params.preferredAccessId) ?? rows[0] ?? null
  );
}

export type PortalAccessListEntry = {
  id: number;
  name: string;
  kind: "unit" | "group";
  labOrganizationId: string;
  labName: string;
  labLogo: string | null;
  labTimeZone: string;
  createdAt: Date;
};

export async function listPortalAccesses(params: {
  portalUserId: string;
  labScope: string | null;
}): Promise<PortalAccessListEntry[]> {
  const rows = await systemDb
    .select({
      id: customerPortalAccess.id,
      customerName: customer.name,
      groupName: customerGroup.name,
      labOrganizationId: customerPortalAccess.labOrganizationId,
      labName: organization.name,
      labLogo: organization.logo,
      labTimeZone: organization.timeZone,
      createdAt: customerPortalAccess.createdAt,
    })
    .from(customerPortalAccess)
    .innerJoin(
      organization,
      eq(organization.id, customerPortalAccess.labOrganizationId),
    )
    .leftJoin(customer, eq(customer.id, customerPortalAccess.customerId))
    .leftJoin(
      customerGroup,
      eq(customerGroup.id, customerPortalAccess.customerGroupId),
    )
    .where(
      and(
        eq(customerPortalAccess.portalUserId, params.portalUserId),
        eq(customerPortalAccess.status, "active"),
        laboratoryIsOpen,
        params.labScope
          ? eq(customerPortalAccess.labOrganizationId, params.labScope)
          : undefined,
      ),
    )
    .orderBy(asc(customerPortalAccess.createdAt), asc(customerPortalAccess.id));
  return rows.map((row) => ({
    id: row.id,
    name: row.customerName ?? row.groupName ?? "",
    kind:
      row.groupName !== null && row.customerName === null ? "group" : "unit",
    labOrganizationId: row.labOrganizationId,
    labName: row.labName,
    labLogo: row.labLogo,
    labTimeZone: row.labTimeZone ?? DEFAULT_LAB_TIME_ZONE,
    createdAt: row.createdAt,
  }));
}

export async function setPortalSessionAccess(
  sessionId: string,
  accessId: number,
): Promise<void> {
  await systemDb
    .update(portalSession)
    .set({ activeAccessId: accessId, updatedAt: new Date() })
    .where(eq(portalSession.id, sessionId));
}
