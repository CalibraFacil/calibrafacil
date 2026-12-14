import { parsePkcs12 } from "@calibra-facil/signing";
import forge from "node-forge";

export const ICP_OID_PERSON_DATA = "2.16.76.1.3.1";
export const ICP_OID_COMPANY_CNPJ = "2.16.76.1.3.3";

export type NfseCertificateKeyUsage = {
  digitalSignature: boolean;
  nonRepudiation: boolean;
  clientAuth: boolean;
};

export type NfseCertificateHolder = {
  cnpj: string | null;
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

function innerText(node: forge.asn1.Asn1): string {
  let current: forge.asn1.Asn1 = node;
  while (Array.isArray(current.value)) {
    const [first] = current.value;
    if (!isAsn1(first)) return "";
    current = first;
  }
  return typeof current.value === "string" ? current.value : "";
}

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

export function readCertificateHolder(
  certificate: forge.pki.Certificate,
): NfseCertificateHolder {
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

export function inspectNfseCertificate(
  p12: Buffer,
  password: string,
): NfseCertificateInspection {
  const { certificate } = parsePkcs12(p12, password);
  return {
    keyUsage: readKeyUsage(certificate),
    holder: readCertificateHolder(certificate),
  };
}

export function keyUsageAllowsNfse(usage: NfseCertificateKeyUsage): boolean {
  return usage.digitalSignature && usage.nonRepudiation && usage.clientAuth;
}
