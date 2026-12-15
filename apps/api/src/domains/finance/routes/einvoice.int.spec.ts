import { beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { eq } from "drizzle-orm";
import { financeEndpoints } from "@calibra-facil/contracts";
import type { LegacyBillingPartySnapshot } from "@calibra-facil/shared/tax";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  billingDocumentItem,
  customer,
  organization,
  partyIdentifier,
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
  return schema.parse(body);
}

function send(method: "GET" | "POST" | "PUT", path: string, body?: unknown) {
  return financeRouter.request(path, {
    method,
    headers: JSON_HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function identifier(
  organizationId: string,
  owner:
    | { ownerKind: "organization" }
    | { ownerKind: "customer"; customerId: number },
  scheme: string,
  value: string,
  issuingCountry: string,
) {
  await db.insert(partyIdentifier).values({
    organizationId,
    ...owner,
    scheme,
    value,
    display: value,
    issuingCountry,
    isPrimary: scheme === "EU_VAT",
    validationState: "valid",
  });
}

async function seedGermanLab(tag: string) {
  const lab = await seedOrg({ orgId: `org-einvoice-${tag}`, role: "admin" });
  await db
    .update(organization)
    .set({
      country: "DE",
      street: "Messweg",
      number: "12",
      city: "Berlin",
      postalCode: "10115",
      phone: "+49 30 1234567",
      email: "rechnung@lab.example",
    })
    .where(eq(organization.id, lab.orgId));
  await identifier(
    lab.orgId,
    { ownerKind: "organization" },
    "EU_VAT",
    "DE811907980",
    "DE",
  );
  const customerId = await seedCustomer({
    labOrganizationId: lab.orgId,
    name: "Präzisionswerk Nord AG",
  });
  await db
    .update(customer)
    .set({
      country: "DE",
      tradeName: "Präzisionswerk Nord",
      buyerReference: "4500012345",
      address: {
        street: "Industriestraße",
        number: "7",
        city: "Hamburg",
        postalCode: "20095",
        country: "DE",
      },
    })
    .where(eq(customer.id, customerId));
  await identifier(
    lab.orgId,
    { ownerKind: "customer", customerId },
    "EU_VAT",
    "DE136695976",
    "DE",
  );
  return { ...lab, customerId };
}

async function seedDraft(lab: {
  orgId: string;
  unitId: number;
  userId: string;
  customerId: number;
}) {
  const [document] = await db
    .insert(billingDocument)
    .values({
      organizationId: lab.orgId,
      customerId: lab.customerId,
      unitId: lab.unitId,
      dueDate: new Date("2027-01-31T00:00:00.000Z"),
      currency: "EUR",
      subtotalCents: 34_950,
      totalCents: 34_950,
      createdBy: lab.userId,
      updatedBy: lab.userId,
    })
    .returning({ id: billingDocument.id });
  if (!document) throw new Error("seed: billing document insert failed");
  await db.insert(billingDocumentItem).values([
    {
      organizationId: lab.orgId,
      documentId: document.id,
      description: "Calibration of a digital caliper",
      quantity: 3,
      unitPriceCents: 4_850,
      totalCents: 14_550,
      sortOrder: 0,
    },
    {
      organizationId: lab.orgId,
      documentId: document.id,
      description: "Calibration of a pressure gauge",
      quantity: 1,
      unitPriceCents: 20_400,
      totalCents: 20_400,
      sortOrder: 1,
    },
  ]);
  return document.id;
}

function codesOf(
  options: z.output<
    typeof financeEndpoints.getDocumentEInvoiceOptions.response
  >,
) {
  return Object.fromEntries(
    options.data.formats.map((entry) => [
      entry.format,
      entry.problems.map((problem) => problem.code),
    ]),
  );
}

describe("EN 16931 e-invoices of a billing document", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("lists the German formats, explains the missing IBAN, and downloads a valid XRechnung once it is set", async () => {
    const lab = await seedGermanLab("de");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const draftId = await seedDraft(lab);

    const draftOptions = await parsedBody(
      await send("GET", `/documents/${draftId}/einvoice`),
      financeEndpoints.getDocumentEInvoiceOptions.response,
    );
    expect(codesOf(draftOptions)["xrechnung-ubl"]).toEqual([
      "document_not_issued",
    ]);
    const early = await send(
      "GET",
      `/documents/${draftId}/einvoice/xrechnung-ubl`,
    );
    expect(early.status).toBe(400);
    expect(await early.json()).toMatchObject({
      code: "einvoice_document_not_issued",
    });

    await parsedBody(
      await send("PUT", `/documents/${draftId}`, {
        resetTaxes: true,
        discountCents: 1_000,
        purchaseOrderReference: "PO-7781",
      }),
      financeEndpoints.updateDocument.response,
    );
    const issued = await parsedBody(
      await send("POST", `/documents/${draftId}/issue`),
      financeEndpoints.issueDocument.response,
    );
    expect(issued.data.buyerReference).toBe("4500012345");
    expect(issued.data.purchaseOrderReference).toBe("PO-7781");
    const number = issued.data.documentNumber ?? "";

    const before = await parsedBody(
      await send("GET", `/documents/${draftId}/einvoice`),
      financeEndpoints.getDocumentEInvoiceOptions.response,
    );
    expect(before.data.sellerCountry).toBe("DE");
    expect(codesOf(before)).toEqual({
      "xrechnung-ubl": ["bank_account_missing"],
      "xrechnung-cii": ["bank_account_missing"],
      "factur-x": [],
      "peppol-bis": ["bank_account_missing"],
    });

    const wrongIban = await send("PUT", "/tax-settings/einvoice", {
      paymentIban: "DE89 3704 0044 0532 0130 01",
      paymentBic: null,
      paymentAccountName: null,
      einvoiceEndpoint: null,
    });
    expect(wrongIban.status).toBe(400);
    expect(await wrongIban.json()).toMatchObject({
      code: "einvoice_iban_invalid",
    });

    const settings = await parsedBody(
      await send("PUT", "/tax-settings/einvoice", {
        paymentIban: "DE89 3704 0044 0532 0130 00",
        paymentBic: "cobadeffxxx",
        paymentAccountName: "Kalibrierlabor Muster GmbH",
        einvoiceEndpoint: "",
      }),
      financeEndpoints.updateEInvoiceSettings.response,
    );
    expect(settings.data.einvoice).toEqual({
      formats: ["xrechnung-ubl", "xrechnung-cii", "factur-x", "peppol-bis"],
      paymentIban: "DE89370400440532013000",
      paymentBic: "COBADEFFXXX",
      paymentAccountName: "Kalibrierlabor Muster GmbH",
      einvoiceEndpoint: null,
    });

    const after = await parsedBody(
      await send("GET", `/documents/${draftId}/einvoice`),
      financeEndpoints.getDocumentEInvoiceOptions.response,
    );
    expect(Object.values(codesOf(after)).flat()).toEqual([]);

    const file = await send(
      "GET",
      `/documents/${draftId}/einvoice/xrechnung-ubl`,
    );
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("application/xml");
    expect(file.headers.get("content-disposition")).toBe(
      `attachment; filename="${number.replace(/[^A-Za-z0-9._-]/g, "_")}.xrechnung-ubl.xml"`,
    );
    const xml = await file.text();
    expect(xml).toContain(
      "<cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>",
    );
    expect(xml).toContain(`<cbc:ID>${number}</cbc:ID>`);
    expect(xml).toContain(
      "<cbc:BuyerReference>4500012345</cbc:BuyerReference>",
    );
    expect(xml).toContain(
      '<cbc:EndpointID schemeID="9930">DE811907980</cbc:EndpointID>',
    );
    expect(xml).toContain("<cbc:ID>DE89370400440532013000</cbc:ID>");
    expect(xml).toContain("<cbc:Name>User user-org-einvoice-de</cbc:Name>");
    expect(xml).toContain(
      "<cbc:RegistrationName>Präzisionswerk Nord AG</cbc:RegistrationName>",
    );
    expect(xml).toContain("<cbc:Name>Präzisionswerk Nord</cbc:Name>");

    const [stored] = await db
      .select({ buyerSnapshot: billingDocument.buyerSnapshot })
      .from(billingDocument)
      .where(eq(billingDocument.id, draftId));
    const frozen = stored?.buyerSnapshot;
    if (frozen?.version !== 2) throw new Error("expected a version 2 buyer");
    expect(frozen).toMatchObject({
      name: "Präzisionswerk Nord AG",
      legalName: "Präzisionswerk Nord AG",
      tradeName: "Präzisionswerk Nord",
    });
    const legacy: LegacyBillingPartySnapshot = {
      name: frozen.name,
      legalName: frozen.tradeName,
      kind: frozen.kind,
      country: frozen.country,
      address: frozen.address,
      identifiers: frozen.identifiers,
      taxRegistrations: frozen.taxRegistrations,
    };
    await db
      .update(billingDocument)
      .set({ buyerSnapshot: legacy })
      .where(eq(billingDocument.id, draftId));
    const legacyFile = await send(
      "GET",
      `/documents/${draftId}/einvoice/xrechnung-ubl`,
    );
    expect(await legacyFile.text()).toBe(xml);
    expect(xml).toContain(
      '<cbc:PayableAmount currencyID="EUR">404.01</cbc:PayableAmount>',
    );

    const cii = await send(
      "GET",
      `/documents/${draftId}/einvoice/xrechnung-cii`,
    );
    expect(cii.status).toBe(200);
    expect(await cii.text()).toContain(
      "<ram:DuePayableAmount>404.01</ram:DuePayableAmount>",
    );

    const notOffered = await send(
      "GET",
      `/documents/${draftId}/einvoice/en16931-ubl`,
    );
    expect(notOffered.status).toBe(400);
    expect(await notOffered.json()).toMatchObject({
      code: "einvoice_not_valid",
    });
  });

  it("offers no European format to a Brazilian laboratory", async () => {
    const lab = await seedOrg({ orgId: "org-einvoice-br", role: "admin" });
    const customerId = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Cliente BR",
    });
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const draftId = await seedDraft({ ...lab, customerId });
    const options = await parsedBody(
      await send("GET", `/documents/${draftId}/einvoice`),
      financeEndpoints.getDocumentEInvoiceOptions.response,
    );
    expect(options.data).toEqual({ sellerCountry: "BR", formats: [] });
    const settings = await parsedBody(
      await send("GET", "/tax-settings"),
      financeEndpoints.getTaxSettings.response,
    );
    expect(settings.data.einvoice.formats).toEqual([]);
  });
});
