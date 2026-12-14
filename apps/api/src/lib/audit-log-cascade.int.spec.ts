import { insertJobs } from "../../test/integration/job-fixtures";
import { beforeEach, describe, expect, it } from "vitest";
import { organizationOf } from "../../test/integration/organization-of";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  authorizedSignatory,
  authorizedSignatoryAuditLog,
  certificateRelease,
  certificateReleaseAuditLog,
  customer,
  organization,
  organizationApiKey,
  organizationApiKeyAuditLog,
  personnelCompetence,
  personnelCompetenceAuditLog,
  service,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { truncateAll } from "../../test/integration/db";
import { seedApiKey, seedOrg } from "../../test/integration/seed";
import { hardDeleteOrganizationAsPurge } from "../../test/integration/records-retention";
import { withStatusRepair } from "../../test/integration/state-fixtures";

async function seedClientOrg(clientOrgId: string): Promise<void> {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: clientOrgId,
      name: `Client ${clientOrgId}`,
      slug: clientOrgId,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );
}

async function seedCustomer(params: {
  labOrgId: string;
  clientOrgId: string;
}): Promise<number> {
  await seedClientOrg(params.clientOrgId);
  const [row] = await db
    .insert(customer)
    .values({
      name: `Customer of ${params.labOrgId}`,
      labOrganizationId: params.labOrgId,
      authOrganizationId: params.clientOrgId,
    })
    .returning({ id: customer.id });
  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}

async function seedAssetType(slug: string): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({ name: `AT ${slug}`, slug, definition: [] })
    .returning({ id: assetType.id });
  if (!row) throw new Error("seedAssetType: insert failed");
  return row.id;
}

async function seedAsset(params: {
  unitId: number;
  customerId: number;
  assetTypeId: number;
  tag: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
        unitId: params.unitId,
        customerId: params.customerId,
        assetTypeId: params.assetTypeId,
        name: "Instrumento",
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("seedAsset: insert failed");
  return row.id;
}

async function seedService(params: {
  organizationId: string;
  unitId: number;
}): Promise<number> {
  const [row] = await db
    .insert(service)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId,
      name: `Service ${params.organizationId}`,
      isActive: true,
    })
    .returning({ id: service.id });
  if (!row) throw new Error("seedService: insert failed");
  return row.id;
}

function minimalMethodSnapshot(): Record<string, unknown> {
  return {
    methodId: 1,
    methodName: "Test Method",
    methodVersion: 1,
    dataFields: [],
    variableBindings: [],
    formulas: [],
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
  };
}

async function seedJob(params: {
  organizationId: string;
  unitId: number;
  customerId: number;
  assetId: number;
  serviceId: number;
  createdBy: string;
}): Promise<number> {
  const [row] = await insertJobs({
    jobId: `CAL-${params.assetId}`,
    organizationId: params.organizationId,
    unitId: params.unitId,
    customerId: params.customerId,
    assetId: params.assetId,
    serviceId: params.serviceId,
    createdBy: params.createdBy,
    status: "APPROVED",
    methodSnapshot: minimalMethodSnapshot(),
  });
  if (!row) throw new Error("seedJob: insert failed");
  return row.id;
}

async function seedCertificateReleaseWithAudit(org: {
  orgId: string;
  userId: string;
  unitId: number;
}): Promise<{ releaseId: number; auditId: number }> {
  const customerId = await seedCustomer({
    labOrgId: org.orgId,
    clientOrgId: `client-${org.orgId}`,
  });
  const assetTypeId = await seedAssetType(`at-${org.orgId}`);
  const assetId = await seedAsset({
    unitId: org.unitId,
    customerId,
    assetTypeId,
    tag: `TAG-${org.orgId}`,
  });
  const serviceId = await seedService({
    organizationId: org.orgId,
    unitId: org.unitId,
  });
  const jobId = await seedJob({
    organizationId: org.orgId,
    unitId: org.unitId,
    customerId,
    assetId,
    serviceId,
    createdBy: org.userId,
  });

  const [release] = await withStatusRepair((tx) =>
    tx
      .insert(certificateRelease)
      .values({
        organizationId: org.orgId,
        calibrationJobId: jobId,
        status: "RELEASED",
      })
      .returning({ id: certificateRelease.id }),
  );
  if (!release) throw new Error("seedCertificateRelease: insert failed");

  const [auditRow] = await db
    .insert(certificateReleaseAuditLog)
    .values({
      organizationId: org.orgId,
      certificateReleaseId: release.id,
      toStatus: "RELEASED",
      source: "system_reconciliation",
      reason: "trilha de auditoria",
    })
    .returning({ id: certificateReleaseAuditLog.id });
  if (!auditRow) throw new Error("seedCertificateReleaseAudit: insert failed");

  return { releaseId: release.id, auditId: auditRow.id };
}

