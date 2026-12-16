import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  customer,
  serviceOrder,
  serviceOrderAssetSnapshot,
  serviceOrderDeliveryDocument,
  serviceOrderExecution,
  serviceOrderIntakeDocument,
  serviceOrderQuote,
  serviceOrderQuoteItem,
  serviceOrderSettings,
  serviceOrderTag,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { withStatusRepair } from "./state-fixtures";
import { seedCustomerTaxId } from "./seed";

const EPOCH = new Date("2026-01-01T00:00:00.000Z");

export type SeededServiceOrder = {
  serviceOrderId: number;
  serviceOrderNumber: string;
  customerId: number;
  assetId: number;
  customerName: string;
  assetName: string;
};

export async function seedServiceOrder(params: {
  organizationId: string;
  unitId: number;
  userId: string;
  serviceOrderNumber: string;
  customerName: string;
  assetName: string;
  intakeTerms?: string;
}): Promise<SeededServiceOrder> {
  const [customerRow] = await db
    .insert(customer)
    .values({
      name: params.customerName,
      phone: "+55 11 4002-8922",
      email: `${params.serviceOrderNumber.toLowerCase()}@cliente.test`,
      labOrganizationId: params.organizationId,
      createdAt: EPOCH,
    })
    .returning();
  if (!customerRow) throw new Error("seedServiceOrder: customer insert failed");
  await seedCustomerTaxId({
    organizationId: params.organizationId,
    customerId: customerRow.id,
    value: "98765432000155",
  });

  const [assetTypeRow] = await db
    .insert(assetType)
    .values({
      name: `Tipo ${params.serviceOrderNumber}`,
      slug: `tipo-${params.serviceOrderNumber.toLowerCase()}`,
      definition: [],
      createdAt: EPOCH,
    })
    .returning();
  if (!assetTypeRow)
    throw new Error("seedServiceOrder: assetType insert failed");

  const [assetRow] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.unitId,
        customerId: customerRow.id,
        labOrganizationId: params.organizationId,
        assetTypeId: assetTypeRow.id,
        name: params.assetName,
        serialNumber: `SN-${params.serviceOrderNumber}`,
        tag: `TAG-${params.serviceOrderNumber}`,
        manufacturer: "Fabricante Teste",
        model: "MOD-200",
        createdAt: EPOCH,
      })
      .returning(),
  );
  if (!assetRow) throw new Error("seedServiceOrder: asset insert failed");

  const [orderRow] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrder)
      .values({
        organizationId: params.organizationId,
        unitId: params.unitId,
        serviceOrderNumber: params.serviceOrderNumber,
        customerId: customerRow.id,
        assetId: assetRow.id,
        openedByUserId: params.userId,
        claimedDefect: "Não liga",
        intakeCondition: "Riscos na carcaça",
        openedAt: EPOCH,
        createdAt: EPOCH,
      })
      .returning(),
  );
  if (!orderRow)
    throw new Error("seedServiceOrder: service_order insert failed");

  await db.insert(serviceOrderAssetSnapshot).values({
    organizationId: params.organizationId,
    serviceOrderId: orderRow.id,
    assetId: assetRow.id,
    assetName: params.assetName,
    assetType: assetTypeRow.name,
    manufacturer: "Fabricante Teste",
    model: "MOD-200",
    serialNumber: `SN-${params.serviceOrderNumber}`,
    patrimonyNumber: `PAT-${params.serviceOrderNumber}`,
    createdAt: EPOCH,
  });

  if (params.intakeTerms !== undefined) {
    await db.insert(serviceOrderSettings).values({
      organizationId: params.organizationId,
      defaultIntakeTerms: params.intakeTerms,
    });
  }

  return {
    serviceOrderId: orderRow.id,
    serviceOrderNumber: params.serviceOrderNumber,
    customerId: customerRow.id,
    assetId: assetRow.id,
    customerName: params.customerName,
    assetName: params.assetName,
  };
}

