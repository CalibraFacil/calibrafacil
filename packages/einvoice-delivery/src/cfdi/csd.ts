import {
  X509Certificate,
  createPrivateKey,
  createSign,
  type KeyObject,
} from "node:crypto";
import { DeliveryError, type CfdiSigner } from "../types";

export type CsdSummary = {
  certificateNumber: string;
  rfc: string | null;
  subjectName: string | null;
  validFrom: Date;
  validUntil: Date;
};

export type OpenedCsd = CsdSummary & {
  certificateBase64: string;
  privateKey: KeyObject;
};

export type CsdProblem =
  | "certificate_unreadable"
  | "key_unreadable"
  | "key_mismatch"
  | "expired"
  | "not_yet_valid"
  | "rfc_mismatch";

export class CsdError extends Error {
  readonly problem: CsdProblem;

  constructor(problem: CsdProblem, message: string) {
    super(message);
    this.name = "CsdError";
    this.problem = problem;
  }
}

function decodeSerial(hex: string): string {
  const clean = hex.replace(/[^0-9a-fA-F]/g, "");
  const even = clean.length % 2 === 0 ? clean : `0${clean}`;
  const text = Buffer.from(even, "hex").toString("latin1");
  return /^\d{20}$/.test(text) ? text : clean.toUpperCase();
}

function subjectField(
  subject: string,
  names: readonly string[],
): string | null {
  for (const line of subject.split("\n")) {
    const separator = line.indexOf("=");
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim();
    if (names.includes(key)) return line.slice(separator + 1).trim();
  }
  return null;
}

function rfcOf(subject: string): string | null {
  const unique = subjectField(subject, ["x500UniqueIdentifier", "2.5.4.45"]);
  const first = unique?.split("/")[0]?.trim().toUpperCase() ?? "";
  return /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(first) ? first : null;
}

export function readCsdCertificate(certificateBase64: string): {
  certificate: X509Certificate;
  summary: CsdSummary;
} {
  let certificate: X509Certificate;
  try {
    certificate = new X509Certificate(Buffer.from(certificateBase64, "base64"));
  } catch (error) {
    throw new CsdError(
      "certificate_unreadable",
      error instanceof Error ? error.message : String(error),
    );
  }
  return {
    certificate,
    summary: {
      certificateNumber: decodeSerial(certificate.serialNumber),
      rfc: rfcOf(certificate.subject),
      subjectName: subjectField(certificate.subject, ["CN"]),
      validFrom: new Date(certificate.validFrom),
      validUntil: new Date(certificate.validTo),
    },
  };
}

export function openCsd(input: {
  certificateBase64: string;
  keyBase64: string;
  password: string;
  expectedRfc?: string | null;
  at?: Date;
}): OpenedCsd {
  const { certificate, summary } = readCsdCertificate(input.certificateBase64);
  let privateKey: KeyObject;
  try {
    privateKey = createPrivateKey({
      key: Buffer.from(input.keyBase64, "base64"),
      format: "der",
      type: "pkcs8",
      passphrase: input.password,
    });
  } catch (error) {
    throw new CsdError(
      "key_unreadable",
      error instanceof Error ? error.message : String(error),
    );
  }
  if (!certificate.checkPrivateKey(privateKey)) {
    throw new CsdError(
      "key_mismatch",
      "The private key does not belong to the certificate.",
    );
  }
  const at = input.at ?? new Date();
  if (summary.validUntil.getTime() < at.getTime()) {
    throw new CsdError("expired", "The certificate has expired.");
  }
  if (summary.validFrom.getTime() > at.getTime()) {
    throw new CsdError("not_yet_valid", "The certificate is not valid yet.");
  }
  if (
    input.expectedRfc &&
    summary.rfc &&
    summary.rfc !== input.expectedRfc.toUpperCase()
  ) {
    throw new CsdError(
      "rfc_mismatch",
      `The certificate belongs to ${summary.rfc}, not ${input.expectedRfc}.`,
    );
  }
  return {
    ...summary,
    certificateBase64: input.certificateBase64.replace(/\s/g, ""),
    privateKey,
  };
}

function sealCadena(privateKey: KeyObject, cadena: string): string {
  const signer = createSign("RSA-SHA256");
  signer.update(cadena, "utf8");
  return signer.sign(privateKey, "base64");
}

export function csdSigner(input: {
  certificateBase64: string;
  keyBase64: string;
  password: string;
  expectedRfc?: string | null;
  at?: Date;
}): CfdiSigner {
  let opened: OpenedCsd;
  try {
    opened = openCsd(input);
  } catch (error) {
    throw new DeliveryError({
      code: "certificate_invalid",
      providerCode: error instanceof CsdError ? error.problem : null,
      message: error instanceof Error ? error.message : String(error),
    });
  }
  return {
    certificateNumber: opened.certificateNumber,
    certificateBase64: opened.certificateBase64,
    keyBase64: input.keyBase64,
    keyPassword: input.password,
    sign: (data) => sealCadena(opened.privateKey, data),
  };
}
