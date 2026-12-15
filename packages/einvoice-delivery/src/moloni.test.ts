import { describe, expect, it } from "vitest";
import type { MoloniConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { fakeFetch } from "./fake-fetch.testing";
import { legalInvoiceFile, sendDocument, verifyConnection } from "./index";
import {
  accountingInput,
  legalDocument,
  legalInput,
} from "./legal-fixtures.testing";
import {
  matchOriginalLines,
  moloniCustomerCode,
  moloniDocumentBody,
  moloniLegalNumber,
  moloniRemoteStatus,
} from "./moloni";

const config: MoloniConnectionConfig = {
  provider: "moloni",
  companyId: "5",
  companies: [{ id: "5", name: "Calibrações Lda" }],
  invoiceSetId: "11",
  creditNoteSetId: "12",
  productReference: "CALIB",
  productId: "77",
  maturityDateId: "3",
  paymentMethodId: "4",
  taxes: { "VAT:standard:23": "1" },
  exemptions: { "VAT:reverse_charge:0": "M40" },
  closeDocuments: true,
};

function context(fetch: ReturnType<typeof fakeFetch>["fetch"]) {
  return {
    fetch,
    environment: "production" as const,
    config,
    secret: "access-token",
  };
}

const portugueseBuyer = legalInput({
  language: "pt",
  buyer: {
    country: "PT",
    publicBody: false,
    person: false,
    vatNumber: "PT501442600",
    fiscalCode: null,
    endpoint: null,
    subdivision: null,
  },
  lines: [{ ratePercent: "23", exemptionCode: null }],
});

const portugueseInput = accountingInput({
  currency: "EUR",
  lines: [
    {
      description: "Calibração de balança",
      quantity: 1,
      unitPriceCents: 12000,
      amountCents: 12000,
      discountCents: 0,
      taxCents: 2760,
      taxKey: "VAT:standard:23",
      taxable: true,
      providerTaxCode: "1",
    },
  ],
  discountCents: 0,
  taxCents: 2760,
  totalCents: 14760,
});

const closedInvoice = {
  document_id: 9100,
  customer_id: 300,
  number: 145,
  status: 1,
  net_value: 147.6,
  taxes_value: 27.6,
  reconciled_value: 0,
  document_set: { document_set_id: 11, name: "A2026" },
  document_type: { document_type_id: 1, saft_code: "FT" },
};

describe("Moloni", () => {
  it("names the legal document by type, series and number", () => {
    expect(moloniLegalNumber(closedInvoice)).toBe("FT A2026/145");
    expect(moloniLegalNumber({ number: 3 })).toBe("3");
    expect(moloniLegalNumber({})).toBeNull();
  });

  it("maps draft, closed and settled documents", () => {
    expect(
      moloniRemoteStatus({ ...closedInvoice, status: 0 }, "invoice"),
    ).toMatchObject({ status: "SUBMITTED", legal: { status: "draft" } });
    expect(moloniRemoteStatus(closedInvoice, "invoice")).toMatchObject({
      status: "DELIVERED",
      providerTaxCents: 2760,
      legal: { status: "issued", number: "FT A2026/145" },
    });
    expect(
      moloniRemoteStatus(
        { ...closedInvoice, reconciled_value: 147.6, atcud: "CSDF7T5H-145" },
        "invoice",
      ),
    ).toMatchObject({
      status: "PAID",
      legal: { detail: "ATCUD CSDF7T5H-145" },
    });
  });

  it("sends exempt lines with the exemption reason and no tax", () => {
    const body = moloniDocumentBody(
      config,
      "invoice",
      "INV-9",
      accountingInput({
        lines: [
          {
            description: "Calibration for an EU customer",
            quantity: 1,
            unitPriceCents: 10000,
            amountCents: 10000,
            discountCents: 0,
            taxCents: 0,
            taxKey: "VAT:reverse_charge:0",
            taxable: false,
            providerTaxCode: null,
          },
        ],
      }),
      legalInput({ lines: [{ ratePercent: "0", exemptionCode: "M40" }] }),
      "300",
    );
    expect(body).toMatchObject({
      document_set_id: 11,
      customer_id: 300,
      our_reference: "INV-9",
      status: 1,
      maturity_date_id: 3,
      products: [
        {
          product_id: 77,
          price: 100,
          taxes: [],
          exemption_reason: "M40",
        },
      ],
    });
  });

  it("ties credit-note lines to the invoice lines", () => {
    expect(matchOriginalLines(["501", "502"], 2)).toEqual(["501", "502"]);
    expect(matchOriginalLines(["501"], 3)).toEqual(["501", "501", "501"]);
    expect(() => matchOriginalLines(["501", "502"], 3)).toThrow(
      /could not be matched/,
    );
    const body = moloniDocumentBody(
      config,
      "credit_note",
      "CN-1",
      { ...portugueseInput, originalInvoiceId: "9100" },
      portugueseBuyer,
      "300",
      ["501"],
    );
    expect(body).toMatchObject({
      document_set_id: 12,
      associated_documents: [{ associated_id: 9100, value: 147.6 }],
      products: [{ related_id: 501 }],
    });
    expect(body).not.toHaveProperty("expiration_date");
  });

  it("finds or creates the customer, inserts the invoice closed and reads it back", async () => {
    const { fetch, calls } = fakeFetch([
      { json: [] },
      { json: [] },
      { json: [{ country_id: 1, iso_3166_1: "PT" }] },
      { json: [{ language_id: 1, code: "pt" }] },
      { json: { valid: 1, customer_id: 300 } },
      { json: { valid: 1, document_id: 9100 } },
      { json: closedInvoice },
    ]);
    const result = await sendDocument(
      context(fetch),
      legalDocument({ accounting: portugueseInput, legal: portugueseBuyer }),
    );
    expect(result).toMatchObject({
      reference: "9100",
      status: "DELIVERED",
      contactId: "300",
      legal: { number: "FT A2026/145", status: "issued" },
    });
    const paths = calls.map((call) => new URL(call.url).pathname);
    expect(paths).toEqual([
      "/v1/invoices/getOne/",
      "/v1/customers/getByVat/",
      "/v1/countries/getAll/",
      "/v1/languages/getAll/",
      "/v1/customers/insert/",
      "/v1/invoices/insert/",
      "/v1/documents/getOne/",
    ]);
    const tokenUrl = new URL(calls[0]?.url ?? "");
    expect(tokenUrl.searchParams.get("access_token")).toBe("access-token");
    expect(tokenUrl.searchParams.get("json")).toBe("true");
    expect(JSON.parse(calls[1]?.body ?? "{}")).toEqual({
      company_id: 5,
      vat: "501442600",
    });
    expect(JSON.parse(calls[4]?.body ?? "{}")).toMatchObject({
      number: moloniCustomerCode("8a0d3d6e-0000-4000-8000-000000000001"),
      maturity_date_id: 3,
      payment_method_id: 4,
      country_id: 1,
    });
  });

  it("adopts an invoice already inserted with this number", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { document_id: 9100 } },
      { json: closedInvoice },
    ]);
    const result = await sendDocument(
      context(fetch),
      legalDocument({ accounting: portugueseInput, legal: portugueseBuyer }),
    );
    expect(result.reference).toBe("9100");
    expect(calls).toHaveLength(2);
  });

  it("reports field errors as a refused document", async () => {
    const { fetch } = fakeFetch([
      { json: [] },
      {
        json: [
          {
            code: "2 document_set_id",
            description: "Field 'document_set_id' must be integer",
          },
        ],
      },
    ]);
    await expect(
      sendDocument(
        context(fetch),
        legalDocument({
          accounting: { ...portugueseInput, contactId: "300" },
          legal: portugueseBuyer,
        }),
      ),
    ).rejects.toMatchObject({
      code: "document_rejected",
      providerCode: "2 document_set_id",
    });
  });

  it("refuses an expired token as refused credentials", async () => {
    const { fetch } = fakeFetch([
      {
        status: 400,
        json: {
          error: "invalid_grant",
          error_description: "Token is no longer valid",
        },
      },
    ]);
    await expect(verifyConnection(context(fetch))).rejects.toMatchObject({
      code: "credentials_rejected",
    });
  });

  it("downloads the PDF from the link Moloni gives", async () => {
    const { fetch, calls } = fakeFetch([
      { json: closedInvoice },
      { json: { url: "https://www.moloni.pt/downloads/abc" } },
      { text: "%PDF-1.7" },
    ]);
    const file = await legalInvoiceFile(
      context(fetch),
      "9100",
      "invoice",
      "pdf",
    );
    expect(file?.fileName).toBe("FT_A2026_145.pdf");
    expect(calls[2]?.url).toBe("https://www.moloni.pt/downloads/abc");
    expect(calls[2]?.headers.get("authorization")).toBeNull();
    expect(
      await legalInvoiceFile(
        context(fakeFetch([]).fetch),
        "9100",
        "invoice",
        "xml",
      ),
    ).toBeNull();
  });
});
