import { createHash } from "node:crypto";
import * as asn1js from "asn1js";
import forge from "node-forge";
import * as pkijs from "pkijs";

import { forgeCertificateToPkijs } from "./chain-validation.js";
import { importRsaSigningKey } from "./keys.js";
import {
  ICP_BRASIL_OID_COMPANY_CNPJ,
  ICP_BRASIL_OID_PERSON_DATA,
} from "./subject-identifier.js";
import type { TimestampTransport } from "./outbound.js";
import type { RevocationSource } from "./validation-data.js";

export interface FixtureCa {
  cert: forge.pki.Certificate;
  key: forge.pki.rsa.PrivateKey;
  pem: string;
}

export interface FixtureSignerOptions {
  password: string;
  notBefore?: Date;
  notAfter?: Date;
  keyUsage?: {
    digitalSignature?: boolean;
    nonRepudiation?: boolean;
    keyEncipherment?: boolean;
  } | null;
  includeChain?: boolean;
  commonName?: string;
  organizationIdentifier?: string;
  serialNumber?: string;
  cnpj?: string;
  cpf?: string;
  qcTypes?: ("esign" | "eseal")[];
  qcCompliance?: boolean;
  crlUrl?: string;
  extraChain?: forge.pki.Certificate[];
}

export interface FixtureSigner {
  p12: Buffer;
  password: string;
  subjectCn: string;
  validFrom: Date;
  validUntil: Date;
}

const DAY_MS = 86_400_000;
let nextSerial = 1000 + Math.floor(Math.random() * 1_000_000);
let leafKeys: forge.pki.rsa.KeyPair | undefined;

function serial(): string {
  nextSerial += 1;
  return String(nextSerial);
}

export function makeFixtureCa(
  commonName = "Fixture ICP-Brasil Root",
  options: { issuer?: FixtureCa; crlUrl?: string } = {},
): FixtureCa {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = serial();
  cert.validity.notBefore = new Date(Date.now() - 365 * DAY_MS);
  cert.validity.notAfter = new Date(Date.now() + 3650 * DAY_MS);
  const subject = [{ name: "commonName", value: commonName }];
  cert.setSubject(subject);
  cert.setIssuer(
    options.issuer ? options.issuer.cert.subject.attributes : subject,
  );
  cert.setExtensions([
    { name: "basicConstraints", cA: true },
    { name: "keyUsage", keyCertSign: true, cRLSign: true },
    ...crlExtension(options.crlUrl),
  ]);
  cert.sign(
    options.issuer ? options.issuer.key : keys.privateKey,
    forge.md.sha256.create(),
  );
  return {
    cert,
    key: keys.privateKey,
    pem: forge.pki.certificateToPem(cert),
  };
}

function crlExtension(url: string | undefined) {
  return url
    ? [{ name: "cRLDistributionPoints", altNames: [{ type: 6, value: url }] }]
    : [];
}

const QC_TYPE_OIDS = {
  esign: "0.4.0.1862.1.6.1",
  eseal: "0.4.0.1862.1.6.2",
} as const;

function qcStatementsExtension(
  compliance: boolean,
  types: readonly ("esign" | "eseal")[],
) {
  const asn1 = forge.asn1;
  const oid = (value: string) =>
    asn1.create(
      asn1.Class.UNIVERSAL,
      asn1.Type.OID,
      false,
      asn1.oidToDer(value).getBytes(),
    );
  const sequence = (value: forge.asn1.Asn1[]) =>
    asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, value);
  const statements = [
    ...(compliance ? [sequence([oid("0.4.0.1862.1.1")])] : []),
    ...(types.length > 0
      ? [
          sequence([
            oid("0.4.0.1862.1.6"),
            sequence(types.map((type) => oid(QC_TYPE_OIDS[type]))),
          ]),
        ]
      : []),
  ];
  return {
    id: "1.3.6.1.5.5.7.1.3",
    value: asn1.toDer(sequence(statements)).getBytes(),
  };
}

function icpBrasilOtherName(oid: string, text: string): forge.asn1.Asn1 {
  const { asn1 } = forge;
  return asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [
    asn1.create(
      asn1.Class.UNIVERSAL,
      asn1.Type.OID,
      false,
      asn1.oidToDer(oid).getBytes(),
    ),
    asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [
      asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OCTETSTRING, false, text),
    ]),
  ]);
}

