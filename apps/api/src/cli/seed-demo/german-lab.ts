import { systemDb as ownerDb } from "@calibra-facil/db";
import {
  asset,
  assetType,
  billingDocument,
  customer,
  partyIdentifier,
} from "@calibra-facil/db/schema";
import { and, desc, eq } from "drizzle-orm";

import { numberField, recordOf, stringField } from "./api";
import type { SeedContext } from "./context";
import { calendarDay } from "./dates";
import { GERMAN_LAB } from "./labs";

const DAY_MS = 86_400_000;
const LAB = GERMAN_LAB.id;

type GermanCustomer = {
  code: string;
  name: string;
  vatId: string;
  email: string;
  phone: string;
  buyerReference: string;
  address: {
    postalCode: string;
    street: string;
    number: string;
    city: string;
    subdivision: string;
  };
  instruments: ReadonlyArray<{
    tag: string;
    typeSlug: string;
    name: string;
    manufacturer: string;
    model: string;
    serialNumber: string;
    dueInDays: number;
    intervalMonths: number;
    baseMeasurementUnit?: "g";
    specifications: Record<string, string | number>;
  }>;
  invoice: ReadonlyArray<{
    description: string;
    quantity: number;
    unitPriceCents: number;
  }>;
};

const CUSTOMERS: readonly GermanCustomer[] = [
  {
    code: "PBW",
    name: "Präzisionsteile Bergisch GmbH",
    vatId: "DE295734189",
    email: "qualitaet@praezisionsteile-bergisch.example",
    phone: "+49 202 555 1840",
    buyerReference: "4500017720",
    address: {
      postalCode: "42103",
      street: "Friedrich-Engels-Allee",
      number: "212",
      city: "Wuppertal",
      subdivision: "DE-NW",
    },
    instruments: [
      {
        tag: "PBW-MS-014",
        typeSlug: "paquimetro",
        name: "Digitaler Messschieber Mitutoyo 500-196-30",
        manufacturer: "Mitutoyo",
        model: "500-196-30",
        serialNumber: "B21047731",
        specifications: {
          capacity: 150,
          resolution: 0.01,
          instrumentType: "Digital",
        },
        dueInDays: -9,
        intervalMonths: 12,
      },
      {
        tag: "PBW-MS-015",
        typeSlug: "paquimetro",
        name: "Digitaler Messschieber Mitutoyo 500-196-30",
        manufacturer: "Mitutoyo",
        model: "500-196-30",
        serialNumber: "B21047735",
        specifications: {
          capacity: 150,
          resolution: 0.01,
          instrumentType: "Digital",
        },
        dueInDays: 12,
        intervalMonths: 12,
      },
      {
        tag: "PBW-DM-003",
        typeSlug: "torquimetro",
        name: "Drehmomentschlüssel Hazet 5122-2CT",
        manufacturer: "Hazet",
        model: "5122-2CT",
        serialNumber: "HZ8830412",
        specifications: {
          rangeMin: 40,
          rangeMax: 200,
          instrumentType: "Estalo",
          driveSize: '1/2"',
        },
        dueInDays: 64,
        intervalMonths: 12,
      },
    ],
    invoice: [
      {
        description: "Kalibrierung Digitaler Messschieber (DAkkS)",
        quantity: 3,
        unitPriceCents: 4_850,
      },
      {
        description: "Kalibrierung Drehmomentschlüssel bis 200 N·m",
        quantity: 1,
        unitPriceCents: 9_400,
      },
    ],
  },
  {
    code: "RME",
    name: "Rheinische Molkerei eG",
    vatId: "DE406182733",
    email: "labor@rheinische-molkerei.example",
    phone: "+49 228 555 0312",
    buyerReference: "PO-2026-0918",
    address: {
      postalCode: "53117",
      street: "Am Römerkastell",
      number: "6",
      city: "Bonn",
      subdivision: "DE-NW",
    },
    instruments: [
      {
        tag: "RME-WG-001",
        typeSlug: "balanca-digital",
        name: "Analysenwaage Sartorius Quintix 224-1S",
        manufacturer: "Sartorius",
        model: "Quintix 224-1S",
        serialNumber: "0037291045",
        dueInDays: 5,
        intervalMonths: 12,
        baseMeasurementUnit: "g",
        specifications: {
          capacity: 220,
          resolution: 0.0001,
          repeatability: 0.0001,
          linearity: 0.0002,
        },
      },
      {
        tag: "RME-TH-007",
        typeSlug: "termometro-digital",
        name: "Einstichthermometer Testo 104",
        manufacturer: "Testo",
        model: "104",
        serialNumber: "61804417",
        specifications: { rangeMin: -50, rangeMax: 250, resolution: 0.1 },
        dueInDays: -23,
        intervalMonths: 6,
      },
      {
        tag: "RME-PI-012",
        typeSlug: "pipeta",
        name: "Kolbenhubpipette Eppendorf Research plus 100–1000 µL",
        manufacturer: "Eppendorf",
        model: "Research plus",
        serialNumber: "L09873Q",
        specifications: {
          volumeMin: 100,
          volumeMax: 1000,
          channelCount: "1",
          volumeType: "Variável",
        },
        dueInDays: 140,
        intervalMonths: 12,
      },
    ],
    invoice: [
      {
        description: "Kalibrierung Analysenwaage vor Ort",
        quantity: 1,
        unitPriceCents: 16_500,
      },
      {
        description: "Kalibrierung Einstichthermometer (3 Punkte)",
        quantity: 2,
        unitPriceCents: 6_200,
      },
    ],
  },
];

