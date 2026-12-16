import { beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetAuditLog,
  assetModelApproval,
  assetType,
  legalMetrologyAuthorization,
  organizationEventLog,
} from "@calibra-facil/db/schema";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { assetModelApprovalsRouter } from "../../assets/routes/asset-model-approvals";
import { legalMetrologyAuthorizationsRouter } from "./legal-metrology-authorizations";

const JSON_HEADERS = { "content-type": "application/json" } as const;

function send(path: string, method: string, body?: unknown) {
  return legalMetrologyAuthorizationsRouter.request(path, {
    method,
    headers: JSON_HEADERS,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function approvals(path: string, method: string, body?: unknown) {
  return assetModelApprovalsRouter.request(path, {
    method,
    headers: JSON_HEADERS,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const RSA = {
  kind: "US_RSA",
  authority: "CDFA Division of Measurement Standards",
  number: "RSA-20931",
  region: "US-CA",
  instrumentCategories: ["nawi"],
  scopeDescription: "Scales up to 10,000 lb",
  capabilities: ["repair", "seal"],
  validFrom: "2026-01-10",
  validUntil: "2027-01-09",
};

async function seedScale(orgId: string, unitId: number) {
  const customerId = await seedCustomer({
    labOrganizationId: orgId,
    name: `Cliente ${orgId}`,
  });
  const [type] = await db
    .insert(assetType)
    .values({
      name: "Balança",
      slug: `balanca-${orgId}`,
      definition: [{ key: "x", label: "X", type: "number", required: true }],
    })
    .returning({ id: assetType.id });
  if (!type) throw new Error("assetType insert failed");
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId,
        customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${customerId})`,
        assetTypeId: type.id,
        name: "Balanza",
        serialNumber: `SN-${orgId}`,
        tag: `TAG-${orgId}`,
        metrologyRegime: "LEGAL",
      })
      .returning(),
  );
  if (!row) throw new Error("asset insert failed");
  return row;
}

describe("legal-metrology authorizations", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("records, lists, edits and removes a US registered service agency, with an audit trail", async () => {
    const org = await seedOrg({ orgId: "lab-us", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const created = await send("/", "POST", RSA);
    expect(created.status).toBe(201);
    const row = await created.json();
    expect(row).toMatchObject({
      kind: "US_RSA",
      number: "RSA-20931",
      region: "US-CA",
      instrumentCategories: ["nawi"],
      scopeDescription: "Scales up to 10,000 lb",
      capabilities: ["repair", "seal"],
      validFrom: "2026-01-10",
      validUntil: "2027-01-09",
    });

    const listed = await (await send("/", "GET")).json();
    expect(listed.authorizations).toHaveLength(1);

    const updated = await send(`/${row.id}`, "PUT", {
      ...RSA,
      validUntil: "2028-01-09",
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).validUntil).toBe("2028-01-09");

    const removed = await send(`/${row.id}`, "DELETE");
    expect(await removed.json()).toEqual({ deleted: true });
    expect(await db.select().from(legalMetrologyAuthorization)).toHaveLength(0);

    const events = await db
      .select({ action: organizationEventLog.action })
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, org.orgId));
    expect(events.map((event) => event.action)).toEqual(
      expect.arrayContaining([
        "organization.legal_metrology_authorization.created",
        "organization.legal_metrology_authorization.updated",
        "organization.legal_metrology_authorization.deleted",
      ]),
    );
  });

  it("refuses an end before the start and an authorization with nothing allowed", async () => {
    const org = await seedOrg({ orgId: "lab-bad", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect(
      (await send("/", "POST", { ...RSA, validFrom: "2027-02-01" })).status,
    ).toBe(400);
    expect((await send("/", "POST", { ...RSA, capabilities: [] })).status).toBe(
      400,
    );
  });

  it("takes coverage only from the instrument categories, never from the scope text", async () => {
    const org = await seedOrg({ orgId: "lab-scope", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect(
      (
        await send("/", "POST", {
          ...RSA,
          instrumentCategories: ["Instrumentos de pesagem até 300 kg"],
        })
      ).status,
    ).toBe(400);
    const created = await send("/", "POST", {
      ...RSA,
      instrumentCategories: [],
      scopeDescription: "Instrumentos de pesagem não automáticos até 300 kg",
    });
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({
      instrumentCategories: [],
      scopeDescription: "Instrumentos de pesagem não automáticos até 300 kg",
    });
  });

  it("Brazil: the lab's permissionária lives only in the authorization list and stays single", async () => {
    const org = await seedOrg({ orgId: "lab-br", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const body = {
      kind: "BR_PERMISSIONARIA",
      authority: "Inmetro",
      number: "0123",
      region: "BR-RS",
      capabilities: ["repair", "seal"],
      validUntil: "2027-03-01",
    };
    const created = await (await send("/", "POST", body)).json();
    const stored = () =>
      db
        .select({
          number: legalMetrologyAuthorization.number,
          region: legalMetrologyAuthorization.region,
        })
        .from(legalMetrologyAuthorization)
        .where(eq(legalMetrologyAuthorization.organizationId, org.orgId));
    expect(await stored()).toEqual([{ number: "0123", region: "BR-RS" }]);

    expect((await send("/", "POST", body)).status).toBe(409);

    await send(`/${created.id}`, "DELETE");
    expect(await stored()).toEqual([]);
  });

  it("another laboratory neither sees nor edits the authorization", async () => {
    const owner = await seedOrg({ orgId: "lab-a", role: "admin" });
    const other = await seedOrg({ orgId: "lab-b", role: "admin" });
    loginAs({ userId: owner.userId, organizationId: owner.orgId });
    const row = await (await send("/", "POST", RSA)).json();

    loginAs({ userId: other.userId, organizationId: other.orgId });
    expect((await (await send("/", "GET")).json()).authorizations).toEqual([]);
    expect((await send(`/${row.id}`, "PUT", RSA)).status).toBe(404);
    expect((await send(`/${row.id}`, "DELETE")).status).toBe(404);
    expect(await db.select().from(legalMetrologyAuthorization)).toHaveLength(1);
  });
});

describe("model approvals on an asset", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("records an EU certificate with its link, refuses a repeat and an http link, and removes it", async () => {
    const org = await seedOrg({ orgId: "lab-es", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const scale = await seedScale(org.orgId, org.unitId);
    const certificate = {
      kind: "EU_TYPE_EXAMINATION",
      number: "T11573",
      issuer: "NMi Certin",
      url: "https://mi-cert.nl/",
    };

    const created = await approvals(
      `/${scale.id}/model-approvals`,
      "POST",
      certificate,
    );
    expect(created.status).toBe(201);
    const row = await created.json();
    expect(row).toMatchObject(certificate);

    expect(
      (await approvals(`/${scale.id}/model-approvals`, "POST", certificate))
        .status,
    ).toBe(409);
    expect(
      (
        await approvals(`/${scale.id}/model-approvals`, "POST", {
          ...certificate,
          number: "T2",
          url: "http://mi-cert.nl/",
        })
      ).status,
    ).toBe(400);

    const byPublicId = await (
      await approvals(`/${scale.publicId}/model-approvals`, "GET")
    ).json();
    expect(
      byPublicId.approvals.map((item: { number: string }) => item.number),
    ).toEqual(["T11573"]);

    const removed = await approvals(
      `/${scale.id}/model-approvals/${row.id}`,
      "DELETE",
    );
    expect(await removed.json()).toEqual({ deleted: true });
    expect(await db.select().from(assetModelApproval)).toHaveLength(0);

    const audit = await db
      .select({ action: assetAuditLog.action })
      .from(assetAuditLog)
      .where(eq(assetAuditLog.assetId, scale.id));
    expect(audit.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        "model_approval_added",
        "model_approval_removed",
      ]),
    );
  });

  it("another laboratory cannot read, add to or remove from the asset", async () => {
    const owner = await seedOrg({ orgId: "lab-own", role: "admin" });
    const other = await seedOrg({ orgId: "lab-other", role: "admin" });
    const scale = await seedScale(owner.orgId, owner.unitId);
    loginAs({ userId: owner.userId, organizationId: owner.orgId });
    const row = await (
      await approvals(`/${scale.id}/model-approvals`, "POST", {
        kind: "CA_NOA",
        number: "AM-1234",
      })
    ).json();

    loginAs({ userId: other.userId, organizationId: other.orgId });
    expect(
      (await approvals(`/${scale.id}/model-approvals`, "GET")).status,
    ).toBe(404);
    expect(
      (
        await approvals(`/${scale.id}/model-approvals`, "POST", {
          kind: "CA_NOA",
          number: "AM-9999",
        })
      ).status,
    ).toBe(404);
    expect(
      (await approvals(`/${scale.id}/model-approvals/${row.id}`, "DELETE"))
        .status,
    ).toBe(404);
    const rows = await db
      .select()
      .from(assetModelApproval)
      .where(and(eq(assetModelApproval.assetId, scale.id)));
    expect(rows).toHaveLength(1);
  });
});
