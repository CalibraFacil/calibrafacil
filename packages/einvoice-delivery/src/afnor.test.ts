import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { readCdarLifecycle } from "./cdar";
import { fakeFetch } from "./fake-fetch.testing";
import {
  pollLifecycle,
  remoteStatus,
  sendDocument,
  verifyConnection,
} from "./index";
import type { OutgoingDocument } from "./types";

const pennylane = { provider: "pennylane" } as const;
const generic = {
  provider: "afnor_pa",
  platformName: "Plateforme X",
  baseUrl: "https://pa.example.test/flow/v1/",
  tokenUrl: "https://pa.example.test/oauth/token",
  authMode: "client_credentials",
} as const;

const document: OutgoingDocument = {
  kind: "invoice",
  number: "F-2026-0042",
  issueDate: "2026-12-04",
  trackingId: "6f2c1a9e-0000-4000-8000-000000000042",
  fileName: "F-2026-0042.en16931-cii.xml",
  mimeType: "application/xml",
  payload: "<rsm:CrossIndustryInvoice/>",
  syntax: "cii",
  recipient: null,
  processingRule: "B2B",
  voucher: null,
  accounting: null,
  pdf: null,
};

const cdar = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossDomainAcknowledgementAndResponse xmlns:rsm="urn:x" xmlns:ram="urn:y" xmlns:udt="urn:z">
  <rsm:ExchangedDocument><ram:ID>LC-1</ram:ID></rsm:ExchangedDocument>
  <rsm:AcknowledgementDocument>
    <ram:IssueDateTime><udt:DateTimeString format="204">20261205143000</udt:DateTimeString></ram:IssueDateTime>
    <ram:ReferenceReferencedDocument>
      <ram:IssuerAssignedID>F-2026-0042</ram:IssuerAssignedID>
      <ram:ProcessConditionCode>210</ram:ProcessConditionCode>
      <ram:SpecifiedDocumentStatus>
        <ram:ReasonCode>REF_CT</ram:ReasonCode>
        <ram:Reason>Montant &amp; commande erronés</ram:Reason>
      </ram:SpecifiedDocumentStatus>
    </ram:ReferenceReferencedDocument>
  </rsm:AcknowledgementDocument>
