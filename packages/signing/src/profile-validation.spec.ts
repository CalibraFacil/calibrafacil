import forge from "node-forge";
import { beforeAll, describe, expect, it } from "vitest";

import { parsePemCertificates } from "./chain-validation.js";
import { validateCredentialForProfile } from "./profile-validation.js";
import { readQcStatements } from "./qualified-certificate.js";
import { parsePkcs12 } from "./signer.js";
import {
  extractSubjectIdentifier,
  formatSubjectIdentifier,
  parseOrganizationIdentifier,
} from "./subject-identifier.js";
import {
  makeFixtureCa,
  makeFixtureSigner,
  type FixtureCa,
  type FixtureSignerOptions,
} from "./testing.js";
import { trustListAnchorsOf, type TrustListAnchor } from "./trust-lists.js";

let root: FixtureCa;
let sealCa: FixtureCa;
let strangerCa: FixtureCa;
let ukSealCa: FixtureCa;
let euAnchors: TrustListAnchor[];
let ukAnchors: TrustListAnchor[];

function der(ca: FixtureCa): string {
  return forge.util.encode64(
    forge.asn1.toDer(forge.pki.certificateToAsn1(ca.cert)).getBytes(),
  );
}

beforeAll(() => {
  root = makeFixtureCa("Fixture QTSP Root");
  sealCa = makeFixtureCa("Fixture QTSP Seal CA", { issuer: root });
  strangerCa = makeFixtureCa("Unlisted CA");
  ukSealCa = makeFixtureCa("Fixture UK Seal CA");
  euAnchors = trustListAnchorsOf("eu", [
    {
      territory: "FR",
      tspName: "Fixture QTSP",
      serviceName: "Qualified seals",
      statusStartingTime: null,
      uses: ["ForeSeals"],
      certificates: [der(sealCa)],
    },
  ]);
  ukAnchors = trustListAnchorsOf("uk", [
    {
      territory: "GB",
      tspName: "Fixture UK QTSP",
      serviceName: "UK qualified seals",
      statusStartingTime: null,
      uses: ["ForeSeals"],
      certificates: [der(ukSealCa)],
    },
  ]);
}, 120_000);

function info(ca: FixtureCa, options: Omit<FixtureSignerOptions, "password">) {
  return parsePkcs12(
    makeFixtureSigner(ca, { password: "senha", ...options }).p12,
    "senha",
  );
}

const SEAL: Omit<FixtureSignerOptions, "password"> = {
  commonName: "Laboratoire Exemple",
  organizationIdentifier: "VATFR-12345678901",
  qcTypes: ["eseal"],
};

