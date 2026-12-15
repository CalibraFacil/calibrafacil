import { describe, expect, it } from "vitest";
import { readBillitOrderStatus } from "./billit";
import { fakeFetch, failingFetch } from "./fake-fetch.testing";
import {
  lookupRecipient,
  remoteStatus,
  sendDocument,
  verifyConnection,
} from "./index";
import { DeliveryError, type OutgoingDocument } from "./types";

const config = { provider: "billit", partyId: "12345" } as const;

function context(fetch: ReturnType<typeof fakeFetch>["fetch"]) {
  return { fetch, environment: "sandbox" as const, config, secret: "key-1" };
}

const recipient = { scheme: "0208", identifier: "0437299999" };

const document: OutgoingDocument = {
  kind: "invoice",
  number: "FAT-2026-0001",
  issueDate: "2026-12-01",
  trackingId: "6f2c1a9e-0000-4000-8000-000000000001",
  fileName: "FAT-2026-0001.peppol-bis.xml",
  mimeType: "application/xml",
  payload:
    '<?xml version="1.0"?><Invoice><cbc:ID schemeID="0208">1</cbc:ID></Invoice>',
  syntax: "ubl",
  recipient,
  processingRule: null,
  voucher: null,
  accounting: null,
  pdf: null,
};

describe("Billit", () => {
  it("sends the UBL to the sandbox with the party and key headers", async () => {
    const fake = fakeFetch([{ json: 987654 }]);
    const result = await sendDocument(context(fake.fetch), document);
    expect(result).toEqual({
      reference: "987654",
      status: "SUBMITTED",
      providerStatus: "Pending",
    });
    const [call] = fake.calls;
    expect(call?.url).toBe("https://api.sandbox.billit.be/v1/peppol/sendxml");
    expect(call?.method).toBe("POST");
    expect(call?.headers.get("ApiKey")).toBe("key-1");
    expect(call?.headers.get("PartyID")).toBe("12345");
    expect(call?.headers.get("Idempotent-Key")).toBe(document.trackingId);
    expect(call?.headers.get("user-agent")).toBe(
      "einvoice-delivery-client/1.0",
    );
    expect(JSON.parse(call?.body ?? "{}")).toEqual({ XML: document.payload });
  });

  it("reads an object reply that names the identifier", async () => {
    const fake = fakeFetch([{ json: { InboxItemID: 42 } }]);
    const result = await sendDocument(context(fake.fetch), document);
    expect(result.reference).toBe("42");
  });

  it("turns 'customer does not support Peppol' into recipient_not_registered", async () => {
    const fake = fakeFetch([
      {
        status: 400,
        json: {
          errors: [
            {
              Code: "TheCustomerDoesNotSupportPeppolForType_0",
              Description: "no Peppol",
            },
          ],
        },
      },
    ]);
    const error = await sendDocument(context(fake.fetch), document).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(DeliveryError);
    expect(error).toMatchObject({
      code: "recipient_not_registered",
      providerCode: "TheCustomerDoesNotSupportPeppolForType_0",
      message: "no Peppol",
    });
  });

  it("keeps a validation error's code and words", async () => {
    const fake = fakeFetch([
      {
        status: 400,
        json: [
          {
            Code: "GenericError",
            Description: "[BR-S-08] - For each different value",
          },
        ],
      },
    ]);
    await expect(
      sendDocument(context(fake.fetch), document),
    ).rejects.toMatchObject({
      code: "document_rejected",
      providerCode: "GenericError",
      retryable: false,
    });
  });

  it("marks outages and network failures as retryable", async () => {
    const outage = fakeFetch([{ status: 503, text: "down" }]);
    await expect(
      sendDocument(context(outage.fetch), document),
    ).rejects.toMatchObject({
      code: "provider_unavailable",
      providerCode: "HTTP 503",
      retryable: true,
    });
    await expect(
      sendDocument(
        { ...context(outage.fetch), fetch: failingFetch("ECONNRESET") },
        document,
      ),
    ).rejects.toMatchObject({ code: "network", retryable: true });
  });

  it("rejects a credential the provider refuses", async () => {
    const fake = fakeFetch([{ status: 401, text: "" }]);
    await expect(verifyConnection(context(fake.fetch))).rejects.toMatchObject({
      code: "credentials_rejected",
    });
  });

  it("looks the recipient up in the Peppol directory", async () => {
    const fake = fakeFetch([
      {
        json: {
          Registered: true,
          Identifier: "0208:0437299999",
          DocumentTypes: ["BISv3Invoice", "IMR", "MLR"],
          ServiceDetails: [],
        },
      },
    ]);
    const invoice = await lookupRecipient(
      context(fake.fetch),
      recipient,
      "invoice",
    );
    expect(invoice).toEqual({ registered: true, acceptsDocument: true });
    expect(fake.calls[0]?.url).toBe(
      "https://api.sandbox.billit.be/v1/peppol/participantInformation/0208%3A0437299999",
    );
    const again = fakeFetch([
      { json: { Registered: true, DocumentTypes: ["BISv3Invoice"] } },
    ]);
    const credit = await lookupRecipient(
      context(again.fetch),
      recipient,
      "credit_note",
    );
    expect(credit).toEqual({ registered: true, acceptsDocument: false });
  });

  it("follows delivery, the receiver's response and errors", async () => {
    expect(
      readBillitOrderStatus({
        CurrentDocumentDeliveryDetails: {
          IsDocumentDelivered: false,
          DocumentDeliveryStatus: "Pending",
        },
      }).status,
    ).toBeNull();
    expect(
      readBillitOrderStatus({
        CurrentDocumentDeliveryDetails: {
          IsDocumentDelivered: true,
          DocumentDeliveryStatus: "Delivered",
          DocumentDeliveryDate: "2025-04-23T12:57:23.23",
        },
      }),
    ).toMatchObject({ status: "DELIVERED" });
    expect(
      readBillitOrderStatus({
        CurrentDocumentDeliveryDetails: { DocumentDeliveryStatus: "Delivered" },
        Messages: [
          { MessageDirection: "Outgoing", CreationDate: "2026-12-01T10:00:00" },
          {
            MessageDirection: "Incoming",
            Description: "AB: The document has been successfully received.",
            CreationDate: "2026-12-01T11:00:00",
          },
          {
            MessageDirection: "Incoming",
            Description: "RE: Invalid Purchase Order Number.",
            CreationDate: "2026-12-02T09:00:00",
          },
        ],
      }),
    ).toMatchObject({
      status: "REJECTED",
      providerStatusCode: "RE",
      reason: "Invalid Purchase Order Number.",
    });
    expect(
      readBillitOrderStatus({
        CurrentDocumentDeliveryDetails: {
          DocumentDeliveryStatus: "Error",
          DocumentRefusedReasonTC: "InvalidInvoice",
          DocumentRefusedInfo: "The receiver refused the file",
        },
      }),
    ).toMatchObject({ status: "FAILED", providerStatusCode: "InvalidInvoice" });

    const fake = fakeFetch([
      {
        json: {
          CurrentDocumentDeliveryDetails: {
            DocumentDeliveryStatus: "Delivered",
          },
          Messages: [
            {
              MessageDirection: "Incoming",
              Description: "PD: The document has been paid.",
              CreationDate: "2026-12-10T08:00:00",
            },
          ],
        },
      },
    ]);
    const paid = await remoteStatus(context(fake.fetch), "987654", "invoice");
    expect(paid).toMatchObject({ status: "PAID", providerStatusCode: "PD" });
    expect(fake.calls[0]?.url).toBe(
      "https://api.sandbox.billit.be/v1/orders/987654",
    );
  });

  it("refuses anything but UBL", async () => {
    const fake = fakeFetch([]);
    await expect(
      sendDocument(context(fake.fetch), { ...document, syntax: "cii" }),
    ).rejects.toMatchObject({
      code: "configuration",
    });
    expect(fake.calls).toHaveLength(0);
  });
});

describe("status ordering", () => {
  it("moves forward only along the transmission lifecycle", async () => {
    const { laterStatus } = await import("./status");
    expect(laterStatus("SUBMITTED", "DELIVERED")).toBe(true);
    expect(laterStatus("SUBMITTED", "FAILED")).toBe(true);
    expect(laterStatus("DELIVERED", "FAILED")).toBe(false);
    expect(laterStatus("DELIVERED", "SUBMITTED")).toBe(false);
    expect(laterStatus("ACCEPTED", "IN_REVIEW")).toBe(true);
    expect(laterStatus("ACCEPTED", "REJECTED")).toBe(false);
    expect(laterStatus("IN_REVIEW", "PAID")).toBe(true);
    expect(laterStatus("PAID", "ACCEPTED")).toBe(false);
    expect(laterStatus("REJECTED", "PAID")).toBe(false);
  });
});
