import { createHash } from "node:crypto";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
import { SignPdf, Signer } from "@signpdf/signpdf";
import * as asn1js from "asn1js";
import { PDFDocument } from "pdf-lib";
import { addDSS } from "pdf-rfc3161";
import * as pkijs from "pkijs";

import { forgeCertificateToPkijs } from "./chain-validation.js";
import { importRsaSigningKey } from "./keys.js";
import type { TimestampTransport } from "./outbound.js";
import { parsePkcs12, validateCertificateValidity } from "./signer.js";
import {
  extractSubjectIdentifier,
  formatSubjectIdentifier,
  type SubjectIdentifier,
} from "./subject-identifier.js";
import {
  OID_SHA256,
  requestTimestampToken,
  type TimestampAuthority,
  type TimestampToken,
} from "./tsa-client.js";
import type { SignatureMetadata } from "./types.js";
import { SigningError } from "./types.js";
import {
  collectValidationData,
  type RevocationSource,
} from "./validation-data.js";

const OID_DATA = "1.2.840.113549.1.7.1";
const OID_SIGNED_DATA = "1.2.840.113549.1.7.2";
const OID_CONTENT_TYPE = "1.2.840.113549.1.9.3";
const OID_MESSAGE_DIGEST = "1.2.840.113549.1.9.4";
const OID_SIGNING_CERTIFICATE_V2 = "1.2.840.113549.1.9.16.2.47";
const OID_SIGNATURE_TIMESTAMP = "1.2.840.113549.1.9.16.2.14";
const SUBFILTER_CADES = "ETSI.CAdES.detached";
const PLACEHOLDER_BYTES = 32_768;

export type PadesSigningLevel = "B-T" | "B-LT";

export interface PadesSigningOptions {
  p12Buffer: Buffer;
  password: string;
  level: PadesSigningLevel;
  profile: "eu_seal_qualified_certificate" | "pades_advanced";
  timestamp: TimestampAuthority;
  timestampTransport: TimestampTransport;
  revocation?: RevocationSource;
  knownIssuers?: pkijs.Certificate[];
  reason?: string;
  location?: string;
  signingTime?: Date;
}

