import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  billingDocument,
  nfseDocument,
  serviceOrder,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAsPortal } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedPortalContext,
  seedPortalCustomer,
} from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

vi.mock("../../finance/nfse/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../finance/nfse/storage")>()),
  nfseObjectStore: () => ({
    put: async () => undefined,
    get: async () => new Uint8Array(),
    remove: async () => undefined,
    signedUrl: async (key: string, fileName: string) =>
      `https://storage.test/${key}?download=${fileName}`,
  }),
}));

import { portalServiceOrdersRouter } from "./service-orders";

const KEY = "3550308221122233300018100000000000122612000015A7K3";

async function seedOrderWithBilling(ctx: {
  labOrgId: string;
  labUnitId: number;
  customerId: number;
  portalUserId: string;
}) {
  const [type] = await db
    .insert(assetType)
    .values({
      name: "Balanca",
      slug: `balanca-${ctx.customerId}`,
      definition: [],
    })
    .returning({ id: assetType.id });
  if (!type) throw new Error("asset type not seeded");
  const [assetRow] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: ctx.labUnitId,
        customerId: ctx.customerId,
        labOrganizationId: ctx.labOrgId,
        assetTypeId: type.id,
        name: "Ativo",
        serialNumber: `SN-${ctx.customerId}`,
        tag: `TAG-${ctx.customerId}`,
        status: "ACTIVE",
      })
      .returning({ id: asset.id }),
  );
  const [document] = await withStatusRepair((tx) =>
    tx
      .insert(billingDocument)
      .values({
        organizationId: ctx.labOrgId,
        unitId: ctx.labUnitId,
        customerId: ctx.customerId,
        status: "ISSUED",
        dueDate: new Date("2099-12-31T00:00:00.000Z"),
        currency: "BRL",
        subtotalCents: 45_000,
        discountCents: 0,
        totalCents: 45_000,
        createdBy: ctx.portalUserId,
        updatedBy: ctx.portalUserId,
      })
      .returning({ id: billingDocument.id }),
  );
  if (!assetRow || !document) throw new Error("order world not seeded");
  const [order] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrder)
      .values({
        organizationId: ctx.labOrgId,
        unitId: ctx.labUnitId,
        serviceOrderNumber: `OS-${ctx.customerId}`,
        customerId: ctx.customerId,
        assetId: assetRow.id,
        openedByUserId: ctx.portalUserId,
        claimedDefect: "Calibrar",
        intakeCondition: "Bom",
        status: "closed",
        billingDocumentId: document.id,
      })
      .returning({ id: serviceOrder.id, publicId: serviceOrder.publicId }),
  );
  if (!order) throw new Error("service order not seeded");
  return { order, billingDocumentId: document.id };
}

type NoteSeed = {
  status: "DRAFT" | "SENT" | "AUTHORIZED" | "REJECTED" | "CANCELED";
  environment: "production" | "restricted_production" | null;
  accessKey: string | null;
  nfseNumber?: string;
  withFiles?: boolean;
  verified?: "import" | "signature" | "none";
};

async function seedNote(
  ctx: { labOrgId: string; labUnitId: number; portalUserId: string },
  billingDocumentId: number,
  note: NoteSeed,
) {
  await withStatusRepair((tx) =>
    tx.insert(nfseDocument).values({
      organizationId: ctx.labOrgId,
      unitId: ctx.labUnitId,
      billingDocumentId,
      source: "issued",
      status: note.status,
      environment: note.environment,
      accessKey: note.accessKey,
      nfseNumber: note.nfseNumber ?? null,
      issuedAt: new Date("2026-12-10T17:32:07.000Z"),
      serviceAmountCents: 45_000,
      verifiedAt:
        (note.verified ?? "import") === "import"
          ? new Date("2026-12-10T17:32:07.000Z")
          : null,
      signatureVerifiedAt:
        note.verified === "signature"
          ? new Date("2026-12-10T17:32:07.000Z")
          : null,
      xmlObjectKey: note.withFiles
        ? `org/x/nfse/${note.accessKey}/nota.xml`
        : null,
      pdfObjectKey: note.withFiles
        ? `org/x/nfse/${note.accessKey}/danfse.pdf`
        : null,
      createdBy: ctx.portalUserId,
    }),
  );
}

async function request(publicId: string) {
  const response = await portalServiceOrdersRouter.request(
    `/${publicId}/nfse`,
    {
      method: "GET",
      headers: { origin: "http://localhost" },
    },
  );
  return { status: response.status, body: await response.json() };
}

function keyEndingIn(suffix: string) {
  return `${KEY.slice(0, 50 - suffix.length)}${suffix}`;
}

