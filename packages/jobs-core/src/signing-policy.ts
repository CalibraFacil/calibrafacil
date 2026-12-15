import { signingOutcome } from "@calibra-facil/shared/signing-outcome";

export type SigningPolicyDecision =
  | { action: "SIGN" }
  | {
      action: "EMIT_UNSIGNED";
      warning: string;
      unsignedByPolicy: string | null;
    }
  | {
      action: "FAIL";
      reason: string;
      code?: "SIGNING_CERTIFICATE_LAPSED";
    };

export function resolveSigningPolicy(input: {
  hasMasterKey: boolean;
  hasCertificate: boolean;
  hadCertificate: boolean;
  lapse?: string;
  unsignedIssuanceReason?: string | null;
  requireSignature: boolean;
  profile?: string;
}): SigningPolicyDecision {
  const { hasMasterKey, hasCertificate, hadCertificate, requireSignature } =
    input;
  const unsignedByPolicy = input.unsignedIssuanceReason?.trim() || null;

  const outcome = signingOutcome({
    requireSignature,
    unsignedOn: unsignedByPolicy !== null,
    hadCertificate,
    hasUsableCertificate: hasCertificate && hasMasterKey,
  });

  if (outcome === "signed") return { action: "SIGN" };

  if (outcome === "blocked_lapsed") {
    return {
      action: "FAIL",
      code: "SIGNING_CERTIFICATE_LAPSED",
      reason: !hasMasterKey
        ? "Certificado de assinatura indisponível: a chave de assinatura da plataforma não está configurada. A emissão sem assinatura foi bloqueada."
        : `Certificado de assinatura expirado/ausente${input.lapse ? ` (${input.lapse})` : ""}: esta unidade já teve certificado de assinatura e nenhum está válido. A emissão sem assinatura foi bloqueada; ${input.profile === undefined || input.profile === "icp_brasil" ? "envie um novo certificado A1 ICP-Brasil" : "envie um novo certificado de assinatura para o perfil do laboratório"} em Configurações > Assinatura.`,
    };
  }

  if (outcome === "blocked_required") {
    return {
      action: "FAIL",
      reason: !hasMasterKey
        ? "Assinatura obrigatória para esta unidade: chave de assinatura da plataforma não configurada."
        : "Assinatura obrigatória para esta unidade: nenhum certificado de assinatura ativo configurado.",
    };
  }

  if (!hasMasterKey) {
    return {
      action: "EMIT_UNSIGNED",
      warning: "SIGNING_MASTER_KEY not set — emitting unsigned",
      unsignedByPolicy,
    };
  }

  return {
    action: "EMIT_UNSIGNED",
    warning: unsignedByPolicy
      ? "Unit issues unsigned by policy — emitting unsigned"
      : "No signing certificate configured — emitting unsigned",
    unsignedByPolicy,
  };
}

export class SigningPolicyError extends Error {
  readonly permanent: boolean;

  constructor(message: string, options: { permanent?: boolean } = {}) {
    super(message);
    this.name = "SigningPolicyError";
    this.permanent = options.permanent ?? true;
  }
}
