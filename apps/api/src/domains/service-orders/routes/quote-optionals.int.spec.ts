import { beforeEach, describe, expect, it, vi } from "vitest";
import { serviceOrderEndpoints } from "@calibra-facil/contracts";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  material,
  serviceOrder,
  serviceOrderQuote,
} from "@calibra-facil/db/schema";
import { and, eq, sql } from "drizzle-orm";
import {
  publicServiceOrderAccessRouter,
  serviceOrdersRouter,
} from "./service-orders";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { loadApprovedQuotes } from "../../finance/order-billing-preview";
import { enqueueBackgroundJob } from "../../../lib/background-jobs";

vi.mock("../../../lib/background-jobs", () => ({
  enqueueBackgroundJob: vi.fn().mockResolvedValue({ messageId: "test-noop" }),
}));

const JSON_HEADERS = { "content-type": "application/json" };

function send(method: string, body?: unknown) {
  return {
    method,
    headers: JSON_HEADERS,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

async function seedLab(suffix: string) {
  const org = await seedOrg({
    orgId: `org-optionals-${suffix}`,
    role: "admin",
  });
  loginAs({ userId: org.userId, organizationId: org.orgId });
  const customerId = await seedCustomer({
    labOrganizationId: org.orgId,
    name: "Cliente Opcionais",
  });
  const [type] = await db
    .insert(assetType)
    .values({
      name: "Balança",
      slug: `balanca-optionals-${suffix}`,
      definition: [],
    })
    .returning({ id: assetType.id });
  const [assetRow] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: org.unitId,
        customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${customerId})`,
        assetTypeId: type?.id ?? 0,
        name: "Balança analítica",
        serialNumber: `SN-${suffix}`,
        tag: `TAG-${suffix}`,
        status: "ACTIVE",
      })
      .returning({ id: asset.id }),
  );
  const [part] = await db
    .insert(material)
    .values({
      organizationId: org.orgId,
      unitId: org.unitId,
      name: "Célula de carga",
      sku: "CEL-220",
      unitPriceCents: 12000,
    })
    .returning({ id: material.id });
  return { org, customerId, assetId: assetRow?.id ?? 0, partId: part?.id ?? 0 };
}

async function openOrder(lab: Awaited<ReturnType<typeof seedLab>>) {
  const created = await serviceOrdersRouter.request(
    "/",
    send("POST", {
      customerId: lab.customerId,
      assetId: lab.assetId,
      claimedDefect: "Não zera",
      intakeCondition: "Bom estado",
    }),
  );
  expect(created.status).toBe(201);
  const body = serviceOrderEndpoints.create.response.parse(
    await created.json(),
  );
  const evaluated = await serviceOrdersRouter.request(
    `/${body.data.id}/evaluations`,
    send("POST", {
      diagnosis: "Célula danificada",
      recommendedAction: "repair",
      requiresQuote: true,
      requiresClientApproval: true,
      calibrationRecommended: false,
      photos: [],
    }),
  );
  expect(evaluated.status).toBe(200);
  expect(await orderStatus(body.data.id)).toBe("under_evaluation");
  return body.data.id;
}

async function orderStatus(orderId: number) {
  const response = await serviceOrdersRouter.request(`/${orderId}`);
  expect(response.status).toBe(200);
  return serviceOrderEndpoints.get.response.parse(await response.json()).data
    .status;
}

function quoteLines(partId: number) {
  return [
    {
      type: "service",
      description: "Troca da célula de carga",
      quantity: 1,
      unit: "un",
      unitPriceCents: 25000,
    },
    {
      type: "part",
      description: "Célula de carga",
      materialId: partId,
      quantity: 1,
      unit: "un",
      unitPriceCents: 12000,
    },
    {
      type: "part",
      description: "Capa protetora",
      quantity: 1,
      unit: "un",
      unitPriceCents: 8000,
      optional: true,
    },
    {
      type: "service",
      description: "Limpeza interna",
      quantity: 1,
      unit: "un",
      unitPriceCents: 5000,
      optional: true,
    },
  ];
}

async function quoteDetail(orderId: number) {
  const response = await serviceOrdersRouter.request(`/${orderId}`);
  expect(response.status).toBe(200);
  const detail = serviceOrderEndpoints.get.response.parse(
    await response.json(),
  );
  const [quote] = detail.data.quotes;
  if (!quote) throw new Error("no quote");
  return quote;
}

async function sentQuote(lab: Awaited<ReturnType<typeof seedLab>>) {
  const orderId = await openOrder(lab);
  const created = await serviceOrdersRouter.request(
    `/${orderId}/quotes`,
    send("POST", { items: quoteLines(lab.partId) }),
  );
  expect(created.status).toBe(201);
  const quote = await quoteDetail(orderId);
  const sent = await serviceOrdersRouter.request(
    `/${orderId}/quotes/${quote.id}/send`,
    send("POST", {}),
    { PORTAL_APP_URL: "https://portal.example.test" },
  );
  expect(sent.status).toBe(200);
  expect(await orderStatus(orderId)).toBe("awaiting_quote_approval");
  const { publicUrl } = serviceOrderEndpoints.sendQuote.response.parse(
    await sent.json(),
  );
  const token = publicUrl.split("/service-order-access/")[1] ?? "";
  const byDescription = (description: string) =>
    quote.items.find((item) => item.description === description)?.id ?? 0;
  return {
    orderId,
    quoteId: quote.id,
    token,
    serviceId: byDescription("Troca da célula de carga"),
    coverId: byDescription("Capa protetora"),
    cleaningId: byDescription("Limpeza interna"),
  };
}

async function approvedOrderCents(orderId: number) {
  const [row] = await db
    .select({ totalApprovedCents: serviceOrder.totalApprovedCents })
    .from(serviceOrder)
    .where(eq(serviceOrder.id, orderId));
  return row?.totalApprovedCents;
}

const R2_ENV = {
  R2_ACCOUNT_ID: "account",
  R2_ACCESS_KEY_ID: "access-key",
  R2_SECRET_ACCESS_KEY: "secret-key",
  R2_BUCKET_NAME: "documents",
  R2_MEDIA_BUCKET_NAME: "media",
};

describe("quote optionals (real DB)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("refuses an optional freight line and a quote of optionals only", async () => {
    const lab = await seedLab("refuse");
    const orderId = await openOrder(lab);

    const optionalFreight = await serviceOrdersRouter.request(
      `/${orderId}/quotes`,
      send("POST", {
        items: [
          ...quoteLines(lab.partId),
          {
            type: "freight",
            description: "Frete",
            quantity: 1,
            unit: "un",
            unitPriceCents: 2000,
            optional: true,
          },
        ],
      }),
    );
    expect(optionalFreight.status).toBe(400);

    const onlyOptionals = await serviceOrdersRouter.request(
      `/${orderId}/quotes`,
      send("POST", {
        items: quoteLines(lab.partId).map((line) => ({
          ...line,
          optional: true,
        })),
      }),
    );
    expect(onlyOptionals.status).toBe(400);
  });

  it("totals the required lines only and snapshots the part's code", async () => {
    const lab = await seedLab("total");
    const { orderId } = await sentQuote(lab);
    const quote = await quoteDetail(orderId);

    expect(quote.totalCents).toBe(37000);
    expect(quote.subtotalPartsCents).toBe(12000);
    expect(quote.subtotalServicesCents).toBe(25000);
    expect(quote.approvedOptionalItemIds).toEqual([]);
    expect(
      quote.items.map((item) => [item.description, item.optional, item.code]),
    ).toEqual([
      ["Troca da célula de carga", false, null],
      ["Célula de carga", false, "CEL-220"],
      ["Capa protetora", true, null],
      ["Limpeza interna", true, null],
    ]);
  });

  it("a manual approval takes the chosen optionals; billing reads the approved value and lines", async () => {
    const lab = await seedLab("manual");
    const world = await sentQuote(lab);
    const approve = (optionalItemIds: number[]) =>
      serviceOrdersRouter.request(
        `/${world.orderId}/quotes/${world.quoteId}/approve-manually`,
        send("POST", {
          approvedByName: "Ana Souza",
          manualApprovalEvidenceType: "phone",
          manualApprovalEvidenceText: "Aprovado por telefone",
          optionalItemIds,
        }),
      );

    expect((await approve([world.serviceId])).status).toBe(422);
    expect((await approve([world.coverId, world.coverId])).status).toBe(422);
    expect((await approve([999999])).status).toBe(422);

    expect((await approve([world.coverId])).status).toBe(200);

    const quote = await quoteDetail(world.orderId);
    expect(quote.status).toBe("approved");
    expect(quote.approvedOptionalItemIds).toEqual([world.coverId]);
    expect(await approvedOrderCents(world.orderId)).toBe(45000);

    const billing = (
      await loadApprovedQuotes(db, lab.org.orgId, [world.orderId])
    ).get(world.orderId);
    expect(billing?.totalCents).toBe(45000);
    expect(billing?.items.map((item) => item.description)).toEqual([
      "Troca da célula de carga",
      "Célula de carga",
      "Capa protetora",
    ]);
  });

  it("the public link approves with the customer's optionals, and without any", async () => {
    const lab = await seedLab("public");
    const world = await sentQuote(lab);

    const view = await publicServiceOrderAccessRouter.request(
      `/${world.token}`,
    );
    expect(view.status).toBe(200);
    const viewed: { data: { quotes: Array<{ items: unknown[] }> } } =
      await view.json();
    expect(JSON.stringify(viewed.data.quotes[0]?.items)).toContain(
      '"optional":true',
    );

    const approved = await publicServiceOrderAccessRouter.request(
      `/${world.token}/approve-quote`,
      send("POST", { optionalItemIds: [world.coverId, world.cleaningId] }),
    );
    expect(approved.status).toBe(200);
    expect(await approvedOrderCents(world.orderId)).toBe(50000);

    const second = await sentQuote(await seedLab("public-plain"));
    const plain = await publicServiceOrderAccessRouter.request(
      `/${second.token}/approve-quote`,
      send("POST", {}),
    );
    expect(plain.status).toBe(200);
    expect(await approvedOrderCents(second.orderId)).toBe(37000);
  });

  it("the database refuses optionals outside an approval and a change after it", async () => {
    const lab = await seedLab("guard");
    const world = await sentQuote(lab);
    const quoteWhere = and(
      eq(serviceOrderQuote.id, world.quoteId),
      eq(serviceOrderQuote.organizationId, lab.org.orgId),
    );

    await expect(
      db
        .update(serviceOrderQuote)
        .set({ approvedOptionalItemIds: [world.coverId] })
        .where(quoteWhere),
    ).rejects.toThrow();

    await serviceOrdersRouter.request(
      `/${world.orderId}/quotes/${world.quoteId}/approve-manually`,
      send("POST", {
        approvedByName: "Ana Souza",
        manualApprovalEvidenceType: "email",
        manualApprovalEvidenceText: "Aprovado por e-mail",
        optionalItemIds: [world.coverId],
      }),
    );

    await expect(
      db
        .update(serviceOrderQuote)
        .set({ approvedOptionalItemIds: [world.cleaningId] })
        .where(quoteWhere),
    ).rejects.toThrow();
  });
  it("an approval asks for a separate approved PDF and leaves the sent one alone", async () => {
    const lab = await seedLab("pdfs");
    const world = await sentQuote(lab);
    const quoteWhere = and(
      eq(serviceOrderQuote.id, world.quoteId),
      eq(serviceOrderQuote.organizationId, lab.org.orgId),
    );
    await db
      .update(serviceOrderQuote)
      .set({ pdfR2Key: "docs/quote-v1.pdf" })
      .where(quoteWhere);
    vi.mocked(enqueueBackgroundJob).mockClear();

    const approved = await serviceOrdersRouter.request(
      `/${world.orderId}/quotes/${world.quoteId}/approve-manually`,
      send("POST", {
        approvedByName: "Ana Souza",
        manualApprovalEvidenceType: "email",
        manualApprovalEvidenceText: "Aprovado por e-mail",
        optionalItemIds: [world.coverId],
      }),
    );
    expect(approved.status).toBe(200);
    expect(
      vi.mocked(enqueueBackgroundJob).mock.calls.map(([message]) => message),
    ).toEqual([
      expect.objectContaining({
        type: "SERVICE_ORDER_QUOTE",
        quoteId: world.quoteId,
        variant: "approved",
      }),
    ]);

    const pdf = (file: string) =>
      serviceOrdersRouter.request(
        `/${world.orderId}/quotes/${file}`,
        { method: "GET" },
        R2_ENV,
      );
    expect((await pdf(`${world.quoteId}-aprovado.pdf`)).status).toBe(404);

    await db
      .update(serviceOrderQuote)
      .set({ approvedPdfR2Key: "docs/quote-v1-aprovado.pdf" })
      .where(quoteWhere);
    const sentPdf = await pdf(`${world.quoteId}.pdf`);
    const approvedPdf = await pdf(`${world.quoteId}-aprovado.pdf`);
    expect(sentPdf.status).toBe(200);
    expect(approvedPdf.status).toBe(200);
    const sentUrl: { url: string } = await sentPdf.json();
    const approvedUrl: { url: string } = await approvedPdf.json();
    expect(sentUrl.url).toContain("docs/quote-v1.pdf");
    expect(approvedUrl.url).toContain("docs/quote-v1-aprovado.pdf");
  });
});
