import {
  constants,
  createDecipheriv,
  createHash,
  privateDecrypt,
} from "node:crypto";
import type { KsefConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { describe, expect, it } from "vitest";
import { fakeFetch } from "../fake-fetch.testing";
import { testEncryptionCertificate } from "../keys.testing";
import type { DeliveryContext, OutgoingDocument } from "../types";
import { isDeliveryError } from "../types";
import { ksefAdapter } from "./client";

const config: KsefConnectionConfig = {
  provider: "ksef",
  nip: "2234567895",
  taxpayerSize: "standard",
};

const mf = testEncryptionCertificate();

const KEYS = [
  {
    certificate: mf.certificateBase64,
    certificateId: "a",
    publicKeyId: "x".repeat(44),
    validFrom: "2025-01-01T00:00:00Z",
    validTo: "2099-01-01T00:00:00Z",
    usage: ["KsefTokenEncryption", "SymmetricKeyEncryption"],
  },
];

function authReplies() {
  return [
    {
      json: {
        challenge: "20250514-CR-226FB7B000-3ACF9BE4C0-10",
        timestamp: "2026-12-14T10:00:00Z",
        timestampMs: 1797242400000,
        clientIp: "127.0.0.1",
      },
    },
    { json: KEYS },
    {
      status: 202,
      json: {
        referenceNumber: "20250514-AU-2DFC46C000-3AC6D5877F-D4",
        authenticationToken: { token: "op-token", validUntil: "2099-01-01" },
      },
    },
    { json: { status: { code: 100, description: "Uwierzytelnianie w toku" } } },
    { json: { status: { code: 200, description: "Sukces" } } },
    {
      json: {
        accessToken: { token: "access", validUntil: "2099-01-01" },
        refreshToken: { token: "refresh", validUntil: "2099-01-01" },
      },
    },
  ];
}

function context(
  fetch: DeliveryContext["fetch"],
): DeliveryContext<KsefConnectionConfig> {
  return {
    fetch,
    environment: "sandbox",
    config,
    secret: "token-from-ksef",
    sleep: () => Promise.resolve(),
  };
}

function rsaDecrypt(base64: string): Buffer {
  return privateDecrypt(
    {
      key: mf.privateKeyPem,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: "sha256",
    },
    Buffer.from(base64, "base64"),
  );
}

const XML =
  '<?xml version="1.0" encoding="UTF-8"?>\n<Faktura><Fa><P_1>2026-12-14</P_1></Fa></Faktura>\n';

const document: OutgoingDocument = {
  kind: "invoice",
  number: "FV-2026-0042",
  issueDate: "2026-12-14",
  trackingId: "t",
  fileName: "FV-2026-0042.xml",
  mimeType: "application/xml",
  payload: XML,
  syntax: "fa3",
  recipient: null,
  processingRule: null,
  voucher: null,
  accounting: null,
  pdf: null,
};

describe("KSeF 2.0 client against a fake API", () => {
  it("authenticates with the encrypted token, sends the AES-encrypted invoice in an online session and closes it", async () => {
    const { fetch, calls } = fakeFetch([
      ...authReplies(),
      {
        status: 201,
        json: {
          referenceNumber: "20250625-SO-2C3E6C8000-B675CF5D68-07",
          validUntil: "2099-01-01",
        },
      },
      {
        status: 202,
        json: { referenceNumber: "20250625-EE-319D7EE000-B67F415CDC-2C" },
      },
      { status: 204, text: "" },
    ]);
    const result = await ksefAdapter.send(context(fetch), document);
    expect(result.reference).toBe(
      "20250625-SO-2C3E6C8000-B675CF5D68-07/20250625-EE-319D7EE000-B67F415CDC-2C",
    );
    expect(result.status).toBe("SUBMITTED");
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "POST https://api-demo.ksef.mf.gov.pl/v2/auth/challenge",
      "GET https://api-demo.ksef.mf.gov.pl/v2/security/public-key-certificates",
      "POST https://api-demo.ksef.mf.gov.pl/v2/auth/ksef-token",
      "GET https://api-demo.ksef.mf.gov.pl/v2/auth/20250514-AU-2DFC46C000-3AC6D5877F-D4",
      "GET https://api-demo.ksef.mf.gov.pl/v2/auth/20250514-AU-2DFC46C000-3AC6D5877F-D4",
      "POST https://api-demo.ksef.mf.gov.pl/v2/auth/token/redeem",
      "POST https://api-demo.ksef.mf.gov.pl/v2/sessions/online",
      "POST https://api-demo.ksef.mf.gov.pl/v2/sessions/online/20250625-SO-2C3E6C8000-B675CF5D68-07/invoices",
      "POST https://api-demo.ksef.mf.gov.pl/v2/sessions/online/20250625-SO-2C3E6C8000-B675CF5D68-07/close",
    ]);
    const auth = JSON.parse(calls[2]?.body ?? "{}");
    expect(auth.contextIdentifier).toEqual({
      type: "Nip",
      value: "2234567895",
    });
    expect(rsaDecrypt(auth.encryptedToken).toString()).toBe(
      "token-from-ksef|1797242400000",
    );
    expect(calls[3]?.headers.get("authorization")).toBe("Bearer op-token");
    const opened = JSON.parse(calls[6]?.body ?? "{}");
    expect(opened.formCode).toEqual({
      systemCode: "FA (3)",
      schemaVersion: "1-0E",
      value: "FA",
    });
    expect(calls[6]?.headers.get("authorization")).toBe("Bearer access");
    const key = rsaDecrypt(opened.encryption.encryptedSymmetricKey);
    const iv = Buffer.from(opened.encryption.initializationVector, "base64");
    const sent = JSON.parse(calls[7]?.body ?? "{}");
    const decipher = createDecipheriv("aes-256-cbc", key, iv);
    const plain = Buffer.concat([
      decipher.update(Buffer.from(sent.encryptedInvoiceContent, "base64")),
      decipher.final(),
    ]).toString("utf8");
    expect(plain).toBe(XML);
    const hash = createHash("sha256").update(XML).digest("base64");
    expect(sent.invoiceHash).toBe(hash);
    expect(sent.invoiceSize).toBe(Buffer.byteLength(XML));
    expect(result.clearance?.verificationUrl).toBe(
      `https://qr-demo.ksef.mf.gov.pl/invoice/2234567895/14-12-2026/${hash.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`,
    );
  });

  it("reads the KSeF number and the UPO once the invoice is processed", async () => {
    const { fetch, calls } = fakeFetch([
      ...authReplies(),
      {
        json: {
          ordinalNumber: 1,
          referenceNumber: "inv",
          invoiceHash: "h",
          invoicingDate: "2026-12-14T10:00:05Z",
          acquisitionDate: "2026-12-14T10:00:09Z",
          ksefNumber: "2234567895-20261214-0100001AF629-AF",
          status: { code: 200, description: "Sukces" },
        },
      },
      {
        text: "<Potwierdzenie/>",
        headers: { "content-type": "application/xml" },
      },
    ]);
    const remote = await ksefAdapter.status(
      context(fetch),
      "ses/inv",
      "invoice",
    );
    expect(remote.status).toBe("CLEARED");
    expect(remote.clearance?.number).toBe(
      "2234567895-20261214-0100001AF629-AF",
    );
    expect(remote.clearance?.receipt).toBe("<Potwierdzenie/>");
    expect(remote.at?.toISOString()).toBe("2026-12-14T10:00:09.000Z");
    expect(calls.at(-1)?.url).toBe(
      "https://api-demo.ksef.mf.gov.pl/v2/sessions/ses/invoices/inv/upo",
    );
  });

  it("keeps polling while KSeF processes, fails with the KSeF code on a semantic error, and takes the original number of a duplicate", async () => {
    const processing = fakeFetch([
      ...authReplies(),
      { json: { status: { code: 150, description: "Trwa przetwarzanie" } } },
    ]);
    const waiting = await ksefAdapter.status(
      context(processing.fetch),
      "ses/inv",
      "invoice",
    );
    expect(waiting.status).toBeNull();
    expect(waiting.providerStatusCode).toBe("150");
    const rejected = fakeFetch([
      ...authReplies(),
      {
        json: {
          status: {
            code: 450,
            description: "Błąd weryfikacji semantyki dokumentu faktury",
            details: ["P_15 nie zgadza się z sumą"],
          },
        },
      },
    ]);
    const failed = await ksefAdapter.status(
      context(rejected.fetch),
      "ses/inv",
      "invoice",
    );
    expect(failed).toMatchObject({
      status: "FAILED",
      providerStatusCode: "KSeF 450",
      reason:
        "Błąd weryfikacji semantyki dokumentu faktury — P_15 nie zgadza się z sumą",
    });
    const duplicate = fakeFetch([
      ...authReplies(),
      {
        json: {
          status: {
            code: 440,
            description: "Duplikat faktury",
            extensions: {
              originalSessionReferenceNumber: "s0",
              originalKsefNumber: "2234567895-20261201-0100001AF629-AF",
            },
          },
        },
      },
    ]);
    const cleared = await ksefAdapter.status(
      context(duplicate.fetch),
      "ses/inv",
      "invoice",
    );
    expect(cleared.status).toBe("CLEARED");
    expect(cleared.clearance?.number).toBe(
      "2234567895-20261201-0100001AF629-AF",
    );
  });

  it("a refused token is a credential error with the KSeF status code", async () => {
    const replies = authReplies().slice(0, 3);
    const { fetch } = fakeFetch([
      ...replies,
      {
        json: {
          status: {
            code: 450,
            description:
              "Uwierzytelnianie zakończone niepowodzeniem z powodu błędnego tokenu",
            details: ["Token unieważniony"],
          },
        },
      },
    ]);
    const error = await ksefAdapter.verify(context(fetch)).catch((e) => e);
    expect(isDeliveryError(error)).toBe(true);
    expect(error).toMatchObject({
      code: "credentials_rejected",
      providerCode: "KSeF 450",
    });
  });

  it("an HTTP 400 carries the KSeF error code and description", async () => {
    const { fetch } = fakeFetch([
      {
        status: 400,
        json: {
          title: "Bad Request",
          status: 400,
          detail: "Żądanie jest nieprawidłowe.",
          errors: [
            {
              code: 21405,
              description: "Błąd walidacji danych wejściowych.",
              details: ["Wskazany kod formularza nie jest wspierany."],
            },
          ],
        },
      },
    ]);
    const error = await ksefAdapter
      .send(context(fetch), document)
      .catch((e) => e);
    expect(error).toMatchObject({
      code: "document_rejected",
      providerCode: "21405",
      message:
        "Błąd walidacji danych wejściowych. — Wskazany kod formularza nie jest wspierany.",
    });
  });
});
