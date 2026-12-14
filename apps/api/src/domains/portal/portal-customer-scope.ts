import { systemDb } from "@calibra-facil/db";
import { organizationTimeZoneOf } from "../../lib/lab-time-zone";
import { DEFAULT_LAB_TIME_ZONE } from "@calibra-facil/shared/calendar-date";
import {
  customer,
  customerGroup,
  member,
  organization,
} from "@calibra-facil/db/schema";
import { PORTAL_ACCESS_ROLES } from "@calibra-facil/auth/access";
import { and, eq, inArray, or, sql } from "drizzle-orm";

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

export async function resolvePortalCustomerScope(params: {
  activeOrgId: string;
  labScope: string | null;
}): Promise<PortalCustomerScope | null> {
  const { activeOrgId, labScope } = params;

  const [directCustomer] = await systemDb
    .select({
      id: customer.id,
      name: customer.name,
      labOrganizationId: customer.labOrganizationId,
    })
    .from(customer)
    .where(eq(customer.authOrganizationId, activeOrgId))
    .limit(1);

  if (directCustomer) {
    if (labScope && directCustomer.labOrganizationId !== labScope) return null;
    return {
      mode: "single",
      groupId: null,
      customerIds: [directCustomer.id],
      customerById: new Map([[directCustomer.id, directCustomer]]),
      labOrganizationId: directCustomer.labOrganizationId,
    };
  }

  const [group] = await systemDb
    .select({
      id: customerGroup.id,
      labOrganizationId: customerGroup.labOrganizationId,
    })
    .from(customerGroup)
    .where(eq(customerGroup.authOrganizationId, activeOrgId))
    .limit(1);

  if (!group) return null;
  if (labScope && group.labOrganizationId !== labScope) return null;

  const branches = await systemDb
    .select({
      id: customer.id,
      name: customer.name,
      labOrganizationId: customer.labOrganizationId,
    })
    .from(customer)
    .where(
      and(
        eq(customer.groupId, group.id),
        eq(customer.labOrganizationId, group.labOrganizationId),
      ),
    );

  return {
    mode: "group",
    groupId: group.id,
    customerIds: branches.map((branch) => branch.id),
    customerById: new Map(branches.map((branch) => [branch.id, branch])),
    labOrganizationId: group.labOrganizationId,
  };
}

export function applyUnitFilter(
  scope: PortalCustomerScope,
  unitId: number | undefined,
): number[] {
  if (unitId === undefined) return scope.customerIds;
  return scope.customerIds.includes(unitId) ? [unitId] : [];
}

export async function resolvePortalNotificationOrgIds(params: {
  userId: string;
  labScope: string | null;
}): Promise<string[]> {
  const { userId, labScope } = params;

  const orgs = await systemDb
    .select({ orgId: member.organizationId })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(
      and(
        eq(member.userId, userId),
        eq(organization.type, "CLIENT"),
        inArray(member.role, PORTAL_ACCESS_ROLES),
      ),
    );

  const memberOrgIds = orgs.map((row) => row.orgId);
  if (memberOrgIds.length === 0) return [];

  const orgIds = new Set<string>();

  const directCustomers = await systemDb
    .select({ authOrganizationId: customer.authOrganizationId })
    .from(customer)
    .where(
      and(
        inArray(customer.authOrganizationId, memberOrgIds),
        labScope ? eq(customer.labOrganizationId, labScope) : undefined,
      ),
    );
  for (const row of directCustomers) {
    if (row.authOrganizationId) orgIds.add(row.authOrganizationId);
  }

  const groups = await systemDb
    .select({
      id: customerGroup.id,
      authOrganizationId: customerGroup.authOrganizationId,
    })
    .from(customerGroup)
    .where(
      and(
        inArray(customerGroup.authOrganizationId, memberOrgIds),
        labScope ? eq(customerGroup.labOrganizationId, labScope) : undefined,
      ),
    );
  for (const row of groups) {
    if (row.authOrganizationId) orgIds.add(row.authOrganizationId);
  }
  const groupIds = groups.map((row) => row.id);
  if (groupIds.length > 0) {
    const branchOrgs = await systemDb
      .select({ authOrganizationId: customer.authOrganizationId })
      .from(customer)
      .where(
        and(
          inArray(customer.groupId, groupIds),
          labScope ? eq(customer.labOrganizationId, labScope) : undefined,
        ),
      );
    for (const row of branchOrgs) {
      if (row.authOrganizationId) orgIds.add(row.authOrganizationId);
    }
  }

  return [...orgIds];
}

