import * as asn1js from "asn1js";
import * as pkijs from "pkijs";

const OID_CRL_DISTRIBUTION_POINTS = "2.5.29.31";
const GENERAL_NAME_URI = 6;

export function extractCrlDistributionUrls(cert: pkijs.Certificate): string[] {
  try {
    const extension = (cert.extensions ?? []).find(
      (ext) => ext.extnID === OID_CRL_DISTRIBUTION_POINTS,
    );
    if (!extension) return [];

    const parsed = asn1js.fromBER(extension.extnValue.valueBlock.valueHexView);
    if (parsed.offset === -1) return [];

    const points = new pkijs.CRLDistributionPoints({ schema: parsed.result });
    const urls: string[] = [];
    for (const point of points.distributionPoints) {
      const names = point.distributionPoint;
      if (!Array.isArray(names)) continue;
      for (const name of names) {
        if (
          name instanceof pkijs.GeneralName &&
          name.type === GENERAL_NAME_URI &&
          typeof name.value === "string" &&
          /^https?:\/\//i.test(name.value)
        ) {
          urls.push(name.value);
        }
      }
    }
    return urls;
  } catch {
    return [];
  }
}

export function parseCrl(
  der: Uint8Array,
): pkijs.CertificateRevocationList | null {
  try {
    const buffer = new ArrayBuffer(der.byteLength);
    new Uint8Array(buffer).set(der);
    const asn1 = asn1js.fromBER(buffer);
    if (asn1.offset === -1) return null;
    return new pkijs.CertificateRevocationList({ schema: asn1.result });
  } catch {
    return null;
  }
}

export interface RevocationStatus {
  checked: boolean;
  revoked: boolean;
  revocationTime: string | null;
}

function crlIssuedBy(
  crl: pkijs.CertificateRevocationList,
  cert: pkijs.Certificate,
): boolean {
  return crl.issuer.isEqual(cert.subject);
}

export async function checkRevocation(
  cert: pkijs.Certificate,
  crls: pkijs.CertificateRevocationList[],
  issuerCandidates: pkijs.Certificate[],
): Promise<RevocationStatus> {
  for (const crl of crls) {
    if (!crl.issuer.isEqual(cert.issuer)) continue;

    const signer = issuerCandidates.find((candidate) =>
      crlIssuedBy(crl, candidate),
    );
    if (!signer) continue;

    let signatureOk = false;
    try {
      signatureOk = await crl.verify({ issuerCertificate: signer });
    } catch {
      signatureOk = false;
    }
    if (!signatureOk) continue;

    const toHex = (view: Uint8Array) =>
      Array.from(view, (b) => b.toString(16).padStart(2, "0")).join("");
    const certSerialHex = toHex(cert.serialNumber.valueBlock.valueHexView);
    const entry = (crl.revokedCertificates ?? []).find(
      (revoked) =>
        toHex(revoked.userCertificate.valueBlock.valueHexView) ===
        certSerialHex,
    );

    return {
      checked: true,
      revoked: entry !== undefined,
      revocationTime: entry ? entry.revocationDate.value.toISOString() : null,
    };
  }

  return { checked: false, revoked: false, revocationTime: null };
}

export interface RevocationAdjudication {
  overallOverride: "REVOKED" | null;
  detail: string;
}

export function adjudicateRevocation(input: {
  revocationTime: string | null;
  timestampTime: string | null;
}): RevocationAdjudication {
  const { revocationTime, timestampTime } = input;

  if (timestampTime && revocationTime) {
    const stampedAt = Date.parse(timestampTime);
    const revokedAt = Date.parse(revocationTime);
    if (
      Number.isFinite(stampedAt) &&
      Number.isFinite(revokedAt) &&
      stampedAt < revokedAt
    ) {
      return {
        overallOverride: null,
        detail:
          `Certificado do assinante revogado em ${revocationTime}, ` +
          `APÓS o carimbo do tempo (${timestampTime}) — a assinatura permanece válida (PAdES-T).`,
      };
    }
  }

  return {
    overallOverride: "REVOKED",
    detail: revocationTime
      ? `Certificado do assinante revogado em ${revocationTime}${
          timestampTime
            ? " — anterior ao carimbo do tempo"
            : " — sem carimbo do tempo que comprove anterioridade da assinatura"
        }.`
      : "Certificado do assinante consta como revogado na LCR.",
  };
}
