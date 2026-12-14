import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { asset, assetType, instrumentModel } from "@calibra-facil/db/schema";
import { seedInstrumentCatalog } from "@calibra-facil/db/seed-instrument-catalog";

import { instrumentCatalogRouter } from "./instrument-catalog";
import { assetsRouter } from "./assets";
import { instrumentCatalogChanged } from "../instrument-catalog";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = {
  "content-type": "application/json",
  host: "dev-api.calibrafacil.com",
};

const INOVE = "m-inove-inpscxxxxid12b40";
const SKY_LED = "m-upx-skyled";

type SearchBody = {
  data: Array<{
    modelId: string | null;
    kind: string;
    brand: string;
    model: string | null;
    approval: { name: string; pdfUrl: string | null } | null;
    plate: { classes?: string[] } | null;
    typedModel?: string;
  }>;
};

function isSearchBody(value: unknown): value is SearchBody {
  return (
    typeof value === "object" &&
    value !== null &&
    "data" in value &&
    Array.isArray(value.data)
  );
}

async function search(orgUnitId: number, query: string) {
  const res = await instrumentCatalogRouter.request(
    `/search?${new URLSearchParams({ q: query, assetTypeSlug: "balanca-digital" })}`,
    { headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgUnitId) } },
  );
  expect(res.status).toBe(200);
  const body: unknown = await res.json();
  if (!isSearchBody(body)) throw new Error("unexpected search body");
  return body.data;
}

async function setReview(
  id: string,
  review: "accepted" | "pending" | "rejected",
) {
  await db
    .update(instrumentModel)
    .set({ review })
    .where(eq(instrumentModel.id, id));
  instrumentCatalogChanged();
}

beforeEach(async () => {
  await truncateAll();
  await seedInstrumentCatalog({ database: db });
  instrumentCatalogChanged();
});

describe("instrument catalog routes — real DB, calibra_app", () => {
  it("finds a family by brand and member, with its act and plate", async () => {
    const org = await seedOrg({ orgId: "org-cat", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const [first] = await search(org.unitId, "Inove INPSC-1234-ID-12B 4.0");
    expect(first).toMatchObject({
      modelId: INOVE,
      kind: "model",
      brand: "Inove",
      approval: {
        name: "Portaria Inmetro 530/2026",
        pdfUrl: "http://sistema-sil.inmetro.gov.br/pam/PAM008894.pdf",
      },
      plate: { classes: ["III"] },
    });
    const [byAct] = await search(org.unitId, "530/2026");
    expect(byAct?.modelId).toBe(INOVE);
  });

  it("offers only accepted models", async () => {
    const org = await seedOrg({ orgId: "org-cat", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect((await search(org.unitId, "SKY LED"))[0]?.modelId).toBe(SKY_LED);
    await setReview(SKY_LED, "pending");
    const after = await search(org.unitId, "SKY LED");
    expect(after.some((option) => option.modelId === SKY_LED)).toBe(false);
  });

  it("refuses an unauthenticated search", async () => {
    logout();
    const res = await instrumentCatalogRouter.request("/search?q=upx", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("lets the only laboratory's administrator accept or refuse pending models", async () => {
    const org = await seedOrg({ orgId: "org-cat", role: "admin" });
    await setReview(SKY_LED, "pending");
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const headers = { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) };
    const review = await instrumentCatalogRouter.request("/review", {
      headers,
    });
    expect(review.status).toBe(200);
    expect(await review.json()).toMatchObject({
      syncEnabled: false,
      canDecide: true,
      pending: [{ id: SKY_LED, brand: "UPX", model: "SKY LED" }],
      counts: { pending: 1 },
    });
    const decide = await instrumentCatalogRouter.request("/review/decisions", {
      method: "POST",
      headers,
      body: JSON.stringify({
        modelIds: [SKY_LED, INOVE],
        decision: "accepted",
      }),
    });
    expect(decide.status).toBe(200);
    expect(await decide.json()).toEqual({ changed: 1 });
    const [row] = await db
      .select()
      .from(instrumentModel)
      .where(eq(instrumentModel.id, SKY_LED));
    expect(row).toMatchObject({
      review: "accepted",
      reviewedByUserId: org.userId,
    });
  });

  it("refuses decisions from a technician and from a laboratory among several", async () => {
    const technician = await seedOrg({ orgId: "org-tech", role: "technician" });
    await setReview(SKY_LED, "pending");
    loginAs({ userId: technician.userId, organizationId: technician.orgId });
    const asTechnician = await instrumentCatalogRouter.request(
      "/review/decisions",
      {
        method: "POST",
        headers: {
          ...JSON_HEADERS,
          "x-active-unit-id": String(technician.unitId),
        },
        body: JSON.stringify({ modelIds: [SKY_LED], decision: "accepted" }),
      },
    );
    expect(asTechnician.status).toBe(403);

    const admin = await seedOrg({ orgId: "org-other", role: "admin" });
    loginAs({ userId: admin.userId, organizationId: admin.orgId });
    const headers = {
      ...JSON_HEADERS,
      "x-active-unit-id": String(admin.unitId),
    };
    const review = await instrumentCatalogRouter.request("/review", {
      headers,
    });
    expect(await review.json()).toMatchObject({ canDecide: false });
    const asOneOfTwo = await instrumentCatalogRouter.request(
      "/review/decisions",
      {
        method: "POST",
        headers,
        body: JSON.stringify({ modelIds: [SKY_LED], decision: "accepted" }),
      },
    );
    expect(asOneOfTwo.status).toBe(403);
    const [row] = await db
      .select({ review: instrumentModel.review })
      .from(instrumentModel)
      .where(eq(instrumentModel.id, SKY_LED));
    expect(row?.review).toBe("pending");
  });

  it("returns a model by id and 404 for an unknown one", async () => {
    const org = await seedOrg({ orgId: "org-cat", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const headers = { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) };
    const found = await instrumentCatalogRouter.request(`/models/${SKY_LED}`, {
      headers,
    });
    expect(found.status).toBe(200);
    expect(await found.json()).toMatchObject({
      brand: "UPX",
      model: "SKY LED",
    });
    const missing = await instrumentCatalogRouter.request("/models/m-nope", {
      headers,
    });
    expect(missing.status).toBe(404);
  });

  it("links an asset to a catalog model and refuses an unknown or refused one", async () => {
    const org = await seedOrg({ orgId: "org-cat", role: "admin" });
    const customerId = await seedCustomer({
      labOrganizationId: org.orgId,
      name: "Mercado Central",
    });
    const [scale] = await db
      .insert(assetType)
      .values({
        name: "Instrumento de teste",
        slug: "instrumento-teste",
        definition: [],
      })
      .returning({ id: assetType.id });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const headers = { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) };
    const create = (tag: string, modelId: string) =>
      assetsRouter.request("/", {
        method: "POST",
        headers,
        body: JSON.stringify({
          customerId,
          assetTypeId: scale?.id,
          name: "Balança da expedição",
          manufacturer: "UPX",
          model: "SKY LED",
          modelId,
          serialNumber: `SN-${tag}`,
          tag,
        }),
      });
    const linked = await create("CAT-1", SKY_LED);
    expect(linked.status, await linked.clone().text()).toBe(201);
    const [row] = await db
      .select({ modelId: asset.modelId })
      .from(asset)
      .where(eq(asset.tag, "CAT-1"));
    expect(row?.modelId).toBe(SKY_LED);

    expect((await create("CAT-2", "m-nope")).status).toBe(400);
    await setReview(INOVE, "rejected");
    expect((await create("CAT-3", INOVE)).status).toBe(400);
  });
});