export type PortalAccessibleCustomers = {
  customerIds: number[];
  labOrganizationIds: string[];
};

export async function resolvePortalAccessibleCustomers(params: {
  userId: string;
  labScope: string | null;
}): Promise<PortalAccessibleCustomers> {
  const { userId, labScope } = params;

  const orgs = await systemDb
    .select({ orgId: member.organizationId })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(
      and(
        eq(member.userId, userId),
        eq(organization.type, "CLIENT"),
        inArray(member.role, PORTAL_ACCESS_ROLES),
      ),
    );

  const orgIds = orgs.map((row) => row.orgId);
  if (orgIds.length === 0) return { customerIds: [], labOrganizationIds: [] };

  const labByCustomerId = new Map<number, string>();

  const directCustomers = await systemDb
    .select({ id: customer.id, labOrganizationId: customer.labOrganizationId })
    .from(customer)
    .where(
      and(
        inArray(customer.authOrganizationId, orgIds),
        labScope ? eq(customer.labOrganizationId, labScope) : undefined,
      ),
    );
  for (const row of directCustomers) {
    labByCustomerId.set(row.id, row.labOrganizationId);
  }

  const groups = await systemDb
    .select({ id: customerGroup.id })
    .from(customerGroup)
    .where(
      and(
        inArray(customerGroup.authOrganizationId, orgIds),
        labScope ? eq(customerGroup.labOrganizationId, labScope) : undefined,
      ),
    );
  const groupIds = groups.map((row) => row.id);
  if (groupIds.length > 0) {
    const groupCustomers = await systemDb
      .select({
        id: customer.id,
        labOrganizationId: customer.labOrganizationId,
      })
      .from(customer)
      .where(
        and(
          inArray(customer.groupId, groupIds),
          labScope ? eq(customer.labOrganizationId, labScope) : undefined,
        ),
      );
    for (const row of groupCustomers) {
      labByCustomerId.set(row.id, row.labOrganizationId);
    }
  }

  return {
    customerIds: [...labByCustomerId.keys()],
    labOrganizationIds: [...new Set(labByCustomerId.values())],
  };
}

export async function resolvePortalLinkedCustomer(params: {
  authOrganizationId: string;
  labScope: string | null;
}) {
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
        eq(customer.authOrganizationId, params.authOrganizationId),
        params.labScope
          ? eq(customer.labOrganizationId, params.labScope)
          : undefined,
      ),
    )
    .limit(1);

  return linkedCustomer ?? null;
}

export async function listPortalClientOrganizations(params: {
  userId: string;
  labScope: string | null;
}) {
  return systemDb
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      logo: organization.logo,
      type: organization.type,
      createdAt: organization.createdAt,
      memberRole: member.role,
      kind: sql<
        "unit" | "group"
      >`case when ${customerGroup.id} is not null then 'group' else 'unit' end`,
      labTimeZone: sql<string>`coalesce(${organizationTimeZoneOf(
        sql`coalesce(${customer.labOrganizationId}, ${customerGroup.labOrganizationId})`,
      )}, ${DEFAULT_LAB_TIME_ZONE})`,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .leftJoin(customer, eq(customer.authOrganizationId, organization.id))
    .leftJoin(
      customerGroup,
      eq(customerGroup.authOrganizationId, organization.id),
    )
    .where(
      and(
        eq(member.userId, params.userId),
        eq(organization.type, "CLIENT"),
        inArray(member.role, PORTAL_ACCESS_ROLES),
        params.labScope
          ? or(
              eq(customer.labOrganizationId, params.labScope),
              eq(customerGroup.labOrganizationId, params.labScope),
            )
          : undefined,
      ),
    );
}
