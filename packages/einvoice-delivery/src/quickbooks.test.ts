import { describe, expect, it } from "vitest";
import type { QuickBooksConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { fakeFetch } from "./fake-fetch.testing";
import { remoteStatus, sendDocument, verifyConnection } from "./index";
import {
  quickbooksPaymentTargets,
  quickbooksRemoteStatus,
  quickbooksTransactionBody,
} from "./quickbooks";
import type { AccountingDocumentInput, OutgoingDocument } from "./types";

const canada: QuickBooksConnectionConfig = {
  provider: "quickbooks_online",
  realmId: "9130350000000001",
  companyCountry: "CA",
  itemId: "21",
  salesTax: "codes",
  taxCodes: { "GST:standard:5+QST:standard:9.975@CA-QC": "7" },
  attachPdf: true,
};

const unitedStates: QuickBooksConnectionConfig = {
  ...canada,
  companyCountry: "US",
  salesTax: "automated",
  taxCodes: {},
};

function context(
  fetch: ReturnType<typeof fakeFetch>["fetch"],
  config: QuickBooksConnectionConfig = canada,
) {
  return {
    fetch,
    environment: "sandbox" as const,
    config,
    secret: "access-token",
  };
}

const accounting: AccountingDocumentInput = {
  customer: {
    key: "8a0d3d6e-0000-4000-8000-000000000001",
    name: "Métrologie O'Brien inc.",
    email: "ap@example.test",
    taxNumber: null,
    address: {
      lines: ["100 rue Principale"],
      city: "Québec",
      region: "QC",
      postalCode: "G1K 3A9",
      country: "CA",
    },
  },
  contactId: null,
  currency: "CAD",
  dueDate: "2026-12-31",
  reference: "PO-77",
  memo: "INV-2026-0042 · Métrologie O'Brien inc.",
  lines: [
    {
      description: "Calibration of a pressure gauge",
      quantity: 2,
      unitPriceCents: 150_00,
      amountCents: 300_00,
      discountCents: 0,
      taxCents: 44_93,
      taxKey: "GST:standard:5+QST:standard:9.975@CA-QC",
      taxable: true,
      providerTaxCode: "7",
    },
  ],
  discountCents: 0,
  taxCents: 44_93,
  totalCents: 344_93,
  originalInvoiceId: null,
};

const document: OutgoingDocument = {
  kind: "invoice",
  number: "INV-2026-0042",
  issueDate: "2026-12-01",
  trackingId: "6f2c1a9e-0000-4000-8000-000000000042",
  fileName: "INV-2026-0042.json",
  mimeType: "application/json",
  payload: "{}",
  syntax: "json",
  recipient: null,
  processingRule: null,
  voucher: null,
  accounting,
  pdf: { fileName: "INV-2026-0042.pdf", bytes: new Uint8Array([37, 80]) },
};

describe("QuickBooks Online", () => {
  it("reads the company name to verify the connection", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { CompanyInfo: { CompanyName: "Labo QC", Country: "CA" } } },
    ]);
    await expect(verifyConnection(context(fetch))).resolves.toEqual({
      accountName: "Labo QC",
    });
    expect(calls[0]?.url).toBe(
      "https://sandbox-quickbooks.api.intuit.com/v3/company/9130350000000001/companyinfo/9130350000000001?minorversion=75",
    );
    expect(calls[0]?.headers.get("authorization")).toBe("Bearer access-token");
    expect(calls[0]?.headers.get("user-agent")).toBe(
      "einvoice-delivery-client/1.0",
    );
  });

  it("posts a Canadian invoice with the mapped tax code and attaches the PDF", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { QueryResponse: {} } },
      { json: { Customer: { Id: "58" } } },
      { json: { QueryResponse: {} } },
      { json: { Invoice: { Id: "130", TxnTaxDetail: { TotalTax: 44.93 } } } },
      { json: { AttachableResponse: [] } },
    ]);
    const result = await sendDocument(context(fetch), document);
    expect(result).toEqual({
      reference: "130",
      status: "DELIVERED",
      providerStatus: "created",
      contactId: "58",
      providerTaxCents: 44_93,
    });
    const customerQuery = new URL(calls[0]?.url ?? "").searchParams.get(
      "query",
    );
    expect(customerQuery).toBe(
      "select Id, DisplayName from Customer where DisplayName = 'Métrologie O\\'Brien inc.'",
    );
    expect(new URL(calls[1]?.url ?? "").searchParams.get("requestid")).toBe(
      `${document.trackingId}-customer`,
    );
    expect(JSON.parse(calls[1]?.body ?? "{}")).toMatchObject({
      DisplayName: "Métrologie O'Brien inc.",
      CurrencyRef: { value: "CAD" },
      BillAddr: { City: "Québec", CountrySubDivisionCode: "QC" },
    });
    const invoiceUrl = new URL(calls[3]?.url ?? "");
    expect(invoiceUrl.pathname).toBe("/v3/company/9130350000000001/invoice");
    expect(invoiceUrl.searchParams.get("requestid")).toBe(document.trackingId);
    expect(JSON.parse(calls[3]?.body ?? "{}")).toEqual({
      DocNumber: "INV-2026-0042",
      TxnDate: "2026-12-01",
      DueDate: "2026-12-31",
      CustomerRef: { value: "58" },
      CurrencyRef: { value: "CAD" },
      ApplyTaxAfterDiscount: true,
      GlobalTaxCalculation: "TaxExcluded",
      BillEmail: { Address: "ap@example.test" },
      PrivateNote: "INV-2026-0042 · Métrologie O'Brien inc. · PO-77",
      Line: [
        {
          DetailType: "SalesItemLineDetail",
          Amount: 300,
          Description: "Calibration of a pressure gauge",
          SalesItemLineDetail: {
            ItemRef: { value: "21" },
            Qty: 2,
            UnitPrice: 150,
            TaxCodeRef: { value: "7" },
          },
        },
      ],
    });
    expect(calls[4]?.url).toContain("/upload?");
    expect(calls[4]?.body).toContain(
      '"EntityRef":{"type":"Invoice","value":"130"}',
    );
  });

  it("adopts an invoice that already has the number instead of creating a duplicate", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { QueryResponse: { Invoice: [{ Id: "130" }] } } },
    ]);
    const result = await sendDocument(context(fetch), {
      ...document,
      accounting: { ...accounting, contactId: "58" },
    });
    expect(result.reference).toBe("130");
    expect(result.providerStatus).toBe("already_in_quickbooks");
    expect(calls).toHaveLength(1);
  });

  it("marks US lines TAX or NON and leaves the amount to automated sales tax", () => {
    const body = quickbooksTransactionBody(
      unitedStates,
      document,
      {
        ...accounting,
        currency: "USD",
        lines: [
          { ...accounting.lines[0]!, taxable: true, providerTaxCode: null },
          {
            ...accounting.lines[0]!,
            description: "Freight",
            taxable: false,
            providerTaxCode: null,
          },
        ],
        discountCents: 10_00,
      },
      "58",
    );
    expect(body).not.toHaveProperty("GlobalTaxCalculation");
    expect(body).not.toHaveProperty("TxnTaxDetail");
    expect(
      body.Line.map((line) =>
        Reflect.get(
          Reflect.get(Object(line), "SalesItemLineDetail") ?? {},
          "TaxCodeRef",
        ),
      ),
    ).toEqual([{ value: "TAX" }, { value: "NON" }, undefined]);
    expect(body.Line[2]).toEqual({
      DetailType: "DiscountLineDetail",
      Amount: 10,
      DiscountLineDetail: { PercentBased: false },
    });
  });

  it("refuses a line whose tax treatment has no mapped code", async () => {
    const { fetch } = fakeFetch([{ json: { QueryResponse: {} } }]);
    await expect(
      sendDocument(context(fetch), {
        ...document,
        accounting: {
          ...accounting,
          contactId: "58",
          lines: [{ ...accounting.lines[0]!, providerTaxCode: null }],
        },
      }),
    ).rejects.toMatchObject({ code: "configuration" });
  });

  it("reads the error code and message of a fault", async () => {
    const { fetch } = fakeFetch([
      {
        status: 400,
        json: {
          Fault: {
            Error: [
              {
                Message: "Duplicate Name Exists Error",
                Detail: "The name supplied already exists.",
                code: "6240",
              },
            ],
            type: "ValidationFault",
          },
        },
      },
    ]);
    await expect(sendDocument(context(fetch), document)).rejects.toMatchObject({
      code: "document_rejected",
      providerCode: "6240",
      message: "Duplicate Name Exists Error: The name supplied already exists.",
    });
  });

  it("reports paid, partly paid, voided and deleted documents", async () => {
    expect(
      quickbooksRemoteStatus(
        {
          TotalAmt: 344.93,
          Balance: 0,
          MetaData: { LastUpdatedTime: "2026-12-10T10:00:00-08:00" },
        },
        "invoice",
      ),
    ).toMatchObject({ status: "PAID", providerStatus: "paid" });
    expect(
      quickbooksRemoteStatus({ TotalAmt: 344.93, Balance: 100 }, "invoice"),
    ).toMatchObject({ status: null, providerStatus: "partially_paid" });
    expect(
      quickbooksRemoteStatus(
        { TotalAmt: 0, Balance: 0, PrivateNote: "Voided" },
        "invoice",
      ),
    ).toMatchObject({ status: "REJECTED", reason: "voided" });
    expect(
      quickbooksRemoteStatus(
        { TotalAmt: 50, RemainingCredit: 0 },
        "credit_note",
      ),
    ).toMatchObject({ status: "PAID", providerStatus: "applied" });
    const { fetch } = fakeFetch([
      {
        status: 400,
        json: {
          Fault: { Error: [{ Message: "Object Not Found", code: "610" }] },
        },
      },
    ]);
    await expect(
      remoteStatus(context(fetch), "130", "invoice"),
    ).resolves.toMatchObject({ status: "REJECTED", reason: "deleted" });
  });

  it("finds the invoices a payment settles", async () => {
    const { fetch } = fakeFetch([
      {
        json: {
          Payment: {
            Line: [
              { LinkedTxn: [{ TxnId: "130", TxnType: "Invoice" }] },
              { LinkedTxn: [{ TxnId: "131", TxnType: "CreditMemo" }] },
            ],
          },
        },
      },
    ]);
    await expect(
      quickbooksPaymentTargets(context(fetch), "900"),
    ).resolves.toEqual(["130", "131"]);
  });
});
