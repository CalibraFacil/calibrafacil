import { describe, expect, it } from "vitest";
import { NFSE_CANCEL_REASONS } from "@calibra-facil/schemas";
import { makeFixtureCa } from "@calibra-facil/signing/testing";
import { openNfseCredential } from "./credential";
import {
  NFSE_CANCEL_REASON_CODES,
  buildSignedCancelEvent,
  cancelEventIdOf,
  findCancelEventProblems,
  type CancelEventInput,
} from "./event";
import { NFSE_NAMESPACE } from "./nfse-xml";
import { verifyEnveloped } from "./signature";
import { makeIcpFixtureCertificate } from "./testing";
import { validateAgainstXsd } from "./xsd.testing";

const KEY = "3550308221122233300018100000000000122612000015A7K3";

const ca = makeFixtureCa();
const fixture = makeIcpFixtureCertificate(ca, {
  password: "secret",
  cnpj: "11222333000181",
});
const credential = openNfseCredential(fixture.p12, "secret");

function input(overrides: Partial<CancelEventInput> = {}): CancelEventInput {
  return {
    environment: "restricted_production",
    accessKey: KEY,
    authorCnpj: "11.222.333/0001-81",
    requestedAt: new Date("2026-12-11T12:00:00.000Z"),
    reason: "issuance_error",
    text: "Valor do serviço informado errado na nota.",
    ...overrides,
  };
}

describe("the cancellation request of an NFS-e (pedRegEvento, e101101)", () => {
  it("its identity is PRE + the access key + the event type, 59 characters", () => {
    expect(cancelEventIdOf(KEY)).toBe(`PRE${KEY}101101`);
    expect(cancelEventIdOf(KEY)).toHaveLength(59);
  });

  it.each(NFSE_CANCEL_REASONS)(
    "validates against the official schema with the reason %s",
    async (reason) => {
      const code = NFSE_CANCEL_REASON_CODES[reason];
      const { xml, eventId } = buildSignedCancelEvent(
        input({ reason }),
        credential,
      );
      const validation = await validateAgainstXsd(xml, "pedRegEvento");
      expect(validation.errors).toEqual([]);
      expect(validation.valid).toBe(true);
      expect(eventId).toBe(`PRE${KEY}101101`);
      expect(xml).toContain(`<cMotivo>${code}</cMotivo>`);
      expect(xml).toContain("<xDesc>Cancelamento de NFS-e</xDesc>");
      expect(xml).toContain("<CNPJAutor>11222333000181</CNPJAutor>");
      expect(xml).toContain(`<chNFSe>${KEY}</chNFSe>`);
      expect(xml).toContain("<tpAmb>2</tpAmb>");
      expect(xml).toContain("<dhEvento>2026-12-11T09:00:00-03:00</dhEvento>");
    },
  );

  it("a production note is canceled in production", () => {
    expect(
      buildSignedCancelEvent(input({ environment: "production" }), credential)
        .xml,
    ).toContain("<tpAmb>1</tpAmb>");
  });

  it("is signed over infPedReg with the emitter's certificate, and a changed reason does not verify", () => {
    const { xml } = buildSignedCancelEvent(input(), credential);
    const check = (text: string) =>
      verifyEnveloped({
        xml: text,
        signedName: "infPedReg",
        namespace: NFSE_NAMESPACE,
        certificatePem: credential.certificatePem,
      });
    expect(xml).toContain(`<Reference URI="#PRE${KEY}101101">`);
    expect(check(xml)).toBe(true);
    expect(
      check(xml.replace("<cMotivo>1</cMotivo>", "<cMotivo>2</cMotivo>")),
    ).toBe(false);
  });

  it("refuses a reason shorter than 15 or longer than 255 characters, a bad key and a bad CNPJ", () => {
    expect(findCancelEventProblems(input())).toEqual([]);
    expect(findCancelEventProblems(input({ text: "curto" }))).toEqual([
      "text_too_short",
    ]);
    expect(findCancelEventProblems(input({ text: "x".repeat(256) }))).toEqual([
      "text_too_long",
    ]);
    expect(
      findCancelEventProblems(
        input({ accessKey: "123", authorCnpj: "11222333000100" }),
      ),
    ).toEqual(["access_key_invalid", "author_cnpj_invalid"]);
    expect(() =>
      buildSignedCancelEvent(input({ text: "curto" }), credential),
    ).toThrow(/text_too_short/);
  });
});
