import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  isNfseAccessKey,
  normalizeNfseAccessKey,
  parseNfseAccessKey,
} from "./access-key";
import { bpsToPercent, centsToDecimal, decimalToCents } from "./money";
import { parseNfseXml } from "./nfse-xml";
import { validateAgainstXsd } from "./xsd.testing";

const KEY = "3550308221122233300018100000000000122612000015A7K3";
const fixture = readFileSync(
  new URL("../fixtures/nfse-authorized.xml", import.meta.url),
  "utf8",
);

describe("NFS-e access key", () => {
  it("accepts the 50-character shape of the official schema and nothing else", () => {
    expect(isNfseAccessKey(KEY)).toBe(true);
    expect(isNfseAccessKey(KEY.slice(1))).toBe(false);
    expect(isNfseAccessKey(`${KEY}0`)).toBe(false);
    expect(isNfseAccessKey(KEY.replace("5A7K", "5a7k"))).toBe(false);
    expect(isNfseAccessKey("")).toBe(false);
  });

  it("reads a key as a person pastes it: spaces, dots and the NFS prefix", () => {
    expect(
      normalizeNfseAccessKey(` NFS${KEY.slice(0, 25)} ${KEY.slice(25)} `),
    ).toBe(KEY);
    expect(normalizeNfseAccessKey(KEY.toLowerCase())).toBe(KEY);
  });

  it("splits the key into the parts the schema documents", () => {
    expect(parseNfseAccessKey(KEY)).toEqual({
      accessKey: KEY,
      municipalityCode: "3550308",
      generatingEnvironment: "2",
      registrationType: "2",
      emitterId: "11222333000181",
      nfseNumber: "12",
      issueYearMonth: "2612",
      dpsSeries: "1",
    });
    expect(parseNfseAccessKey("123")).toBeNull();
  });

  it("removes the padding of a CPF registration", () => {
    const personKey = `35503082100052998224725${KEY.slice(23)}`;
    expect(parseNfseAccessKey(personKey)?.emitterId).toBe("52998224725");
  });
});

describe("money on the layout", () => {
  it("writes cents as a two-place decimal and reads it back", () => {
    expect(centsToDecimal(45000)).toBe("450.00");
    expect(centsToDecimal(5)).toBe("0.05");
    expect(centsToDecimal(0)).toBe("0.00");
    expect(decimalToCents("450.00")).toBe(45000);
    expect(decimalToCents("450.5")).toBe(45050);
    expect(decimalToCents("450")).toBe(45000);
    expect(decimalToCents("0.05")).toBe(5);
    expect(bpsToPercent(250)).toBe("2.50");
  });

  it("refuses what is not a decimal, and a negative or fractional amount of cents", () => {
    for (const value of [
      "",
      "1,50",
      "1.505",
      "-1.00",
      "abc",
      null,
      undefined,
    ]) {
      expect(decimalToCents(value)).toBeNull();
    }
    expect(() => centsToDecimal(-1)).toThrow();
    expect(() => centsToDecimal(1.5)).toThrow();
  });
});

describe("reading an NFS-e XML", () => {
  it("the fixture is valid against the official NFS-e schema (v1.02)", async () => {
    const validation = await validateAgainstXsd(fixture, "NFSe");
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);
  });

  it("extracts the key, the number, the parties, the DPS and the amounts", () => {
    const result = parseNfseXml(fixture);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.nfse).toEqual({
      layoutVersion: "1.02",
      accessKey: KEY,
      nfseNumber: "12",
      statusCode: "100",
      processedAt: "2026-12-10T14:32:07-03:00",
      generatingEnvironment: "2",
      emitter: { id: "11222333000181", name: "LABORATORIO FIXTURE LTDA" },
      customer: { id: "45997418000153", name: "CLIENTE FIXTURE SA" },
      dps: {
        id: "DPS355030821122233300018100001000000000000005",
        providerId: "11222333000181",
        environment: "2",
        series: "1",
        number: "5",
        issuedAt: "2026-12-10T14:32:00-03:00",
        competenceDate: "2026-12-09",
        nationalTaxCode: "170901",
        description:
          "Calibração de instrumentos conforme OS-2026-0042. Certificados CAL-2026-0101 a CAL-2026-0103.",
      },
      amounts: {
        serviceCents: 45000,
        netCents: 45000,
        issCents: null,
        withheldCents: null,
      },
      hasSignature: true,
    });
  });

  it("reads a document that uses a namespace prefix", () => {
    const prefixed = fixture
      .replace(
        /<(\/?)(?!\?|Signature|SignedInfo|Canonical|SignatureMethod|Reference|Transform|Digest|SignatureValue|KeyInfo|X509)([A-Za-z])/g,
        "<$1n:$2",
      )
      .replace(
        '<n:NFSe xmlns="http://www.sped.fazenda.gov.br/nfse"',
        '<n:NFSe xmlns:n="http://www.sped.fazenda.gov.br/nfse"',
      );
    const result = parseNfseXml(prefixed);
    expect(result.ok && result.nfse.accessKey).toBe(KEY);
  });

  it("refuses what is not an NFS-e, without throwing", () => {
    expect(parseNfseXml("not xml at all <<<")).toMatchObject({ ok: false });
    expect(parseNfseXml("<nfeProc><NFe/></nfeProc>")).toEqual({
      ok: false,
      reason: "not_an_nfse",
    });
    expect(
      parseNfseXml(fixture.replace(/ Id="NFS[^"]+"/, ' Id="NFS123"')),
    ).toEqual({ ok: false, reason: "access_key_missing" });
  });

  it("refuses a document type declaration and an oversized file", () => {
    expect(parseNfseXml(`<!DOCTYPE x [<!ENTITY a "b">]>${fixture}`)).toEqual({
      ok: false,
      reason: "has_doctype",
    });
    expect(parseNfseXml(`${fixture}${" ".repeat(600 * 1024)}`)).toEqual({
      ok: false,
      reason: "too_large",
    });
  });
});
