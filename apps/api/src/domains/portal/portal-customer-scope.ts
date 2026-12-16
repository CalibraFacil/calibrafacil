import { systemDb } from "@calibra-facil/db";
import {
  customer,
  customerPortalAccess,
  portalExportJob,
} from "@calibra-facil/db/schema";
import { and, eq, sql, type SQL } from "drizzle-orm";
import type { PortalAccessData } from "../../lib/portal-access";

type PortalScopeCustomer = {
  id: number;
  name: string;
  labOrganizationId: string;
};

export type PortalCustomerScope =
  | {
      mode: "single";
      groupId: null;
      customerIds: number[];
      customerById: Map<number, PortalScopeCustomer>;
      labOrganizationId: string;
    }
  | {
      mode: "group";
      groupId: number;
      customerIds: number[];
      customerById: Map<number, PortalScopeCustomer>;
      labOrganizationId: string;
    };

const customerColumns = {
  id: customer.id,
  name: customer.name,
  labOrganizationId: customer.labOrganizationId,
};

export async function resolvePortalCustomerScope(params: {
  access: PortalAccessData;
  labScope: string | null;
}): Promise<PortalCustomerScope | null> {
  const { access, labScope } = params;
  if (labScope && access.labOrganizationId !== labScope) return null;

  if (access.customerId !== null) {
    const [directCustomer] = await systemDb
      .select(customerColumns)
      .from(customer)
      .where(
        and(
          eq(customer.id, access.customerId),
          eq(customer.labOrganizationId, access.labOrganizationId),
        ),
      )
      .limit(1);
    if (!directCustomer) return null;
    return {
      mode: "single",
      groupId: null,
      customerIds: [directCustomer.id],
      customerById: new Map([[directCustomer.id, directCustomer]]),
      labOrganizationId: directCustomer.labOrganizationId,
    };
  }

  if (access.customerGroupId === null) return null;
  const branches = await systemDb
    .select(customerColumns)
    .from(customer)
    .where(
      and(
        eq(customer.groupId, access.customerGroupId),
        eq(customer.labOrganizationId, access.labOrganizationId),
      ),
    );

  return {
    mode: "group",
    groupId: access.customerGroupId,
    customerIds: branches.map((branch) => branch.id),
    customerById: new Map(branches.map((branch) => [branch.id, branch])),
    labOrganizationId: access.labOrganizationId,
  };
}

export function applyUnitFilter(
  scope: PortalCustomerScope,
  unitId: number | undefined,
): number[] {
  if (unitId === undefined) return scope.customerIds;
  return scope.customerIds.includes(unitId) ? [unitId] : [];
}

async function activeAccessRows(userId: string, labScope: string | null) {
  return systemDb
    .select({
      labOrganizationId: customerPortalAccess.labOrganizationId,
      customerId: customerPortalAccess.customerId,
      customerGroupId: customerPortalAccess.customerGroupId,
    })
    .from(customerPortalAccess)
    .where(
      and(
        eq(customerPortalAccess.portalUserId, userId),
        eq(customerPortalAccess.status, "active"),
        labScope
          ? eq(customerPortalAccess.labOrganizationId, labScope)
          : undefined,
      ),
    );
}

export async function resolvePortalNotificationOrgIds(params: {
  userId: string;
  labScope: string | null;
}): Promise<string[]> {
  const rows = await activeAccessRows(params.userId, params.labScope);
  return [...new Set(rows.map((row) => row.labOrganizationId))];
}

export async function resolvePortalLinkedCustomer(params: {
  access: PortalAccessData;
  labScope: string | null;
}) {
  if (params.access.customerId === null) return null;
  if (params.labScope && params.access.labOrganizationId !== params.labScope) {
    return null;
  }
  const [linkedCustomer] = await systemDb
    .select({
      id: customer.id,
      name: customer.name,
      labOrganizationId: customer.labOrganizationId,
      address: customer.address,
    })
    .from(customer)
    .where(
      and(
        eq(customer.id, params.access.customerId),
        eq(customer.labOrganizationId, params.access.labOrganizationId),
      ),
    )
    .limit(1);

  return linkedCustomer ?? null;
}

export function portalExportTarget(access: PortalAccessData): SQL {
  if (access.customerId !== null) {
    return eq(portalExportJob.customerId, access.customerId);
  }
  if (access.customerGroupId !== null) {
    return eq(portalExportJob.customerGroupId, access.customerGroupId);
  }
  return sql`false`;
}
