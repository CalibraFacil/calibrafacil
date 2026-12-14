import { CURRENT_DESKTOP_BUILD } from "../../../../test/integration/desktop-build";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { syncRouter } from "./";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetAuditLog,
  assetType,
  customer,
  organization,
  organizationEventLog,
  referenceStandard,
  referenceStandardCertificateDocument,
  syncAppliedEvent,
  user,
} from "@calibra-facil/db/schema";
import { syncBootstrapPageResponseSchema } from "@calibra-facil/contracts";
import { eq, sql } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedCustomerRow(params: {
  labOrgId: string;
  clientOrgId: string;
  name: string;
}): Promise<number> {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: params.clientOrgId,
      name: `Client ${params.clientOrgId}`,
      slug: params.clientOrgId,
      type: "CLIENT",
      status: "ACTIVE",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    }),
  );

  const [row] = await db
    .insert(customer)
    .values({
      name: params.name,
      authOrganizationId: params.clientOrgId,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customer.id });

  if (!row) throw new Error("seedCustomerRow: insert failed");
  return row.id;
}

async function seedStrayUser(userId: string): Promise<void> {
  await db.insert(user).values({
    id: userId,
    name: "Stray User",
    email: `${userId}@stray.test`,
  });
}

function buildSyncEvent(overrides: {
  eventId?: string;
  organizationId: string;
  unitId: number | null;
  actorUserId: string;
}): Record<string, unknown> {
  return {
    eventId: overrides.eventId ?? `evt-${Math.random().toString(36).slice(2)}`,
    entityType: "unknown_entity",
    entityId: "local-entity-1",
    operation: "noop",
    payload: {},
    occurredAt: new Date().toISOString(),
    actorUserId: overrides.actorUserId,
    organizationId: overrides.organizationId,
    unitId: overrides.unitId,
    idempotencyKey: `idem-${Math.random().toString(36).slice(2)}`,
    localVersion: 0,
  };
}

function buildPushBody(events: Record<string, unknown>[]): string {
  return JSON.stringify({
    deviceId: "device-test-1",
    clientBatchId: `batch-${Math.random().toString(36).slice(2)}`,
    baseCursor: null,
    ...CURRENT_DESKTOP_BUILD,
    events,
  });
}

