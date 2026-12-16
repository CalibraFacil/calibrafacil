import { createHash } from "node:crypto";
import * as asn1js from "asn1js";
import { getDSSInfo } from "pdf-rfc3161";
import * as pkijs from "pkijs";

import type { SubjectIdentifier } from "@calibra-facil/shared/subject-identifier";

import { validatePkijsChain } from "./chain-validation.js";
import { extractPkijsSubjectIdentifier } from "./subject-identifier.js";
import {
  adjudicateRevocation,
  checkRevocation,
  extractCrlDistributionUrls,
  parseCrl,
} from "./revocation.js";
import {
  trustListMatchOf,
  type TrustListAnchor,
  type TrustListMatch,
} from "./trust-lists.js";

type VerifyOverall =
  | "VALID"
  | "ALTERED"
  | "UNSIGNED"
  | "REVOKED"
  | "UNVERIFIABLE";

interface VerifyPdfSigner {
  commonName: string | null;
  identifier: SubjectIdentifier | null;
  certificateSerial: string | null;
}

export interface VerifyPdfTimestamp {
  time: string | null;
  tsaCommonName: string | null;
}

export interface VerifyPdfResult {
  hashMatch: boolean | null;
  signatureCryptographicallyValid: boolean;
  chainValid: boolean;
  signerChainsToIcpRoot: boolean;
  certNotExpiredAtCheckDate: boolean;
  signaturePresent: boolean;
  timestampPresent: boolean;
  revocationChecked: boolean;
  certificateRevoked: boolean | null;
  revocationTime: string | null;
  timestamp: VerifyPdfTimestamp | null;
  signer: VerifyPdfSigner;
  validationDataEmbedded?: boolean;
  trustList?: TrustListMatch | null;
  overall: VerifyOverall;
  details: string[];
}

export interface VerifyPdfOptions {
  expectedSha256?: string | null;
  trustAnchors?: pkijs.Certificate[];
  trustListAnchors?: readonly TrustListAnchor[];
  checkDate?: Date;
  fetchCrl?: (url: string) => Promise<Uint8Array | null>;
}

const OID_CN = "2.5.4.3";

function sha256Hex(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  const copy = new ArrayBuffer(buffer.byteLength);
  new Uint8Array(copy).set(buffer);
  return copy;
}

interface ExtractedSignature {
  signedContent: Buffer;
  signature: Buffer;
}

function extractSignatureAt(
  pdf: Buffer,
  tag: number,
): ExtractedSignature | null {
  const open = pdf.indexOf(0x5b, tag);
  const close = pdf.indexOf(0x5d, open);
  if (open === -1 || close === -1) return null;

  const nums = pdf
    .toString("latin1", open + 1, close)
    .trim()
    .split(/\s+/)
    .map(Number);
  if (nums.length !== 4 || nums.some((n) => !Number.isInteger(n) || n < 0)) {
    return null;
  }
  const [a, b, c, d] = nums;
  if (
    a === undefined ||
    b === undefined ||
    c === undefined ||
    d === undefined
  ) {
    return null;
  }

  const signedContent = Buffer.concat([
    pdf.subarray(a, a + b),
    pdf.subarray(c, c + d),
  ]);

  const hex = pdf
    .toString("latin1", a + b, c)
    .trim()
    .replace(/^</, "")
    .replace(/>$/, "")
    .trim();
  if (!hex) return null;

  const signature = Buffer.from(hex, "hex");
  if (signature.length === 0) return null;

  return { signedContent, signature };
}

interface ExtractedSignatures {
  document: ExtractedSignature | null;
  timestampTokens: Buffer[];
}

function extractSignatures(pdf: Buffer): ExtractedSignatures {
  const candidates: Array<{
    extracted: ExtractedSignature;
    isTimestamp: boolean;
  }> = [];

  let tag = pdf.indexOf("/ByteRange");
  while (tag !== -1) {
    const extracted = extractSignatureAt(pdf, tag);
    if (extracted) {
      const dictStart = pdf.lastIndexOf("<<", tag);
      const windowStart =
        dictStart === -1 ? Math.max(0, tag - 2048) : dictStart;
      const windowEnd = Math.min(pdf.length, tag + 512);
      const window = pdf.toString("latin1", windowStart, windowEnd);
      const isTimestamp =
        window.includes("ETSI.RFC3161") || window.includes("DocTimeStamp");
      candidates.push({ extracted, isTimestamp });
    }
    tag = pdf.indexOf("/ByteRange", tag + 1);
  }

  const documents = candidates.filter((c) => !c.isTimestamp);
  const timestamps = candidates.filter((c) => c.isTimestamp);

  return {
    document: documents.at(-1)?.extracted ?? null,
    timestampTokens: timestamps.map((c) => c.extracted.signature),
  };
}

const OID_TST_INFO = "1.2.840.113549.1.9.16.1.4";
const OID_SIGNATURE_TIMESTAMP = "1.2.840.113549.1.9.16.2.14";

