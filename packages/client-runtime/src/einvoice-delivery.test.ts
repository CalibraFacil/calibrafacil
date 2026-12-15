import { describe, expect, it, vi } from "vitest";

import { createEInvoiceDeliveryClient } from "./einvoice-delivery";

const OVERVIEW = {
  data: [],
  oauthApps: [
    {
      provider: "xero",
      configured: true,
      redirectUri:
        "https://api.example.test/api/einvoice-delivery/oauth/xero/callback",
      webhookUrl:
        "https://api.example.test/api/einvoice-delivery/webhooks/xero",
    },
  ],
  units: [],
};

describe("e-invoice delivery client", () => {
  it("calls the endpoint the contract describes, with the cloud headers", async () => {
    const fetch = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        Response.json(OVERVIEW),
    );
    const client = createEInvoiceDeliveryClient({
      baseUrl: "https://api.example.test",
      fetch,
      activeUnitProvider: () => "3",
    });
    await expect(client.listConnections()).resolves.toEqual(OVERVIEW);
    const [url] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "https://api.example.test/api/einvoice-delivery/connections",
    );
  });

  it("downloads a DATEV export with the server's file name", async () => {
    const fetch = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response("zip", {
          headers: {
            "content-disposition":
              'attachment; filename="DATEV_2026-11-01_2026-11-30.zip"',
          },
        }),
    );
    const client = createEInvoiceDeliveryClient({
      baseUrl: "https://api.example.test",
      fetch,
    });
    const file = await client.getDatevExport("c-1", {
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(file.fileName).toBe("DATEV_2026-11-01_2026-11-30.zip");
    const [url] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "https://api.example.test/api/einvoice-delivery/connections/c-1/datev?from=2026-11-01&to=2026-11-30",
    );
  });

  it("downloads the issuer's legal document with its file name", async () => {
    const fetch = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response("<xml/>", {
          headers: { "content-disposition": 'attachment; filename="12_A.xml"' },
        }),
    );
    const client = createEInvoiceDeliveryClient({
      baseUrl: "https://api.example.test",
      fetch,
    });
    const file = await client.getLegalInvoiceFile(41, "xml");
    expect(file.fileName).toBe("12_A.xml");
    const [url] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "https://api.example.test/api/einvoice-delivery/transmissions/41/legal/xml",
    );
  });

  it("downloads a clearance receipt", async () => {
    const fetch = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response("<Potwierdzenie/>", {
          headers: {
            "content-disposition": 'attachment; filename="UPO-FV-1.xml"',
          },
        }),
    );
    const client = createEInvoiceDeliveryClient({
      baseUrl: "https://api.example.test",
      fetch,
    });
    const file = await client.getTransmissionReceipt(7);
    expect(file.fileName).toBe("UPO-FV-1.xml");
    const [url] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "https://api.example.test/api/einvoice-delivery/transmissions/7/receipt",
    );
  });
});
