import forge from "node-forge";
import { SignedXml } from "xml-crypto";
import { beforeAll, describe, expect, it } from "vitest";

import type { TrustListFetcher } from "../eu-trust-list/fetch.js";
import {
  certificateSha256,
  embeddedSignerCertificates,
} from "../eu-trust-list/xml-signature.js";
import { makeFixtureCa, type FixtureCa } from "../testing.js";
import {
  shippedTrustListAnchors,
  shippedTrustListInfo,
} from "../trust-lists.js";
import { UK_TRUST_LIST_SNAPSHOT } from "./snapshot.generated.js";
import {
  buildUkTrustListSnapshot,
  describeUkTrustListSnapshot,
  UK_TRUST_LIST_SIGNERS,
  UK_TRUST_LIST_URL,
} from "./snapshot.js";

const NS = "http://uri.etsi.org/02231/v2#";
const CA_QC = "http://uri.etsi.org/TrstSvc/Svctype/CA/QC";
const GRANTED = "http://uri.etsi.org/TrstSvc/TrustedList/Svcstatus/granted";
const WITHDRAWN = "http://uri.etsi.org/TrstSvc/TrustedList/Svcstatus/withdrawn";
const ASI = "http://uri.etsi.org/TrstSvc/TrustedList/SvcInfoExt/";
const FAST = {
  attempts: 1,
  timeoutMs: 1_000,
  backoffMs: 0,
  sleep: async () => {},
};

function der(ca: FixtureCa): string {
  return forge.util.encode64(
    forge.asn1.toDer(forge.pki.certificateToAsn1(ca.cert)).getBytes(),
  );
}

function service(name: string, status: string, use: string, cert: string) {
  return `<TSPService><ServiceInformation>
    <ServiceTypeIdentifier>${CA_QC}</ServiceTypeIdentifier>
    <ServiceName><Name xml:lang="en">${name}</Name></ServiceName>
    <ServiceDigitalIdentity><DigitalId><X509Certificate>${cert}</X509Certificate></DigitalId></ServiceDigitalIdentity>
    <ServiceStatus>${status}</ServiceStatus>
    <StatusStartingTime>2025-01-01T00:00:00Z</StatusStartingTime>
    <ServiceInformationExtensions><Extension Critical="true"><AdditionalServiceInformation><URI xml:lang="en">${ASI}${use}</URI></AdditionalServiceInformation></Extension></ServiceInformationExtensions>
  </ServiceInformation></TSPService>`;
}

function ukList(sealCert: string, territory = "UK"): string {
  return `<?xml version="1.0" encoding="UTF-8"?><TrustServiceStatusList xmlns="${NS}" Id="tsl"><SchemeInformation>
    <TSLSequenceNumber>36</TSLSequenceNumber>
    <SchemeTerritory>${territory}</SchemeTerritory>
    <ListIssueDateTime>2026-07-26T00:00:00Z</ListIssueDateTime>
    <NextUpdate><dateTime>2027-01-26T00:00:00Z</dateTime></NextUpdate>
  </SchemeInformation>
  <TrustServiceProviderList><TrustServiceProvider><TSPInformation><TSPName><Name xml:lang="en">Fixture UK QTSP</Name></TSPName></TSPInformation><TSPServices>
    ${service("UK Seals", GRANTED, "ForeSeals", sealCert)}
    ${service("UK Signatures", GRANTED, "ForeSignatures", sealCert)}
    ${service("UK Seals 2019", WITHDRAWN, "ForeSeals", sealCert)}
  </TSPServices></TrustServiceProvider></TrustServiceProviderList></TrustServiceStatusList>`;
}

function signWithKeyInfo(xml: string, signer: FixtureCa): string {
  const signed = new SignedXml({
    privateKey: forge.pki.privateKeyToPem(signer.key),
    publicCert: signer.pem,
    signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha512",
    canonicalizationAlgorithm: "http://www.w3.org/2001/10/xml-exc-c14n#",
    getKeyInfoContent: SignedXml.getKeyInfoContent,
  });
  signed.addReference({
    xpath: "/*",
    digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha512",
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/2001/10/xml-exc-c14n#",
    ],
    isEmptyUri: true,
  });
  signed.computeSignature(xml);
  return signed.getSignedXml();
}

function fetcherOf(xml: string): TrustListFetcher {
  return {
    async fetchXml(url) {
      if (url !== UK_TRUST_LIST_URL) throw new Error(`no fixture for ${url}`);
      return xml;
    },
  };
}

let operator: FixtureCa;
let impostor: FixtureCa;
let sealCa: FixtureCa;

