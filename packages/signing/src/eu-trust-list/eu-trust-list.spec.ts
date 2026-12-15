import forge from "node-forge";
import { SignedXml } from "xml-crypto";
import { beforeAll, describe, expect, it } from "vitest";

import { makeFixtureCa, type FixtureCa } from "../testing.js";
import { shippedEuTrustAnchors, shippedEuTrustListInfo } from "./anchors.js";
import { LOTL_URL, parseTrustedList } from "./parse.js";
import { EU_TRUST_LIST_SNAPSHOT } from "./snapshot.generated.js";
import { buildEuTrustListSnapshot, type TrustListFetcher } from "./snapshot.js";
import {
  certificateSha256,
  LOTL_SIGNER_SHA256,
  xmlDsigVerifier,
  type TrustListSignatureVerifier,
} from "./xml-signature.js";

const NS = "http://uri.etsi.org/02231/v2#";
const CA_QC = "http://uri.etsi.org/TrstSvc/Svctype/CA/QC";
const GRANTED = "http://uri.etsi.org/TrstSvc/TrustedList/Svcstatus/granted";
const WITHDRAWN = "http://uri.etsi.org/TrstSvc/TrustedList/Svcstatus/withdrawn";
const ASI = "http://uri.etsi.org/TrstSvc/TrustedList/SvcInfoExt/";

function der(ca: FixtureCa): string {
  return forge.util.encode64(
    forge.asn1.toDer(forge.pki.certificateToAsn1(ca.cert)).getBytes(),
  );
}

function service(options: {
  name: string;
  type?: string;
  status?: string;
  uses?: string[];
  certificate: string;
}): string {
  const extensions = (options.uses ?? [])
    .map(
      (use) =>
        `<Extension Critical="false"><AdditionalServiceInformation><URI xml:lang="en">${ASI}${use}</URI></AdditionalServiceInformation></Extension>`,
    )
    .join("");
  return `<TSPService><ServiceInformation>
    <ServiceTypeIdentifier>${options.type ?? CA_QC}</ServiceTypeIdentifier>
    <ServiceName><Name xml:lang="fr">Nom</Name><Name xml:lang="en">${options.name}</Name></ServiceName>
    <ServiceDigitalIdentity><DigitalId><X509Certificate>${options.certificate}</X509Certificate></DigitalId></ServiceDigitalIdentity>
    <ServiceStatus>${options.status ?? GRANTED}</ServiceStatus>
    <StatusStartingTime>2024-01-01T00:00:00Z</StatusStartingTime>
    ${extensions ? `<ServiceInformationExtensions>${extensions}</ServiceInformationExtensions>` : ""}
  </ServiceInformation></TSPService>`;
}

function pointer(territory: string, url: string, signer: string): string {
  return `<OtherTSLPointer>
    <ServiceDigitalIdentities><ServiceDigitalIdentity><DigitalId><X509Certificate>${signer}</X509Certificate></DigitalId></ServiceDigitalIdentity></ServiceDigitalIdentities>
    <TSLLocation>${url}</TSLLocation>
    <AdditionalInformation>
      <OtherInformation><SchemeTerritory>${territory}</SchemeTerritory></OtherInformation>
      <OtherInformation><ns3:MimeType xmlns:ns3="http://uri.etsi.org/02231/v2/additionaltypes#">application/vnd.etsi.tsl+xml</ns3:MimeType></OtherInformation>
    </AdditionalInformation>
  </OtherTSLPointer>`;
}