describe("eu_seal_qualified_certificate", () => {
  it("accepts a qualified seal certificate whose issuer is on the EU trusted list and names the provider", async () => {
    const result = await validateCredentialForProfile(info(sealCa, SEAL), {
      profile: "eu_seal_qualified_certificate",
      trustListAnchors: euAnchors,
    });
    expect(result).toEqual({
      ok: true,
      subjectIdentifier: {
        scheme: "EU_VAT",
        value: "FR12345678901",
        country: "FR",
      },
      qualifiedService: {
        list: "eu",
        territory: "FR",
        tspName: "Fixture QTSP",
        serviceName: "Qualified seals",
      },
    });
  });

  it("refuses a certificate without the eIDAS compliance statement", async () => {
    const result = await validateCredentialForProfile(
      info(sealCa, { ...SEAL, qcTypes: [], qcCompliance: false }),
      { profile: "eu_seal_qualified_certificate", trustListAnchors: euAnchors },
    );
    expect(result).toMatchObject({ ok: false, code: "NOT_QUALIFIED" });
  });

  it("refuses a qualified certificate for a person's signature", async () => {
    const result = await validateCredentialForProfile(
      info(sealCa, { ...SEAL, qcTypes: ["esign"] }),
      { profile: "eu_seal_qualified_certificate", trustListAnchors: euAnchors },
    );
    expect(result).toMatchObject({ ok: false, code: "NOT_A_SEAL" });
    if (!result.ok) expect(result.message).toMatch(/pessoa física/);
  });

  it("refuses a seal that does not carry the organization identifier", async () => {
    const result = await validateCredentialForProfile(
      info(sealCa, { ...SEAL, organizationIdentifier: undefined }),
      { profile: "eu_seal_qualified_certificate", trustListAnchors: euAnchors },
    );
    expect(result).toMatchObject({
      ok: false,
      code: "MISSING_ORGANIZATION_IDENTIFIER",
    });
  });

  it("refuses a seal from a provider that is not on the EU trusted list", async () => {
    const result = await validateCredentialForProfile(info(strangerCa, SEAL), {
      profile: "eu_seal_qualified_certificate",
      trustListAnchors: euAnchors,
    });
    expect(result).toMatchObject({ ok: false, code: "NOT_ON_EU_TRUSTED_LIST" });
  });

  it("refuses an expired seal before looking at the trusted list", async () => {
    const result = await validateCredentialForProfile(
      info(sealCa, {
        ...SEAL,
        notBefore: new Date(Date.now() - 400 * 86_400_000),
        notAfter: new Date(Date.now() - 86_400_000),
      }),
      { profile: "eu_seal_qualified_certificate", trustListAnchors: [] },
    );
    expect(result).toMatchObject({ ok: false, code: "CERTIFICATE_EXPIRED" });
  });

  it("refuses a seal whose key may not sign", async () => {
    const result = await validateCredentialForProfile(
      info(sealCa, { ...SEAL, keyUsage: { keyEncipherment: true } }),
      { profile: "eu_seal_qualified_certificate", trustListAnchors: euAnchors },
    );
    expect(result).toMatchObject({ ok: false, code: "INVALID_KEY_USAGE" });
  });
});

describe("a UK laboratory's qualified seal", () => {
  const UK_SEAL = { ...SEAL, organizationIdentifier: "VATGB-123456789" };

  it("is checked against the UK trusted list and says so", async () => {
    const result = await validateCredentialForProfile(info(ukSealCa, UK_SEAL), {
      profile: "eu_seal_qualified_certificate",
      country: "GB",
      trustListAnchors: [...ukAnchors, ...euAnchors],
    });
    expect(result).toMatchObject({
      ok: true,
      qualifiedService: {
        list: "uk",
        territory: "GB",
        tspName: "Fixture UK QTSP",
      },
    });
  });

  it("accepts a seal from a provider on the EU trusted list and names that list", async () => {
    const result = await validateCredentialForProfile(info(sealCa, UK_SEAL), {
      profile: "eu_seal_qualified_certificate",
      country: "GB",
      trustListAnchors: [...ukAnchors, ...euAnchors],
    });
    expect(result).toMatchObject({
      ok: true,
      qualifiedService: { list: "eu", territory: "FR" },
    });
  });

  it("refuses a seal on neither list with a message naming both", async () => {
    const result = await validateCredentialForProfile(
      info(strangerCa, UK_SEAL),
      {
        profile: "eu_seal_qualified_certificate",
        country: "UK",
        trustListAnchors: [...ukAnchors, ...euAnchors],
      },
    );
    expect(result).toMatchObject({ ok: false, code: "NOT_ON_TRUSTED_LIST" });
    if (!result.ok) expect(result.message).toMatch(/Reino Unido nem na da UE/);
  });

  it("keeps the EU-only rejection for a laboratory in the EU", async () => {
    const result = await validateCredentialForProfile(info(strangerCa, SEAL), {
      profile: "eu_seal_qualified_certificate",
      country: "FR",
      trustListAnchors: euAnchors,
    });
    expect(result).toMatchObject({ ok: false, code: "NOT_ON_EU_TRUSTED_LIST" });
  });
});

