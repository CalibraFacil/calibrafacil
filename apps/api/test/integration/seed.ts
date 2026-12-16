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
  customerPortalAccess,
  portalUser,
  asset,
  assetType,
  partyIdentifier,
  laboratoryAccreditation,
} from "@calibra-facil/db/schema";
import {
  checkIdentifier,
  detectBrazilianTaxIdScheme,
} from "@calibra-facil/shared/country";
import { and, asc, eq, sql } from "drizzle-orm";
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
  customerId: number;
  accessId: number;
};

export async function seedPortalContext(params?: {
  labOrgId?: string;
  portalUserId?: string;
  customerName?: string;
}): Promise<SeededPortalContext> {
  const labOrgId = params?.labOrgId ?? "portal-lab-1";
  const portalUserId = params?.portalUserId ?? `portal-user-${labOrgId}`;
  const customerName = params?.customerName ?? "Customer A";
  const now = new Date("2026-01-01T00:00:00.000Z");

  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: labOrgId,
      name: `Lab ${labOrgId}`,
      slug: labOrgId,
      createdAt: now,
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
    portalUserId,
    customerName,
  });

  return {
    labOrgId,
    labUnitId: unit.id,
    portalUserId,
    customerId,
    accessId: await portalAccessIdOf(portalUserId, { customerId }),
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

export async function ensurePortalPerson(portalUserId: string): Promise<void> {
  await db
    .insert(portalUser)
    .values({
      id: portalUserId,
      name: `Portal ${portalUserId}`,
      email: `${portalUserId}@client.test`,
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

export async function grantPortalAccess(params: {
  labOrgId: string;
  portalUserId: string;
  customerId?: number;
  customerGroupId?: number;
}): Promise<number> {
  await ensurePortalPerson(params.portalUserId);
  const [row] = await db
    .insert(customerPortalAccess)
    .values({
      labOrganizationId: params.labOrgId,
      portalUserId: params.portalUserId,
      customerId: params.customerId ?? null,
      customerGroupId: params.customerGroupId ?? null,
      status: "active",
      acceptedAt: new Date("2026-01-01T00:00:00.000Z"),
    })
    .returning({ id: customerPortalAccess.id });
  if (!row) throw new Error("grantPortalAccess: insert failed");
  return row.id;
}

export async function portalAccessIdOf(
  portalUserId: string,
  target: { customerId: number } | { customerGroupId: number },
): Promise<number> {
  const [row] = await db
    .select({ id: customerPortalAccess.id })
    .from(customerPortalAccess)
    .where(
      and(
        eq(customerPortalAccess.portalUserId, portalUserId),
        "customerId" in target
          ? eq(customerPortalAccess.customerId, target.customerId)
          : eq(customerPortalAccess.customerGroupId, target.customerGroupId),
      ),
    )
    .limit(1);
  if (!row) throw new Error(`portalAccessIdOf: no access for ${portalUserId}`);
  return row.id;
}

export type SeededPortalGroup = {
  groupId: number;
  groupUserId: string;
  accessId: number;
  branches: Array<{ customerId: number }>;
};

export async function seedPortalGroup(params: {
  labOrgId: string;
  groupUserId?: string;
  branches: Array<{ name: string; labOrgId?: string }>;
}): Promise<SeededPortalGroup> {
  const groupUserId = params.groupUserId ?? "portal-group-user";

  const [group] = await db
    .insert(customerGroup)
    .values({
      name: `Group ${groupUserId}`,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customerGroup.id });
  if (!group) throw new Error("seedPortalGroup: group insert failed");

  const branches: SeededPortalGroup["branches"] = [];
  for (const branch of params.branches) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const [row] = await db
      .insert(customer)
      .values({
        name: branch.name,
        labOrganizationId: branch.labOrgId ?? params.labOrgId,
        groupId: group.id,
      })
      .returning({ id: customer.id });
    if (!row) throw new Error("seedPortalGroup: branch insert failed");
    branches.push({ customerId: row.id });
  }

  const accessId = await grantPortalAccess({
    labOrgId: params.labOrgId,
    portalUserId: groupUserId,
    customerGroupId: group.id,
  });

  return { groupId: group.id, groupUserId, accessId, branches };
}

export async function seedPortalCustomer(params: {
  labOrgId: string;
  portalUserId: string;
  customerName: string;
}): Promise<number> {
  const [row] = await db
    .insert(customer)
    .values({
      name: params.customerName,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customer.id });
  if (!row) throw new Error("seedPortalCustomer: insert failed");
  await grantPortalAccess({
    labOrgId: params.labOrgId,
    portalUserId: params.portalUserId,
    customerId: row.id,
  });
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
  taxId?: string;
}): Promise<number> {
  const [row] = await db
    .insert(customer)
    .values({
      name: params.name,
      labOrganizationId: params.labOrganizationId,
    })
    .returning({ id: customer.id });
  if (!row) throw new Error("seedCustomer: insert failed");
  if (params.taxId) {
    await seedCustomerTaxId(params.labOrganizationId, row.id, params.taxId);
  }
  return row.id;
}

function identifierRow(raw: string) {
  const scheme = detectBrazilianTaxIdScheme(raw);
  if (!scheme) {
    return {
      scheme: "UNSPECIFIED",
      value: raw.trim(),
      display: raw.trim(),
      issuingCountry: null,
      validationState: "unchecked" as const,
    };
  }
  const check = checkIdentifier(scheme, raw);
  return {
    scheme: check.scheme,
    value: check.value,
    display: check.display || check.value,
    issuingCountry: check.issuingCountry,
    validationState: check.state,
  };
}

export async function seedCustomerTaxId(
  organizationId: string,
  customerId: number,
  raw: string,
): Promise<void> {
  await db.insert(partyIdentifier).values({
    organizationId,
    ownerKind: "customer",
    customerId,
    isPrimary: true,
    ...identifierRow(raw),
  });
}

export async function setCustomerTaxId(
  organizationId: string,
  customerId: number,
  raw: string | null,
): Promise<void> {
  await db
    .delete(partyIdentifier)
    .where(
      and(
        eq(partyIdentifier.organizationId, organizationId),
        eq(partyIdentifier.ownerKind, "customer"),
        eq(partyIdentifier.customerId, customerId),
      ),
    );
  if (raw) await seedCustomerTaxId(organizationId, customerId, raw);
}

export async function setOrganizationCnpj(
  organizationId: string,
  cnpj: string | null,
): Promise<void> {
  await db
    .delete(partyIdentifier)
    .where(
      and(
        eq(partyIdentifier.organizationId, organizationId),
        eq(partyIdentifier.ownerKind, "organization"),
        eq(partyIdentifier.scheme, "BR_CNPJ"),
      ),
    );
  if (!cnpj) return;
  await db.insert(partyIdentifier).values({
    organizationId,
    ownerKind: "organization",
    isPrimary: true,
    ...identifierRow(cnpj),
  });
}

export async function setUnitCnpj(
  organizationId: string,
  unitId: number,
  cnpj: string | null,
): Promise<void> {
  await db
    .delete(partyIdentifier)
    .where(
      and(
        eq(partyIdentifier.organizationId, organizationId),
        eq(partyIdentifier.ownerKind, "unit"),
        eq(partyIdentifier.unitId, unitId),
        eq(partyIdentifier.scheme, "BR_CNPJ"),
      ),
    );
  if (!cnpj) return;
  await db.insert(partyIdentifier).values({
    organizationId,
    ownerKind: "unit",
    unitId,
    isPrimary: true,
    ...identifierRow(cnpj),
  });
}

export type LabAccreditationValues = Partial<
  Pick<
    typeof laboratoryAccreditation.$inferInsert,
    "number" | "bodyCode" | "bodyName" | "active" | "validFrom" | "validUntil"
  >
>;

export async function setLabAccreditation(
  organizationId: string,
  values: LabAccreditationValues,
): Promise<void> {
  const [primary] = await db
    .select({ id: laboratoryAccreditation.id })
    .from(laboratoryAccreditation)
    .where(eq(laboratoryAccreditation.organizationId, organizationId))
    .orderBy(
      asc(laboratoryAccreditation.position),
      asc(laboratoryAccreditation.id),
    )
    .limit(1);
  if (primary) {
    await db
      .update(laboratoryAccreditation)
      .set(values)
      .where(eq(laboratoryAccreditation.id, primary.id));
    return;
  }
  await db
    .insert(laboratoryAccreditation)
    .values({ organizationId, number: "", active: false, ...values });
}