function signatureTimestampToken(signedData: pkijs.SignedData): Buffer | null {
  const attributes = signedData.signerInfos[0]?.unsignedAttrs?.attributes ?? [];
  const attribute = attributes.find(
    (candidate) => candidate.type === OID_SIGNATURE_TIMESTAMP,
  );
  const value: unknown = attribute?.values[0];
  if (!(value instanceof asn1js.BaseBlock)) return null;
  return Buffer.from(value.toBER(false));
}

async function hasDocumentSecurityStore(pdf: Buffer): Promise<boolean> {
  try {
    const info = await getDSSInfo(new Uint8Array(pdf));
    return info !== null && info.certs + info.crls + info.ocsps > 0;
  } catch {
    return false;
  }
}

function parseTimestampToken(token: Buffer): VerifyPdfTimestamp {
  try {
    const asn1 = asn1js.fromBER(toArrayBuffer(token));
    if (asn1.offset === -1) return { time: null, tsaCommonName: null };

    const contentInfo = new pkijs.ContentInfo({ schema: asn1.result });
    const signedData = new pkijs.SignedData({ schema: contentInfo.content });

    let time: string | null = null;
    if (
      signedData.encapContentInfo.eContentType === OID_TST_INFO &&
      signedData.encapContentInfo.eContent
    ) {
      const inner = asn1js.fromBER(
        signedData.encapContentInfo.eContent.valueBlock.valueHexView,
      );
      if (inner.offset !== -1) {
        const tstInfo = new pkijs.TSTInfo({ schema: inner.result });
        time = tstInfo.genTime.toISOString();
      }
    }

    const tsaCert = (signedData.certificates ?? []).find(
      (candidate): candidate is pkijs.Certificate =>
        candidate instanceof pkijs.Certificate,
    );
    const tsaCommonName = tsaCert ? subjectAttribute(tsaCert, OID_CN) : null;

    return { time, tsaCommonName };
  } catch {
    return { time: null, tsaCommonName: null };
  }
}

function readVerification(value: unknown): {
  verified: boolean;
  signerCert: pkijs.Certificate | null;
} {
  if (typeof value === "boolean") {
    return { verified: value, signerCert: null };
  }
  if (value && typeof value === "object") {
    const verified =
      "signatureVerified" in value && value.signatureVerified === true;
    let signerCert: pkijs.Certificate | null = null;
    if (
      "signerCertificate" in value &&
      value.signerCertificate instanceof pkijs.Certificate
    ) {
      signerCert = value.signerCertificate;
    }
    return { verified, signerCert };
  }
  return { verified: false, signerCert: null };
}

function subjectAttribute(cert: pkijs.Certificate, oid: string): string | null {
  for (const typeAndValue of cert.subject.typesAndValues) {
    if (typeAndValue.type === oid) {
      const value = typeAndValue.value.valueBlock.value;
      if (typeof value === "string" && value.length > 0) return value;
    }
  }
  return null;
}

function serialHex(cert: pkijs.Certificate): string | null {
  const bytes = cert.serialNumber.valueBlock.valueHexView;
  if (!bytes || bytes.length === 0) return null;
  return Buffer.from(bytes).toString("hex").toUpperCase();
}

function emptySigner(): VerifyPdfSigner {
  return { commonName: null, identifier: null, certificateSerial: null };
}