describe("pades_advanced", { timeout: 30_000 }, () => {
  it("names the trusted list when the issuer is on one", async () => {
    const result = await validateCredentialForProfile(
      info(ukSealCa, { commonName: "Acme Calibration Ltd" }),
      {
        profile: "pades_advanced",
        country: "GB",
        trustAnchors: parsePemCertificates(ukSealCa.pem),
        trustListAnchors: ukAnchors,
      },
    );
    expect(result).toMatchObject({
      ok: true,
      qualifiedService: { list: "uk", territory: "GB" },
    });
  });

  it("accepts any signing certificate that chains to a known root", async () => {
    const result = await validateCredentialForProfile(
      info(strangerCa, { commonName: "Acme Calibration Inc" }),
      {
        profile: "pades_advanced",
        trustAnchors: parsePemCertificates(strangerCa.pem),
      },
    );
    expect(result).toEqual({
      ok: true,
      subjectIdentifier: null,
      qualifiedService: null,
    });
  });

  it("refuses a certificate that chains to no known root", async () => {
    const result = await validateCredentialForProfile(
      info(strangerCa, { commonName: "Acme Calibration Inc" }),
      {
        profile: "pades_advanced",
        trustAnchors: parsePemCertificates(root.pem),
      },
    );
    expect(result).toMatchObject({ ok: false, code: "INVALID_CHAIN" });
  });
});

describe("icp_brasil", () => {
  it("keeps today's ICP-Brasil validation and reads the CNPJ as the identifier", async () => {
    const result = await validateCredentialForProfile(
      info(root, { commonName: "LAB TESTE:12345678000195" }),
      { profile: "icp_brasil", trustAnchors: parsePemCertificates(root.pem) },
    );
    expect(result).toEqual({
      ok: true,
      subjectIdentifier: {
        scheme: "BR_CNPJ",
        value: "12345678000195",
        country: "BR",
      },
      qualifiedService: null,
    });
  });
});

describe("readQcStatements", () => {
  it("reads compliance and the seal type", () => {
    expect(readQcStatements(info(sealCa, SEAL).certificate)).toEqual({
      present: true,
      compliance: true,
      qscd: false,
      types: ["eseal"],
    });
    expect(
      readQcStatements(info(sealCa, { commonName: "x" }).certificate).present,
    ).toBe(false);
  });
});

describe("subject identifiers", () => {
  it("reads the semantics of organizationIdentifier", () => {
    expect(parseOrganizationIdentifier("VATDE-123456789")).toEqual({
      scheme: "EU_VAT",
      value: "DE123456789",
      country: "DE",
    });
    expect(parseOrganizationIdentifier("VATEL-094014201")).toEqual({
      scheme: "EU_VAT",
      value: "EL094014201",
      country: "GR",
    });
    expect(parseOrganizationIdentifier("VATGB-123456789")).toEqual({
      scheme: "GB_VAT",
      value: "GB123456789",
      country: "GB",
    });
    expect(parseOrganizationIdentifier("NTRDE-HRB12345")).toEqual({
      scheme: "NTR",
      value: "HRB12345",
      country: "DE",
    });
    expect(parseOrganizationIdentifier("LEIXG-254900ZNYA1FLUQ9U393")).toEqual({
      scheme: "LEI",
      value: "254900ZNYA1FLUQ9U393",
      country: null,
    });
    expect(parseOrganizationIdentifier("PSDBE-NBB-0123456789")).toMatchObject({
      scheme: "PSD",
      country: "BE",
    });
    expect(parseOrganizationIdentifier("12345678901")).toBeNull();
    expect(parseOrganizationIdentifier("ABCFR-1")).toBeNull();
  });

  it("keeps a repeated country prefix out of the VAT number", () => {
    expect(parseOrganizationIdentifier("VATFR-FR12345678901")?.value).toBe(
      "FR12345678901",
    );
  });

  it("formats Brazilian identifiers with their masks", () => {
    const identifier = extractSubjectIdentifier(
      info(root, { commonName: "LAB TESTE:12345678000195" }).certificate,
    );
    expect(identifier && formatSubjectIdentifier(identifier)).toBe(
      "12.345.678/0001-95",
    );
  });
});