function trustedList(options: {
  territory: string;
  sequence: number;
  pointers?: string[];
  services?: string[];
}): string {
  return `<?xml version="1.0" encoding="UTF-8"?><TrustServiceStatusList xmlns="${NS}" Id="tsl"><SchemeInformation>
    <TSLSequenceNumber>${options.sequence}</TSLSequenceNumber>
    <SchemeTerritory>${options.territory}</SchemeTerritory>
    <ListIssueDateTime>2026-12-01T00:00:00Z</ListIssueDateTime>
    <NextUpdate><dateTime>2027-06-01T00:00:00Z</dateTime></NextUpdate>
    ${options.pointers ? `<PointersToOtherTSL>${options.pointers.join("")}</PointersToOtherTSL>` : ""}
  </SchemeInformation>
  ${
    options.services
      ? `<TrustServiceProviderList><TrustServiceProvider><TSPInformation><TSPName><Name xml:lang="en">Fixture QTSP</Name></TSPName></TSPInformation><TSPServices>${options.services.join("")}</TSPServices></TrustServiceProvider></TrustServiceProviderList>`
      : ""
  }</TrustServiceStatusList>`;
}

function signList(xml: string, signer: FixtureCa): string {
  const signed = new SignedXml({
    privateKey: forge.pki.privateKeyToPem(signer.key),
    publicCert: signer.pem,
    signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
    canonicalizationAlgorithm: "http://www.w3.org/2001/10/xml-exc-c14n#",
  });
  signed.addReference({
    xpath: "/*",
    digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256",
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/2001/10/xml-exc-c14n#",
    ],
    isEmptyUri: true,
  });
  signed.computeSignature(xml);
  return signed.getSignedXml();
}

let lotlSigner: FixtureCa;
let frSigner: FixtureCa;
let sealCa: FixtureCa;
let signatureCa: FixtureCa;

beforeAll(() => {
  lotlSigner = makeFixtureCa("Fixture Commission");
  frSigner = makeFixtureCa("Fixture ANSSI");
  sealCa = makeFixtureCa("Fixture Seal CA");
  signatureCa = makeFixtureCa("Fixture Signature CA");
}, 120_000);

function frList(): string {
  return trustedList({
    territory: "FR",
    sequence: 77,
    services: [
      service({ name: "Seals", uses: ["ForeSeals"], certificate: der(sealCa) }),
      service({
        name: "Signatures only",
        uses: ["ForeSignatures"],
        certificate: der(signatureCa),
      }),
      service({
        name: "Withdrawn",
        status: WITHDRAWN,
        uses: ["ForeSeals"],
        certificate: der(sealCa),
      }),
      service({
        name: "Timestamps",
        type: "http://uri.etsi.org/TrstSvc/Svctype/TSA/QTST",
        certificate: der(sealCa),
      }),
    ],
  });
}

function lotl(): string {
  return trustedList({
    territory: "EU",
    sequence: 400,
    pointers: [
      pointer("EU", LOTL_URL, der(lotlSigner)),
      pointer("FR", "https://fr.example/tl.xml", der(frSigner)),
      pointer("EL", "http://el.example/tl.xml", der(frSigner)),
    ],
  });
}

function fetcherOf(documents: Record<string, string>): TrustListFetcher {
  return {
    async fetchXml(url) {
      const document = documents[url];
      if (document === undefined) throw new Error(`no fixture for ${url}`);
      return document;
    },
  };
}

describe("parseTrustedList", () => {
  it("keeps granted qualified CA services with their uses, in English", () => {
    const parsed = parseTrustedList(frList());
    expect(parsed).toMatchObject({
      territory: "FR",
      sequenceNumber: 77,
      nextUpdate: "2027-06-01T00:00:00Z",
    });
    expect(
      parsed.services.map((entry) => [entry.serviceName, entry.uses]),
    ).toEqual([
      ["Seals", ["ForeSeals"]],
      ["Signatures only", ["ForeSignatures"]],
    ]);
    expect(parsed.services[0]?.tspName).toBe("Fixture QTSP");
  });

  it("reads the LOTL's pointers to XML lists with their signer certificates", () => {
    const parsed = parseTrustedList(lotl());
    expect(parsed.pointers.map((entry) => entry.territory)).toEqual([
      "EU",
      "FR",
      "GR",
    ]);
    expect(parsed.pointers[1]?.signerCertificates).toEqual([der(frSigner)]);
  });

  it("refuses a document that is not a trusted list", () => {
    expect(() => parseTrustedList("<html/>")).toThrow();
  });
});

