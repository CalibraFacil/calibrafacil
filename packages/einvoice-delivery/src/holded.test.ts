import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { HoldedConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { fakeFetch } from "./fake-fetch.testing";
import {
  holdedContactBody,
  holdedDocumentBody,
  holdedRemoteStatus,
  readHoldedCredential,
  readHoldedWebhook,
  serializeHoldedCredential,
  verifyHoldedSignature,
} from "./holded";
import { legalInvoiceFile, sendDocument } from "./index";
import {
  accountingInput,
  legalDocument,
  legalInput,
} from "./legal-fixtures.testing";

const config: HoldedConnectionConfig = {
  provider: "holded",
  invoiceSeriesId: "series-f",
  creditNoteSeriesId: "series-r",
  taxes: { "VAT:standard:21": "s_iva_21" },
  approveDocuments: true,
  webhookId: null,
};

const secret = serializeHoldedCredential({
  apiKey: "holded-key",
  webhookSecret: "whsec_abc",
});

function context(fetch: ReturnType<typeof fakeFetch>["fetch"]) {
  return { fetch, environment: "production" as const, config, secret };
}

const spanish = legalInput({
  language: "es",
  buyer: {
    country: "ES",
    publicBody: false,
    person: false,
    vatNumber: "B12345674",
    fiscalCode: null,
    endpoint: null,
    subdivision: "ES-M",
  },
  lines: [{ ratePercent: "21", exemptionCode: null }],
});

const spanishInput = accountingInput({
  lines: [
    {
      description: "Calibración de termómetro",
      quantity: 3,
      unitPriceCents: 4000,
      amountCents: 12000,
      discountCents: 0,
      taxCents: 2520,
      taxKey: "VAT:standard:21",
      taxable: true,
      providerTaxCode: "s_iva_21",
    },
  ],
  discountCents: 0,
  taxCents: 2520,
  totalCents: 14520,
});

const approved = {
  id: "65f0aa",
  document_number: "F260042",
  draft: false,
  approved_at: "2026-12-15T13:00:00+01:00",
  status: "pending",
  tax: "25.20",
};

describe("Holded", () => {
  it("keeps the API key and the webhook secret together", () => {
    expect(readHoldedCredential(secret)).toEqual({
      apiKey: "holded-key",
      webhookSecret: "whsec_abc",
    });
    expect(readHoldedCredential("plain-key")).toEqual({
      apiKey: "plain-key",
      webhookSecret: null,
    });
  });

  it("creates intra-community customers with the intra operation", () => {
    const body = holdedContactBody(
      accountingInput({
        lines: [
          {
            ...spanishInput.lines[0]!,
            taxKey: "VAT:reverse_charge:0",
            taxable: false,
          },
        ],
      }),
      { ...spanish, buyer: { ...spanish.buyer, country: "FR" } },
    );
    expect(body).toMatchObject({
      tax_operation: "intra",
      custom_id: "8a0d3d6e-0000-4000-8000-000000000001",
      type: "client",
    });
  });

  it("uses the chosen series and the mapped tax, and names the rectified invoice", () => {
    const body = holdedDocumentBody(
      config,
      "credit_note",
      "CN-1",
      "track-9",
      spanishInput,
      { ...spanish, originalLegalNumber: "F260042" },
      "c1",
    );
    expect(body).toMatchObject({
      contact_id: "c1",
      number_line_id: "series-r",
      description: "CN-1 · F260042",
      notes: "CF:track-9",
      due_date: null,
      items: [{ units: 3, price: "40", taxes: ["s_iva_21"], type: "service" }],
    });
    expect(body).not.toHaveProperty("number");
  });

  it("creates, approves and reads the invoice with its VERI*FACTU series", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { items: [] } },
      { json: { items: [] } },
      { status: 201, json: { id: "c1" } },
      { json: { items: [] } },
      { status: 201, json: { id: "65f0aa" } },
      { json: { ...approved, draft: true, approved_at: null } },
      { json: {} },
      { json: approved },
      { json: { items: [{ id: "series-f", verifactu_excluded: false }] } },
    ]);
    const result = await sendDocument(
      context(fetch),
      legalDocument({ accounting: spanishInput, legal: spanish }),
    );
    expect(result).toMatchObject({
      reference: "65f0aa",
      status: "DELIVERED",
      contactId: "c1",
      providerTaxCents: 2520,
      legal: { number: "F260042", status: "issued", detail: "verifactu" },
    });
    expect(
      calls.map((call) => `${call.method} ${new URL(call.url).pathname}`),
    ).toEqual([
      "GET /api/v2/contacts",
      "GET /api/v2/contacts",
      "POST /api/v2/contacts",
      "GET /api/v2/invoices",
      "POST /api/v2/invoices",
      "GET /api/v2/invoices/65f0aa",
      "POST /api/v2/invoices/65f0aa/approve",
      "GET /api/v2/invoices/65f0aa",
      "GET /api/v2/numbering-series/invoice",
    ]);
    expect(calls[0]?.headers.get("authorization")).toBe("Bearer holded-key");
  });

  it("adopts the invoice it already created for this send", async () => {
    const { fetch, calls } = fakeFetch([
      {
        json: {
          items: [
            { id: "65f0aa", notes: "CF:0f6c2b8e-1111-4000-8000-000000000042" },
          ],
        },
      },
      { json: approved },
      { json: { items: [{ id: "series-f", verifactu_excluded: true }] } },
    ]);
    const result = await sendDocument(
      context(fetch),
      legalDocument({
        accounting: { ...spanishInput, contactId: "c1" },
        legal: spanish,
      }),
    );
    expect(result.legal?.detail).toBe("verifactu_excluded");
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("maps drafts, payments and cancellations", () => {
    expect(holdedRemoteStatus({ draft: true }, "invoice")).toMatchObject({
      status: "SUBMITTED",
      legal: { status: "draft", number: null },
    });
    expect(
      holdedRemoteStatus({ ...approved, status: "completed" }, "invoice"),
    ).toMatchObject({ status: "PAID" });
    expect(
      holdedRemoteStatus({ ...approved, status: "cancelled" }, "invoice"),
    ).toMatchObject({ status: "REJECTED", legal: { status: "cancelled" } });
  });

  it("explains a plan limit instead of calling it refused credentials", async () => {
    const { fetch } = fakeFetch([
      {
        status: 402,
        json: { title: "Payment Required", detail: "Annual limit" },
      },
    ]);
    await expect(
      sendDocument(
        context(fetch),
        legalDocument({ accounting: spanishInput, legal: spanish }),
      ),
    ).rejects.toMatchObject({
      code: "document_rejected",
      providerCode: "plan_limit",
    });
  });

  it("downloads the PDF", async () => {
    const { fetch, calls } = fakeFetch([
      { json: approved },
      { text: "%PDF-1.7" },
    ]);
    const file = await legalInvoiceFile(
      context(fetch),
      "65f0aa",
      "invoice",
      "pdf",
    );
    expect(file?.fileName).toBe("F260042.pdf");
    expect(new URL(calls[1]?.url ?? "").pathname).toBe(
      "/api/v2/invoices/65f0aa/pdf",
    );
  });

  it("checks the webhook signature over the raw body", () => {
    const body = JSON.stringify({ id: "65f0aa", type: "invoice" });
    const signature = `sha256=${createHmac("sha256", "whsec_abc").update(body).digest("hex")}`;
    expect(verifyHoldedSignature("whsec_abc", body, signature)).toBe(true);
    expect(verifyHoldedSignature("whsec_other", body, signature)).toBe(false);
    expect(verifyHoldedSignature("whsec_abc", `${body} `, signature)).toBe(
      false,
    );
    expect(verifyHoldedSignature("whsec_abc", body, null)).toBe(false);
    expect(readHoldedWebhook(body)).toBe("65f0aa");
    expect(readHoldedWebhook(JSON.stringify({ data: { id: "x1" } }))).toBe(
      "x1",
    );
  });
});