export function icpBrasilHolderExtension(holder: {
  cnpj?: string;
  cpf?: string;
}): { id: string; value: string }[] {
  const { asn1 } = forge;
  const names = holder.cnpj
    ? [icpBrasilOtherName(ICP_BRASIL_OID_COMPANY_CNPJ, holder.cnpj)]
    : holder.cpf
      ? [
          icpBrasilOtherName(
            ICP_BRASIL_OID_PERSON_DATA,
            `01011980${holder.cpf}00000000000000000000000000SSPSP`,
          ),
        ]
      : [];
  if (names.length === 0) return [];
  return [
    {
      id: "2.5.29.17",
      value: asn1
        .toDer(
          asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, names),
        )
        .getBytes(),
    },
  ];
}

export function makeFixtureSigner(
  ca: FixtureCa,
  options: FixtureSignerOptions,
): FixtureSigner {
  leafKeys ??= forge.pki.rsa.generateKeyPair(2048);
  const notBefore = options.notBefore ?? new Date(Date.now() - DAY_MS);
  const notAfter = options.notAfter ?? new Date(Date.now() + 365 * DAY_MS);
  const subjectCn = options.commonName ?? "LAB TESTE:12345678000195";

  const cert = forge.pki.createCertificate();
  cert.publicKey = leafKeys.publicKey;
  cert.serialNumber = serial();
  cert.validity.notBefore = notBefore;
  cert.validity.notAfter = notAfter;
  cert.setSubject([
    { name: "commonName", value: subjectCn },
    ...(options.organizationIdentifier
      ? [{ type: "2.5.4.97", value: options.organizationIdentifier }]
      : []),
    ...(options.serialNumber
      ? [{ type: "2.5.4.5", value: options.serialNumber }]
      : []),
  ]);
  cert.setIssuer(ca.cert.subject.attributes);
  const usage =
    options.keyUsage === undefined
      ? { digitalSignature: true, nonRepudiation: true }
      : options.keyUsage;
  const qcTypes = options.qcTypes ?? [];
  const qcCompliance = options.qcCompliance ?? qcTypes.length > 0;
  cert.setExtensions([
    { name: "basicConstraints", cA: false },
    ...(usage === null ? [] : [{ name: "keyUsage", ...usage }]),
    ...crlExtension(options.crlUrl),
    ...(qcCompliance || qcTypes.length > 0
      ? [qcStatementsExtension(qcCompliance, qcTypes)]
      : []),
    ...icpBrasilHolderExtension(options),
  ]);
  cert.sign(ca.key, forge.md.sha256.create());

  const chain =
    options.includeChain === false
      ? []
      : [ca.cert, ...(options.extraChain ?? [])];
  const asn1 = forge.pkcs12.toPkcs12Asn1(
    leafKeys.privateKey,
    [cert, ...chain],
    options.password,
    { algorithm: "3des" },
  );
  return {
    p12: Buffer.from(forge.asn1.toDer(asn1).getBytes(), "binary"),
    password: options.password,
    subjectCn,
    validFrom: notBefore,
    validUntil: notAfter,
  };
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function utcTime(value: Date): pkijs.Time {
  return new pkijs.Time({ type: 0, value });
}

export async function makeFixtureCrl(
  ca: FixtureCa,
  revokedSerials: readonly string[] = [],
): Promise<Uint8Array> {
  const issuer = forgeCertificateToPkijs(ca.cert);
  const crl = new pkijs.CertificateRevocationList({
    version: 1,
    issuer: issuer.subject,
    thisUpdate: utcTime(new Date(Date.now() - 3_600_000)),
    nextUpdate: utcTime(new Date(Date.now() + DAY_MS)),
  });
  if (revokedSerials.length > 0) {
    crl.revokedCertificates = revokedSerials.map(
      (hex) =>
        new pkijs.RevokedCertificate({
          userCertificate: new asn1js.Integer({
            valueHex: toArrayBuffer(
              Buffer.from(
                hex.padStart(hex.length + (hex.length % 2), "0"),
                "hex",
              ),
            ),
          }),
          revocationDate: utcTime(new Date(Date.now() - 60_000)),
        }),
    );
  }
  await crl.sign(await importRsaSigningKey(ca.key), "SHA-256");
  return new Uint8Array(crl.toSchema(true).toBER(false));
}

export function fixtureRevocationSource(
  crls: Readonly<Record<string, Uint8Array>>,
): RevocationSource & { crlRequests: string[] } {
  const crlRequests: string[] = [];
  return {
    crlRequests,
    async fetchCrl(url) {
      crlRequests.push(url);
      return crls[url] ?? null;
    },
    async fetchOcsp() {
      return null;
    },
  };
}

const OID_TST_INFO = "1.2.840.113549.1.9.16.1.4";

export interface FixtureTsa extends TimestampTransport {
  cert: forge.pki.Certificate;
  requests: string[];
}

export function makeFixtureTsa(
  ca: FixtureCa,
  options: { crlUrl?: string; tamper?: "imprint" | "nonce" } = {},
): FixtureTsa {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = serial();
  cert.validity.notBefore = new Date(Date.now() - DAY_MS);
  cert.validity.notAfter = new Date(Date.now() + 365 * DAY_MS);
  cert.setSubject([{ name: "commonName", value: "Fixture TSA" }]);
  cert.setIssuer(ca.cert.subject.attributes);
  cert.setExtensions([
    { name: "basicConstraints", cA: false },
    { name: "keyUsage", digitalSignature: true, nonRepudiation: true },
    { name: "extKeyUsage", timeStamping: true, critical: true },
    ...crlExtension(options.crlUrl),
  ]);
  cert.sign(ca.key, forge.md.sha256.create());
  const tsaCertificate = forgeCertificateToPkijs(cert);
  const requests: string[] = [];
  let counter = 1;

  return {
    cert,
    requests,
    async post(url, request) {
      requests.push(url);
      const parsed = asn1js.fromBER(toArrayBuffer(request));
      const timeStampRequest = new pkijs.TimeStampReq({
        schema: parsed.result,
      });
      const imprint = new Uint8Array(
        timeStampRequest.messageImprint.hashedMessage.getValue(),
      );
      if (options.tamper === "imprint") imprint[0] = (imprint[0] ?? 0) ^ 0xff;
      const nonce = timeStampRequest.nonce
        ? new Uint8Array(timeStampRequest.nonce.valueBlock.valueHexView)
        : new Uint8Array([1]);
      if (options.tamper === "nonce")
        nonce[nonce.length - 1] = (nonce[nonce.length - 1] ?? 0) ^ 0x01;
      const info = new pkijs.TSTInfo({
        version: 1,
        policy: "1.3.6.1.4.1.99999.1",
        messageImprint: new pkijs.MessageImprint({
          hashAlgorithm: timeStampRequest.messageImprint.hashAlgorithm,
          hashedMessage: new asn1js.OctetString({
            valueHex: toArrayBuffer(imprint),
          }),
        }),
        serialNumber: new asn1js.Integer({ value: counter++ }),
        genTime: new Date(),
        nonce: new asn1js.Integer({ valueHex: toArrayBuffer(nonce) }),
      });
      const encoded = new Uint8Array(info.toSchema().toBER(false));
      const digest = new Uint8Array(
        createHash("sha256").update(encoded).digest(),
      );
      const signerInfo = new pkijs.SignerInfo({
        version: 1,
        sid: new pkijs.IssuerAndSerialNumber({
          issuer: tsaCertificate.issuer,
          serialNumber: tsaCertificate.serialNumber,
        }),
        signedAttrs: new pkijs.SignedAndUnsignedAttributes({
          type: 0,
          attributes: [
            new pkijs.Attribute({
              type: "1.2.840.113549.1.9.3",
              values: [new asn1js.ObjectIdentifier({ value: OID_TST_INFO })],
            }),
            new pkijs.Attribute({
              type: "1.2.840.113549.1.9.4",
              values: [
                new asn1js.OctetString({ valueHex: toArrayBuffer(digest) }),
              ],
            }),
          ],
        }),
      });
      const signedData = new pkijs.SignedData({
        version: 3,
        digestAlgorithms: [
          new pkijs.AlgorithmIdentifier({
            algorithmId: "2.16.840.1.101.3.4.2.1",
          }),
        ],
        encapContentInfo: new pkijs.EncapsulatedContentInfo({
          eContentType: OID_TST_INFO,
          eContent: new asn1js.OctetString({
            valueHex: toArrayBuffer(encoded),
          }),
        }),
        signerInfos: [signerInfo],
        certificates: [tsaCertificate],
      });
      await signedData.sign(
        await importRsaSigningKey(keys.privateKey),
        0,
        "SHA-256",
      );
      const response = new pkijs.TimeStampResp({
        status: new pkijs.PKIStatusInfo({ status: 0 }),
        timeStampToken: new pkijs.ContentInfo({
          contentType: "1.2.840.113549.1.7.2",
          content: signedData.toSchema(true),
        }),
      });
      return new Uint8Array(response.toSchema().toBER(false));
    },
  };
}
