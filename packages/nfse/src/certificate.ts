/**
 * What the national NFS-e API asks of the certificate that signs the DPS and
 * opens the mTLS connection, read from the certificate itself.
 *
 * Anexo I (v1.02), rules E1200, E1209 and E0716:
 *   - the transmission certificate must allow client authentication;
 *   - the signing certificate must allow "Assinatura Digital" and "Não Recusa";
 *   - both must carry the ICP-Brasil holder extension, an `otherName` of the
 *     subjectAltName: OID 2.16.76.1.3.3 (the CNPJ of a company certificate) or
 *     OID 2.16.76.1.3.1 (the data of a person, CPF included).
 *
 * The wallet's upload check accepts a certificate with either signing usage
 * (enough to sign a PDF) and records the holder only when the subject spells
 * it out, so the NFS-e settings inspect the PKCS#12 when a certificate is
 * chosen.
 */
import { parsePkcs12 } from "@calibra-facil/signing";
import forge from "node-forge";

/** ICP-Brasil `otherName` OIDs of the subjectAltName (DOC-ICP-04). */
export const ICP_OID_PERSON_DATA = "2.16.76.1.3.1";
export const ICP_OID_COMPANY_CNPJ = "2.16.76.1.3.3";

export type NfseCertificateKeyUsage = {
  digitalSignature: boolean;
  nonRepudiation: boolean;
  /**
   * True when the extended key usage lists client authentication, or when the
   * certificate has no extended key usage at all (then it is not restricted).
   */
  clientAuth: boolean;
};

export type NfseCertificateHolder = {
  /** The CNPJ of a company certificate (e-CNPJ), 14 characters. */
  cnpj: string | null;
  /** The CPF of a person's certificate (e-CPF), 11 digits. */
  cpf: string | null;
};

export type NfseCertificateInspection = {
  keyUsage: NfseCertificateKeyUsage;
  holder: NfseCertificateHolder;
};

function flag(extension: unknown, name: string): boolean {
  return (
    typeof extension === "object" &&
    extension !== null &&
    Reflect.get(extension, name) === true
  );
}

function isAsn1(value: unknown): value is forge.asn1.Asn1 {
  return typeof value === "object" && value !== null && "tagClass" in value;
}

/** The text of the innermost primitive node of an `otherName` value. */
function innerText(node: forge.asn1.Asn1): string {
  let current: forge.asn1.Asn1 = node;
  while (Array.isArray(current.value)) {
    const [first] = current.value;
    if (!isAsn1(first)) return "";
    current = first;
  }
  return typeof current.value === "string" ? current.value : "";
}

/** The `otherName` entries of the subjectAltName, keyed by their OID. */
function otherNames(certificate: forge.pki.Certificate): Map<string, string> {
  const names = new Map<string, string>();
  const extension: unknown = certificate.getExtension("subjectAltName");
  const der: unknown =
    typeof extension === "object" && extension !== null
      ? Reflect.get(extension, "value")
      : null;
  if (typeof der !== "string" || der.length === 0) return names;

  let sequence: forge.asn1.Asn1;
  try {
    sequence = forge.asn1.fromDer(der);
  } catch {
    return names;
  }
  if (!Array.isArray(sequence.value)) return names;
  for (const general of sequence.value) {
    // otherName is [0] IMPLICIT SEQUENCE { type-id OID, value [0] EXPLICIT ANY }.
    if (
      !isAsn1(general) ||
      general.tagClass !== forge.asn1.Class.CONTEXT_SPECIFIC ||
      general.type !== 0 ||
      !Array.isArray(general.value)
    ) {
      continue;
    }
    const [typeId, value] = general.value;
    if (!isAsn1(typeId) || !isAsn1(value)) continue;
    if (typeof typeId.value !== "string") continue;
    names.set(forge.asn1.derToOid(typeId.value), innerText(value));
  }
  return names;
}

/**
 * The holder named by the ICP-Brasil extension. A company certificate carries
 * the CNPJ; a person's carries birth date (8) + CPF (11) + other registrations.
 */
function readHolder(certificate: forge.pki.Certificate): NfseCertificateHolder {
  const names = otherNames(certificate);
  const cnpj = (names.get(ICP_OID_COMPANY_CNPJ) ?? "")
    .replace(/[^0-9A-Za-z]/g, "")
    .toUpperCase();
  const person = names.get(ICP_OID_PERSON_DATA) ?? "";
  const cpf = /^\d{8}(\d{11})/.exec(person)?.[1] ?? null;
  return { cnpj: cnpj.length === 14 ? cnpj : null, cpf };
}

function readKeyUsage(
  certificate: forge.pki.Certificate,
): NfseCertificateKeyUsage {
  const keyUsage: unknown = certificate.getExtension("keyUsage");
  const extended: unknown = certificate.getExtension("extKeyUsage");
  return {
    digitalSignature: flag(keyUsage, "digitalSignature"),
    nonRepudiation: flag(keyUsage, "nonRepudiation"),
    clientAuth:
      extended === null || extended === undefined
        ? true
        : flag(extended, "clientAuth"),
  };
}

/** Reads the key usages and the ICP-Brasil holder of a PKCS#12's certificate. */
export function inspectNfseCertificate(
  p12: Buffer,
  password: string,
): NfseCertificateInspection {
  const { certificate } = parsePkcs12(p12, password);
  return {
    keyUsage: readKeyUsage(certificate),
    holder: readHolder(certificate),
  };
}

/** Whether the key usages are the ones the national API requires. */
export function keyUsageAllowsNfse(usage: NfseCertificateKeyUsage): boolean {
  return usage.digitalSignature && usage.nonRepudiation && usage.clientAuth;
}