function payload(body: unknown): Record<string, unknown> {
  const record = recordOf(body, "response");
  return recordOf(record.data ?? record, "data");
}

async function ensureCustomer(
  ctx: SeedContext,
  entry: GermanCustomer,
): Promise<number> {
  const [existing] = await ownerDb
    .select({ id: customer.id })
    .from(customer)
    .innerJoin(
      partyIdentifier,
      and(
        eq(partyIdentifier.customerId, customer.id),
        eq(partyIdentifier.ownerKind, "customer"),
      ),
    )
    .where(
      and(
        eq(customer.labOrganizationId, LAB),
        eq(partyIdentifier.value, entry.vatId),
      ),
    )
    .limit(1);
  if (existing) return existing.id;
  const created = await ctx.api.call("owner", "POST", "/api/customers", {
    name: entry.name,
    tradeName: entry.name,
    identifiers: [{ scheme: "EU_VAT", value: entry.vatId, isPrimary: true }],
    country: "DE",
    phone: entry.phone,
    address: entry.address,
  });
  const id = numberField(created, "id");
  await ownerDb
    .update(customer)
    .set({ email: entry.email, buyerReference: entry.buyerReference })
    .where(eq(customer.id, id));
  return id;
}

async function ensureInstruments(
  ctx: SeedContext,
  entry: GermanCustomer,
  customerId: number,
  typeIds: Map<string, number>,
): Promise<void> {
  for (const item of entry.instruments) {
    const [existing] = await ownerDb
      .select({ id: asset.id })
      .from(asset)
      .where(and(eq(asset.labOrganizationId, LAB), eq(asset.tag, item.tag)))
      .limit(1);
    if (existing) continue;
    const assetTypeId = typeIds.get(item.typeSlug);
    if (!assetTypeId) throw new Error(`Unknown asset type ${item.typeSlug}`);
    const created = await ctx.api.call("owner", "POST", "/api/assets", {
      customerId,
      assetTypeId,
      name: item.name,
      manufacturer: item.manufacturer,
      model: item.model,
      serialNumber: item.serialNumber,
      tag: item.tag,
      status: "ACTIVE",
      baseMeasurementUnit: item.baseMeasurementUnit ?? null,
      specifications: item.specifications,
    });
    const next = new Date(ctx.now.getTime() + item.dueInDays * DAY_MS);
    const last = new Date(next.getTime());
    last.setUTCMonth(last.getUTCMonth() - item.intervalMonths);
    await ownerDb
      .update(asset)
      .set({
        calibrationIntervalMonths: item.intervalMonths,
        intervalSetBy: "customer_confirmed",
        intervalSetAt: last,
        intervalRationale:
          "Intervall gemäß Prüfmittelüberwachung des Kunden (ISO 10012).",
        lastCalibrationDate: last,
        nextCalibrationDate: next,
      })
      .where(eq(asset.id, numberField(created, "id")));
  }
}

