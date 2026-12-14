import { db } from "@calibra-facil/db";
import {
  user,
  organization,
  organizationUnit,
  member,
  memberUnitAssignment,
  organizationApiKey,
  customer,
  customerGroup,
  asset,
  assetType,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { createApiKeySecret } from "../../src/lib/api-keys";
import { withStatusRepair } from "./state-fixtures";

export type SeededOrg = {
  orgId: string;
  userId: string;
  memberId: string;
  unitId: number;
};

export async function seedOrg(params?: {
  orgId?: string;
  userId?: string;
  role?: "owner" | "admin" | "technician" | "operator" | "member";
}): Promise<SeededOrg> {
  const orgId = params?.orgId ?? "org-1";
  const userId = params?.userId ?? `user-${orgId}`;
  const role = params?.role ?? "admin";
  const memberId = `member-${orgId}-${userId}`;
  const now = new Date("2026-01-01T00:00:00.000Z");

  await db.insert(user).values({
    id: userId,
    name: `User ${userId}`,
    email: `${userId}@lab.test`,
  });

  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: orgId,
      name: `Lab ${orgId}`,
      slug: orgId,
      createdAt: now,
      type: "LAB",
      status: "ACTIVE",
    }),
  );

  const [unit] = await withStatusRepair((tx) =>
    tx
      .insert(organizationUnit)
      .values({
        organizationId: orgId,
        name: "Matriz",
        slug: "matriz",
        status: "ACTIVE",
        isDefault: true,
        createdBy: userId,
      })
      .returning({ id: organizationUnit.id }),
  );

  await db.insert(member).values({
    id: memberId,
    organizationId: orgId,
    userId,
    role,
    createdAt: now,
  });

  if (!unit) throw new Error("seedOrg: failed to create default unit");
  return { orgId, userId, memberId, unitId: unit.id };
}

export async function grantUnitAdmin(org: SeededOrg): Promise<void> {
  await db
    .insert(memberUnitAssignment)
    .values({
      organizationId: org.orgId,
      memberId: org.memberId,
      unitId: org.unitId,
      role: "unit_admin",
      createdBy: org.userId,
    })
    .onConflictDoUpdate({
      target: [memberUnitAssignment.memberId, memberUnitAssignment.unitId],
      set: { role: "unit_admin" },
    });
}

export type SeededPortalContext = {
  labOrgId: string;
  labUnitId: number;
  portalUserId: string;
  clientOrgId: string;
  customerId: number;
};

export async function seedPortalContext(params?: {
  labOrgId?: string;
  clientOrgId?: string;
  portalUserId?: string;
  customerName?: string;
}): Promise<SeededPortalContext> {
  const labOrgId = params?.labOrgId ?? "portal-lab-1";
  const clientOrgId = params?.clientOrgId ?? "portal-client-a";
  const portalUserId = params?.portalUserId ?? `portal-user-${clientOrgId}`;
  const customerName = params?.customerName ?? "Customer A";
  const now = new Date("2026-01-01T00:00:00.000Z");

  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: labOrgId,
      name: `Lab ${labOrgId}`,
      slug: labOrgId,
      createdAt: now,
      type: "LAB",
      status: "ACTIVE",
    }),
  );

  const [unit] = await withStatusRepair((tx) =>
    tx
      .insert(organizationUnit)
      .values({
        organizationId: labOrgId,
        name: "Matriz",
        slug: `matriz-${labOrgId}`,
        status: "ACTIVE",
        isDefault: true,
      })
      .returning({ id: organizationUnit.id }),
  );
  if (!unit) throw new Error("seedPortalContext: failed to create lab unit");

  const customerId = await seedPortalCustomer({
    labOrgId,
    clientOrgId,
    portalUserId,
    customerName,
  });

  return {
    labOrgId,
    labUnitId: unit.id,
    portalUserId,
    clientOrgId,
    customerId,
  };
}

export async function seedPortalAsset(params: {
  labUnitId: number;
  customerId: number;
  tag: string;
  name?: string;
  nextCalibrationDate?: Date | null;
}): Promise<number> {
  const slug = "portal-fixture-type";
  await db
    .insert(assetType)
    .values({ name: "Instrumento", slug, definition: [] })
    .onConflictDoNothing();
  const [type] = await db
    .select({ id: assetType.id })
    .from(assetType)
    .where(eq(assetType.slug, slug));
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.labUnitId,
        customerId: params.customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
        assetTypeId: type?.id ?? 0,
        name: params.name ?? `Instrumento ${params.tag}`,
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
        status: "ACTIVE",
        nextCalibrationDate: params.nextCalibrationDate ?? null,
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("seedPortalAsset: insert failed");
  return row.id;
}

export type SeededPortalGroup = {
  groupId: number;
  groupOrgId: string;
  groupUserId: string;
  branches: Array<{ customerId: number; clientOrgId: string }>;
};

