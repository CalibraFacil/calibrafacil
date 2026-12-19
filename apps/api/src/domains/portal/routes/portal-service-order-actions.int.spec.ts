import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  billingDocument,
  integrationObjectLink,
  notification,
  organizationIntegration,
  receivableInstallment,
  serviceOrder,
  serviceOrderEmailOutbox,
  serviceOrderQuote,
} from "@calibra-facil/db/schema";
import { portalServiceOrdersRouter } from "../../service-orders/routes/service-orders";
import { loginAsPortal } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedPortalContext,
  seedPortalCustomer,
} from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { seedExtraMember } from "../../../../test/integration/tenant-refs";
import { isRecord } from "@calibra-facil/shared/record";

vi.mock("../../../lib/runtime-env", () => ({
  createWorkerRuntimeEnv: vi.fn(() => ({})),
}));

const ORIGIN = { origin: "http://localhost" };
const JSON_HEADERS = { ...ORIGIN, "content-type": "application/json" };

async function seedWorld() {
  const ctx = await seedPortalContext({
    labOrgId: "lab-sa",
    portalUserId: "user-sa",
    customerName: "Cliente SA",
  });
  const [type] = await db
    .insert(assetType)
    .values({ name: "Balanca", slug: "balanca-sa", definition: [] })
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
        name: "Ativo SA",
        serialNumber: "SN-SA",
        tag: "TAG-SA",
        status: "ACTIVE",
      })
      .returning({ id: asset.id }),
  );
  if (!assetRow) throw new Error("asset not seeded");

  const [document] = await withStatusRepair((tx) =>
    tx
      .insert(billingDocument)
      .values({
        organizationId: ctx.labOrgId,
        unitId: ctx.labUnitId,
        customerId: ctx.customerId,
        status: "ISSUED",
        exportStatus: "EXPORTED",
        issueDate: new Date("2026-05-01T00:00:00.000Z"),
        dueDate: new Date("2099-12-31T00:00:00.000Z"),
        currency: "BRL",
        subtotalCents: 25_000,
        discountCents: 0,
        totalCents: 25_000,
        createdBy: ctx.portalUserId,
        updatedBy: ctx.portalUserId,
      } satisfies typeof billingDocument.$inferInsert)
      .returning({ id: billingDocument.id }),
  );
  if (!document) throw new Error("billing document not seeded");
  await withStatusRepair((tx) =>
    tx.insert(receivableInstallment).values({
      organizationId: ctx.labOrgId,
      documentId: document.id,
      installmentNumber: 1,
      status: "OPEN",
      dueDate: new Date("2099-12-31T00:00:00.000Z"),
      amountCents: 25_000,
    }),
  );

  await withStatusRepair((tx) =>
    tx.insert(organizationIntegration).values({
      id: "integration-sa",
      organizationId: ctx.labOrgId,
      type: "financial_erp",
      provider: "conta_azul",
      name: "Conta Azul",
      status: "ACTIVE",
      createdBy: ctx.portalUserId,
    }),
  );
  await db.insert(integrationObjectLink).values({
    id: "link-sa",
    integrationId: "integration-sa",
    organizationId: ctx.labOrgId,
    target: "billing_document",
    localEntityId: `billing_document:${document.id}`,
    remoteEntityId: "remote-sale-1",
    lastSyncedAt: new Date(),
  });

  const [order] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrder)
      .values({
        organizationId: ctx.labOrgId,
        unitId: ctx.labUnitId,
        serviceOrderNumber: "OS-SA-1",
        customerId: ctx.customerId,
        assetId: assetRow.id,
        openedByUserId: ctx.portalUserId,
        claimedDefect: "Não liga",
        intakeCondition: "Riscos",
        status: "awaiting_quote_approval",
        billingDocumentId: document.id,
      })
      .returning({ id: serviceOrder.id, publicId: serviceOrder.publicId }),
  );
  if (!order) throw new Error("service order not seeded");

  const [quote] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrderQuote)
      .values({
        organizationId: ctx.labOrgId,
        serviceOrderId: order.id,
        quoteNumber: "ORC-SA-1",
        version: 1,
        status: "sent",
        totalCents: 25_000,
        createdByUserId: ctx.portalUserId,
      })
      .returning({ id: serviceOrderQuote.id }),
  );
  if (!quote) throw new Error("quote not seeded");

  return { ctx, order, quoteId: quote.id };
}

