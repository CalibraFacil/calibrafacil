import type { SubjectIdentifier } from "@calibra-facil/shared/subject-identifier";
export interface SigningOptions {
  p12Buffer: Buffer;
  password: string;
  reason?: string;
  location?: string;
  contactInfo?: string;
  enableLtv?: boolean;
}

export interface SigningResult {
  signedPdf: Uint8Array;
  metadata: SignatureMetadata;
}

export interface SignatureMetadata {
  signedAt: string;
  signerCertificateSerial: string;
  signerName: string;
  subjectIdentifier: SubjectIdentifier | null;
  pdfHash: string;
  ltvEnabled: boolean;
  timestamped?: boolean;
  timestampIcpBrasilConformant?: boolean;
  profile?: "icp_brasil" | "eu_seal_qualified_certificate" | "pades_advanced";
  level?: "B-B" | "B-T" | "B-LT";
  validationDataComplete?: boolean;
  tsaName?: string;
}

export interface CertificateInfo {
  serialNumber: string;
  issuerCn: string;
  subjectCn: string;
  subjectIdentifier: SubjectIdentifier | null;
  validFrom: Date;
  validUntil: Date;
  certificate: forge.pki.Certificate;
  privateKey: forge.pki.PrivateKey;
  chain: forge.pki.Certificate[];
}

export class SigningError extends Error {
  constructor(
    message: string,
    public readonly code: SigningErrorCode,
  ) {
    super(message);
    this.name = "SigningError";
  }
}

export type SigningErrorCode =
  | "INVALID_P12"
  | "WRONG_PASSWORD"
  | "CERTIFICATE_EXPIRED"
  | "CERTIFICATE_NOT_YET_VALID"
  | "CERTIFICATE_REVOKED"
  | "INVALID_CHAIN"
  | "SIGNING_FAILED"
  | "TIMESTAMP_FAILED"
  | "PDF_ERROR";

import type forge from "node-forge";