export async function seedPortalGroup(params: {
  labOrgId: string;
  groupOrgId?: string;
  groupUserId?: string;
  branches: Array<{ name: string; labOrgId?: string }>;
}): Promise<SeededPortalGroup> {
  const groupOrgId = params.groupOrgId ?? "portal-group-org";
  const groupUserId = params.groupUserId ?? "portal-group-user";
  const now = new Date("2026-01-01T00:00:00.000Z");

  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: groupOrgId,
      name: `Group ${groupOrgId}`,
      slug: groupOrgId,
      createdAt: now,
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );
  await db.insert(user).values({
    id: groupUserId,
    name: `Group QM ${groupUserId}`,
    email: `${groupUserId}@client.test`,
  });
  await db.insert(member).values({
    id: `member-${groupOrgId}-${groupUserId}`,
    organizationId: groupOrgId,
    userId: groupUserId,
    role: "client_user",
    createdAt: now,
  });
  const [group] = await db
    .insert(customerGroup)
    .values({
      name: `Group ${groupOrgId}`,
      authOrganizationId: groupOrgId,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customerGroup.id });
  if (!group) throw new Error("seedPortalGroup: group insert failed");

  const branches: SeededPortalGroup["branches"] = [];
  for (const [index, branch] of params.branches.entries()) {
    const clientOrgId = `${groupOrgId}-branch-${index + 1}`;
    // oxlint-disable-next-line eslint/no-await-in-loop
    await withStatusRepair((tx) =>
      tx.insert(organization).values({
        id: clientOrgId,
        name: branch.name,
        slug: clientOrgId,
        createdAt: now,
        type: "CLIENT",
        status: "ACTIVE",
      }),
    );
    // oxlint-disable-next-line eslint/no-await-in-loop
    const [row] = await db
      .insert(customer)
      .values({
        name: branch.name,
        authOrganizationId: clientOrgId,
        labOrganizationId: branch.labOrgId ?? params.labOrgId,
        groupId: group.id,
      })
      .returning({ id: customer.id });
    if (!row) throw new Error("seedPortalGroup: branch insert failed");
    branches.push({ customerId: row.id, clientOrgId });
  }

  return { groupId: group.id, groupOrgId, groupUserId, branches };
}

export async function seedPortalCustomer(params: {
  labOrgId: string;
  clientOrgId: string;
  portalUserId: string;
  customerName: string;
}): Promise<number> {
  const now = new Date("2026-01-01T00:00:00.000Z");

  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: params.clientOrgId,
      name: `Client ${params.clientOrgId}`,
      slug: params.clientOrgId,
      createdAt: now,
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );

  await db.insert(user).values({
    id: params.portalUserId,
    name: `Portal ${params.portalUserId}`,
    email: `${params.portalUserId}@client.test`,
  });
  await db.insert(member).values({
    id: `member-${params.clientOrgId}-${params.portalUserId}`,
    organizationId: params.clientOrgId,
    userId: params.portalUserId,
    role: "client_user",
    createdAt: now,
  });

  const [row] = await db
    .insert(customer)
    .values({
      name: params.customerName,
      authOrganizationId: params.clientOrgId,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customer.id });
  if (!row) throw new Error("seedPortalCustomer: insert failed");
  return row.id;
}

export async function seedService(params: {
  organizationId: string;
  unitId: number;
  name: string;
  isActive?: boolean;
}): Promise<number> {
  const { service } = await import("@calibra-facil/db/schema");
  const [row] = await db
    .insert(service)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId,
      name: params.name,
      isActive: params.isActive ?? true,
    })
    .returning({ id: service.id });
  if (!row) throw new Error("seedService: insert failed");
  return row.id;
}

export async function seedStandard(params: {
  organizationId: string;
  unitId: number;
  createdBy: string;
  name?: string;
}): Promise<number> {
  const { referenceStandard } = await import("@calibra-facil/db/schema");
  const now = new Date("2026-01-01T00:00:00.000Z");
  const nextYear = new Date("2027-01-01T00:00:00.000Z");
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(referenceStandard)
      .values({
        organizationId: params.organizationId,
        unitId: params.unitId,
        createdBy: params.createdBy,
        name: params.name ?? "Padrão de Teste",
        kind: "generic_scalar",
        serialNumber: `SN-${params.organizationId}-${params.unitId}`,
        certificateNumber: `CERT-${params.organizationId}`,
        calibrationDate: now,
        nextCalibrationDate: nextYear,
        coverageFactor: 2.0,
        distribution: "normal",
        status: "ACTIVE",
        referenceValue: 100.0,
        uncertainty: 0.05,
      })
      .returning({ id: referenceStandard.id }),
  );
  if (!row) throw new Error("seedStandard: insert failed");
  return row.id;
}

export type SeededApiKey = {
  rawKey: string;
  keyId: string;
  keyPrefix: string;
};

export async function seedApiKey(params: {
  organizationId: string;
  createdBy: string;
  scopes: string[];
  keyId?: string;
  name?: string;
  revokedAt?: Date | null;
}): Promise<SeededApiKey> {
  const { key, keyPrefix, keyHash } = createApiKeySecret();
  const keyId = params.keyId ?? `apikey-${params.organizationId}`;
  await db.insert(organizationApiKey).values({
    id: keyId,
    organizationId: params.organizationId,
    name: params.name ?? `Test key ${keyId}`,
    keyPrefix,
    keyHash,
    scopes: params.scopes,
    createdBy: params.createdBy,
    revokedAt: params.revokedAt ?? null,
  });
  return { rawKey: key, keyId, keyPrefix };
}

export async function seedCustomer(params: {
  labOrganizationId: string;
  name: string;
  authOrganizationId?: string;
  taxId?: string;
}): Promise<number> {
  const now = new Date("2026-01-01T00:00:00.000Z");
  const clientOrgId =
    params.authOrganizationId ??
    `client-${params.labOrganizationId}-${Math.random().toString(36).slice(2, 8)}`;

  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: clientOrgId,
      name: `Client ${clientOrgId}`,
      slug: clientOrgId,
      type: "CLIENT",
      status: "ACTIVE",
      createdAt: now,
    }),
  );

  const [row] = await db
    .insert(customer)
    .values({
      name: params.name,
      taxId: params.taxId ?? null,
      authOrganizationId: clientOrgId,
      labOrganizationId: params.labOrganizationId,
    })
    .returning({ id: customer.id });
  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}
