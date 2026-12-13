import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDanfseHtml, danfseStateOf, renderDanfsePdf } from "./nfse-danfse";
import type { Env } from "./runtime-types";

const KEY = "3550308221122233300018100000000000122612000015A7K3";

const NOTE = readFileSync(
  new URL("../../nfse/fixtures/nfse-authorized.xml", import.meta.url),
  "utf8",
);

const bucket = { get: async () => null, put: async () => undefined };
const env: Env = {
  CERTIFICATES_BUCKET: bucket,
  MEDIA_BUCKET: bucket,
  DATABASE_URL: "",
  GOTENBERG_URL: "http://gotenberg.test",
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the DANFSe of an NFS-e", () => {
  it("is drawn from the authorised XML alone, with the QR code of the public consultation and the official logo", async () => {
    const html = await buildDanfseHtml({ nfseXml: NOTE, state: "authorized" });
    expect(html).not.toBeNull();
    expect(html).toContain(KEY);
    expect(html).toContain("LABORATORIO FIXTURE LTDA");
    expect(html).toContain("CLIENTE FIXTURE SA");
    expect(html).toContain("17.09.01");
    expect(html).toContain("R$ 450,00");
    expect(html).toMatch(/alt="QR Code da consulta pública"/);
    expect(html).toMatch(/<img class="logo" src="data:image\/png;base64,iVBOR/);
    // The fixture is a note of produção restrita.
    expect(html).toContain("NFS-e SEM VALIDADE JURÍDICA");
    expect(html).not.toContain('class="watermark"');
  });

  it("a canceled or substituted note is drawn with its watermark", async () => {
    expect(
      await buildDanfseHtml({ nfseXml: NOTE, state: "canceled" }),
    ).toContain("<span>CANCELADA</span>");
    expect(
      await buildDanfseHtml({ nfseXml: NOTE, state: "substituted" }),
    ).toContain("<span>SUBSTITUÍDA</span>");
    expect(danfseStateOf("AUTHORIZED")).toBe("authorized");
    expect(danfseStateOf("CANCELED")).toBe("canceled");
    expect(danfseStateOf("SUBSTITUTED")).toBe("substituted");
    // A draft, a note in transit or a refused declaration has no DANFSe.
    for (const status of ["DRAFT", "SENT", "REJECTED"]) {
      expect(danfseStateOf(status)).toBeNull();
    }
  });

  it("is rendered as one full A4 page: the page's own 2 mm margins, none added by the renderer", async () => {
    const sent: Array<Record<string, string>> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const form = init?.body;
      const properties: Record<string, string> = {};
      if (form instanceof FormData) {
        for (const [name, value] of form.entries()) {
          if (typeof value === "string") properties[name] = value;
        }
      }
      sent.push(properties);
      return new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 });
    });
    const pdf = await renderDanfsePdf(env, {
      nfseXml: NOTE,
      state: "authorized",
    });
    expect(Buffer.from(pdf ?? []).toString("latin1")).toBe("%PDF");
    expect(sent[0]).toMatchObject({
      preferCssPageSize: "true",
      printBackground: "true",
      marginTop: "0",
      marginBottom: "0",
      marginLeft: "0",
      marginRight: "0",
    });
  });

  it("a text that is not an NFS-e yields nothing, and the renderer is not called", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(
      await buildDanfseHtml({ nfseXml: "<DPS/>", state: "authorized" }),
    ).toBeNull();
    expect(
      await renderDanfsePdf(env, { nfseXml: "<DPS/>", state: "authorized" }),
    ).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
