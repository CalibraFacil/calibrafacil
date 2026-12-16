import type { CertificateRenderFailure } from "@calibra-facil/contracts/certificate-render-failure";
import type { SigningLapse } from "@calibra-facil/schemas/notification-payloads";
import { signingOutcome } from "@calibra-facil/shared/signing-outcome";
import { CertificateRenderError } from "./certificate/render-failure.js";

export type CertificateLapse = {
  kind: Exclude<SigningLapse["kind"], "master_key_missing">;
  expiredOn: string | null;
};

export type SigningPolicyDecision =
  | { action: "SIGN" }
  | {
      action: "EMIT_UNSIGNED";
      warning: string;
      unsignedByPolicy: string | null;
    }
  | {
      action: "FAIL";
      code: "SIGNING_CERTIFICATE_LAPSED";
      lapse: SigningLapse;
      failure: CertificateRenderFailure;
    }
  | {
      action: "FAIL";
      code?: undefined;
      failure: CertificateRenderFailure;
    };

export function resolveSigningPolicy(input: {
  hasMasterKey: boolean;
  hasCertificate: boolean;
  hadCertificate: boolean;
  lapse?: CertificateLapse;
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
    const icpBrasil =
      input.profile === undefined || input.profile === "icp_brasil";
    const lapse: SigningLapse = !hasMasterKey
      ? { kind: "master_key_missing", expiredOn: null, icpBrasil }
      : {
          kind: input.lapse?.kind ?? "no_default_certificate",
          expiredOn: input.lapse?.expiredOn ?? null,
          icpBrasil,
        };
    return {
      action: "FAIL",
      code: "SIGNING_CERTIFICATE_LAPSED",
      lapse,
      failure: {
        code: "signing_certificate_lapsed",
        lapse: lapse.kind,
        expiredOn: lapse.expiredOn,
        icpBrasil: lapse.icpBrasil,
      },
    };
  }

  if (outcome === "blocked_required") {
    return {
      action: "FAIL",
      failure: {
        code: "signature_required",
        cause: hasMasterKey ? "no_active_certificate" : "master_key_missing",
      },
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

export class SigningPolicyError extends CertificateRenderError {
  constructor(
    failure: CertificateRenderFailure,
    detail: string,
    options: { permanent?: boolean; cause?: unknown } = {},
  ) {
    super(failure, detail, options);
    this.name = "SigningPolicyError";
  }
}