type World = Awaited<ReturnType<typeof seedWorld>>;
let world: World;

async function request(method: "GET" | "POST", path: string, body?: unknown) {
  const response = await portalServiceOrdersRouter.request(path, {
    method,
    headers: body === undefined ? ORIGIN : JSON_HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const json: unknown = JSON.parse(text);
  return { status: response.status, text, json };
}

async function quoteStatus(quoteId: number) {
  const [row] = await db
    .select({ status: serviceOrderQuote.status })
    .from(serviceOrderQuote)
    .where(eq(serviceOrderQuote.id, quoteId));
  return row?.status;
}

describe("portal service orders: own-order success paths (P2-18a)", () => {
  beforeEach(async () => {
    await truncateAll();
    world = await seedWorld();
    loginAsPortal({
      userId: world.ctx.portalUserId,
      accessId: world.ctx.accessId,
    });
  });

  it("REQ-18A-1: GET /:id/financial-summary of the customer's own order is visible with its open installment, not a 404 and not hidden", async () => {
    const result = await request(
      "GET",
      `/${world.order.publicId}/financial-summary`,
    );

    expect(result.status).toBe(200);
    const body = result.json;
    if (!isRecord(body) || !isRecord(body.data)) {
      throw new Error(`unexpected body: ${result.text}`);
    }
    expect(body.data.visible).toBe(true);
    expect(body.data.state).toBe("PAYMENT_PENDING");
    expect(body.data.openAmountCents).toBe(25_000);
    expect(body.data.freshness).toBe("fresh");
  });

  it("REQ-18A-1: the financial summary of an order that is not the customer's own is a 404", async () => {
    const result = await request(
      "GET",
      "/00000000-0000-4000-8000-000000000000/financial-summary",
    );
    expect(result.status).toBe(404);
  });

  it("the customer approves its own sent quote: 200, quote approved, order moves, e-mail queued", async () => {
    const result = await request(
      "POST",
      `/${world.order.publicId}/quotes/${world.quoteId}/approve`,
      { acceptedTerms: true },
    );

    expect(result.status).toBe(200);
    expect(result.json).toEqual({ ok: true });
    expect(await quoteStatus(world.quoteId)).toBe("approved");
    const [order] = await db
      .select({ status: serviceOrder.status })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, world.order.id));
    expect(order?.status).toBe("quote_approved");
    const outbox = await db
      .select({
        eventKey: serviceOrderEmailOutbox.eventKey,
        payload: serviceOrderEmailOutbox.payload,
      })
      .from(serviceOrderEmailOutbox)
      .where(eq(serviceOrderEmailOutbox.serviceOrderId, world.order.id));
    const approved = outbox.filter(
      (row) => row.eventKey === `quote_approved:${world.quoteId}`,
    );
    expect(approved).toHaveLength(1);
    expect(approved[0]?.payload).toMatchObject({
      serviceOrderId: world.order.id,
      quoteId: world.quoteId,
    });
    expect(approved[0]?.payload).toHaveProperty("customerName");
  });

  it("the customer rejects its own sent quote: 200, quote rejected with the reason, order moves", async () => {
    const result = await request(
      "POST",
      `/${world.order.publicId}/quotes/${world.quoteId}/reject`,
      { rejectionReason: "Fora do orçamento" },
    );

    expect(result.status).toBe(200);
    expect(result.json).toEqual({ ok: true });
    const [quote] = await db
      .select({
        status: serviceOrderQuote.status,
        reason: serviceOrderQuote.rejectionReason,
      })
      .from(serviceOrderQuote)
      .where(eq(serviceOrderQuote.id, world.quoteId));
    expect(quote).toEqual({ status: "rejected", reason: "Fora do orçamento" });
    const outbox = await db
      .select({
        eventKey: serviceOrderEmailOutbox.eventKey,
        payload: serviceOrderEmailOutbox.payload,
      })
      .from(serviceOrderEmailOutbox)
      .where(eq(serviceOrderEmailOutbox.serviceOrderId, world.order.id));
    const rejected = outbox.filter(
      (row) => row.eventKey === `quote_rejected:${world.quoteId}`,
    );
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.payload).toMatchObject({
      serviceOrderId: world.order.id,
      quoteId: world.quoteId,
      rejectionReason: "Fora do orçamento",
    });
    const [order] = await db
      .select({ status: serviceOrder.status })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, world.order.id));
    expect(order?.status).toBe("quote_rejected");
  });

  it("QA-008: the lab's inbox hears that the customer approved or rejected a quote, outside the request", async () => {
    await seedExtraMember({
      orgId: world.ctx.labOrgId,
      userId: "lab-admin-sa",
      role: "admin",
    });

    const result = await request(
      "POST",
      `/${world.order.publicId}/quotes/${world.quoteId}/reject`,
      { rejectionReason: "Fora do orçamento" },
    );
    expect(result.status).toBe(200);

    await vi.waitFor(
      async () => {
        const rows = await db
          .select({
            recipient: notification.recipientUserId,
            type: notification.type,
            content: notification.content,
            actionUrl: notification.actionUrl,
          })
          .from(notification)
          .where(eq(notification.organizationId, world.ctx.labOrgId));
        expect(rows).toEqual([
          {
            recipient: "lab-admin-sa",
            type: "SERVICE_ORDER_QUOTE_REJECTED",
            content: {
              key: "service_order.quote_rejected",
              customerName: "Cliente SA",
              serviceOrderNumber: "OS-SA-1",
              reason: "Fora do orçamento",
            },
            actionUrl: `/dashboard/service-orders/${world.order.publicId}`,
          },
        ]);
      },
      { timeout: 15_000 },
    );
  });

  it("rejecting without a reason queues the e-mail with a null reason", async () => {
    const result = await request(
      "POST",
      `/${world.order.publicId}/quotes/${world.quoteId}/reject`,
      {},
    );

    expect(result.status).toBe(200);
    const [row] = await db
      .select({ payload: serviceOrderEmailOutbox.payload })
      .from(serviceOrderEmailOutbox)
      .where(
        eq(serviceOrderEmailOutbox.eventKey, `quote_rejected:${world.quoteId}`),
      );
    expect(row?.payload).toMatchObject({ rejectionReason: null });
  });

  it("another customer of the same laboratory cannot decide this quote: 404, the quote stays sent and nothing is queued", async () => {
    await seedPortalCustomer({
      labOrgId: world.ctx.labOrgId,
      portalUserId: "user-sb",
      customerName: "Cliente SB",
    });
    loginAsPortal({ userId: "user-sb" });

    const approve = await request(
      "POST",
      `/${world.order.publicId}/quotes/${world.quoteId}/approve`,
      { acceptedTerms: true },
    );
    const reject = await request(
      "POST",
      `/${world.order.publicId}/quotes/${world.quoteId}/reject`,
      { rejectionReason: "Não é meu" },
    );

    expect(approve.status).toBe(404);
    expect(reject.status).toBe(404);
    expect(await quoteStatus(world.quoteId)).toBe("sent");
    expect(await db.select().from(serviceOrderEmailOutbox)).toEqual([]);
  });

  it("a quote that was already decided answers 409 and stays as it was", async () => {
    await request(
      "POST",
      `/${world.order.publicId}/quotes/${world.quoteId}/approve`,
      { acceptedTerms: true },
    );
    const again = await request(
      "POST",
      `/${world.order.publicId}/quotes/${world.quoteId}/reject`,
      { rejectionReason: "Mudei de ideia" },
    );

    expect(again.status).toBe(409);
    expect(await quoteStatus(world.quoteId)).toBe("approved");
  });
});
