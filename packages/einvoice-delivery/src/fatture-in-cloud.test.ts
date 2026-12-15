import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { FattureInCloudConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { fakeFetch } from "./fake-fetch.testing";
import {
  fattureInCloudDocumentBody,
  fattureInCloudRecipient,
  fattureInCloudRemoteStatus,
  readFattureInCloudWebhook,
  verifyFattureInCloudToken,
} from "./fatture-in-cloud";
import { legalInvoiceFile, remoteStatus, sendDocument } from "./index";
import {
  accountingInput,
  legalDocument,
  legalInput,
} from "./legal-fixtures.testing";

const config: FattureInCloudConnectionConfig = {
  provider: "fatture_in_cloud",
  companyId: "108061",
  companies: [{ id: "108061", name: "Taratura Srl" }],
  vatTypes: { "VAT:standard:22": "1" },
  paymentMethod: "MP05",
  sendToSdi: true,
  splitPayment: true,
  stampDuty: true,
  subscriptionId: null,
};

function context(fetch: ReturnType<typeof fakeFetch>["fetch"]) {
  return {
    fetch,
    environment: "production" as const,
    config,
    secret: "access-token",
  };
}

describe("Fatture in Cloud", () => {
  it("routes the SdI recipient from the customer's electronic address", () => {
    const buyer = legalInput().buyer;
    expect(fattureInCloudRecipient(buyer)).toEqual({
      eiCode: "ABC1234",
      pec: null,
    });
    expect(
      fattureInCloudRecipient({ ...buyer, endpoint: "fatture@pec.example.it" }),
    ).toEqual({ eiCode: "0000000", pec: "fatture@pec.example.it" });
    expect(fattureInCloudRecipient({ ...buyer, endpoint: null })).toEqual({
      eiCode: "0000000",
      pec: null,
    });
    expect(
      fattureInCloudRecipient({ ...buyer, endpoint: null, country: "DE" }),
    ).toEqual({ eiCode: "XXXXXXX", pec: null });
    expect(
      fattureInCloudRecipient({
        ...buyer,
        endpoint: "uf7zqx",
        publicBody: true,
      }),
    ).toEqual({ eiCode: "UF7ZQX", pec: null });
  });

  it("builds the e-invoice with the mapped VAT type, split payment and the reference to the original", () => {
    const body = fattureInCloudDocumentBody(
      context(fakeFetch([]).fetch),
      "credit_note",
      "CN-2026-0003",
      "track-1",
      accountingInput(),
      legalInput({
        splitPayment: true,
        originalLegalNumber: "12/A",
        originalIssueDate: "2026-12-01",
      }),
      "555",
    );
    expect(body).toMatchObject({
      data: {
        type: "credit_note",
        subject: "CF track-1",
        visible_subject: "CN-2026-0003",
        use_split_payment: true,
        e_invoice: true,
        ei_data: {
          payment_method: "MP05",
          invoice_number: "12/A",
          invoice_date: "2026-12-01",
        },
        entity: { id: 555, ei_code: "ABC1234", vat_number: "01234567897" },
        items_list: [{ qty: 2, net_price: 50, discount: 10, vat: { id: 1 } }],
        payments_list: [{ amount: 109.8, status: "not_paid" }],
      },
      options: { fix_payments: true },
    });
  });

  it("adds the stamp duty to the payment when the plan asks for it", () => {
    const body = fattureInCloudDocumentBody(
      context(fakeFetch([]).fetch),
      "invoice",
      "INV-1",
      "track-2",
      accountingInput(),
      legalInput({ stampDutyCents: 200 }),
      "555",
    );
    expect(body).toMatchObject({
      data: { stamp_duty: 2, payments_list: [{ amount: 111.8 }] },
    });
  });

  it("creates the client and the invoice, sends it to the SdI and reads the legal number back", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { data: [] } },
      { json: { data: [] } },
      { json: { data: { id: 555 } } },
      { json: { data: { id: 9001, ei_status: "not_sent" } } },
      { json: { data: {} } },
      {
        json: {
          data: {
            id: 9001,
            number: 12,
            numeration: "/A",
            ei_status: "processing",
            amount_vat: 19.8,
            entity: { id: 555 },
          },
        },
      },
    ]);
    const result = await sendDocument(context(fetch), legalDocument());
    expect(result).toMatchObject({
      reference: "9001",
      status: "SUBMITTED",
      providerStatus: "sdi:processing",
      providerTaxCents: 1980,
      contactId: "555",
      legal: { number: "12/A", status: "pending", code: null },
    });
    expect(
      calls.map((call) => `${call.method} ${new URL(call.url).pathname}`),
    ).toEqual([
      "GET /c/108061/issued_documents",
      "GET /c/108061/entities/clients",
      "POST /c/108061/entities/clients",
      "POST /c/108061/issued_documents",
      "POST /c/108061/issued_documents/9001/e_invoice/send",
      "GET /c/108061/issued_documents/9001",
    ]);
    expect(new URL(calls[0]?.url ?? "").searchParams.get("q")).toBe(
      "subject = 'CF 0f6c2b8e-1111-4000-8000-000000000042'",
    );
    expect(calls[0]?.headers.get("authorization")).toBe("Bearer access-token");
  });

  it("adopts the document already created for this send instead of creating another", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { data: [{ id: 9001, ei_status: "sent" }] } },
      {
        json: {
          data: { id: 9001, number: 12, numeration: "/A", ei_status: "sent" },
        },
      },
    ]);
    const result = await sendDocument(context(fetch), legalDocument());
    expect(result.status).toBe("DELIVERED");
    expect(result.legal).toMatchObject({ status: "delivered", code: "RC" });
    expect(calls).toHaveLength(2);
  });

  it("treats a quota 403 as a wait, not as refused credentials", async () => {
    const { fetch } = fakeFetch([
      {
        status: 403,
        headers: { "retry-after": "3600" },
        json: { error: { message: "Quota exceeded" } },
      },
    ]);
    await expect(
      sendDocument(context(fetch), legalDocument()),
    ).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("maps the SdI outcomes and payment", () => {
    expect(
      fattureInCloudRemoteStatus({ ei_status: "discarded" }, "invoice"),
    ).toMatchObject({
      status: "FAILED",
      providerStatusCode: "NS",
      legal: { status: "discarded" },
    });
    expect(
      fattureInCloudRemoteStatus({ ei_status: "not_delivered" }, "invoice"),
    ).toMatchObject({
      status: "DELIVERED",
      legal: { status: "not_delivered", code: "MC" },
    });
    expect(
      fattureInCloudRemoteStatus({ ei_status: "rejected" }, "invoice"),
    ).toMatchObject({ status: "REJECTED", legal: { code: "EC02" } });
    expect(
      fattureInCloudRemoteStatus({ ei_status: "no_response" }, "invoice"),
    ).toMatchObject({
      status: "DELIVERED",
      legal: { status: "deemed_accepted" },
    });
    expect(
      fattureInCloudRemoteStatus(
        {
          ei_status: "sent",
          payments_list: [{ status: "paid" }, { status: "paid" }],
        },
        "invoice",
      ),
    ).toMatchObject({ status: "PAID", legal: { status: "delivered" } });
  });

  it("reads the SdI error reason when the document was discarded", async () => {
    const { fetch } = fakeFetch([
      { json: { data: { id: 9001, ei_status: "discarded", number: 12 } } },
      {
        json: {
          data: {
            code: "00305",
            reason: "IdCodice non valido",
            solution: null,
          },
        },
      },
    ]);
    const remote = await remoteStatus(context(fetch), "9001", "invoice");
    expect(remote).toMatchObject({
      status: "FAILED",
      reason: "00305 · IdCodice non valido",
      legal: { number: "12", detail: "00305 · IdCodice non valido" },
    });
  });

  it("downloads the FatturaPA XML", async () => {
    const { fetch } = fakeFetch([
      { json: { data: { id: 9001, number: 12, numeration: "/A" } } },
      { text: "<p:FatturaElettronica/>" },
    ]);
    const file = await legalInvoiceFile(
      context(fetch),
      "9001",
      "invoice",
      "xml",
    );
    expect(file?.fileName).toBe("12_A.xml");
    expect(new TextDecoder().decode(file?.bytes)).toBe(
      "<p:FatturaElettronica/>",
    );
  });

  describe("webhook token", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ec", {
      namedCurve: "P-256",
    });
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const audience =
      "https://api.example.test/api/einvoice-delivery/webhooks/fatture-in-cloud";

    function token(claims: Record<string, unknown>, alg = "ES256") {
      const header = Buffer.from(JSON.stringify({ alg, typ: "JWT" })).toString(
        "base64url",
      );
      const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
      const signature = sign("sha256", Buffer.from(`${header}.${payload}`), {
        key: privateKey,
        dsaEncoding: "ieee-p1363",
      }).toString("base64url");
      return `Bearer ${header}.${payload}.${signature}`;
    }

    const now = new Date("2026-12-15T12:00:00Z");
    const valid = {
      jti: "198:abc",
      iss: "https://api-v2.fattureincloud.it",
      sub: "company:108061",
      aud: [audience],
      exp: now.getTime() / 1000 + 3600,
    };

    it("accepts a token signed with the published key for this endpoint", () => {
      expect(
        verifyFattureInCloudToken(token(valid), audience, now, pem),
      ).toEqual({
        id: "198:abc",
        subject: "company:108061",
        audience: [audience],
      });
    });

    it("refuses an expired token, another audience, another issuer or a forged signature", () => {
      expect(
        verifyFattureInCloudToken(
          token({ ...valid, exp: now.getTime() / 1000 - 1 }),
          audience,
          now,
          pem,
        ),
      ).toBeNull();
      expect(
        verifyFattureInCloudToken(
          token({ ...valid, aud: ["https://elsewhere.test"] }),
          audience,
          now,
          pem,
        ),
      ).toBeNull();
      expect(
        verifyFattureInCloudToken(
          token({ ...valid, iss: "https://evil.test" }),
          audience,
          now,
          pem,
        ),
      ).toBeNull();
      const forged = token(valid).slice(0, -4) + "AAAA";
      expect(verifyFattureInCloudToken(forged, audience, now, pem)).toBeNull();
      expect(verifyFattureInCloudToken(token(valid), audience, now)).toBeNull();
      expect(verifyFattureInCloudToken(null, audience, now, pem)).toBeNull();
    });

    it("reads binary and structured notifications", () => {
      expect(
        readFattureInCloudWebhook({
          body: JSON.stringify({ data: { ids: [9001, 9002] } }),
          type: "it.fattureincloud.webhooks.issued_documents.e_invoices.status_update",
          subject: "company:108061",
        }),
      ).toEqual({
        companyId: "108061",
        type: "it.fattureincloud.webhooks.issued_documents.e_invoices.status_update",
        ids: ["9001", "9002"],
      });
      expect(
        readFattureInCloudWebhook({
          body: JSON.stringify({
            type: "it.fattureincloud.webhooks.issued_documents.invoices.update",
            subject: "company:7",
            data: { ids: [1] },
          }),
          type: null,
          subject: null,
        }),
      ).toMatchObject({ companyId: "7", ids: ["1"] });
      expect(
        readFattureInCloudWebhook({
          body: "not json",
          type: null,
          subject: null,
        }),
      ).toBeNull();
    });
  });
});