describe("buildEuTrustListSnapshot", () => {
  const acceptAll: TrustListSignatureVerifier = { verify: () => true };

  it("keeps only the services that may issue seal certificates", async () => {
    const snapshot = await buildEuTrustListSnapshot(
      fetcherOf({
        [LOTL_URL]: lotl(),
        "https://fr.example/tl.xml": frList(),
        "http://el.example/tl.xml": trustedList({
          territory: "EL",
          sequence: 3,
        }),
      }),
      {
        verifier: acceptAll,
        lotlSignerSha256: [certificateSha256(der(lotlSigner))],
        now: new Date("2026-12-14T00:00:00Z"),
      },
    );
    expect(snapshot.lotlSequenceNumber).toBe(400);
    expect(snapshot.lists.map((list) => list.territory)).toEqual(["FR", "GR"]);
    expect(snapshot.services.map((entry) => entry.serviceName)).toEqual([
      "Seals",
    ]);
    expect(snapshot.failures).toEqual([]);
    expect(snapshot.builtAt).toBe("2026-12-14T00:00:00.000Z");
  });

  it("refuses a LOTL that no pinned Commission certificate signed", async () => {
    await expect(
      buildEuTrustListSnapshot(fetcherOf({ [LOTL_URL]: lotl() }), {
        verifier: acceptAll,
        lotlSignerSha256: ["00"],
      }),
    ).rejects.toThrow(/pinned/);
  });

  it("records a national list whose signature fails, an unreachable one, and keeps the rest", async () => {
    const verifier: TrustListSignatureVerifier = {
      verify: (xml) => !xml.includes("<TSLSequenceNumber>77"),
    };
    const snapshot = await buildEuTrustListSnapshot(
      fetcherOf({
        [LOTL_URL]: lotl(),
        "https://fr.example/tl.xml": frList(),
      }),
      { verifier, lotlSignerSha256: [certificateSha256(der(lotlSigner))] },
    );
    expect(snapshot.services).toEqual([]);
    expect(snapshot.failures.map((failure) => failure.territory)).toEqual([
      "FR",
      "GR",
    ]);
    expect(snapshot.failures[0]?.reason).toMatch(/not signed/);
  });
});

describe("xmlDsigVerifier", () => {
  it("accepts a list signed by a named certificate and refuses any other or a changed list", () => {
    const signed = signList(frList(), frSigner);
    expect(xmlDsigVerifier.verify(signed, [der(frSigner)])).toBe(true);
    expect(xmlDsigVerifier.verify(signed, [der(lotlSigner)])).toBe(false);
    expect(
      xmlDsigVerifier.verify(
        signed.replace("<TSLSequenceNumber>77", "<TSLSequenceNumber>78"),
        [der(frSigner)],
      ),
    ).toBe(false);
    expect(xmlDsigVerifier.verify(frList(), [der(frSigner)])).toBe(false);
  });
});

describe("the shipped snapshot", { timeout: 30_000 }, () => {
  it("was built from a LOTL signed by a pinned certificate and covers the target member states", () => {
    expect(LOTL_SIGNER_SHA256.length).toBeGreaterThan(0);
    const territories = shippedEuTrustListInfo().territories;
    for (const country of [
      "AT",
      "BE",
      "DE",
      "ES",
      "FR",
      "IE",
      "IT",
      "NL",
      "PL",
      "PT",
    ]) {
      expect(territories).toContain(country);
    }
    expect(
      EU_TRUST_LIST_SNAPSHOT.lists.every((list) => list.sha256.length === 64),
    ).toBe(true);
  });

  it("holds only seal-capable services and parses into anchors", () => {
    for (const entry of EU_TRUST_LIST_SNAPSHOT.services) {
      expect(entry.uses.length === 0 || entry.uses.includes("ForeSeals")).toBe(
        true,
      );
    }
    expect(shippedEuTrustAnchors().length).toBeGreaterThan(100);
  });
});