</rsm:CrossDomainAcknowledgementAndResponse>`;

describe("approved platform (AFNOR XP Z12-013 flow API)", () => {
  it("submits the invoice as a multipart flow with its checksum and processing rule", async () => {
    const fake = fakeFetch([
      {
        status: 202,
        json: { flowId: "flow-1", submittedAt: "2026-12-04T10:00:00Z" },
      },
    ]);
    const result = await sendDocument(
      {
        fetch: fake.fetch,
        environment: "production",
        config: pennylane,
        secret: "pl-token",
      },
      document,
    );
    expect(result).toEqual({
      reference: "flow-1",
      status: "SUBMITTED",
      providerStatus: "Pending",
    });
    const [call] = fake.calls;
    expect(call?.url).toBe(
      "https://app.pennylane.com/api/external/flow/v1/flows",
    );
    expect(call?.headers.get("authorization")).toBe("Bearer pl-token");
    expect(call?.headers.get("content-type")).toMatch(
      /^multipart\/form-data; boundary=/,
    );
    expect(call?.body).toContain('name="flowInfo"');
    expect(call?.body).toContain('"flowSyntax":"CII"');
    expect(call?.body).toContain('"processingRule":"B2B"');
    const sha256 = createHash("sha256").update(document.payload).digest("hex");
    expect(call?.body).toContain(`"sha256":"${sha256}"`);
    expect(call?.body).toContain('filename="F-2026-0042.en16931-cii.xml"');
    expect(call?.body).toContain("<rsm:CrossIndustryInvoice/>");
  });

  it("gets a client-credentials token first on a generic platform", async () => {
    const fake = fakeFetch([
      { json: { access_token: "tok-9", token_type: "Bearer" } },
      { json: { limit: 1, filters: {}, results: [] } },
    ]);
    await expect(
      verifyConnection({
        fetch: fake.fetch,
        environment: "sandbox",
        config: generic,
        secret: JSON.stringify({ clientId: "cid", clientSecret: "cs" }),
      }),
    ).resolves.toEqual({ accountName: "Plateforme X" });
    expect(fake.calls[0]?.url).toBe("https://pa.example.test/oauth/token");
    expect(fake.calls[0]?.body).toBe(
      "grant_type=client_credentials&client_id=cid&client_secret=cs",
    );
    expect(fake.calls[1]?.url).toBe(
      "https://pa.example.test/flow/v1/flows/search",
    );
    expect(fake.calls[1]?.headers.get("authorization")).toBe("Bearer tok-9");
  });

  it("maps the acknowledgement: Ok is deposited, Error keeps the reason", async () => {
    const ok = fakeFetch([
      {
        json: {
          flowId: "flow-1",
          updatedAt: "2026-12-04T10:05:00Z",
          acknowledgement: { status: "Ok" },
        },
      },
    ]);
    await expect(
      remoteStatus(
        {
          fetch: ok.fetch,
          environment: "production",
          config: pennylane,
          secret: "t",
        },
        "flow-1",
        "invoice",
      ),
    ).resolves.toMatchObject({
      status: "DELIVERED",
      providerStatus: "Déposée",
      providerStatusCode: "200",
    });
    expect(ok.calls[0]?.url).toBe(
      "https://app.pennylane.com/api/external/flow/v1/flows/flow-1?docType=Metadata",
    );

    const error = fakeFetch([
      {
        json: {
          flowId: "flow-1",
          acknowledgement: {
            status: "Error",
            details: [
              {
                level: "Error",
                item: "BT-46",
                reasonCode: "InvalidSchema",
                reasonMessage: "SIREN du client absent",
              },
            ],
          },
        },
      },
    ]);
    await expect(
      remoteStatus(
        {
          fetch: error.fetch,
          environment: "production",
          config: pennylane,
          secret: "t",
        },
        "flow-1",
        "invoice",
      ),
    ).resolves.toMatchObject({
      status: "FAILED",
      providerStatusCode: "InvalidSchema",
      reason: "SIREN du client absent",
    });

    const pending = fakeFetch([
      { json: { flowId: "flow-1", acknowledgement: { status: "Pending" } } },
    ]);
    await expect(
      remoteStatus(
        {
          fetch: pending.fetch,
          environment: "production",
          config: pennylane,
          secret: "t",
        },
        "flow-1",
        "invoice",
      ),
    ).resolves.toMatchObject({ status: null, providerStatus: "Pending" });
  });

  it("reports the platform's error code", async () => {
    const fake = fakeFetch([
      {
        status: 422,
        json: {
          errorCode: "UNPROCESSABLE_ENTITY",
          errorMessage: "flowSyntax mismatch",
        },
      },
    ]);
    await expect(
      sendDocument(
        {
          fetch: fake.fetch,
          environment: "production",
          config: pennylane,
          secret: "t",
        },
        document,
      ),
    ).rejects.toMatchObject({
      code: "document_rejected",
      providerCode: "UNPROCESSABLE_ENTITY",
      message: "flowSyntax mismatch",
    });
  });

  it("reads the buyer's lifecycle statuses from incoming CDAR flows and advances the cursor", async () => {
    const fake = fakeFetch([
      {
        json: {
          limit: 100,
          filters: {},
          results: [
            {
              flowId: "lc-1",
              updatedAt: "2026-12-05T14:30:01Z",
              flowType: "CustomerInvoiceLC",
              flowDirection: "In",
            },
          ],
        },
      },
      { text: cdar, headers: { "content-type": "application/xml" } },
    ]);
    const page = await pollLifecycle(
      {
        fetch: fake.fetch,
        environment: "production",
        config: pennylane,
        secret: "t",
      },
      "2026-12-01T00:00:00Z",
    );
    expect(page).toEqual({
      cursor: "2026-12-05T14:30:01Z",
      events: [
        {
          documentNumber: "F-2026-0042",
          statusCode: "210",
          status: "REJECTED",
          providerStatus: "Refusée",
          reason: "Montant & commande erronés",
          at: new Date("2026-12-05T14:30:00Z"),
        },
      ],
    });
    expect(JSON.parse(fake.calls[0]?.body ?? "{}")).toEqual({
      where: {
        flowType: ["CustomerInvoiceLC"],
        flowDirection: ["In"],
        updatedAfter: "2026-12-01T00:00:00Z",
      },
      limit: 100,
    });
    expect(fake.calls[1]?.url).toBe(
      "https://app.pennylane.com/api/external/flow/v1/flows/lc-1?docType=Original",
    );
  });
});

describe("CDAR lifecycle reader", () => {
  it("maps every status of the reform", () => {
    const code = (value: string) =>
      readCdarLifecycle(
        cdar.replace(
          "<ram:ProcessConditionCode>210",
          `<ram:ProcessConditionCode>${value}`,
        ),
      )[0]?.status;
    expect(code("200")).toBe("DELIVERED");
    expect(code("204")).toBe("IN_REVIEW");
    expect(code("205")).toBe("ACCEPTED");
    expect(code("207")).toBe("IN_REVIEW");
    expect(code("212")).toBe("PAID");
    expect(code("213")).toBe("REJECTED");
    expect(code("999")).toBeNull();
  });

  it("ignores a document that names no invoice", () => {
    expect(readCdarLifecycle("<a><b/></a>")).toEqual([]);
    expect(readCdarLifecycle("")).toEqual([]);
  });
});