describe("syncRouter — real DB + real middleware (tenant isolation cut-line)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-SYNC-001: POST /push with event.organizationId=orgB while authed as orgA is rejected ORGANIZATION_SCOPE_MISMATCH, no DB row created for orgB", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "operator" });
    const orgB = await seedOrg({ orgId: "org-b", role: "operator" });

    const beforeRows = await db
      .select({ id: customer.id })
      .from(customer)
      .where(eq(customer.labOrganizationId, orgB.orgId));
    const beforeCount = beforeRows.length;

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const eventId = "evt-cross-org-001";
    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
      body: buildPushBody([
        buildSyncEvent({
          eventId,
          organizationId: orgB.orgId,
          unitId: orgA.unitId,
          actorUserId: orgA.userId,
        }),
      ]),
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.accepted).toHaveLength(0);
    expect(body.rejected).toHaveLength(1);
    expect(body.rejected[0].eventId).toBe(eventId);
    expect(body.rejected[0].code).toBe("ORGANIZATION_SCOPE_MISMATCH");

    const afterRows = await db
      .select({ id: customer.id })
      .from(customer)
      .where(eq(customer.labOrganizationId, orgB.orgId));
    expect(afterRows).toHaveLength(beforeCount);
  });

  it("REQ-SYNC-002: POST /push with actorUserId of a non-member stray user is rejected ACTOR_SCOPE_MISMATCH", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "operator" });

    const strayUserId = "stray-user-not-in-org-a";
    await seedStrayUser(strayUserId);

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const eventId = "evt-actor-mismatch-002";
    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
      body: buildPushBody([
        buildSyncEvent({
          eventId,
          organizationId: orgA.orgId,
          unitId: orgA.unitId,
          actorUserId: strayUserId,
        }),
      ]),
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.accepted).toHaveLength(0);
    expect(body.rejected).toHaveLength(1);
    expect(body.rejected[0].eventId).toBe(eventId);
    expect(body.rejected[0].code).toBe("ACTOR_SCOPE_MISMATCH");
  });

  it("REQ-SYNC-003a: POST /push as role=member → the event is refused SYNC_PERMISSION_DENIED (P0-2: decided per operation, not by one gate)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: buildPushBody([
        {
          ...buildSyncEvent({
            organizationId: org.orgId,
            unitId: org.unitId,
            actorUserId: org.userId,
          }),
          entityType: "asset",
          operation: "create_local_asset",
        },
      ]),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.accepted).toEqual([]);
    expect(body.rejected).toEqual([
      expect.objectContaining({ code: "SYNC_PERMISSION_DENIED" }),
    ]);
  });

  it("REQ-SYNC-003b: POST /push as role=operator with valid same-org empty-events batch → 200 (not 403)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: buildPushBody([]),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.accepted).toHaveLength(0);
    expect(body.rejected).toHaveLength(0);
  });

  it("REQ-SEC-TAG-006: POST /push create_local_asset persists lab_organization_id (== the device's org)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    const customerId = await seedCustomerRow({
      labOrgId: org.orgId,
      clientOrgId: "client-a1",
      name: "Acme",
    });
    const [type] = await db
      .insert(assetType)
      .values({ name: "Balança", slug: "balanca-sync", definition: [] })
      .returning({ id: assetType.id });
    if (!type) throw new Error("assetType insert failed");

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: buildPushBody([
        {
          eventId: "evt-create-asset-006",
          entityType: "asset",
          entityId: "local-asset-1",
          operation: "create_local_asset",
          payload: {
            customerId,
            assetTypeId: type.id,
            name: "Balança de Bancada",
            serialNumber: "SN-SYNC-1",
            tag: "SYNC-TAG-1",
            baseMeasurementUnit: "kg",
          },
          occurredAt: new Date().toISOString(),
          actorUserId: org.userId,
          organizationId: org.orgId,
          unitId: org.unitId,
          idempotencyKey: "idem-create-asset-006",
          localVersion: 0,
        },
      ]),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.rejected).toHaveLength(0);
    expect(body.accepted).toHaveLength(1);

    const [created] = await db
      .select({
        customerId: asset.customerId,
        labOrganizationId: asset.labOrganizationId,
      })
      .from(asset)
      .where(eq(asset.tag, "SYNC-TAG-1"))
      .limit(1);
    expect(created?.customerId).toBe(customerId);
    expect(created?.labOrganizationId).toBe(org.orgId);
  });

  async function seedTagFixture(slug: string) {
    const [type] = await db
      .insert(assetType)
      .values({ name: "Instrumento", slug, definition: [] })
      .returning({ id: assetType.id });
    if (!type) throw new Error("assetType insert failed");
    return type.id;
  }

  async function pushCreateAsset(
    org: { userId: string; orgId: string; unitId: number },
    event: { eventId: string; customerId: number; typeId: number; tag: string },
  ) {
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: buildPushBody([
        {
          eventId: event.eventId,
          entityType: "asset",
          entityId: `local-${event.eventId}`,
          operation: "create_local_asset",
          payload: {
            customerId: event.customerId,
            assetTypeId: event.typeId,
            name: "Ativo novo",
            serialNumber: `SN-${event.eventId}`,
            tag: event.tag,
          },
          occurredAt: new Date().toISOString(),
          actorUserId: org.userId,
          organizationId: org.orgId,
          unitId: org.unitId,
          idempotencyKey: `idem-${event.eventId}`,
          localVersion: 0,
        },
      ]),
    });
    expect(res.status).toBe(200);
    return res.json();
  }

  it("REQ-SEC-TAG-001: POST /push create_local_asset with a tag used ONLY by another org → accepted, tag persisted", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "operator" });
    const orgB = await seedOrg({ orgId: "org-b", role: "operator" });
    const customerA = await seedCustomerRow({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a-tag-xorg",
      name: "Acme",
    });
    const customerB = await seedCustomerRow({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b-tag-xorg",
      name: "Beta",
    });
    const typeId = await seedTagFixture("instrumento-tag-xorg");

    await withStatusRepair((tx) =>
      tx.insert(asset).values({
        unitId: orgB.unitId,
        customerId: customerB,
        labOrganizationId: orgB.orgId,
        assetTypeId: typeId,
        name: "Ativo Org B",
        serialNumber: "SN-ORGB-TAG",
        tag: "XORG-TAG-TARGET",
        status: "ACTIVE",
      }),
    );

    const body = await pushCreateAsset(orgA, {
      eventId: "evt-tag-xorg-001",
      customerId: customerA,
      typeId,
      tag: "XORG-TAG-TARGET",
    });
    expect(body.rejected).toHaveLength(0);
    expect(body.accepted).toHaveLength(1);

    const holders = await db
      .select({ org: asset.labOrganizationId })
      .from(asset)
      .where(eq(asset.tag, "XORG-TAG-TARGET"));
    expect(holders.map((row) => row.org).toSorted()).toEqual([
      orgA.orgId,
      orgB.orgId,
    ]);
  });

  it("REQ-SEC-TAG-002: POST /push create_local_asset with a tag already used in the SAME org → rejected, nothing created", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    const customerId = await seedCustomerRow({
      labOrgId: org.orgId,
      clientOrgId: "client-a-tag-same",
      name: "Acme",
    });
    const typeId = await seedTagFixture("instrumento-tag-same");
    await withStatusRepair((tx) =>
      tx.insert(asset).values({
        unitId: org.unitId,
        customerId,
        labOrganizationId: org.orgId,
        assetTypeId: typeId,
        name: "Outro Ativo",
        serialNumber: "SN-SAME-TAG-OTHER",
        tag: "SAME-ORG-TAKEN",
        status: "ACTIVE",
      }),
    );

    const body = await pushCreateAsset(org, {
      eventId: "evt-tag-same-002",
      customerId,
      typeId,
      tag: "SAME-ORG-TAKEN",
    });
    expect(body.accepted).toHaveLength(0);
    expect(body.rejected).toHaveLength(1);
    expect(body.rejected[0].code).toBe("TAG_ALREADY_EXISTS");
    expect(
      await db
        .select({ id: asset.id })
        .from(asset)
        .where(eq(asset.tag, "SAME-ORG-TAKEN")),
    ).toHaveLength(1);
  });

  it("REQ-SYNC-004: POST /bootstrap returns only orgA's customers and services; orgB's are absent", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const orgACustomerId = await seedCustomerRow({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a1",
      name: "Alpha Client",
    });
    await seedCustomerRow({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b1",
      name: "Beta Client",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const res = await syncRouter.request("/bootstrap", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
      body: JSON.stringify({ protocolVersion: 3 }),
    });

    expect(res.status).toBe(200);
    const body: unknown = await res.json();

    const bootstrapShape = z.object({
      organization: z.object({ id: z.string() }),
      customers: z.array(z.object({ id: z.number(), name: z.string() })),
    });
    const parsed = bootstrapShape.parse(body);

    const customerIds = parsed.customers.map((c) => c.id);
    const customerNames = parsed.customers.map((c) => c.name);
    expect(customerIds).toContain(orgACustomerId);
    expect(customerNames).toContain("Alpha Client");

    expect(customerNames).not.toContain("Beta Client");

    expect(parsed.organization.id).toBe(orgA.orgId);
  });

  it("REQ-SYNC-PULL-005: the bootstrap pages exclude a soft-deleted asset and standard (the pull sends them as tombstones: sync-change-seq.int.spec.ts)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const customerId = await seedCustomerRow({
      labOrgId: org.orgId,
      clientOrgId: "client-del",
      name: "Acme Del",
    });
    const [type] = await db
      .insert(assetType)
      .values({ name: "Termômetro", slug: "termometro-del", definition: [] })
      .returning({ id: assetType.id });
    if (!type) throw new Error("assetType insert failed");
    const deletedAt = new Date(Date.UTC(2026, 0, 2, 12, 0, 0));
    const [liveAsset] = await withStatusRepair((tx) =>
      tx
        .insert(asset)
        .values({
          unitId: org.unitId,
          customerId,
          labOrganizationId: org.orgId,
          assetTypeId: type.id,
          name: "Ativo",
          serialNumber: "SN-LIVE",
          tag: "TAG-LIVE",
        })
        .returning({ id: asset.id }),
    );
    await withStatusRepair((tx) =>
      tx.insert(asset).values({
        unitId: org.unitId,
        customerId,
        labOrganizationId: org.orgId,
        assetTypeId: type.id,
        name: "Apagado",
        serialNumber: "SN-DEL",
        tag: "TAG-DEL",
        deletedAt,
      }),
    );
    await withStatusRepair((tx) =>
      tx.insert(referenceStandard).values({
        unitId: org.unitId,
        organizationId: org.orgId,
        name: "Padrão apagado",
        serialNumber: "STD-DEL",
        certificateNumber: "CERT-DEL",
        calibrationDate: new Date(Date.UTC(2025, 0, 1)),
        nextCalibrationDate: new Date(Date.UTC(2027, 0, 1)),
        createdBy: org.userId,
        deletedAt,
      }),
    );
    if (!liveAsset) throw new Error("seed failed");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const bootstrap = await syncRouter.request("/bootstrap", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ protocolVersion: 3 }),
    });
    expect(bootstrap.status).toBe(200);
    const snapshot = z
      .object({
        assets: z.array(z.object({ id: z.number() })),
        standards: z.array(z.object({ id: z.number() })),
      })
      .parse(await bootstrap.json());
    expect(snapshot.assets.map((row) => row.id)).toEqual([liveAsset.id]);
    expect(snapshot.standards).toEqual([]);
  });

  it("REQ-SYNC-BOOTSTRAP-STD: a bootstrap page carries a standard's certified values and its current certificate document", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const [standard] = await withStatusRepair((tx) =>
      tx
        .insert(referenceStandard)
        .values({
          unitId: org.unitId,
          organizationId: org.orgId,
          name: "Mass set",
          kind: "mass_set",
          serialNumber: "STD-100",
          certificateNumber: "CERT-100",
          calibratedBy: "Trace Lab",
          calibrationDate: new Date(Date.UTC(2026, 0, 1)),
          nextCalibrationDate: new Date(Date.UTC(2027, 0, 1)),
          uncertainty: 0.001,
          createdBy: org.userId,
          certifiedValues: [
            {
              nominal: "1 kg",
              authentication: "A",
              value: 1000,
              uncertainty: 0.005,
              unit: "g",
              maxError: 0.01,
              drift: 0.001,
              buoyancy: 0.0002,
              coverageFactor: 2,
              compositionProfile: true,
              profileKey: "1 kg stack",
              profileClass: "M1",
              profileQuantityAvailable: 1,
            },
          ],
        })
        .returning({ id: referenceStandard.id }),
    );
    if (!standard) throw new Error("standard insert failed");
    await db.insert(referenceStandardCertificateDocument).values({
      standardId: standard.id,
      organizationId: org.orgId,
      unitId: org.unitId,
      certificateNumber: "CERT-100",
      calibrationDate: new Date(Date.UTC(2026, 0, 1)),
      nextCalibrationDate: new Date(Date.UTC(2027, 0, 1)),
      fileName: "cert-100.pdf",
      contentType: "application/pdf",
      fileSize: 1024,
      sha256: "a".repeat(64),
      r2Key: "standards/cert-100.pdf",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const response = await syncRouter.request("/bootstrap", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ protocolVersion: 3 }),
    });
    expect(response.status).toBe(200);
    const page = syncBootstrapPageResponseSchema.parse(await response.json());
    expect(page.standards).toEqual([
      expect.objectContaining({
        id: standard.id,
        kind: "mass_set",
        calibratedBy: "Trace Lab",
        uncertainty: 0.001,
        certifiedValues: [
          expect.objectContaining({ nominal: "1 kg", value: 1000 }),
        ],
        certificateDocument: expect.objectContaining({
          fileName: "cert-100.pdf",
        }),
      }),
    ]);
  });

  it("REQ-SYNC-PUSH-UNKNOWN-001: POST /push with an unknown entity/operation is rejected UNSUPPORTED_SYNC_OPERATION and leaves no audit row", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: buildPushBody([
        buildSyncEvent({
          eventId: "evt-unknown-op-001",
          organizationId: org.orgId,
          unitId: org.unitId,
          actorUserId: org.userId,
        }),
      ]),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.accepted).toHaveLength(0);
    expect(body.rejected).toHaveLength(1);
    expect(body.rejected[0].eventId).toBe("evt-unknown-op-001");
    expect(body.rejected[0].code).toBe("UNSUPPORTED_SYNC_OPERATION");

    const audit = await db
      .select({ id: organizationEventLog.id })
      .from(organizationEventLog)
      .where(eq(organizationEventLog.entityId, "local-entity-1"));
    expect(audit).toHaveLength(0);
  });

  it("REQ-SYNC-PUSH-UNKNOWN-002 (Q69): the retired audit-only certificate-draft marker is refused as unsupported, like an attachment that names no uploaded file (sync-attachments.int.spec.ts)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: buildPushBody([
        {
          ...buildSyncEvent({
            eventId: "evt-attachment-001",
            organizationId: org.orgId,
            unitId: org.unitId,
            actorUserId: org.userId,
          }),
          entityType: "attachment",
          operation: "create_local_attachment",
        },
        {
          ...buildSyncEvent({
            eventId: "evt-draft-001",
            organizationId: org.orgId,
            unitId: org.unitId,
            actorUserId: org.userId,
          }),
          entityType: "certificate_draft",
          operation: "create_local_certificate_draft",
        },
      ]),
    });

    const body = await res.json();
    expect(body.accepted).toHaveLength(0);
    expect(body.rejected).toHaveLength(2);
    expect(body.rejected[0].eventId).toBe("evt-attachment-001");
    expect(body.rejected[1].eventId).toBe("evt-draft-001");
    expect(body.rejected[1].code).toBe("UNSUPPORTED_SYNC_OPERATION");
  });

  it("REQ-SYNC-PUSH-DEDUP-001: a retried op id is deduplicated even when its entity has more than 100 audit rows", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    for (let index = 0; index < 150; index += 1) {
      await db.insert(organizationEventLog).values({
        organizationId: org.orgId,
        action: "desktop_sync.save_local_execution",
        entityType: "calibration_job",
        entityId: "local-busy-job",
        details: { eventId: `evt-other-${index}` },
      });
    }
    await db.insert(organizationEventLog).values({
      organizationId: org.orgId,
      action: "desktop_sync.save_local_execution",
      entityType: "calibration_job",
      entityId: "local-busy-job",
      details: { eventId: "evt-retried" },
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: buildPushBody([
        {
          eventId: "evt-retried",
          entityType: "asset",
          entityId: "local-busy-job",
          operation: "create_local_asset",
          payload: {},
          occurredAt: new Date().toISOString(),
          actorUserId: org.userId,
          organizationId: org.orgId,
          unitId: org.unitId,
          idempotencyKey: "idem-retried",
          localVersion: 0,
        },
      ]),
    });

    const body = await res.json();
    expect(body.rejected).toHaveLength(0);
    expect(body.accepted).toHaveLength(1);
    expect(body.accepted[0].eventId).toBe("evt-retried");
  });

  async function seedAssetCreateContext(orgId: string, suffix: string) {
    const customerId = await seedCustomerRow({
      labOrgId: orgId,
      clientOrgId: `client-${suffix}`,
      name: "Acme",
    });
    const [type] = await db
      .insert(assetType)
      .values({
        name: "Balança",
        slug: `balanca-${suffix}`,
        definition: [],
      })
      .returning({ id: assetType.id });
    if (!type) throw new Error("assetType insert failed");
    return { customerId, assetTypeId: type.id };
  }

  function createAssetEvent(
    org: { orgId: string; unitId: number; userId: string },
    eventId: string,
    context: { customerId: number; assetTypeId: number },
    tag: string,
  ): Record<string, unknown> {
    return {
      eventId,
      entityType: "asset",
      entityId: `local-asset-${eventId}`,
      operation: "create_local_asset",
      payload: {
        customerId: context.customerId,
        assetTypeId: context.assetTypeId,
        name: "Balança de Bancada",
        serialNumber: `SN-${tag}`,
        tag,
        baseMeasurementUnit: "kg",
      },
      occurredAt: new Date().toISOString(),
      actorUserId: org.userId,
      organizationId: org.orgId,
      unitId: org.unitId,
      idempotencyKey: `idem-${eventId}`,
      localVersion: 0,
    };
  }

  function pushRequest(org: { unitId: number }, events: unknown[]) {
    return syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: buildPushBody(events.map((event) => ({ ...Object(event) }))),
    });
  }

  it("REQ-SYNC-PUSH-DEDUP-002: concurrent pushes of the same op id apply it exactly once", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const context = await seedAssetCreateContext(org.orgId, "race");
    const event = createAssetEvent(org, "evt-concurrent", context, "RACE-1");

    const responses = await Promise.all(
      Array.from({ length: 6 }, () => pushRequest(org, [event])),
    );
    const bodies = await Promise.all(responses.map((res) => res.json()));

    const created = await db
      .select({ id: asset.id })
      .from(asset)
      .where(eq(asset.tag, "RACE-1"));
    expect(created).toHaveLength(1);
    const audits = await db
      .select({ id: assetAuditLog.id })
      .from(assetAuditLog)
      .where(eq(assetAuditLog.assetId, created[0]?.id ?? -1));
    expect(audits).toHaveLength(1);

    for (const body of bodies) {
      for (const rejection of body.rejected) {
        expect(rejection.code).toBe("SYNC_EVENT_IN_PROGRESS");
      }
    }
    const acceptedIds = bodies.flatMap((body) =>
      body.accepted.map(
        (entry: { remoteEntityId: number }) => entry.remoteEntityId,
      ),
    );
    expect(acceptedIds.length).toBeGreaterThanOrEqual(1);
    expect(new Set(acceptedIds)).toEqual(new Set([created[0]?.id]));

    const rows = await db
      .select()
      .from(syncAppliedEvent)
      .where(eq(syncAppliedEvent.eventId, "evt-concurrent"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.appliedAt).not.toBeNull();

    const retry = await (await pushRequest(org, [event])).json();
    expect(retry.accepted).toHaveLength(1);
    expect(retry.accepted[0].remoteEntityId).toBe(created[0]?.id);
  });

  it("REQ-SYNC-PUSH-DEDUP-003: an op claimed by a request still in flight is not applied again", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const context = await seedAssetCreateContext(org.orgId, "inflight");
    await db.insert(syncAppliedEvent).values({
      organizationId: org.orgId,
      eventId: "evt-inflight",
      entityType: "asset",
      entityId: "local-asset-evt-inflight",
    });

    const body = await (
      await pushRequest(org, [
        createAssetEvent(org, "evt-inflight", context, "INFLIGHT-1"),
      ])
    ).json();

    expect(body.accepted).toHaveLength(0);
    expect(body.rejected[0].code).toBe("SYNC_EVENT_IN_PROGRESS");
    const created = await db
      .select({ id: asset.id })
      .from(asset)
      .where(eq(asset.tag, "INFLIGHT-1"));
    expect(created).toHaveLength(0);
  });

  it("REQ-SYNC-PUSH-DEDUP-004: a claim abandoned past the lease is taken over and applied", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const context = await seedAssetCreateContext(org.orgId, "abandoned");
    await db.insert(syncAppliedEvent).values({
      organizationId: org.orgId,
      eventId: "evt-abandoned",
      entityType: "asset",
      entityId: "local-asset-evt-abandoned",
      claimedAt: sql`now() - interval '1 hour'`,
    });

    const body = await (
      await pushRequest(org, [
        createAssetEvent(org, "evt-abandoned", context, "ABANDONED-1"),
      ])
    ).json();

    expect(body.rejected).toHaveLength(0);
    expect(body.accepted).toHaveLength(1);
    const rows = await db
      .select()
      .from(syncAppliedEvent)
      .where(eq(syncAppliedEvent.eventId, "evt-abandoned"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.appliedAt).not.toBeNull();
  });

  it("REQ-SYNC-PUSH-DEDUP-006: an abandoned claim whose op already wrote its audit row is completed, not re-applied", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const context = await seedAssetCreateContext(org.orgId, "diedlate");
    const [existing] = await withStatusRepair((tx) =>
      tx
        .insert(asset)
        .values({
          unitId: org.unitId,
          customerId: context.customerId,
          labOrganizationId: org.orgId,
          assetTypeId: context.assetTypeId,
          name: "Nome original",
          serialNumber: "SN-DL",
          tag: "DIEDLATE-1",
        })
        .returning({ id: asset.id }),
    );
    if (!existing) throw new Error("seed failed");
    await db.insert(organizationEventLog).values({
      organizationId: org.orgId,
      action: "desktop_sync.create_local_asset",
      entityType: "asset",
      entityId: "local-asset-diedlate",
      details: { eventId: "evt-diedlate", remoteEntityId: existing.id },
    });
    await db.insert(syncAppliedEvent).values({
      organizationId: org.orgId,
      eventId: "evt-diedlate",
      entityType: "asset",
      entityId: "local-asset-diedlate",
      claimedAt: sql`now() - interval '1 hour'`,
    });

    const body = await (
      await pushRequest(org, [
        {
          eventId: "evt-diedlate",
          entityType: "asset",
          entityId: "local-asset-diedlate",
          operation: "create_local_asset",
          payload: {
            customerId: context.customerId,
            assetTypeId: context.assetTypeId,
            name: "Nome do replay",
            serialNumber: "SN-DL-REPLAY",
            tag: "DIEDLATE-REPLAY",
          },
          occurredAt: new Date().toISOString(),
          actorUserId: org.userId,
          organizationId: org.orgId,
          unitId: org.unitId,
          idempotencyKey: "idem-diedlate",
          localVersion: 1,
        },
      ])
    ).json();

    expect(body.rejected).toHaveLength(0);
    expect(body.accepted).toHaveLength(1);
    expect(body.accepted[0].remoteEntityId).toBe(existing.id);
    expect(
      await db
        .select({ id: asset.id })
        .from(asset)
        .where(eq(asset.tag, "DIEDLATE-REPLAY")),
    ).toEqual([]);
    const [after] = await db
      .select({ name: asset.name })
      .from(asset)
      .where(eq(asset.id, existing.id));
    expect(after?.name).toBe("Nome original");
    const [claim] = await db
      .select()
      .from(syncAppliedEvent)
      .where(eq(syncAppliedEvent.eventId, "evt-diedlate"));
    expect(claim?.appliedAt).not.toBeNull();
    expect(claim?.result).toMatchObject({ remoteEntityId: existing.id });
  });

  it("REQ-SYNC-PUSH-DEDUP-005: an op that is rejected leaves no claim, so the corrected event can be pushed again", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const context = await seedAssetCreateContext(org.orgId, "rejected");

    const rejected = await (
      await pushRequest(org, [
        {
          ...createAssetEvent(org, "evt-bad", context, "BAD-1"),
          payload: {},
        },
      ])
    ).json();
    expect(rejected.rejected).toHaveLength(1);
    expect(
      await db
        .select()
        .from(syncAppliedEvent)
        .where(eq(syncAppliedEvent.eventId, "evt-bad")),
    ).toHaveLength(0);

    const fixed = await (
      await pushRequest(org, [
        createAssetEvent(org, "evt-bad", context, "BAD-1"),
      ])
    ).json();
    expect(fixed.accepted).toHaveLength(1);
  });

  it("REQ-SYNC-PUSH-REMOTEID-001: the remote id of a busy entity is found even when it is not among its first 20 audit rows", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    const customerId = await seedCustomerRow({
      labOrgId: org.orgId,
      clientOrgId: "client-busy",
      name: "Acme",
    });
    const [type] = await db
      .insert(assetType)
      .values({ name: "Balança", slug: "balanca-busy", definition: [] })
      .returning({ id: assetType.id });
    if (!type) throw new Error("assetType insert failed");

    for (let index = 0; index < 30; index += 1) {
      await db.insert(organizationEventLog).values({
        organizationId: org.orgId,
        action: "desktop_sync.save_local_execution",
        entityType: "asset",
        entityId: "local-busy-asset",
        details: { eventId: `evt-noise-${index}` },
      });
    }
    await db.insert(organizationEventLog).values({
      organizationId: org.orgId,
      action: "desktop_sync.create_local_asset",
      entityType: "asset",
      entityId: "local-busy-asset",
      details: { eventId: "evt-created-earlier", remoteEntityId: 424242 },
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: buildPushBody([
        {
          eventId: "evt-create-again",
          entityType: "asset",
          entityId: "local-busy-asset",
          operation: "create_local_asset",
          payload: {
            customerId,
            assetTypeId: type.id,
            name: "Balança de Bancada",
            serialNumber: "SN-BUSY-1",
            tag: "BUSY-TAG-1",
            baseMeasurementUnit: "kg",
          },
          occurredAt: new Date().toISOString(),
          actorUserId: org.userId,
          organizationId: org.orgId,
          unitId: org.unitId,
          idempotencyKey: "idem-create-again",
          localVersion: 0,
        },
      ]),
    });

    const body = await res.json();
    expect(body.rejected).toHaveLength(0);
    expect(body.accepted).toHaveLength(1);
    expect(body.accepted[0].remoteEntityId).toBe(424242);
    const created = await db
      .select({ id: asset.id })
      .from(asset)
      .where(eq(asset.tag, "BUSY-TAG-1"));
    expect(created).toHaveLength(0);
  });

  it("REQ-SYNC-006a: POST /push unauthenticated → 401", async () => {
    logout();

    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: { ...JSON_HEADERS },
      body: buildPushBody([]),
    });

    expect(res.status).toBe(401);
  });

  it("REQ-SYNC-006b: GET /pull unauthenticated → 401", async () => {
    logout();

    const res = await syncRouter.request("/pull", {
      headers: { ...JSON_HEADERS },
    });

    expect(res.status).toBe(401);
  });
});