export interface PadesSigningResult {
  signedPdf: Uint8Array;
  metadata: SignatureMetadata;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function sha256(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(createHash("sha256").update(bytes).digest());
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function signingCertificateV2(certificate: pkijs.Certificate): asn1js.Sequence {
  const certificateHash = sha256(
    new Uint8Array(certificate.toSchema(true).toBER(false)),
  );
  return new asn1js.Sequence({
    value: [
      new asn1js.Sequence({
        value: [
          new asn1js.Sequence({
            value: [
              new asn1js.OctetString({
                valueHex: toArrayBuffer(certificateHash),
              }),
              new asn1js.Sequence({
                value: [
                  new asn1js.Sequence({
                    value: [
                      new asn1js.Constructed({
                        idBlock: { tagClass: 3, tagNumber: 4 },
                        value: [certificate.issuer.toSchema()],
                      }),
                    ],
                  }),
                  new asn1js.Integer({
                    valueHex: toArrayBuffer(
                      certificate.serialNumber.valueBlock.valueHexView,
                    ),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

class CadesDetachedSigner extends Signer {
  timestamp: TimestampToken | null = null;

  constructor(
    private readonly key: CryptoKey,
    private readonly certificate: pkijs.Certificate,
    private readonly chain: pkijs.Certificate[],
    private readonly authority: TimestampAuthority,
    private readonly transport: TimestampTransport,
  ) {
    super();
  }

  override async sign(pdfBuffer: Buffer): Promise<Buffer> {
    const digest = sha256(new Uint8Array(pdfBuffer));
    const signerInfo = new pkijs.SignerInfo({
      version: 1,
      sid: new pkijs.IssuerAndSerialNumber({
        issuer: this.certificate.issuer,
        serialNumber: this.certificate.serialNumber,
      }),
      signedAttrs: new pkijs.SignedAndUnsignedAttributes({
        type: 0,
        attributes: [
          new pkijs.Attribute({
            type: OID_CONTENT_TYPE,
            values: [new asn1js.ObjectIdentifier({ value: OID_DATA })],
          }),
          new pkijs.Attribute({
            type: OID_MESSAGE_DIGEST,
            values: [
              new asn1js.OctetString({ valueHex: toArrayBuffer(digest) }),
            ],
          }),
          new pkijs.Attribute({
            type: OID_SIGNING_CERTIFICATE_V2,
            values: [signingCertificateV2(this.certificate)],
          }),
        ],
      }),
    });
    const signedData = new pkijs.SignedData({
      version: 1,
      digestAlgorithms: [
        new pkijs.AlgorithmIdentifier({ algorithmId: OID_SHA256 }),
      ],
      encapContentInfo: new pkijs.EncapsulatedContentInfo({
        eContentType: OID_DATA,
      }),
      signerInfos: [signerInfo],
      certificates: [this.certificate, ...this.chain],
    });
    await signedData.sign(this.key, 0, "SHA-256");

    const signatureValue = new Uint8Array(
      signerInfo.signature.valueBlock.valueHexView,
    );
    this.timestamp = await requestTimestampToken(
      signatureValue,
      this.authority,
      this.transport,
    );
    signerInfo.unsignedAttrs = new pkijs.SignedAndUnsignedAttributes({
      type: 1,
      attributes: [
        new pkijs.Attribute({
          type: OID_SIGNATURE_TIMESTAMP,
          values: [this.timestamp.token],
        }),
      ],
    });

    const contentInfo = new pkijs.ContentInfo({
      contentType: OID_SIGNED_DATA,
      content: signedData.toSchema(true),
    });
    return Buffer.from(contentInfo.toSchema().toBER(false));
  }
}

function subjectIdentifierText(
  identifier: SubjectIdentifier | null,
): string | null {
  return identifier ? formatSubjectIdentifier(identifier) : null;
}

export async function signPades(
  pdf: Uint8Array | Buffer,
  options: PadesSigningOptions,
): Promise<PadesSigningResult> {
  const info = parsePkcs12(options.p12Buffer, options.password);
  validateCertificateValidity(info);
  const certificate = forgeCertificateToPkijs(info.certificate);
  const chain = info.chain.map(forgeCertificateToPkijs);
  const key = await importRsaSigningKey(info.privateKey);
  const identifier = extractSubjectIdentifier(info.certificate);

  const document = await PDFDocument.load(pdf);
  pdflibAddPlaceholder({
    pdfDoc: document,
    reason: options.reason ?? "Calibration certificate",
    location: options.location ?? "",
    contactInfo: "",
    name: info.subjectCn,
    signatureLength: PLACEHOLDER_BYTES,
    subFilter: SUBFILTER_CADES,
    ...(options.signingTime ? { signingTime: options.signingTime } : {}),
  });
  const withPlaceholder = await document.save();

  const signer = new CadesDetachedSigner(
    key,
    certificate,
    chain,
    options.timestamp,
    options.timestampTransport,
  );
  let signed: Uint8Array;
  try {
    signed = new Uint8Array(
      await new SignPdf().sign(Buffer.from(withPlaceholder), signer),
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new SigningError(
      `Falha ao assinar ou carimbar o PDF: ${detail}`,
      signer.timestamp === null ? "TIMESTAMP_FAILED" : "SIGNING_FAILED",
    );
  }
  const timestamp = signer.timestamp;
  if (!timestamp) {
    throw new SigningError(
      "A assinatura PAdES ficou sem carimbo do tempo",
      "TIMESTAMP_FAILED",
    );
  }

  let ltvEnabled = false;
  let validationDataComplete: boolean | undefined;
  if (options.level === "B-LT") {
    if (!options.revocation) {
      throw new SigningError(
        "PAdES B-LT precisa de uma fonte de dados de revogação",
        "SIGNING_FAILED",
      );
    }
    const collected = await collectValidationData(
      [[certificate, ...chain], timestamp.certificates],
      options.revocation,
      options.knownIssuers ?? [],
    );
    if (!collected.covered.includes(certificate)) {
      throw new SigningError(
        "Não foi possível obter a situação de revogação (OCSP ou LCR) do certificado de selo para os dados de validação de longo prazo",
        "SIGNING_FAILED",
      );
    }
    signed = await addDSS(signed, {
      certificates: collected.certificates,
      crls: collected.crls,
      ocspResponses: collected.ocspResponses,
    });
    ltvEnabled = true;
    validationDataComplete = collected.missing.length === 0;
  }

  return {
    signedPdf: signed,
    metadata: {
      signedAt: timestamp.genTime.toISOString(),
      signerCertificateSerial: info.serialNumber,
      signerName: info.subjectCn,
      signerCpfCnpj:
        identifier?.scheme === "BR_CNPJ" || identifier?.scheme === "BR_CPF"
          ? subjectIdentifierText(identifier)
          : null,
      pdfHash: sha256Hex(signed),
      ltvEnabled,
      timestamped: true,
      timestampIcpBrasilConformant: false,
      profile: options.profile,
      level: options.level,
      ...(identifier ? { subjectIdentifier: identifier } : {}),
      ...(validationDataComplete !== undefined
        ? { validationDataComplete }
        : {}),
      ...(timestamp.tsaCommonName ? { tsaName: timestamp.tsaCommonName } : {}),
    },
  };
}
