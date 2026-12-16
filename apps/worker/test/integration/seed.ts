import { db } from "@calibra-facil/db";
import {
  user,
  organization,
  organizationUnit,
  customer,
  organizationIntegration,
  integrationConnection,
  integrationSyncRun,
  partyIdentifier,
  laboratoryAccreditation,
} from "@calibra-facil/db/schema";
import { asc, eq } from "drizzle-orm";
import { encryptPassword } from "@calibra-facil/signing";
import { normalizeGenericFinancialErpConfig } from "@calibra-facil/shared";
import type { IntegrationSyncTarget } from "@calibra-facil/shared";
import { TEST_INTEGRATIONS_MASTER_KEY } from "./env";
import { withStatusRepair } from "./state-fixtures";

export type SeededOrg = {
  orgId: string;
  userId: string;
  unitId: number;
};

const EPOCH = new Date("2026-01-01T00:00:00.000Z");

export async function seedOrg(params?: {
  orgId?: string;
  userId?: string;
}): Promise<SeededOrg> {
  const orgId = params?.orgId ?? "org-1";
  const userId = params?.userId ?? `user-${orgId}`;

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
      createdAt: EPOCH,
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
      .returning(),
  );

  if (!unit) throw new Error("seedOrg: failed to create default unit");
  return { orgId, userId, unitId: unit.id };
}

export async function seedIntegration(params: {
  integrationId: string;
  organizationId: string;
  createdBy: string;
  baseUrl?: string;
}): Promise<{ integrationId: string }> {
  const baseUrl = params.baseUrl ?? "https://erp.example.test";
  const config = normalizeGenericFinancialErpConfig({ baseUrl });
  const { encryptedPassword, iv } = encryptPassword(
    "test-bearer-secret",
    TEST_INTEGRATIONS_MASTER_KEY,
  );

  await withStatusRepair((tx) =>
    tx.insert(organizationIntegration).values({
      id: params.integrationId,
      organizationId: params.organizationId,
      type: "financial_erp",
      provider: "generic_http",
      name: "ERP de Teste",
      status: "ACTIVE",
      createdBy: params.createdBy,
      lastValidatedAt: EPOCH,
      lastValidationFailure: null,
      createdAt: EPOCH,
    }),
  );

  await db.insert(integrationConnection).values({
    id: `conn-${params.integrationId}`,
    integrationId: params.integrationId,
    organizationId: params.organizationId,
    credentialType: "bearer",
    config,
    encryptedSecret: encryptedPassword,
    secretIv: iv,
    createdBy: params.createdBy,
    createdAt: EPOCH,
  });

  return { integrationId: params.integrationId };
}

export async function seedCustomer(params: {
  labOrganizationId: string;
  name: string;
  taxId?: string;
  email?: string;
}): Promise<number> {
  const [row] = await db
    .insert(customer)
    .values({
      name: params.name,
      email: params.email ?? null,
      labOrganizationId: params.labOrganizationId,
      createdAt: EPOCH,
    })
    .returning();
  if (!row) throw new Error("seedCustomer: insert failed");
  if (params.taxId) {
    await seedCustomerTaxId({
      organizationId: params.labOrganizationId,
      customerId: row.id,
      value: params.taxId,
    });
  }
  return row.id;
}

export async function seedCustomerTaxId(params: {
  organizationId: string;
  customerId: number;
  value: string;
}): Promise<void> {
  const digits = params.value.replace(/\D/g, "");
  await db.insert(partyIdentifier).values({
    organizationId: params.organizationId,
    ownerKind: "customer",
    customerId: params.customerId,
    scheme: digits.length === 11 ? "BR_CPF" : "BR_CNPJ",
    value: digits,
    display: params.value,
    issuingCountry: "BR",
    isPrimary: true,
    validationState: "unchecked",
  });
}

export async function seedSyncRun(params: {
  runId: string;
  integrationId: string;
  organizationId: string;
  target: IntegrationSyncTarget;
}): Promise<{ runId: string }> {
  await withStatusRepair((tx) =>
    tx.insert(integrationSyncRun).values({
      id: params.runId,
      integrationId: params.integrationId,
      organizationId: params.organizationId,
      trigger: "manual",
      target: params.target,
      status: "PENDING",
      createdAt: EPOCH,
    }),
  );
  return { runId: params.runId };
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