describe("audit-log subject FKs no longer self-delete the trail (CMP-07 #692)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-CMP-AUD-010b: certificateReleaseAuditLog survives deletion of the release subject", async () => {
    const org = await seedOrg({ orgId: "org-crel", role: "admin" });
    const { releaseId, auditId } = await seedCertificateReleaseWithAudit(org);

    await db
      .delete(certificateRelease)
      .where(eq(certificateRelease.id, releaseId));

    const gone = await db
      .select()
      .from(certificateRelease)
      .where(eq(certificateRelease.id, releaseId));
    expect(gone).toHaveLength(0);

    const survived = await db
      .select()
      .from(certificateReleaseAuditLog)
      .where(eq(certificateReleaseAuditLog.id, auditId));
    expect(survived).toHaveLength(1);
    expect(survived[0]?.certificateReleaseId).toBe(releaseId);
  });

  it("REQ-CMP-AUD-010b: organizationApiKeyAuditLog survives deletion of the api-key subject", async () => {
    const org = await seedOrg({ orgId: "org-apikey-sub", role: "admin" });
    const key = await seedApiKey({
      organizationId: org.orgId,
      createdBy: org.userId,
      scopes: ["customers:write"],
      keyId: "apikey-sub",
    });

    const [auditRow] = await db
      .insert(organizationApiKeyAuditLog)
      .values({
        apiKeyId: key.keyId,
        organizationId: org.orgId,
        action: "revoke",
        performedBy: org.userId,
      })
      .returning({ id: organizationApiKeyAuditLog.id });
    if (!auditRow) throw new Error("seed apiKey audit: insert failed");

    await db
      .delete(organizationApiKey)
      .where(eq(organizationApiKey.id, key.keyId));

    const gone = await db
      .select()
      .from(organizationApiKey)
      .where(eq(organizationApiKey.id, key.keyId));
    expect(gone).toHaveLength(0);

    const survived = await db
      .select()
      .from(organizationApiKeyAuditLog)
      .where(eq(organizationApiKeyAuditLog.id, auditRow.id));
    expect(survived).toHaveLength(1);
    expect(survived[0]?.apiKeyId).toBe(key.keyId);
  });

  it("REQ-CMP-AUD-010b: organizationApiKeyAuditLog survives deletion of the organization (2nd FK)", async () => {
    const org = await seedOrg({ orgId: "org-apikey-org", role: "admin" });
    const key = await seedApiKey({
      organizationId: org.orgId,
      createdBy: org.userId,
      scopes: ["customers:write"],
      keyId: "apikey-org",
    });

    const [auditRow] = await db
      .insert(organizationApiKeyAuditLog)
      .values({
        apiKeyId: key.keyId,
        organizationId: org.orgId,
        action: "create",
        performedBy: org.userId,
      })
      .returning({ id: organizationApiKeyAuditLog.id });
    if (!auditRow) throw new Error("seed apiKey audit: insert failed");

    await hardDeleteOrganizationAsPurge(org.orgId);

    const goneOrg = await db
      .select()
      .from(organization)
      .where(eq(organization.id, org.orgId));
    expect(goneOrg).toHaveLength(0);

    const survived = await db
      .select()
      .from(organizationApiKeyAuditLog)
      .where(eq(organizationApiKeyAuditLog.id, auditRow.id));
    expect(survived).toHaveLength(1);
    expect(survived[0]?.organizationId).toBe(org.orgId);
  });

  it("REQ-CMP-AUD-010b: personnelCompetenceAuditLog survives deletion of the competence subject", async () => {
    const org = await seedOrg({ orgId: "org-comp", role: "admin" });

    const [pc] = await withStatusRepair((tx) =>
      tx
        .insert(personnelCompetence)
        .values({
          organizationId: org.orgId,
          userId: org.userId,
          scopeDescription: "Calibração de massa",
          requestedBy: org.userId,
          createdBy: org.userId,
        })
        .returning({ id: personnelCompetence.id }),
    );
    if (!pc) throw new Error("seed personnelCompetence: insert failed");

    const [auditRow] = await db
      .insert(personnelCompetenceAuditLog)
      .values({
        organizationId: organizationOf("personnel_competence", pc.id),
        competenceId: pc.id,
        action: "qualify",
        performedBy: org.userId,
      })
      .returning({ id: personnelCompetenceAuditLog.id });
    if (!auditRow) throw new Error("seed competence audit: insert failed");

    await db
      .delete(personnelCompetence)
      .where(eq(personnelCompetence.id, pc.id));

    const gone = await db
      .select()
      .from(personnelCompetence)
      .where(eq(personnelCompetence.id, pc.id));
    expect(gone).toHaveLength(0);

    const survived = await db
      .select()
      .from(personnelCompetenceAuditLog)
      .where(eq(personnelCompetenceAuditLog.id, auditRow.id));
    expect(survived).toHaveLength(1);
    expect(survived[0]?.competenceId).toBe(pc.id);
  });

  it("REQ-CMP-AUD-010b: authorizedSignatoryAuditLog survives deletion of the signatory subject", async () => {
    const org = await seedOrg({ orgId: "org-sig", role: "admin" });

    const [sig] = await withStatusRepair((tx) =>
      tx
        .insert(authorizedSignatory)
        .values({
          organizationId: org.orgId,
          userId: org.userId,
          authorizedBy: org.userId,
        })
        .returning({ id: authorizedSignatory.id }),
    );
    if (!sig) throw new Error("seed authorizedSignatory: insert failed");

    const [auditRow] = await db
      .insert(authorizedSignatoryAuditLog)
      .values({
        organizationId: organizationOf("authorized_signatory", sig.id),
        signatoryId: sig.id,
        action: "authorize",
        performedBy: org.userId,
      })
      .returning({ id: authorizedSignatoryAuditLog.id });
    if (!auditRow) throw new Error("seed signatory audit: insert failed");

    await db
      .delete(authorizedSignatory)
      .where(eq(authorizedSignatory.id, sig.id));

    const gone = await db
      .select()
      .from(authorizedSignatory)
      .where(eq(authorizedSignatory.id, sig.id));
    expect(gone).toHaveLength(0);

    const survived = await db
      .select()
      .from(authorizedSignatoryAuditLog)
      .where(eq(authorizedSignatoryAuditLog.id, auditRow.id));
    expect(survived).toHaveLength(1);
    expect(survived[0]?.signatoryId).toBe(sig.id);
  });
});
