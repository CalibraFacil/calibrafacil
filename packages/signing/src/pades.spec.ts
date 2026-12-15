import { getDSSInfo } from "pdf-rfc3161";
import { PDFDocument } from "pdf-lib";
import { beforeAll, describe, expect, it } from "vitest";

import { parsePemCertificates } from "./chain-validation.js";
import { signPades } from "./pades.js";
import { parsePkcs12 } from "./signer.js";
import {
  fixtureRevocationSource,
  makeFixtureCa,
  makeFixtureCrl,
  makeFixtureSigner,
  makeFixtureTsa,
  type FixtureCa,
  type FixtureTsa,
} from "./testing.js";
import { verifyPdf } from "./verify.js";

const ROOT_CRL = "http://crl.fixture.test/root.crl";
const ISSUING_CRL = "http://crl.fixture.test/issuing.crl";

let root: FixtureCa;
let issuing: FixtureCa;
let tsa: FixtureTsa;
let seal: ReturnType<typeof makeFixtureSigner>;
let pdf: Uint8Array;

beforeAll(async () => {
  root = makeFixtureCa("Fixture EU Root");
  issuing = makeFixtureCa("Fixture Qualified Seal CA", {
    issuer: root,
    crlUrl: ROOT_CRL,
  });
  tsa = makeFixtureTsa(root, { crlUrl: ROOT_CRL });
  seal = makeFixtureSigner(issuing, {
    password: "senha",
    commonName: "Laboratoire Exemple",
    organizationIdentifier: "VATFR-12345678901",
    qcTypes: ["eseal"],
    crlUrl: ISSUING_CRL,
    extraChain: [root.cert],
  });
  const document = await PDFDocument.create();
  document.addPage([595, 842]).drawText("Certificat d'étalonnage");
  pdf = await document.save();
}, 120_000);

function pdfText(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("latin1");
}

describe("signPades", () => {
  it("signs B-T as ETSI.CAdES.detached with a signature timestamp inside the CMS", async () => {
    const result = await signPades(pdf, {
      p12Buffer: seal.p12,
      password: "senha",
      level: "B-T",
      profile: "pades_advanced",
      timestamp: { url: "http://tsa.fixture.test" },
      timestampTransport: tsa,
    });

    expect(pdfText(result.signedPdf)).toContain("/ETSI.CAdES.detached");
    expect(tsa.requests).toContain("http://tsa.fixture.test");
    expect(result.metadata).toMatchObject({
      profile: "pades_advanced",
      level: "B-T",
      timestamped: true,
      ltvEnabled: false,
      signerName: "Laboratoire Exemple",
      tsaName: "Fixture TSA",
      subjectIdentifier: {
        scheme: "EU_VAT",
        value: "FR12345678901",
        country: "FR",
      },
    });

    const verdict = await verifyPdf(result.signedPdf, {
      expectedSha256: result.metadata.pdfHash,
      trustAnchors: parsePemCertificates(root.pem),
    });
    expect(verdict.signatureCryptographicallyValid).toBe(true);
    expect(verdict.chainValid).toBe(true);
    expect(verdict.timestampPresent).toBe(true);
    expect(verdict.timestamp?.tsaCommonName).toBe("Fixture TSA");
    expect(verdict.validationDataEmbedded).toBe(false);
    expect(verdict.overall).toBe("VALID");
  });

  it("adds the validation data in a DSS for B-LT", async () => {
    const revocation = fixtureRevocationSource({
      [ROOT_CRL]: await makeFixtureCrl(root),
      [ISSUING_CRL]: await makeFixtureCrl(issuing),
    });
    const result = await signPades(pdf, {
      p12Buffer: seal.p12,
      password: "senha",
      level: "B-LT",
      profile: "eu_seal_qualified_certificate",
      timestamp: { url: "http://tsa.fixture.test" },
      timestampTransport: tsa,
      revocation,
    });

    expect(result.metadata).toMatchObject({
      level: "B-LT",
      ltvEnabled: true,
      validationDataComplete: true,
    });
    expect(revocation.crlRequests).toEqual(
      expect.arrayContaining([ISSUING_CRL, ROOT_CRL]),
    );
    const dss = await getDSSInfo(result.signedPdf);
    expect(dss?.certs).toBeGreaterThanOrEqual(3);
    expect(dss?.crls).toBe(2);

    const verdict = await verifyPdf(result.signedPdf, {
      expectedSha256: result.metadata.pdfHash,
      trustAnchors: parsePemCertificates(root.pem),
    });
    expect(verdict.signatureCryptographicallyValid).toBe(true);
    expect(verdict.validationDataEmbedded).toBe(true);
    expect(verdict.overall).toBe("VALID");
  });

  it("refuses B-LT when the seal certificate's revocation status cannot be fetched", async () => {
    await expect(
      signPades(pdf, {
        p12Buffer: seal.p12,
        password: "senha",
        level: "B-LT",
        profile: "eu_seal_qualified_certificate",
        timestamp: { url: "http://tsa.fixture.test" },
        timestampTransport: tsa,
        revocation: fixtureRevocationSource({}),
      }),
    ).rejects.toMatchObject({ code: "SIGNING_FAILED" });
  });

  it("refuses a seal certificate its own CRL lists as revoked", async () => {
    const revocation = fixtureRevocationSource({
      [ROOT_CRL]: await makeFixtureCrl(root),
      [ISSUING_CRL]: await makeFixtureCrl(issuing, [serialOf(seal.p12)]),
    });
    await expect(
      signPades(pdf, {
        p12Buffer: seal.p12,
        password: "senha",
        level: "B-LT",
        profile: "eu_seal_qualified_certificate",
        timestamp: { url: "http://tsa.fixture.test" },
        timestampTransport: tsa,
        revocation,
      }),
    ).rejects.toMatchObject({ code: "SIGNING_FAILED" });
  });

  it("fails as a timestamp error when the TSA answers for other data", async () => {
    await expect(
      signPades(pdf, {
        p12Buffer: seal.p12,
        password: "senha",
        level: "B-T",
        profile: "pades_advanced",
        timestamp: { url: "http://tsa.fixture.test" },
        timestampTransport: makeFixtureTsa(root, { tamper: "imprint" }),
      }),
    ).rejects.toMatchObject({ code: "TIMESTAMP_FAILED" });
  });

  it("fails as a timestamp error when the TSA echoes another nonce", async () => {
    await expect(
      signPades(pdf, {
        p12Buffer: seal.p12,
        password: "senha",
        level: "B-T",
        profile: "pades_advanced",
        timestamp: { url: "http://tsa.fixture.test" },
        timestampTransport: makeFixtureTsa(root, { tamper: "nonce" }),
      }),
    ).rejects.toMatchObject({ code: "TIMESTAMP_FAILED" });
  });
});

function serialOf(p12: Buffer): string {
  return parsePkcs12(p12, "senha").serialNumber;
}
