import { beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { eq } from "drizzle-orm";
import { financeEndpoints } from "@calibra-facil/contracts";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  billingDocumentItem,
  billingDocumentTaxLine,
  customer,
  organization,
  partyIdentifier,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import { financeRouter } from "./index";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };

async function parsedBody<TSchema extends z.ZodType>(
  response: Response,
  schema: TSchema,
  expectedStatus = 200,
): Promise<z.output<TSchema>> {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(expectedStatus);
  const result = schema.safeParse(body);
  expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  return schema.parse(body);
}

function send(method: "POST" | "PUT" | "DELETE", path: string, body?: unknown) {
  return financeRouter.request(path, {
    method,
    headers: JSON_HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function seedLab(tag: string, country: string, vat: string | null) {
  const lab = await seedOrg({ orgId: `org-tax-${tag}`, role: "admin" });
  await db
    .update(organization)
    .set({ country })
    .where(eq(organization.id, lab.orgId));
  if (vat) {
    await db.insert(partyIdentifier).values({
      organizationId: lab.orgId,
      ownerKind: "organization",
      scheme: "EU_VAT",
      value: vat,
      display: vat,
      issuingCountry: country,
      isPrimary: true,
      validationState: "valid",
    });
  }
  return lab;
}

async function seedBuyer(
  labOrganizationId: string,
  country: string,
  vat: string | null,
) {
  const customerId = await seedCustomer({
    labOrganizationId,
    name: `Buyer ${country}`,
  });
  await db.update(customer).set({ country }).where(eq(customer.id, customerId));
  if (vat) {
    await db.insert(partyIdentifier).values({
      organizationId: labOrganizationId,
      ownerKind: "customer",
      customerId,
      scheme: "EU_VAT",
      value: vat,
      display: vat,
      issuingCountry: country,
      isPrimary: true,
      validationState: "valid",
    });
  }
  return customerId;
}

async function seedDraft(params: {
  organizationId: string;
  unitId: number;
  userId: string;
  customerId: number;
  currency: string;
  amounts: number[];
}) {
  const subtotal = params.amounts.reduce((sum, amount) => sum + amount, 0);
  const [document] = await db
    .insert(billingDocument)
    .values({
      organizationId: params.organizationId,
      customerId: params.customerId,
      unitId: params.unitId,
      dueDate: new Date("2027-01-31T00:00:00.000Z"),
      currency: params.currency,
      subtotalCents: subtotal,
      totalCents: subtotal,
      createdBy: params.userId,
      updatedBy: params.userId,
    })
    .returning({ id: billingDocument.id });
  if (!document) throw new Error("seed: billing document insert failed");
  const items = await db
    .insert(billingDocumentItem)
    .values(
      params.amounts.map((amount, index) => ({
        organizationId: params.organizationId,
        documentId: document.id,
        description: `Calibration ${index + 1}`,
        quantity: 1,
        unitPriceCents: amount,
        totalCents: amount,
        sortOrder: index,
      })),
    )
    .returning({ id: billingDocumentItem.id });
  return { id: document.id, itemIds: items.map((item) => item.id) };
}

describe("tax-aware billing documents", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("applies the default reverse charge, lets the user switch an item to domestic VAT, and freezes everything on issue", async () => {
    const lab = await seedLab("fr", "FR", "FR44732829320");
    const customerId = await seedBuyer(lab.orgId, "DE", "DE136695976");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const draft = await seedDraft({
      organizationId: lab.orgId,
      unitId: lab.unitId,
      userId: lab.userId,
      customerId,
      currency: "EUR",
      amounts: [12000, 8000],
    });

    const reset = await parsedBody(
      await send("PUT", `/documents/${draft.id}`, {
        resetTaxes: true,
        discountCents: 2000,
      }),
      financeEndpoints.updateDocument.response,
    );
    expect(reset.data.taxTreatment).toBe("reverse_charge");
    expect(reset.data.taxCents).toBe(0);
    expect(reset.data.totalCents).toBe(18000);
    expect(reset.data.taxSummary).toEqual([
      {
        taxType: "VAT",
        category: "reverse_charge",
        ratePercent: "0",
        jurisdiction: "DE",
        baseCents: 18000,
        taxCents: 0,
      },
    ]);
    expect(reset.data.taxCodes.map((code) => code.id)).toContain(
      "VAT:standard:20@FR",
    );

    const switched = await parsedBody(
      await send("PUT", `/documents/${draft.id}`, {
        discountCents: 2000,
        items: [
          {
            id: draft.itemIds[0],
            description: "Calibration 1",
            quantity: 1,
            unitPriceCents: 12000,
            taxes: [
              {
                taxType: "VAT",
                category: "standard",
                ratePercent: "20",
                jurisdiction: "FR",
              },
            ],
          },
        ],
      }),
      financeEndpoints.updateDocument.response,
    );
    expect(switched.data.taxTreatment).toBe("domestic");
    expect(switched.data.items[0]?.taxes[0]?.baseCents).toBe(10800);
    expect(switched.data.taxCents).toBe(2160);
    expect(switched.data.totalCents).toBe(20160);

    const refused = await send("PUT", `/documents/${draft.id}`, {
      items: [
        {
          id: draft.itemIds[1],
          description: "Calibration 2",
          quantity: 1,
          unitPriceCents: 8000,
          taxes: [
            {
              taxType: "GST",
              category: "standard",
              ratePercent: "5",
              jurisdiction: "CA",
            },
          ],
        },
      ],
    });
    expect(refused.status).toBe(400);

    await db
      .update(customer)
      .set({ name: "Kunde Messtechnik GmbH", tradeName: "Kunde" })
      .where(eq(customer.id, customerId));
    const issued = await parsedBody(
      await send("POST", `/documents/${draft.id}/issue`),
      financeEndpoints.issueDocument.response,
    );
    expect(issued.data.status).toBe("ISSUED");
    expect(
      issued.data.sellerSnapshot?.identifiers.map((row) => row.value),
    ).toEqual(["FR44732829320"]);
    expect(
      issued.data.buyerSnapshot?.identifiers.map((row) => row.value),
    ).toEqual(["DE136695976"]);
    expect(issued.data.buyerSnapshot).toMatchObject({
      version: 2,
      name: "Kunde Messtechnik GmbH",
      legalName: "Kunde Messtechnik GmbH",
      tradeName: "Kunde",
    });
    expect(issued.data.sellerSnapshot).toMatchObject({
      version: 2,
      tradeName: null,
    });
    expect(issued.data.legalMentions.map((mention) => mention.key)).toEqual([
      "reverse_charge",
      "fr_operation_category",
      "fr_no_early_payment_discount",
      "fr_late_payment",
    ]);
    const [installment] = await db
      .select({ amountCents: receivableInstallment.amountCents })
      .from(receivableInstallment)
      .where(eq(receivableInstallment.documentId, draft.id));
    expect(installment?.amountCents).toBe(20160);

    await db
      .update(partyIdentifier)
      .set({ value: "DE999999999", display: "DE999999999" })
      .where(eq(partyIdentifier.customerId, customerId));
    await db
      .update(customer)
      .set({ name: "Renamed GmbH", tradeName: "Renamed" })
      .where(eq(customer.id, customerId));
    const later = await parsedBody(
      await financeRouter.request(`/documents/${draft.id}`),
      financeEndpoints.getDocument.response,
    );
    expect(later.data.buyerSnapshot?.identifiers[0]?.value).toBe("DE136695976");
    expect(later.data.buyerSnapshot).toMatchObject({
      legalName: "Kunde Messtechnik GmbH",
      tradeName: "Kunde",
    });
  });

  it("refuses to issue a UK invoice in euros until the sterling exchange rate is given", async () => {
    const lab = await seedOrg({ orgId: "org-tax-gb", role: "admin" });
    await db
      .update(organization)
      .set({ country: "GB" })
      .where(eq(organization.id, lab.orgId));
    const customerId = await seedBuyer(lab.orgId, "GB", null);
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const draft = await seedDraft({
      organizationId: lab.orgId,
      unitId: lab.unitId,
      userId: lab.userId,
      customerId,
      currency: "EUR",
      amounts: [10000],
    });

    const reset = await parsedBody(
      await send("PUT", `/documents/${draft.id}`, { resetTaxes: true }),
      financeEndpoints.updateDocument.response,
    );
    expect(reset.data.taxCents).toBe(2000);
    expect(reset.data.taxCurrency).toBe("GBP");
    expect(reset.data.taxWarnings).toContain("tax_currency_rate_missing");

    const refused = await send("POST", `/documents/${draft.id}/issue`);
    expect(refused.status).toBe(400);

    const rated = await parsedBody(
      await send("PUT", `/documents/${draft.id}`, {
        taxCurrencyRate: "0.8541",
        taxCurrencyRateSource: "HMRC period rate",
      }),
      financeEndpoints.updateDocument.response,
    );
    expect(rated.data.taxCurrencyTaxCents).toBe(1708);
    const issued = await parsedBody(
      await send("POST", `/documents/${draft.id}/issue`),
      financeEndpoints.issueDocument.response,
    );
    expect(issued.data.taxCurrencyRate).toBe("0.8541");
  });

  it("leaves a Brazilian document without any tax line", async () => {
    const lab = await seedOrg({ orgId: "org-tax-br", role: "admin" });
    const customerId = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Cliente BR",
    });
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const draft = await seedDraft({
      organizationId: lab.orgId,
      unitId: lab.unitId,
      userId: lab.userId,
      customerId,
      currency: "BRL",
      amounts: [15000],
    });
    const reset = await parsedBody(
      await send("PUT", `/documents/${draft.id}`, {
        resetTaxes: true,
        discountCents: 1000,
      }),
      financeEndpoints.updateDocument.response,
    );
    expect(reset.data.taxTreatment).toBe("none");
    expect(reset.data.totalCents).toBe(14000);
    expect(reset.data.taxCodes.map((code) => code.id)).toEqual(["none"]);
    const lines = await db
      .select()
      .from(billingDocumentTaxLine)
      .where(eq(billingDocumentTaxLine.documentId, draft.id));
    expect(lines).toEqual([]);
  });

  it("keeps the lab's tax registrations and mention wording", async () => {
    const lab = await seedOrg({ orgId: "org-tax-ca", role: "admin" });
    await db
      .update(organization)
      .set({ country: "CA" })
      .where(eq(organization.id, lab.orgId));
    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    const created = await parsedBody(
      await send("POST", "/tax-settings/registrations", {
        country: "CA",
        subdivision: "CA-QC",
        taxType: "QST",
        registrationNumber: "1234567890TQ0001",
      }),
      financeEndpoints.createTaxRegistration.response,
      201,
    );
    expect(created.data.registrations).toHaveLength(1);
    const duplicate = await send("POST", "/tax-settings/registrations", {
      country: "CA",
      subdivision: "CA-QC",
      taxType: "QST",
    });
    expect(duplicate.status).toBe(409);
    const wrongType = await send("POST", "/tax-settings/registrations", {
      country: "CA",
      taxType: "VAT",
    });
    expect(wrongType.status).toBe(400);

    const mentions = await parsedBody(
      await send("PUT", "/tax-settings/mentions", {
        mentions: { zero_rated_export: "Zero-rated export" },
      }),
      financeEndpoints.updateBillingMentions.response,
    );
    expect(mentions.data.mentions).toEqual([
      expect.objectContaining({
        key: "zero_rated_export",
        text: "Zero-rated export",
      }),
    ]);

    const removed = await parsedBody(
      await send(
        "DELETE",
        `/tax-settings/registrations/${created.data.registrations[0]?.id}`,
      ),
      financeEndpoints.deleteTaxRegistration.response,
    );
    expect(removed.data.registrations).toEqual([]);
  });
});
