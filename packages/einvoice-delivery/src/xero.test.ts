import { describe, expect, it } from "vitest";
import type { XeroConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { fakeFetch } from "./fake-fetch.testing";
import { remoteStatus, sendDocument, verifyConnection } from "./index";
import { xeroDate, xeroRemoteStatus, xeroTransactionBody } from "./xero";
import type { AccountingDocumentInput, OutgoingDocument } from "./types";

const config: XeroConnectionConfig = {
  provider: "xero",
  tenantId: "a3b5c7d9-0000-4000-8000-00000000000a",
  tenants: [{ id: "a3b5c7d9-0000-4000-8000-00000000000a", name: "Lab Ltd" }],
  accountCode: "200",
  taxTypes: {
    "VAT:standard:20": "OUTPUT2",
    "VAT:reverse_charge:0": "ECZROUTPUTSERVICES",
  },
  invoiceStatus: "AUTHORISED",
  attachPdf: true,
  allocateCreditNotes: true,
};

function context(fetch: ReturnType<typeof fakeFetch>["fetch"]) {
  return {
    fetch,
    environment: "production" as const,
    config,
    secret: "access-token",
  };
}

const accounting: AccountingDocumentInput = {
  customer: {
    key: "8a0d3d6e-0000-4000-8000-000000000002",
    name: 'Gauge "North" Ltd',
    email: null,
    taxNumber: "GB123456789",
    address: {
      lines: ["1 High Street"],
      city: "Leeds",
      region: null,
      postalCode: "LS1 1AA",
      country: "GB",
    },
  },
  contactId: null,
  currency: "GBP",
  dueDate: "2026-12-31",
  reference: "PO-9",
  memo: null,
  lines: [
    {
      description: "Calibration of a balance",
      quantity: 1,
      unitPriceCents: 200_00,
      amountCents: 200_00,
      discountCents: 20_00,
      taxCents: 36_00,
      taxKey: "VAT:standard:20",
      taxable: true,
      providerTaxCode: "OUTPUT2",
    },
  ],
  discountCents: 20_00,
  taxCents: 36_00,
  totalCents: 216_00,
  originalInvoiceId: null,
};

const invoice: OutgoingDocument = {
  kind: "invoice",
  number: "INV-0007",
  issueDate: "2026-12-01",
  trackingId: "6f2c1a9e-0000-4000-8000-000000000007",
  fileName: "INV-0007.json",
  mimeType: "application/json",
  payload: "{}",
  syntax: "json",
  recipient: null,
  processingRule: null,
  voucher: null,
  accounting,
  pdf: { fileName: "INV-0007.pdf", bytes: new Uint8Array([37, 80, 68, 70]) },
};

describe("Xero", () => {
  it("reads the organisation name with the tenant header", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { Organisations: [{ Name: "Lab Ltd", CountryCode: "GB" }] } },
    ]);
    await expect(verifyConnection(context(fetch))).resolves.toEqual({
      accountName: "Lab Ltd",
    });
    expect(calls[0]?.url).toBe("https://api.xero.com/api.xro/2.0/Organisation");
    expect(calls[0]?.headers.get("xero-tenant-id")).toBe(config.tenantId);
  });

  it("creates the contact, the invoice with our tax and the PDF, each with an idempotency key", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { Contacts: [] } },
      { json: { Contacts: [] } },
      { json: { Contacts: [{ ContactID: "c-1" }] } },
      { json: { Invoices: [] } },
      {
        json: {
          Invoices: [{ InvoiceID: "i-1", Status: "AUTHORISED", TotalTax: 36 }],
        },
      },
      { json: { Attachments: [{ AttachmentID: "a-1" }] } },
    ]);
    const result = await sendDocument(context(fetch), invoice);
    expect(result).toEqual({
      reference: "i-1",
      status: "DELIVERED",
      providerStatus: "AUTHORISED",
      contactId: "c-1",
      providerTaxCents: 36_00,
    });
    expect(decodeURIComponent(calls[0]?.url ?? "")).toContain(
      'where=ContactNumber=="8a0d3d6e-0000-4000-8000-000000000002"',
    );
    expect(decodeURIComponent(calls[1]?.url ?? "")).toContain(
      'where=Name=="Gauge \\"North\\" Ltd"',
    );
    expect(calls[2]?.method).toBe("PUT");
    expect(calls[2]?.headers.get("idempotency-key")).toBe(
      `${invoice.trackingId}-contact`,
    );
    expect(JSON.parse(calls[2]?.body ?? "{}").Contacts[0]).toMatchObject({
      Name: 'Gauge "North" Ltd',
      ContactNumber: "8a0d3d6e-0000-4000-8000-000000000002",
      TaxNumber: "GB123456789",
      DefaultCurrency: "GBP",
    });
    expect(calls[3]?.url).toContain("/Invoices?InvoiceNumbers=INV-0007");
    expect(calls[4]?.headers.get("idempotency-key")).toBe(invoice.trackingId);
    expect(JSON.parse(calls[4]?.body ?? "{}").Invoices[0]).toEqual({
      Type: "ACCREC",
      InvoiceNumber: "INV-0007",
      DueDate: "2026-12-31",
      Contact: { ContactID: "c-1" },
      Date: "2026-12-01",
      CurrencyCode: "GBP",
      LineAmountTypes: "Exclusive",
      Status: "AUTHORISED",
      Reference: "PO-9",
      LineItems: [
        {
          Description: "Calibration of a balance",
          Quantity: 1,
          UnitAmount: 200,
          DiscountAmount: 20,
          LineAmount: 180,
          AccountCode: "200",
          TaxType: "OUTPUT2",
          TaxAmount: 36,
        },
      ],
    });
    expect(calls[5]?.url).toBe(
      "https://api.xero.com/api.xro/2.0/Invoices/i-1/Attachments/INV-0007.pdf?IncludeOnline=true",
    );
    expect(calls[5]?.headers.get("content-type")).toBe("application/pdf");
  });

  it("adopts an invoice already in Xero with the same number", async () => {
    const { fetch, calls } = fakeFetch([
      {
        json: {
          Invoices: [
            { InvoiceID: "old", Status: "VOIDED", Type: "ACCREC" },
            { InvoiceID: "i-1", Status: "AUTHORISED", Type: "ACCREC" },
          ],
        },
      },
    ]);
    const result = await sendDocument(context(fetch), {
      ...invoice,
      accounting: { ...accounting, contactId: "c-1" },
    });
    expect(result.reference).toBe("i-1");
    expect(calls).toHaveLength(1);
  });

  it("posts a reverse-charge credit note and allocates it to the invoice", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { CreditNotes: [] } },
      {
        json: {
          CreditNotes: [{ CreditNoteID: "cn-1", Status: "AUTHORISED" }],
        },
      },
      { json: { Invoices: [{ Status: "AUTHORISED", AmountDue: 500 }] } },
      { json: { Allocations: [{ Amount: 100 }] } },
    ]);
    const result = await sendDocument(context(fetch), {
      ...invoice,
      kind: "credit_note",
      number: "CN-0001",
      pdf: null,
      accounting: {
        ...accounting,
        contactId: "c-1",
        lines: [
          {
            ...accounting.lines[0]!,
            amountCents: 100_00,
            unitPriceCents: 100_00,
            discountCents: 0,
            taxCents: 0,
            taxKey: "VAT:reverse_charge:0",
            providerTaxCode: "ECZROUTPUTSERVICES",
          },
        ],
        discountCents: 0,
        taxCents: 0,
        totalCents: 100_00,
        originalInvoiceId: "i-1",
      },
    });
    expect(result.providerStatus).toBe("AUTHORISED · allocated");
    expect(JSON.parse(calls[1]?.body ?? "{}").CreditNotes[0]).toMatchObject({
      Type: "ACCRECCREDIT",
      CreditNoteNumber: "CN-0001",
      LineItems: [{ TaxType: "ECZROUTPUTSERVICES", TaxAmount: 0 }],
    });
    expect(calls[3]?.url).toBe(
      "https://api.xero.com/api.xro/2.0/CreditNotes/cn-1/Allocations",
    );
    expect(JSON.parse(calls[3]?.body ?? "{}")).toEqual({
      Allocations: [
        { Invoice: { InvoiceID: "i-1" }, Amount: 100, Date: "2026-12-01" },
      ],
    });
  });

  it("keeps the posted invoice when the PDF upload fails", async () => {
    const { fetch } = fakeFetch([
      { json: { Invoices: [] } },
      { json: { Invoices: [{ InvoiceID: "i-1", Status: "AUTHORISED" }] } },
      { status: 413, json: { Title: "Payload Too Large" } },
    ]);
    const result = await sendDocument(context(fetch), {
      ...invoice,
      accounting: { ...accounting, contactId: "c-1" },
    });
    expect(result.providerStatus).toBe(
      "AUTHORISED · pdf_not_attached:Payload Too Large",
    );
  });

  it("names the validation error Xero returns", async () => {
    const { fetch } = fakeFetch([
      { json: { Invoices: [] } },
      {
        status: 400,
        json: {
          ErrorNumber: 10,
          Type: "ValidationException",
          Message: "A validation exception occurred",
          Elements: [
            {
              ValidationErrors: [
                { Message: "Account code '200' is not a valid code" },
              ],
            },
          ],
        },
      },
    ]);
    await expect(
      sendDocument(context(fetch), {
        ...invoice,
        accounting: { ...accounting, contactId: "c-1" },
      }),
    ).rejects.toMatchObject({
      code: "document_rejected",
      providerCode: "ValidationException",
      message: "Account code '200' is not a valid code",
    });
  });

  it("maps statuses and reads Xero's date formats", async () => {
    expect(xeroDate("/Date(1765843200000+0000)/")?.toISOString()).toBe(
      "2025-12-16T00:00:00.000Z",
    );
    expect(
      xeroRemoteStatus(
        { Status: "PAID", FullyPaidOnDate: "/Date(1765843200000+0000)/" },
        "invoice",
      ),
    ).toMatchObject({ status: "PAID" });
    expect(
      xeroRemoteStatus({ Status: "AUTHORISED", AmountPaid: 10 }, "invoice"),
    ).toMatchObject({ status: null, providerStatus: "PARTIALLY_PAID" });
    expect(xeroRemoteStatus({ Status: "VOIDED" }, "invoice")).toMatchObject({
      status: "REJECTED",
      reason: "voided",
    });
    const { fetch } = fakeFetch([{ status: 404, text: "" }]);
    await expect(
      remoteStatus(context(fetch), "i-1", "invoice"),
    ).resolves.toMatchObject({ status: "REJECTED", reason: "deleted" });
  });

  it("refuses to post without a revenue account", () => {
    expect(() =>
      xeroTransactionBody(
        { ...config, accountCode: null },
        invoice,
        accounting,
        "c-1",
      ),
    ).toThrow(/revenue account/);
  });
});
