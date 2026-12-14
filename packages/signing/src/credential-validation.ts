import { readFileSync } from "node:fs";
import { formatInstant } from "@calibra-facil/shared/format";
import type * as pkijs from "pkijs";

import {
  getIcpBrasilTrustAnchors,
  parsePemCertificates,
  validateCertificateChain,
} from "./chain-validation.js";
import type { CertificateInfo } from "./types.js";
import { errorMessage } from "@calibra-facil/shared/telemetry";

type CredentialRejectionCode =
  | "CERTIFICATE_EXPIRED"
  | "CERTIFICATE_NOT_YET_VALID"
  | "INVALID_KEY_USAGE"
  | "INVALID_CHAIN"
  | "TRUST_STORE_UNAVAILABLE";

export type CredentialValidationResult =
  | { ok: true }
  | { ok: false; code: CredentialRejectionCode; message: string };

export interface CredentialValidationOptions {
  trustAnchors: pkijs.Certificate[];
  now?: Date;
}

function brDate(value: Date): string {
  return formatInstant(value, "date");
}

function maySign(certificate: CertificateInfo["certificate"]): boolean {
  const usage: unknown = certificate.getExtension("keyUsage");
  if (typeof usage !== "object" || usage === null) return false;
  const flag = (name: string): boolean =>
    name in usage && Reflect.get(usage, name) === true;
  return flag("digitalSignature") || flag("nonRepudiation");
}

export async function validateSigningCredential(
  info: CertificateInfo,
  options: CredentialValidationOptions,
): Promise<CredentialValidationResult> {
  const now = options.now ?? new Date();

  if (info.validUntil < now) {
    return {
      ok: false,
      code: "CERTIFICATE_EXPIRED",
      message: `Certificado expirado em ${brDate(info.validUntil)}`,
    };
  }
  if (info.validFrom > now) {
    return {
      ok: false,
      code: "CERTIFICATE_NOT_YET_VALID",
      message: `Certificado ainda não é válido: vigência a partir de ${brDate(info.validFrom)}`,
    };
  }
  if (!maySign(info.certificate)) {
    return {
      ok: false,
      code: "INVALID_KEY_USAGE",
      message:
        "O certificado não permite assinatura: falta o uso de chave de assinatura digital (digitalSignature) ou de não repúdio (nonRepudiation)",
    };
  }
  if (options.trustAnchors.length === 0) {
    return {
      ok: false,
      code: "TRUST_STORE_UNAVAILABLE",
      message:
        "A cadeia de confiança ICP-Brasil não está disponível neste servidor; o certificado não pode ser validado",
    };
  }

  const chain = await validateCertificateChain(info.certificate, {
    trustAnchors: options.trustAnchors,
    intermediates: info.chain,
    checkDate: now,
  });
  if (!chain.valid) {
    return {
      ok: false,
      code: "INVALID_CHAIN",
      message:
        "A cadeia de certificação não é confiável: o certificado não encadeia a uma AC-Raiz da cadeia de confiança configurada (ICP-Brasil)",
    };
  }
  return { ok: true };
}

export interface TrustStoreEnv {
  SIGNING_TRUST_STORE_FILE?: string | undefined;
}

export function resolveSigningTrustAnchors(
  env: TrustStoreEnv,
): pkijs.Certificate[] {
  const file = env.SIGNING_TRUST_STORE_FILE?.trim();
  if (!file) return getIcpBrasilTrustAnchors();
  let content: string;
  try {
    content = readFileSync(file, "utf8");
  } catch (error) {
    throw new Error(
      `SIGNING_TRUST_STORE_FILE (${file}) cannot be read: ${errorMessage(
        error,
      )}`,
      { cause: error },
    );
  }
  const anchors = parsePemCertificates(content);
  if (anchors.length === 0) {
    throw new Error(
      `SIGNING_TRUST_STORE_FILE (${file}) holds no PEM certificate`,
    );
  }
  return anchors;
}
