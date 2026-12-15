import { describe, expect, it } from "vitest";
import { fakeFetch } from "./fake-fetch.testing";
import { remoteStatus, sendDocument, verifyConnection } from "./index";
import { lexwareVoucherBody, listLexwareCategories } from "./lexware";
import type { OutgoingDocument } from "./types";

const config = {
  provider: "lexware_office",
  categories: {
    domestic: "8f8664a0-fd86-11e1-a21f-0800200c9a66",
    reverseCharge: null,
    export: "ef5b1a6e-f690-4004-9a19-91276348894f",
    exempt: null,
  },
  attachEInvoice: true,
} as const;

function context(fetch: ReturnType<typeof fakeFetch>["fetch"]) {
  return {
    fetch,
    environment: "production" as const,
    config,
    secret: "lx-key",
  };
}

const voucher = {
  lines: [
    {
      ratePercent: 19,
      netCents: 100_00,
      taxCents: 19_00,
      categoryId: config.categories.domestic,
    },
    {
      ratePercent: 7,
      netCents: 50_00,
      taxCents: 3_50,
      categoryId: config.categories.domestic,
    },
  ],
  dueDate: "2026-12-21",
  deliveryDate: "2026-12-05",
  remark: "Kalibrierung – Kunde GmbH",
};

const document: OutgoingDocument = {
  kind: "invoice",
  number: "RE-2026-0007",
  issueDate: "2026-12-07",
  trackingId: "6f2c1a9e-0000-4000-8000-000000000007",
  fileName: "RE-2026-0007.xrechnung-ubl.xml",
  mimeType: "application/xml",
  payload: "<Invoice/>",
  syntax: "ubl",
  recipient: null,
  processingRule: null,
  voucher,
  accounting: null,
  pdf: null,
};

describe("Lexware Office", () => {
  it("builds a net sales voucher with the collective contact and per-rate items", () => {
    expect(lexwareVoucherBody(document, voucher)).toEqual({
      type: "salesinvoice",
      voucherNumber: "RE-2026-0007",
      voucherDate: "2026-12-07",
      shippingDate: "2026-12-05",
      dueDate: "2026-12-21",
      totalGrossAmount: 172.5,
      totalTaxAmount: 22.5,
      taxType: "net",
      useCollectiveContact: true,
      remark: "Kalibrierung – Kunde GmbH",
      voucherItems: [
        {
          amount: 100,
          taxAmount: 19,
          taxRatePercent: 19,
          categoryId: config.categories.domestic,
        },
        {
          amount: 50,
          taxAmount: 3.5,
          taxRatePercent: 7,
          categoryId: config.categories.domestic,
        },
      ],
    });
    expect(
      lexwareVoucherBody({ ...document, kind: "credit_note" }, voucher).type,
    ).toBe("salescreditnote");
  });

  it("creates the voucher, then attaches the e-invoice file", async () => {
    const fake = fakeFetch([
      {
        json: {
          id: "v-1",
          resourceUri: "https://api.lexware.io/v1/vouchers/v-1",
          version: 1,
        },
      },
      { json: { id: "file-1" } },
    ]);
    const result = await sendDocument(context(fake.fetch), document);
    expect(result).toEqual({
      reference: "v-1",
      status: "DELIVERED",
      providerStatus: "open",
    });
    expect(fake.calls[0]?.url).toBe("https://api.lexware.io/v1/vouchers");
    expect(fake.calls[0]?.headers.get("authorization")).toBe("Bearer lx-key");
    expect(fake.calls[1]?.url).toBe(
      "https://api.lexware.io/v1/vouchers/v-1/files",
    );
    expect(fake.calls[1]?.body).toContain(
      'name="file"; filename="RE-2026-0007.xrechnung-ubl.xml"',
    );
  });

  it("skips the file when the lab turned attachments off", async () => {
    const fake = fakeFetch([{ json: { id: "v-2" } }]);
    await sendDocument(
      { ...context(fake.fetch), config: { ...config, attachEInvoice: false } },
      document,
    );
    expect(fake.calls).toHaveLength(1);
  });

  it("reads the legacy issue list", async () => {
    const fake = fakeFetch([
      {
        status: 406,
        json: {
          IssueList: [
            {
              i18nKey: "missing_entity",
              source: "voucherItems[0].categoryId",
              type: "validation_failure",
            },
          ],
        },
      },
    ]);
    await expect(
      sendDocument(context(fake.fetch), document),
    ).rejects.toMatchObject({
      code: "document_rejected",
      providerCode: "missing_entity",
      message: "missing_entity (voucherItems[0].categoryId)",
    });
  });

  it("follows the voucher's payment", async () => {
    const paid = fakeFetch([
      {
        json: {
          openAmount: 0,
          paymentStatus: "balanced",
          voucherStatus: "paidoff",
          paidDate: "2026-12-20T00:00:00.000+01:00",
        },
      },
    ]);
    await expect(
      remoteStatus(context(paid.fetch), "v-1", "invoice"),
    ).resolves.toMatchObject({ status: "PAID" });
    expect(paid.calls[0]?.url).toBe("https://api.lexware.io/v1/payments/v-1");
    const open = fakeFetch([
      { json: { openAmount: 172.5, voucherStatus: "open" } },
    ]);
    await expect(
      remoteStatus(context(open.fetch), "v-1", "invoice"),
    ).resolves.toMatchObject({ status: null, providerStatus: "open" });
    const voided = fakeFetch([{ json: { voucherStatus: "voided" } }]);
    await expect(
      remoteStatus(context(voided.fetch), "v-1", "invoice"),
    ).resolves.toMatchObject({ status: "REJECTED" });
  });

  it("verifies the key with the profile and lists income categories", async () => {
    const fake = fakeFetch([
      { json: { organizationId: "o-1", companyName: "Kalibrierlabor GmbH" } },
    ]);
    await expect(verifyConnection(context(fake.fetch))).resolves.toEqual({
      accountName: "Kalibrierlabor GmbH",
    });
    const categories = fakeFetch([
      {
        json: [
          {
            id: "c-1",
            name: "Dienstleistungen",
            type: "income",
            groupName: "Einnahmen",
          },
          { id: "c-2", name: "Bürobedarf", type: "outgo" },
        ],
      },
    ]);
    await expect(
      listLexwareCategories(context(categories.fetch)),
    ).resolves.toEqual([
      { id: "c-1", name: "Dienstleistungen", groupName: "Einnahmen" },
    ]);
  });
});
