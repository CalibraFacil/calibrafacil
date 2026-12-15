import { formatInstant } from "@calibra-facil/shared/format";
import { trustListsForCountry } from "@calibra-facil/shared/signing-profile";
import type * as pkijs from "pkijs";

import { validateCertificateChain } from "./chain-validation.js";
import {
  validateSigningCredential,
  type TrustStoreEnv,
} from "./credential-validation.js";
import {
  keyUsageAllowsSigning,
  readQcStatements,
} from "./qualified-certificate.js";
import {
  extractSubjectIdentifier,
  type SubjectIdentifier,
} from "./subject-identifier.js";
import {
  shippedTrustListAnchors,
  trustListMatchOf,
  type TrustListAnchor,
  type TrustListMatch,
} from "./trust-lists.js";
import { trustAnchorsFor } from "./trust-profiles.js";
import type { CertificateInfo } from "./types.js";

export type CredentialProfile =
  | "icp_brasil"
  | "eu_seal_qualified_certificate"
  | "pades_advanced";

export type ProfileRejectionCode =
  | "CERTIFICATE_EXPIRED"
  | "CERTIFICATE_NOT_YET_VALID"
  | "INVALID_KEY_USAGE"
  | "INVALID_CHAIN"
  | "TRUST_STORE_UNAVAILABLE"
  | "NOT_QUALIFIED"
  | "NOT_A_SEAL"
  | "MISSING_ORGANIZATION_IDENTIFIER"
  | "NOT_ON_EU_TRUSTED_LIST"
  | "NOT_ON_TRUSTED_LIST";

export type QualifiedServiceMatch = TrustListMatch;

export type ProfileValidationResult =
  | {
      ok: true;
      subjectIdentifier: SubjectIdentifier | null;
      qualifiedService: QualifiedServiceMatch | null;
    }
  | { ok: false; code: ProfileRejectionCode; message: string };

export interface ProfileValidationOptions {
  profile: CredentialProfile;
  env?: TrustStoreEnv;
  now?: Date;
  country?: string | null;
  trustAnchors?: pkijs.Certificate[];
  trustListAnchors?: TrustListAnchor[];
}

function day(value: Date): string {
  return formatInstant(value, "date");
}

function validity(
  info: CertificateInfo,
  now: Date,
): ProfileValidationResult | null {
  if (info.validUntil < now) {
    return {
      ok: false,
      code: "CERTIFICATE_EXPIRED",
      message: `Certificado expirado em ${day(info.validUntil)}`,
    };
  }
  if (info.validFrom > now) {
    return {
      ok: false,
      code: "CERTIFICATE_NOT_YET_VALID",
      message: `Certificado ainda não é válido: vigência a partir de ${day(info.validFrom)}`,
    };
  }
  if (!keyUsageAllowsSigning(info.certificate)) {
    return {
      ok: false,
      code: "INVALID_KEY_USAGE",
      message:
        "O certificado não permite assinatura: falta o uso de chave de assinatura digital (digitalSignature) ou de não repúdio (nonRepudiation)",
    };
  }
  return null;
}

async function validateQualifiedSealCertificate(
  info: CertificateInfo,
  now: Date,
  anchors: TrustListAnchor[],
  withUk: boolean,
): Promise<ProfileValidationResult> {
  const qc = readQcStatements(info.certificate);
  if (!qc.compliance) {
    return {
      ok: false,
      code: "NOT_QUALIFIED",
      message:
        "O certificado não é qualificado: falta a declaração de conformidade eIDAS (QcCompliance) nas QcStatements",
    };
  }
  if (!qc.types.includes("eseal")) {
    return {
      ok: false,
      code: "NOT_A_SEAL",
      message: qc.types.includes("esign")
        ? "O certificado é de assinatura de pessoa física, não um selo eletrônico da organização (QcType eseal)"
        : "O certificado não declara o tipo selo eletrônico (QcType eseal)",
    };
  }
  const identifier = extractSubjectIdentifier(info.certificate);
  if (!identifier || identifier.scheme.startsWith("BR_")) {
    return {
      ok: false,
      code: "MISSING_ORGANIZATION_IDENTIFIER",
      message:
        "O certificado não traz o identificador da organização (organizationIdentifier, como VATFR-… ou NTRDE-…)",
    };
  }
  if (anchors.length === 0) {
    return {
      ok: false,
      code: "TRUST_STORE_UNAVAILABLE",
      message: withUk
        ? "As listas de confiança do Reino Unido e da UE não estão disponíveis neste servidor; o certificado não pode ser validado"
        : "A lista de confiança da UE não está disponível neste servidor; o certificado não pode ser validado",
    };
  }
  const chain = await validateCertificateChain(info.certificate, {
    trustAnchors: anchors.map((anchor) => anchor.certificate),
    intermediates: info.chain,
    checkDate: now,
  });
  const match = chain.valid
    ? trustListMatchOf(anchors, chain.path ?? [])
    : null;
  if (!match) {
    return withUk
      ? {
          ok: false,
          code: "NOT_ON_TRUSTED_LIST",
          message:
            "O emissor do certificado não consta como prestador qualificado de selos na lista de confiança do Reino Unido nem na da UE",
        }
      : {
          ok: false,
          code: "NOT_ON_EU_TRUSTED_LIST",
          message:
            "O emissor do certificado não consta como prestador qualificado de selos na lista de confiança da UE",
        };
  }
  return { ok: true, subjectIdentifier: identifier, qualifiedService: match };
}

export async function validateCredentialForProfile(
  info: CertificateInfo,
  options: ProfileValidationOptions,
): Promise<ProfileValidationResult> {
  const now = options.now ?? new Date();
  const env = options.env ?? {};

  if (options.profile === "icp_brasil") {
    const verdict = await validateSigningCredential(info, {
      trustAnchors: options.trustAnchors ?? trustAnchorsFor("icp_brasil", env),
      now,
    });
    if (!verdict.ok) return verdict;
    return {
      ok: true,
      subjectIdentifier: extractSubjectIdentifier(info.certificate),
      qualifiedService: null,
    };
  }

  const rejected = validity(info, now);
  if (rejected) return rejected;

  const lists = trustListsForCountry(options.country).lists;
  const listed = options.trustListAnchors ?? shippedTrustListAnchors(lists);

  if (options.profile === "eu_seal_qualified_certificate") {
    return validateQualifiedSealCertificate(
      info,
      now,
      listed,
      lists.includes("uk"),
    );
  }

  const anchors =
    options.trustAnchors ??
    trustAnchorsFor("public_roots", env, { country: options.country });
  const chain = await validateCertificateChain(info.certificate, {
    trustAnchors: anchors,
    intermediates: info.chain,
    checkDate: now,
  });
  if (!chain.valid) {
    return {
      ok: false,
      code: "INVALID_CHAIN",
      message:
        "A cadeia de certificação não é confiável: o certificado não encadeia a uma autoridade certificadora reconhecida (lista de confiança da UE, raízes públicas ou ICP-Brasil)",
    };
  }
  return {
    ok: true,
    subjectIdentifier: extractSubjectIdentifier(info.certificate),
    qualifiedService: trustListMatchOf(listed, chain.path ?? []),
  };
}
