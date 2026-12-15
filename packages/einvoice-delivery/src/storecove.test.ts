import { describe, expect, it } from "vitest";
import { fakeFetch } from "./fake-fetch.testing";
import {
  lookupRecipient,
  remoteStatus,
  sendDocument,
  verifyConnection,
} from "./index";
import { readStorecoveWebhook } from "./storecove";
import type { OutgoingDocument } from "./types";

const config = { provider: "storecove", legalEntityId: 4321 } as const;

function context(fetch: ReturnType<typeof fakeFetch>["fetch"]) {
  return {
    fetch,
    environment: "production" as const,
    config,
    secret: "sc-key",
  };
}

const recipient = { scheme: "9925", identifier: "BE0437299999" };

const document: OutgoingDocument = {
  kind: "credit_note",
  number: "NC-2026-0003",
  issueDate: "2026-12-03",
  trackingId: "6f2c1a9e-0000-4000-8000-000000000003",
  fileName: "NC-2026-0003.peppol-bis.xml",
  mimeType: "application/xml",
  payload: "<CreditNote/>",
  syntax: "ubl",
  recipient,
  processingRule: null,
  voucher: null,
  accounting: null,
  pdf: null,
};

describe("Storecove", () => {
  it("submits the raw UBL for parsing, routed by the buyer's identifier", async () => {
    const fake = fakeFetch([{ json: { guid: "a1b2c3" } }]);
    const result = await sendDocument(context(fake.fetch), document);
    expect(result).toMatchObject({ reference: "a1b2c3", status: "SUBMITTED" });
    const [call] = fake.calls;
    expect(call?.url).toBe(
      "https://api.storecove.com/api/v2/document_submissions",
    );
    expect(call?.headers.get("authorization")).toBe("Bearer sc-key");
    const body = JSON.parse(call?.body ?? "{}");
    expect(body).toMatchObject({
      legalEntityId: 4321,
      idempotencyGuid: document.trackingId,
      routing: { eIdentifiers: [{ scheme: "BE:VAT", id: "BE0437299999" }] },
      document: {
        documentType: "invoice",
        rawDocumentData: { parse: true, parseStrategy: "ubl" },
      },
    });
    expect(
      Buffer.from(body.document.rawDocumentData.document, "base64").toString(),
    ).toBe("<CreditNote/>");
  });

  it("reports validation errors with their source", async () => {
    const fake = fakeFetch([
      {
        status: 422,
        json: [{ source: "document", details: "BR-CO-15 failed" }],
      },
    ]);
    await expect(
      sendDocument(context(fake.fetch), document),
    ).rejects.toMatchObject({
      code: "document_rejected",
      providerCode: "document",
      message: "BR-CO-15 failed",
    });
  });

  it("refuses an identifier scheme it cannot route", async () => {
    const fake = fakeFetch([]);
    await expect(
      sendDocument(context(fake.fetch), {
        ...document,
        recipient: { scheme: "9999", identifier: "x" },
      }),
    ).rejects.toMatchObject({ code: "recipient_missing" });
  });

  it("asks discovery whether the buyer receives credit notes", async () => {
    const fake = fakeFetch([{ json: { code: "NOK", email: false } }]);
    const result = await lookupRecipient(
      context(fake.fetch),
      recipient,
      "credit_note",
    );
    expect(result).toEqual({ registered: false, acceptsDocument: false });
    expect(JSON.parse(fake.calls[0]?.body ?? "{}")).toEqual({
      documentTypes: ["creditnote"],
      network: "peppol",
      metaScheme: "iso6523-actorid-upis",
      scheme: "be:vat",
      identifier: "BE0437299999",
    });
  });

  it("verifies the legal entity and reads its name", async () => {
    const fake = fakeFetch([
      { json: { id: 4321, party_name: "Labo Métrologie SA" } },
    ]);
    await expect(verifyConnection(context(fake.fetch))).resolves.toEqual({
      accountName: "Labo Métrologie SA",
    });
    expect(fake.calls[0]?.url).toBe(
      "https://api.storecove.com/api/v2/legal_entities/4321",
    );
  });

  it("treats sending evidence as delivery and its absence as no change", async () => {
    const missing = fakeFetch([{ status: 404, text: "" }]);
    await expect(
      remoteStatus(context(missing.fetch), "a1b2c3", "invoice"),
    ).resolves.toMatchObject({
      status: null,
    });
    const found = fakeFetch([
      {
        json: {
          network: "peppol",
          evidence: {
            receiving_accesspoint: "CN=PBE000001",
            timestamp: "2026-12-03T10:00:00Z",
          },
        },
      },
    ]);
    const delivered = await remoteStatus(
      context(found.fetch),
      "a1b2c3",
      "invoice",
    );
    expect(delivered).toMatchObject({
      status: "DELIVERED",
      providerStatus: "Delivered to CN=PBE000001",
    });
    expect(found.calls[0]?.url).toBe(
      "https://api.storecove.com/api/v2/document_submissions/a1b2c3/evidence/sending",
    );
  });

  it("reads webhook bodies without trusting unknown events", () => {
    expect(
      readStorecoveWebhook('{"guid":"g1","event":"succeeded"}'),
    ).toMatchObject({
      reference: "g1",
      status: { status: "DELIVERED" },
    });
    expect(
      readStorecoveWebhook({ guid: "g2", event: "failed", details: "no AP" }),
    ).toMatchObject({
      status: { status: "FAILED", reason: "no AP" },
    });
    expect(
      readStorecoveWebhook({ guid: "g3", responseCode: "AP" }),
    ).toMatchObject({
      status: { status: "ACCEPTED", providerStatusCode: "AP" },
    });
    expect(readStorecoveWebhook("not json")).toMatchObject({
      reference: null,
      status: { status: null },
    });
  });
});
