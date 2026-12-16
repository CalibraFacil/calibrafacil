import { beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { eq, sql } from "drizzle-orm";
import {
  creditNoteEndpoints,
  financeEndpoints,
} from "@calibra-facil/contracts";
import { db } from "@calibra-facil/db";
import {
  billingCreditNote,
  billingDocument,
  billingDocumentItem,
  customer,
  financialAuditLog,
  organization,
  partyIdentifier,
} from "@calibra-facil/db/schema";
import { isRecord } from "@calibra-facil/shared/record";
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

async function sqlStateOf(
  run: () => PromiseLike<unknown>,
): Promise<string | null> {
  try {
    await run();
  } catch (error) {
    let current: unknown = error;
    let code: string | null = null;
    for (let depth = 0; depth < 5 && isRecord(current); depth += 1) {
      if (typeof current.code === "string") code = current.code;
      current = current.cause;
    }
    return code;
  }
  return null;
}

async function refused(response: Response, code: string) {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(400);
  expect(body).toMatchObject({ code });
}

function send(method: "GET" | "POST" | "PUT", path: string, body?: unknown) {
  return financeRouter.request(path, {
    method,
    headers: JSON_HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function seedLab(
  tag: string,
  country: "DE" | "BR",
): Promise<{
  orgId: string;
  unitId: number;
  userId: string;
  customerId: number;
}> {
  const lab = await seedOrg({ orgId: `org-credit-${tag}`, role: "admin" });
  await db
    .update(organization)
    .set({
      country,
      street: "Messweg",
      number: "12",
      city: country === "DE" ? "Berlin" : "São Paulo",
      postalCode: country === "DE" ? "10115" : "01310-100",
      phone: "+49 30 1234567",
      email: "rechnung@lab.example",
      paymentIban: "DE89370400440532013000",
      paymentBic: "COBADEFFXXX",
      paymentAccountName: "Kalibrierlabor Muster GmbH",
    })
    .where(eq(organization.id, lab.orgId));
  const customerId = await seedCustomer({
    labOrganizationId: lab.orgId,
    name: "Präzisionswerk Nord AG",
  });
  await db
    .update(customer)
    .set({
      country,
      buyerReference: "4500012345",
      address: {
        street: "Industriestraße",
        number: "7",
        city: "Hamburg",
        postalCode: "20095",
        country,
      },
    })
    .where(eq(customer.id, customerId));
  if (country === "DE") {
    await db.insert(partyIdentifier).values([
      {
        organizationId: lab.orgId,
        ownerKind: "organization",
        scheme: "EU_VAT",
        value: "DE811907980",
        display: "DE811907980",
        issuingCountry: "DE",
        isPrimary: true,
        validationState: "valid",
      },
      {
        organizationId: lab.orgId,
        ownerKind: "customer",
        customerId,
        scheme: "EU_VAT",
        value: "DE136695976",
        display: "DE136695976",
        issuingCountry: "DE",
        isPrimary: true,
        validationState: "valid",
      },
    ]);
  }
  return { ...lab, customerId };
}

async function issuedDocument(lab: {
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
  await parsedBody(
    await send("PUT", `/documents/${document.id}`, {
      resetTaxes: true,
      discountCents: 1_000,
    }),
    financeEndpoints.updateDocument.response,
  );
  const issued = await parsedBody(
    await send("POST", `/documents/${document.id}/issue`),
    financeEndpoints.issueDocument.response,
  );
  return issued.data;
}

describe("credit notes against an issued billing document", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("credits a German invoice in parts, numbers each credit note in its own series and never credits more than was invoiced", async () => {
    const lab = await seedLab("de", "DE");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const original = await issuedDocument(lab);
    const [caliper, gauge] = original.items;
    if (!caliper || !gauge) throw new Error("expected two lines");

    const before = await parsedBody(
      await send("GET", `/documents/${original.id}/credit`),
      creditNoteEndpoints.getDocumentCredit.response,
    );
    expect(before.data).toMatchObject({
      sellerCountry: "DE",
      rule: {
        allowed: true,
        instrument: "credit_note",
        series: "RK",
        voidIssued: false,
      },
      creditable: true,
      block: null,
      fullAvailable: true,
      remainingTotalCents: original.totalCents,
    });

    const draft = await parsedBody(
      await send("POST", `/documents/${original.id}/credit-notes`, {
        scope: "partial",
        lines: [{ itemId: caliper.id, quantity: 1 }],
        reasonCode: "service_not_performed",
        reason: "Ein Messschieber wurde nicht kalibriert",
      }),
      creditNoteEndpoints.createCreditNote.response,
      201,
    );
    expect(draft.data).toMatchObject({
      status: "DRAFT",
      creditNoteNumber: null,
      instrument: "credit_note",
      scope: "partial",
      document: { id: original.id, documentNumber: original.documentNumber },
    });
    expect(draft.data.items).toHaveLength(1);
    expect(draft.data.items[0]?.taxes).toEqual([
      expect.objectContaining({ taxType: "VAT", ratePercent: "19" }),
    ]);
    expect(draft.data.legalMentions).toEqual(
      original.legalMentions.filter(
        (mention) => !mention.key.startsWith("fr_"),
      ),
    );

    await refused(
      await send("POST", `/documents/${original.id}/credit-notes`, {
        scope: "full",
        reasonCode: "duplicate_billing",
        reason: "Doppelt berechnet",
      }),
      "credit_note_full_after_partial",
    );
    await refused(
      await send("POST", `/documents/${original.id}/credit-notes`, {
        scope: "partial",
        lines: [{ itemId: caliper.id, quantity: 3 }],
        reasonCode: "other",
        reason: "Zu viel",
      }),
      "credit_note_exceeds_remaining",
    );

    const issued = await parsedBody(
      await send("POST", `/credit-notes/${draft.data.id}/issue`),
      creditNoteEndpoints.issueCreditNote.response,
    );
    expect(issued.data.status).toBe("ISSUED");
    expect(issued.data.creditNoteNumber).toMatch(/^RK-\d{4}-0001$/);
    expect(issued.data.audit.map((entry) => entry.action)).toEqual([
      "credit_note.issue",
      "credit_note.create",
    ]);
    await refused(
      await send("POST", `/credit-notes/${draft.data.id}/issue`),
      "credit_note_not_draft",
    );

    const rest = await parsedBody(
      await send("POST", `/documents/${original.id}/credit-notes`, {
        scope: "partial",
        lines: [
          { itemId: caliper.id, quantity: 2 },
          {
            itemId: gauge.id,
            amountCents: before.data.items[1]?.remainingNetCents ?? 0,
          },
        ],
        reasonCode: "duplicate_billing",
        reason: "Rest der Rechnung doppelt berechnet",
      }),
      creditNoteEndpoints.createCreditNote.response,
      201,
    );
    const second = await parsedBody(
      await send("POST", `/credit-notes/${rest.data.id}/issue`),
      creditNoteEndpoints.issueCreditNote.response,
    );
    expect(second.data.creditNoteNumber).toMatch(/^RK-\d{4}-0002$/);

    const after = await parsedBody(
      await send("GET", `/documents/${original.id}/credit`),
      creditNoteEndpoints.getDocumentCredit.response,
    );
    expect(after.data).toMatchObject({
      creditable: false,
      block: "fully_credited",
      remainingTotalCents: 0,
      creditedTotalCents: original.totalCents,
      pendingTotalCents: 0,
    });
    expect(after.data.creditNotes.map((note) => note.status)).toEqual([
      "ISSUED",
      "ISSUED",
    ]);
    await refused(
      await send("POST", `/documents/${original.id}/credit-notes`, {
        scope: "partial",
        lines: [{ itemId: gauge.id, amountCents: 1 }],
        reasonCode: "other",
        reason: "Nichts mehr übrig",
      }),
      "credit_note_nothing_left",
    );

    const list = await parsedBody(
      await send("GET", `/credit-notes?documentId=${original.id}`),
      creditNoteEndpoints.listCreditNotes.response,
    );
    expect(list.data).toHaveLength(2);
    const byPublicId = await parsedBody(
      await send("GET", `/credit-notes/${issued.data.publicId}`),
      creditNoteEndpoints.getCreditNote.response,
    );
    expect(byPublicId.data.id).toBe(issued.data.id);

    const options = await parsedBody(
      await send("GET", `/credit-notes/${issued.data.id}/einvoice`),
      creditNoteEndpoints.getCreditNoteEInvoiceOptions.response,
    );
    expect(
      options.data.formats.find((entry) => entry.format === "xrechnung-ubl")
        ?.problems,
    ).toEqual([]);
    const file = await send(
      "GET",
      `/credit-notes/${issued.data.id}/einvoice/xrechnung-ubl`,
    );
    expect(file.status).toBe(200);
    const xml = await file.text();
    expect(xml).toContain(
      "<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>",
    );
    expect(xml).toContain(
      `<cbc:ID>${issued.data.creditNoteNumber ?? ""}</cbc:ID>`,
    );
    expect(xml).toContain(`<cbc:ID>${original.documentNumber ?? ""}</cbc:ID>`);
    expect(xml).toContain(
      "<cbc:BuyerReference>4500012345</cbc:BuyerReference>",
    );

    await refused(
      await send("POST", `/credit-notes/${issued.data.id}/void`, {
        reason: "Versehentlich ausgestellt",
      }),
      "credit_note_void_not_allowed",
    );
    await refused(
      await send("POST", `/documents/${original.id}/void`, {
        reason: "Doppelt",
      }),
      "billing_document_has_credit_notes",
    );

    expect(
      await sqlStateOf(() =>
        db.execute(
          sql`update ${billingCreditNote} set status = 'DRAFT' where id = ${issued.data.id}`,
        ),
      ),
    ).toBe("CF001");

    const documentAudit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityId, String(original.id)));
    expect(documentAudit.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        "document.credit_note_create",
        "document.credit_note_issue",
      ]),
    );
  });

  it("discards a draft credit note, which then no longer counts against the invoice", async () => {
    const lab = await seedLab("discard", "DE");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const original = await issuedDocument(lab);

    const draft = await parsedBody(
      await send("POST", `/documents/${original.id}/credit-notes`, {
        scope: "full",
        reasonCode: "duplicate_billing",
        reason: "Doppelt berechnet",
      }),
      creditNoteEndpoints.createCreditNote.response,
      201,
    );
    expect(draft.data.totalCents).toBe(original.totalCents);
    expect(draft.data.discountCents).toBe(original.discountCents);
    const pending = await parsedBody(
      await send("GET", `/documents/${original.id}/credit`),
      creditNoteEndpoints.getDocumentCredit.response,
    );
    expect(pending.data).toMatchObject({
      pendingTotalCents: original.totalCents,
      block: "fully_credited",
    });

    const discarded = await parsedBody(
      await send("POST", `/credit-notes/${draft.data.id}/void`, {
        reason: "Falscher Kunde",
      }),
      creditNoteEndpoints.voidCreditNote.response,
    );
    expect(discarded.data).toMatchObject({
      status: "VOID",
      creditNoteNumber: null,
      voidReason: "Falscher Kunde",
    });
    expect(discarded.data.audit[0]?.action).toBe("credit_note.discard");

    const again = await parsedBody(
      await send("GET", `/documents/${original.id}/credit`),
      creditNoteEndpoints.getDocumentCredit.response,
    );
    expect(again.data).toMatchObject({
      creditable: true,
      fullAvailable: true,
      remainingTotalCents: original.totalCents,
    });
  });

  it("numbers credit notes issued in parallel with every number of the series exactly once, and never renumbers one", async () => {
    const lab = await seedLab("race", "DE");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const originals = [];
    for (let index = 0; index < 4; index += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      originals.push(await issuedDocument(lab));
    }
    expect(originals.map((original) => original.documentNumber)).toEqual(
      ["0001", "0002", "0003", "0004"].map((sequence) =>
        expect.stringMatching(new RegExp(`^FIN-\\d{4}-${sequence}$`)),
      ),
    );
    const created = await Promise.all(
      originals.map(async (original) =>
        parsedBody(
          await send("POST", `/documents/${original.id}/credit-notes`, {
            scope: "full",
            reasonCode: "duplicate_billing",
            reason: "Doppelt berechnet",
          }),
          creditNoteEndpoints.createCreditNote.response,
          201,
        ),
      ),
    );
    expect(created.map((draft) => draft.data.creditNoteNumber)).toEqual([
      null,
      null,
      null,
      null,
    ]);
    const drafts = created.map((draft) => draft.data.id);

    const issued = await Promise.all(
      drafts.map(async (id) =>
        parsedBody(
          await send("POST", `/credit-notes/${id}/issue`),
          creditNoteEndpoints.issueCreditNote.response,
        ),
      ),
    );
    const numbers = issued.map((note) => note.data.creditNoteNumber ?? "");
    const year = /^RK-(\d{4})-/.exec(numbers[0] ?? "")?.[1] ?? "";
    expect(numbers.toSorted()).toEqual(
      ["0001", "0002", "0003", "0004"].map(
        (sequence) => `RK-${year}-${sequence}`,
      ),
    );

    const [first] = drafts;
    expect(
      await sqlStateOf(() =>
        db
          .update(billingCreditNote)
          .set({ creditNoteNumber: `RK-${year}-0099` })
          .where(eq(billingCreditNote.id, first ?? 0)),
      ),
    ).toBe("P0001");
  });

  it("refuses a credit note in Brazil, where an NFS-e is cancelled or substituted", async () => {
    const lab = await seedLab("br", "BR");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const original = await issuedDocument(lab);

    const credit = await parsedBody(
      await send("GET", `/documents/${original.id}/credit`),
      creditNoteEndpoints.getDocumentCredit.response,
    );
    expect(credit.data).toMatchObject({
      rule: { allowed: false, refusal: "nfse_cancel_substitute" },
      creditable: false,
      block: "country_refuses",
    });
    await refused(
      await send("POST", `/documents/${original.id}/credit-notes`, {
        scope: "full",
        reasonCode: "duplicate_billing",
        reason: "Cobrança em duplicidade",
      }),
      "credit_note_country_refused",
    );
  });
});