beforeAll(() => {
  operator = makeFixtureCa("TL Signing Fixture");
  impostor = makeFixtureCa("Impostor");
  sealCa = makeFixtureCa("Fixture UK Seal CA");
}, 120_000);

describe("buildUkTrustListSnapshot", { timeout: 30_000 }, () => {
  it("keeps granted seal services of a list signed by a pinned operator certificate", async () => {
    const xml = signWithKeyInfo(ukList(der(sealCa)), operator);
    expect(embeddedSignerCertificates(xml)).toEqual([der(operator)]);
    const snapshot = await buildUkTrustListSnapshot(fetcherOf(xml), {
      signers: [
        { name: "Fixture 01", sha256: certificateSha256(der(operator)) },
      ],
      fetchPolicy: FAST,
      now: new Date("2026-12-15T00:00:00Z"),
    });
    expect(snapshot).toMatchObject({
      url: UK_TRUST_LIST_URL,
      territory: "GB",
      sequenceNumber: 36,
      nextUpdate: "2027-01-26T00:00:00Z",
      signer: "Fixture 01",
      builtAt: "2026-12-15T00:00:00.000Z",
    });
    expect(snapshot.services.map((entry) => entry.serviceName)).toEqual([
      "UK Seals",
    ]);
    expect(describeUkTrustListSnapshot(snapshot)[0]).toMatch(
      /#36 .*signed by Fixture 01/,
    );
  });

  it("accepts a second pinned operator certificate", async () => {
    const xml = signWithKeyInfo(ukList(der(sealCa)), operator);
    const snapshot = await buildUkTrustListSnapshot(fetcherOf(xml), {
      signers: [
        { name: "Fixture 01", sha256: certificateSha256(der(impostor)) },
        { name: "Fixture 02", sha256: certificateSha256(der(operator)) },
      ],
      fetchPolicy: FAST,
    });
    expect(snapshot.signer).toBe("Fixture 02");
  });

  it("refuses a list signed by a certificate that is not pinned", async () => {
    const xml = signWithKeyInfo(ukList(der(sealCa)), impostor);
    await expect(
      buildUkTrustListSnapshot(fetcherOf(xml), {
        signers: [
          { name: "Fixture 01", sha256: certificateSha256(der(operator)) },
        ],
        fetchPolicy: FAST,
      }),
    ).rejects.toThrow(/not signed by a pinned/);
  });

  it("refuses a list changed after it was signed", async () => {
    const xml = signWithKeyInfo(ukList(der(sealCa)), operator).replace(
      "UK Seals 2019",
      "UK Seals 2020",
    );
    await expect(
      buildUkTrustListSnapshot(fetcherOf(xml), {
        signers: [
          { name: "Fixture 01", sha256: certificateSha256(der(operator)) },
        ],
        fetchPolicy: FAST,
      }),
    ).rejects.toThrow(/not signed by a pinned/);
  });

  it("refuses a signed list of another territory", async () => {
    const xml = signWithKeyInfo(ukList(der(sealCa), "IE"), operator);
    await expect(
      buildUkTrustListSnapshot(fetcherOf(xml), {
        signers: [
          { name: "Fixture 01", sha256: certificateSha256(der(operator)) },
        ],
        fetchPolicy: FAST,
      }),
    ).rejects.toThrow(/territory IE/);
  });
});

describe("the shipped UK snapshot", { timeout: 30_000 }, () => {
  it("was built from the operator's list and signed by a pinned certificate", () => {
    expect(UK_TRUST_LIST_SNAPSHOT.url).toBe(UK_TRUST_LIST_URL);
    expect(UK_TRUST_LIST_SNAPSHOT.territory).toBe("GB");
    expect(UK_TRUST_LIST_SNAPSHOT.sha256).toHaveLength(64);
    expect(UK_TRUST_LIST_SNAPSHOT.sequenceNumber).toBeGreaterThanOrEqual(36);
    expect(UK_TRUST_LIST_SIGNERS.map((pin) => pin.name)).toContain(
      UK_TRUST_LIST_SNAPSHOT.signer,
    );
    expect(shippedTrustListInfo("uk").territories).toEqual(["GB"]);
  });

  it("holds only seal-capable services and parses them into UK anchors", () => {
    for (const entry of UK_TRUST_LIST_SNAPSHOT.services) {
      expect(entry.uses.length === 0 || entry.uses.includes("ForeSeals")).toBe(
        true,
      );
    }
    expect(
      shippedTrustListAnchors(["uk"]).every((anchor) => anchor.list === "uk"),
    ).toBe(true);
  });
});