describe("portal: the NFS-e of the customer's own service order", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-NFSE-PORTAL-1: lists the authorised note with links to its XML, its DANFSe and the public consultation", async () => {
    const ctx = await seedPortalContext({
      labOrgId: "lab-nf",
      clientOrgId: "client-nf",
      portalUserId: "user-nf",
      customerName: "Cliente NF",
    });
    const world = await seedOrderWithBilling(ctx);
    await seedNote(ctx, world.billingDocumentId, {
      status: "AUTHORIZED",
      environment: "production",
      accessKey: KEY,
      nfseNumber: "12",
      withFiles: true,
    });
    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });

    const { status, body } = await request(world.order.publicId);
    expect(status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({
      nfseNumber: "12",
      accessKey: KEY,
      serviceAmountCents: 45_000,
      consultUrl: `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${KEY}`,
    });
    expect(body.data[0].xmlUrl).toContain(`download=nfse-${KEY}.xml`);
    expect(body.data[0].pdfUrl).toContain(`download=danfse-${KEY}.pdf`);
    expect(JSON.stringify(body)).not.toContain("xmlObjectKey");
    expect(Object.keys(body.data[0]).toSorted()).toEqual([
      "accessKey",
      "consultUrl",
      "issuedAt",
      "nfseNumber",
      "pdfUrl",
      "publicId",
      "serviceAmountCents",
      "xmlUrl",
    ]);
  });

  it("REQ-NFSE-PORTAL-2: a test note, a draft, a note in transit, a rejected, a canceled and a note linked by its key alone are never shown", async () => {
    const ctx = await seedPortalContext({
      labOrgId: "lab-nf",
      clientOrgId: "client-nf",
      portalUserId: "user-nf",
      customerName: "Cliente NF",
    });
    const world = await seedOrderWithBilling(ctx);
    const hidden: NoteSeed[] = [
      {
        status: "AUTHORIZED",
        environment: "restricted_production",
        accessKey: keyEndingIn("AAAA1"),
        withFiles: true,
      },
      { status: "DRAFT", environment: "production", accessKey: null },
      { status: "SENT", environment: "production", accessKey: null },
      { status: "REJECTED", environment: "production", accessKey: null },
      {
        status: "CANCELED",
        environment: "production",
        accessKey: keyEndingIn("BBBB2"),
        withFiles: true,
      },
    ];
    for (const note of hidden) {
      await seedNote(ctx, world.billingDocumentId, note);
    }
    await seedNote(ctx, world.billingDocumentId, {
      status: "AUTHORIZED",
      environment: null,
      accessKey: keyEndingIn("CCCC3"),
    });
    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });

    const { status, body } = await request(world.order.publicId);
    expect(status).toBe(200);
    expect(body.data).toEqual([]);
  });

  it("REQ-NFSE-PORTAL-4: a production note is shown only once it was checked in the national system or its XML signature verified", async () => {
    const ctx = await seedPortalContext();
    const world = await seedOrderWithBilling(ctx);
    await seedNote(ctx, world.billingDocumentId, {
      status: "AUTHORIZED",
      environment: "production",
      accessKey: keyEndingIn("DDDD4"),
      verified: "none",
    });
    await seedNote(ctx, world.billingDocumentId, {
      status: "AUTHORIZED",
      environment: "production",
      accessKey: keyEndingIn("EEEE5"),
      verified: "signature",
    });
    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    const { status, body } = await request(world.order.publicId);
    expect(status).toBe(200);
    expect(
      body.data.map((note: { accessKey: string }) => note.accessKey),
    ).toEqual([keyEndingIn("EEEE5")]);
  });

  it("REQ-NFSE-PORTAL-5: a note of a billing document billed to another customer of the same laboratory is not shown", async () => {
    const ctx = await seedPortalContext();
    const world = await seedOrderWithBilling(ctx);
    await seedNote(ctx, world.billingDocumentId, {
      status: "AUTHORIZED",
      environment: "production",
      accessKey: keyEndingIn("FFFF6"),
    });
    const otherCustomerId = await seedPortalCustomer({
      labOrgId: ctx.labOrgId,
      clientOrgId: "client-other",
      portalUserId: "user-other",
      customerName: "Outro Cliente do Mesmo Laboratório",
    });
    await db
      .update(billingDocument)
      .set({ customerId: otherCustomerId })
      .where(eq(billingDocument.id, world.billingDocumentId));
    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    const { status, body } = await request(world.order.publicId);
    expect(status).toBe(200);
    expect(body.data).toEqual([]);
  });

  it("REQ-NFSE-PORTAL-3: another customer's order, and an unknown one, are a 404", async () => {
    const ctx = await seedPortalContext({
      labOrgId: "lab-nf",
      clientOrgId: "client-nf",
      portalUserId: "user-nf",
      customerName: "Cliente NF",
    });
    const otherCustomerId = await seedPortalCustomer({
      labOrgId: ctx.labOrgId,
      clientOrgId: "client-other",
      portalUserId: "user-other",
      customerName: "Outro Cliente",
    });
    const otherWorld = await seedOrderWithBilling({
      ...ctx,
      customerId: otherCustomerId,
    });
    await seedNote(ctx, otherWorld.billingDocumentId, {
      status: "AUTHORIZED",
      environment: "production",
      accessKey: KEY,
      withFiles: true,
    });
    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });

    expect((await request(otherWorld.order.publicId)).status).toBe(404);
    expect((await request("00000000-0000-4000-8000-000000000000")).status).toBe(
      404,
    );
  });
});