async function organizationOfServiceOrder(
  serviceOrderId: number,
): Promise<string> {
  const [row] = await db
    .select({ organizationId: serviceOrder.organizationId })
    .from(serviceOrder)
    .where(eq(serviceOrder.id, serviceOrderId))
    .limit(1);
  if (!row) throw new Error(`service order ${serviceOrderId} is not seeded`);
  return row.organizationId;
}

export async function seedIntakeDocument(params: {
  serviceOrderId: number;
  serviceOrderNumber: string;
}): Promise<{ documentId: number }> {
  const [row] = await db
    .insert(serviceOrderIntakeDocument)
    .values({
      organizationId: await organizationOfServiceOrder(params.serviceOrderId),
      serviceOrderId: params.serviceOrderId,
      documentNumber: `${params.serviceOrderNumber}/REC`,
      version: 1,
      type: "combined",
      createdAt: EPOCH,
    })
    .returning();
  if (!row) throw new Error("seedIntakeDocument: insert failed");
  return { documentId: row.id };
}

export async function seedTag(params: {
  serviceOrderId: number;
  serviceOrderNumber: string;
}): Promise<{ tagId: number; tagNumber: string }> {
  const tagNumber = `${params.serviceOrderNumber}-TAG`;
  const [row] = await db
    .insert(serviceOrderTag)
    .values({
      organizationId: await organizationOfServiceOrder(params.serviceOrderId),
      serviceOrderId: params.serviceOrderId,
      tagNumber,
      createdAt: EPOCH,
    })
    .returning();
  if (!row) throw new Error("seedTag: insert failed");
  return { tagId: row.id, tagNumber };
}

export async function seedQuote(params: {
  serviceOrderId: number;
  serviceOrderNumber: string;
  userId: string;
}): Promise<{ quoteId: number; quoteNumber: string }> {
  const quoteNumber = `${params.serviceOrderNumber}-ORC`;
  const organizationId = await organizationOfServiceOrder(
    params.serviceOrderId,
  );
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrderQuote)
      .values({
        organizationId,
        serviceOrderId: params.serviceOrderId,
        quoteNumber,
        version: 1,
        status: "draft",
        subtotalServicesCents: 10000,
        subtotalPartsCents: 5000,
        totalCents: 15000,
        paymentTerms: "À vista",
        createdByUserId: params.userId,
        createdAt: EPOCH,
      })
      .returning(),
  );
  if (!row) throw new Error("seedQuote: insert failed");

  await db.insert(serviceOrderQuoteItem).values([
    {
      organizationId,
      quoteId: row.id,
      type: "service",
      description: "Mão de obra de reparo",
      quantity: 1,
      unit: "un",
      unitPriceCents: 10000,
      totalPriceCents: 10000,
      sortOrder: 0,
      createdAt: EPOCH,
    },
    {
      organizationId,
      quoteId: row.id,
      type: "part",
      description: "Peça de reposição",
      quantity: 1,
      unit: "un",
      unitPriceCents: 5000,
      totalPriceCents: 5000,
      sortOrder: 1,
      createdAt: EPOCH,
    },
  ]);

  return { quoteId: row.id, quoteNumber };
}

export async function seedDeliveryDocument(params: {
  serviceOrderId: number;
  serviceOrderNumber: string;
  userId: string;
}): Promise<{ documentId: number; documentNumber: string }> {
  const documentNumber = `${params.serviceOrderNumber}-ENT`;
  const organizationId = await organizationOfServiceOrder(
    params.serviceOrderId,
  );
  const [row] = await db
    .insert(serviceOrderDeliveryDocument)
    .values({
      organizationId,
      serviceOrderId: params.serviceOrderId,
      documentNumber,
      version: 1,
      createdAt: EPOCH,
    })
    .returning();
  if (!row) throw new Error("seedDeliveryDocument: insert failed");

  await db.insert(serviceOrderExecution).values({
    organizationId,
    serviceOrderId: params.serviceOrderId,
    startedByUserId: params.userId,
    finishedAt: EPOCH,
    finishedByUserId: params.userId,
    servicePerformed: "Reparo concluído",
    result: "repaired",
    createdAt: EPOCH,
  });

  return { documentId: row.id, documentNumber };
}