async function invoiceFromServiceOrder(
  ctx: SeedContext,
  entry: GermanCustomer,
  customerId: number,
): Promise<number> {
  const [first] = entry.instruments;
  const [instrument] = first
    ? await ownerDb
        .select({ id: asset.id })
        .from(asset)
        .where(and(eq(asset.labOrganizationId, LAB), eq(asset.tag, first.tag)))
        .limit(1)
    : [];
  if (!instrument) throw new Error(`${entry.name} has no instrument`);
  const technicianId = GERMAN_LAB.people.technician.userId;
  const order = payload(
    await ctx.api.call("owner", "POST", "/api/service-orders", {
      customerId,
      assetId: instrument.id,
      intakeType: "counter",
      priority: "normal",
      claimedDefect: `Kalibrierauftrag ${entry.buyerReference}: Prüfmittel gemäß Bestellung kalibrieren.`,
      intakeCondition: "Prüfmittel sauber und vollständig angeliefert.",
      accessories: "Transportkoffer",
      deliveryMethod: "pickup_at_lab",
      clientContactSnapshot: {
        name: entry.name,
        email: entry.email,
        phone: entry.phone,
      },
    }),
  );
  const base = `/api/service-orders/${numberField(order, "id")}`;
  await ctx.api.call("owner", "POST", `${base}/assign-technician`, {
    technicianId,
  });
  await ctx.api.call("technician", "POST", `${base}/evaluations`, {
    diagnosis: "Prüfmittel funktionsfähig; Kalibrierung ohne Justage möglich.",
    recommendedAction: "repair",
    requiresQuote: true,
    requiresClientApproval: true,
    calibrationRecommended: false,
  });
  const quote = payload(
    await ctx.api.call("owner", "POST", `${base}/quotes`, {
      validUntil: new Date(ctx.now.getTime() + 30 * DAY_MS).toISOString(),
      paymentTerms: "Zahlbar innerhalb von 30 Tagen ohne Abzug.",
      deliveryEstimate: "5 Arbeitstage nach Auftragseingang.",
      clientMessage: "Angebot gemäß Ihrer Bestellung.",
      items: entry.invoice.map((line) => ({
        type: "service",
        description: line.description,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        unit: "Stk",
        taxable: true,
        optional: false,
      })),
    }),
  );
  const quoteId = numberField(quote, "id");
  await ctx.api.call("owner", "POST", `${base}/quotes/${quoteId}/send`, {});
  await ctx.api.call(
    "owner",
    "POST",
    `${base}/quotes/${quoteId}/approve-manually`,
    {
      approvedByName: entry.name,
      manualApprovalEvidenceType: "email",
      manualApprovalEvidenceText: `Bestellung ${entry.buyerReference} per E-Mail erhalten.`,
    },
  );
  await ctx.api.call("technician", "POST", `${base}/execution/start`, {
    notes: "Kalibrierung begonnen.",
  });
  await ctx.api.call("technician", "POST", `${base}/execution/finish`, {
    servicePerformed: "Prüfmittel kalibriert; Kalibrierscheine ausgestellt.",
    result: "repaired",
    calibrationRequiredAfterRepair: false,
  });
  await ctx.api.call("owner", "PATCH", base, { status: "ready_for_pickup" });
  await ctx.api.call("owner", "POST", `${base}/deliver`, {
    deliveryMethod: "pickup_at_lab",
    deliveredToName: entry.name,
  });
  await ctx.api.call("owner", "POST", `${base}/close`, {
    closingReason: "completed_repaired",
    createBillingDocument: true,
    dueDate: calendarDay(new Date(ctx.now.getTime() + 30 * DAY_MS)),
  });
  const [document] = await ownerDb
    .select({ id: billingDocument.id })
    .from(billingDocument)
    .where(
      and(
        eq(billingDocument.organizationId, LAB),
        eq(billingDocument.customerId, customerId),
      ),
    )
    .orderBy(desc(billingDocument.id))
    .limit(1);
  if (!document) throw new Error(`No invoice for ${entry.name}`);
  return document.id;
}

