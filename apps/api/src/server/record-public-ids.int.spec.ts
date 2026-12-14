import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  calibrationRequest,
  calibrationRequestItem,
  customer,
  organization,
  service,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs } from "../../test/integration/setup";
import { truncateAll } from "../../test/integration/db";
import { organizationOf } from "../../test/integration/organization-of";
import { seedOrg } from "../../test/integration/seed";
import { withStatusRepair } from "../../test/integration/state-fixtures";
import { calibrationRequestsRouter } from "../domains/visits/routes/calibration-requests";
import { servicesRouter } from "../domains/catalog/routes/services";

vi.mock("@calibra-facil/notifications", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@calibra-facil/notifications")>()),
  notify: vi.fn().mockResolvedValue(undefined),
}));

const JSON_HEADERS = { "content-type": "application/json" };
const NOW = new Date("2026-01-01T00:00:00.000Z");

async function seedLab(orgId: string) {
  const org = await seedOrg({ orgId, role: "admin" });
  const clientOrgId = `client-${orgId}`;
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: clientOrgId,
      name: `Client ${clientOrgId}`,
      slug: clientOrgId,
      type: "CLIENT",
      status: "ACTIVE",
      createdAt: NOW,
    }),
  );
  const [customerRow] = await db
    .insert(customer)
    .values({
      name: `Customer ${orgId}`,
      authOrganizationId: clientOrgId,
      labOrganizationId: orgId,
    })
    .returning({ id: customer.id });
  const [typeRow] = await db
    .insert(assetType)
    .values({ name: `Type ${orgId}`, slug: `type-${orgId}`, definition: [] })
    .returning({ id: assetType.id });
  if (!customerRow || !typeRow) throw new Error("seedLab: insert failed");
  const [assetRow] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: org.unitId,
        customerId: customerRow.id,
        labOrganizationId: orgId,
        assetTypeId: typeRow.id,
        name: `Instrument ${orgId}`,
        serialNumber: `SN-${orgId}`,
        tag: `TAG-${orgId}`,
      })
      .returning({ id: asset.id }),
  );
  const [serviceRow] = await db
    .insert(service)
    .values({
      organizationId: orgId,
      unitId: org.unitId,
      name: `Service ${orgId}`,
    })
    .returning({ id: service.id, publicId: service.publicId });
  if (!assetRow || !serviceRow) throw new Error("seedLab: insert failed");
  const [requestRow] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationRequest)
      .values({
        organizationId: orgId,
        unitId: org.unitId,
        customerId: customerRow.id,
        authOrganizationId: clientOrgId,
        status: "PENDING",
        deliveryMethod: "dropoff",
        submittedBy: org.userId,
        submittedAt: new Date("2026-01-15T10:00:00.000Z"),
      })
      .returning({
        id: calibrationRequest.id,
        publicId: calibrationRequest.publicId,
      }),
  );
  if (!requestRow) throw new Error("seedLab: request insert failed");
  await db.insert(calibrationRequestItem).values({
    organizationId: organizationOf("calibration_request", requestRow.id),
    requestId: requestRow.id,
    assetId: assetRow.id,
  });
  return { ...org, request: requestRow, service: serviceRow };
}

describe("record public ids in API paths", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("gives every record a distinct, non-numeric public id", async () => {
    const a = await seedLab("org-a");
    const b = await seedLab("org-b");

    expect(a.request.publicId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(a.request.publicId).not.toBe(b.request.publicId);
  });

  it("reads a request by its public id and by its numeric id, inside the lab", async () => {
    const a = await seedLab("org-a");
    loginAs({ userId: a.userId, organizationId: a.orgId });

    const byPublicId = await calibrationRequestsRouter.request(
      `/${a.request.publicId}`,
      { headers: JSON_HEADERS },
    );
    const byId = await calibrationRequestsRouter.request(`/${a.request.id}`, {
      headers: JSON_HEADERS,
    });

    expect(byPublicId.status).toBe(200);
    const body = await byPublicId.json();
    expect(body.id).toBe(a.request.id);
    expect(body.publicId).toBe(a.request.publicId);
    expect(byId.status).toBe(200);
    expect((await byId.json()).publicId).toBe(a.request.publicId);
  });

  it("answers 404 for another lab's public id and leaks nothing", async () => {
    const a = await seedLab("org-a");
    const b = await seedLab("org-b");
    loginAs({ userId: a.userId, organizationId: a.orgId });

    const res = await calibrationRequestsRouter.request(
      `/${b.request.publicId}`,
      { headers: JSON_HEADERS },
    );

    expect(res.status).toBe(404);
    expect(await res.json()).not.toHaveProperty("customerName");
  });

  it("runs an action on a request named by its public id", async () => {
    const a = await seedLab("org-a");
    loginAs({ userId: a.userId, organizationId: a.orgId });

    const res = await calibrationRequestsRouter.request(
      `/${a.request.publicId}/review`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );

    expect(res.status).toBe(200);
    const [row] = await db
      .select({ status: calibrationRequest.status })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, a.request.id));
    expect(row?.status).toBe("UNDER_REVIEW");
  });

  it("reads a service by its public id, where the route also takes a name slug", async () => {
    const a = await seedLab("org-a");
    loginAs({ userId: a.userId, organizationId: a.orgId });

    const res = await servicesRouter.request(`/${a.service.publicId}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(a.service.id);
    expect(body.publicId).toBe(a.service.publicId);
  });
});