export async function verifyPdf(
  pdf: Uint8Array | Buffer,
  options: VerifyPdfOptions = {},
): Promise<VerifyPdfResult> {
  const buffer = Buffer.isBuffer(pdf) ? pdf : Buffer.from(pdf);
  const checkDate = options.checkDate ?? new Date();
  const anchors = options.trustAnchors ?? [];
  const details: string[] = [];

  const hashMatch =
    options.expectedSha256 != null
      ? sha256Hex(buffer).toLowerCase() === options.expectedSha256.toLowerCase()
      : null;
  if (hashMatch === false) {
    details.push("O conteúdo do PDF não corresponde ao registro de emissão.");
  }

  let signaturePresent = false;
  let signatureCryptographicallyValid = false;
  let chainValid = false;
  let certNotExpiredAtCheckDate = false;
  let signer = emptySigner();
  let timestampPresent = false;
  let timestamp: VerifyPdfTimestamp | null = null;
  let revocationChecked = false;
  let certificateRevoked: boolean | null = null;
  let revocationTime: string | null = null;
  let revocationOverride: "REVOKED" | null = null;
  let trustList: TrustListMatch | null = null;

  try {
    const { document: extracted, timestampTokens } = extractSignatures(buffer);

    if (timestampTokens.length > 0) {
      timestampPresent = true;
      const firstToken = timestampTokens[0];
      timestamp = firstToken
        ? parseTimestampToken(firstToken)
        : { time: null, tsaCommonName: null };
      details.push(
        timestamp.time
          ? `Carimbo do tempo RFC 3161 presente (${timestamp.time}${timestamp.tsaCommonName ? `, TSA: ${timestamp.tsaCommonName}` : ""}).`
          : "Carimbo do tempo RFC 3161 presente.",
      );
    }

    if (extracted) {
      signaturePresent = true;

      const asn1 = asn1js.fromBER(toArrayBuffer(extracted.signature));
      if (asn1.offset !== -1) {
        const contentInfo = new pkijs.ContentInfo({ schema: asn1.result });
        const signedData = new pkijs.SignedData({
          schema: contentInfo.content,
        });
        const certs = (signedData.certificates ?? []).filter(
          (candidate): candidate is pkijs.Certificate =>
            candidate instanceof pkijs.Certificate,
        );
        const embeddedToken = signatureTimestampToken(signedData);
        if (embeddedToken) {
          const embedded = parseTimestampToken(embeddedToken);
          if (!timestampPresent) {
            details.push(
              embedded.time
                ? `Carimbo do tempo da assinatura presente (${embedded.time}${embedded.tsaCommonName ? `, TSA: ${embedded.tsaCommonName}` : ""}).`
                : "Carimbo do tempo da assinatura presente.",
            );
          }
          timestampPresent = true;
          timestamp = embedded;
        }

        let parsed: { verified: boolean; signerCert: pkijs.Certificate | null };
        try {
          const result = await signedData.verify({
            signer: 0,
            data: toArrayBuffer(extracted.signedContent),
            checkChain: false,
            extendedMode: true,
          });
          parsed = readVerification(result);
        } catch (verifyError) {
          parsed = readVerification(verifyError);
        }
        signatureCryptographicallyValid = parsed.verified;

        const signerCert = parsed.signerCert ?? certs[0] ?? null;
        if (signerCert) {
          signer = {
            commonName: subjectAttribute(signerCert, OID_CN),
            identifier: extractPkijsSubjectIdentifier(signerCert),
            certificateSerial: serialHex(signerCert),
          };

          const notBefore = signerCert.notBefore.value;
          const notAfter = signerCert.notAfter.value;
          certNotExpiredAtCheckDate =
            checkDate >= notBefore && checkDate <= notAfter;

          if (anchors.length > 0) {
            const intermediates = certs.filter(
              (candidate) => candidate !== signerCert,
            );
            try {
              const chain = await validatePkijsChain(signerCert, {
                trustAnchors: anchors,
                intermediates,
                checkDate,
              });
              chainValid = chain.valid;
              if (chain.valid && options.trustListAnchors) {
                trustList = trustListMatchOf(
                  options.trustListAnchors,
                  chain.path ?? [],
                );
              }
              if (!chain.valid && chain.message) details.push(chain.message);
            } catch (chainError) {
              details.push(
                chainError instanceof Error
                  ? chainError.message
                  : "Falha ao validar a cadeia de certificação.",
              );
            }
          }

          if (options.fetchCrl && chainValid) {
            try {
              const urls = extractCrlDistributionUrls(signerCert);
              const fetched: Awaited<ReturnType<typeof parseCrl>>[] = [];
              for (const url of urls) {
                const der = await options.fetchCrl(url);
                if (der) fetched.push(parseCrl(der));
              }
              const crls = fetched.filter(
                (crl): crl is NonNullable<typeof crl> => crl !== null,
              );
              if (crls.length > 0) {
                const issuerCandidates = [...certs, ...anchors];
                const status = await checkRevocation(
                  signerCert,
                  crls,
                  issuerCandidates,
                );
                revocationChecked = status.checked;
                if (status.checked) {
                  certificateRevoked = status.revoked;
                  revocationTime = status.revocationTime;
                }
              }
              if (!revocationChecked) {
                details.push(
                  "Não foi possível consultar a lista de certificados revogados (LCR).",
                );
              } else if (certificateRevoked) {
                const adjudication = adjudicateRevocation({
                  revocationTime,
                  timestampTime: timestamp?.time ?? null,
                });
                revocationOverride = adjudication.overallOverride;
                details.push(adjudication.detail);
              } else {
                details.push(
                  "Certificado do assinante não consta na LCR consultada.",
                );
              }
            } catch {
              details.push(
                "Não foi possível consultar a lista de certificados revogados (LCR).",
              );
            }
          }
        }
      } else {
        details.push("Não foi possível interpretar a assinatura embutida.");
      }
    }
  } catch (error) {
    details.push(
      error instanceof Error
        ? `Erro ao verificar a assinatura: ${error.message}`
        : "Erro desconhecido ao verificar a assinatura.",
    );
  }

  let overall: VerifyOverall;
  if (!signaturePresent) {
    overall = "UNSIGNED";
  } else if (hashMatch === false || !signatureCryptographicallyValid) {
    overall = "ALTERED";
  } else if (revocationOverride) {
    overall = "REVOKED";
  } else if (anchors.length === 0) {
    overall = "UNVERIFIABLE";
  } else if (chainValid) {
    overall = "VALID";
  } else {
    overall = "UNVERIFIABLE";
  }

  return {
    hashMatch,
    signatureCryptographicallyValid,
    chainValid,
    signerChainsToIcpRoot: chainValid,
    certNotExpiredAtCheckDate,
    signaturePresent,
    timestampPresent,
    timestamp,
    revocationChecked,
    certificateRevoked,
    revocationTime,
    signer,
    validationDataEmbedded:
      signaturePresent && (await hasDocumentSecurityStore(buffer)),
    trustList,
    overall,
    details,
  };
}