async function issue(ctx: SeedContext, documentId: number): Promise<string> {
  await ctx.api.call("owner", "PUT", `/api/finance/documents/${documentId}`, {
    resetTaxes: true,
  });
  const issued = payload(
    await ctx.api.call(
      "owner",
      "POST",
      `/api/finance/documents/${documentId}/issue`,
      {},
    ),
  );
  return stringField(issued, "documentNumber");
}

export async function seedGermanLab(ctx: SeedContext): Promise<void> {
  for (const actor of ["owner", "reviewer", "technician"] as const) {
    await ctx.api.call(actor, "GET", "/api/customers");
  }
  const types = await ownerDb
    .select({ id: assetType.id, slug: assetType.slug })
    .from(assetType);
  const typeIds = new Map(types.map((row) => [row.slug, row.id]));

  const ids = new Map<string, number>();
  for (const entry of CUSTOMERS) {
    const id = await ensureCustomer(ctx, entry);
    ids.set(entry.code, id);
    await ensureInstruments(ctx, entry, id, typeIds);
  }
  ctx.log(`  customers and instruments: ${CUSTOMERS.length} customers`);

  const [existing] = await ownerDb
    .select({ id: billingDocument.id })
    .from(billingDocument)
    .where(eq(billingDocument.organizationId, LAB))
    .limit(1);
  if (existing) return;

  const [credited, open] = CUSTOMERS;
  const creditedId = credited && ids.get(credited.code);
  const openId = open && ids.get(open.code);
  if (!credited || !open || !creditedId || !openId) {
    throw new Error("German customers missing");
  }

  const invoiceId = await invoiceFromServiceOrder(ctx, credited, creditedId);
  const invoiceNumber = await issue(ctx, invoiceId);
  const detail = payload(
    await ctx.api.call("owner", "GET", `/api/finance/documents/${invoiceId}`),
  );
  const items = Array.isArray(detail.items) ? detail.items : [];
  const caliper = items[0];
  if (!caliper) throw new Error("German invoice has no lines");
  const note = payload(
    await ctx.api.call(
      "owner",
      "POST",
      `/api/finance/documents/${invoiceId}/credit-notes`,
      {
        scope: "partial",
        lines: [{ itemId: numberField(caliper, "id"), quantity: 1 }],
        reasonCode: "service_not_performed",
        reason:
          "Ein Messschieber wurde wegen eines gebrochenen Messschnabels nicht kalibriert.",
      },
    ),
  );
  const issuedNote = payload(
    await ctx.api.call(
      "owner",
      "POST",
      `/api/finance/credit-notes/${numberField(note, "id")}/issue`,
      {},
    ),
  );
  ctx.log(
    `  invoice ${invoiceNumber} with credit note ${String(issuedNote.creditNoteNumber)}`,
  );

  const openInvoice = await invoiceFromServiceOrder(ctx, open, openId);
  ctx.log(`  invoice ${await issue(ctx, openInvoice)} open`);
}
