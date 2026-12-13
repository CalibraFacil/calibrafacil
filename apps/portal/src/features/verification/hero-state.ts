import { t } from "@lingui/core/macro";
import {
  CERTIFICATE_LIFECYCLE_STATUS,
  type CertificateLifecycleStatus,
} from "@calibra-facil/schemas";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

import type { SignatureVerdictOverall } from "./queries";

/** The state of the signature check, as the hero needs to read it. */
export type HeroSignature =
  | { state: "not-signed" }
  | { state: "pending" }
  | { state: "failed" }
  | { state: "ready"; overall: SignatureVerdictOverall };

export type HeroState = {
  tone: SignalTone;
  title: string;
  /** What the headline rests on, one short line under the lab sentence. */
  note: string | null;
  icon: "authentic" | "found" | "warning";
};

/**
 * What the public verification headline may claim. A found record alone is
 * not authenticity: "Certificado autêntico" appears only when the signature
 * verdict says VALID. An integrity failure (altered document, revoked signer)
 * outranks everything, then the lifecycle (withdrawn, superseded), then the
 * verdict; while the verdict is on its way the headline stays neutral.
 */
export function describeHero(
  lifecycle: CertificateLifecycleStatus,
  signature: HeroSignature,
): HeroState {
  if (signature.state === "ready") {
    if (signature.overall === "ALTERED") {
      return {
        tone: "critical",
        title: t`Documento alterado`,
        note: t`O conteúdo deste arquivo não corresponde ao que o laboratório assinou. Não o utilize.`,
        icon: "warning",
      };
    }
    if (signature.overall === "REVOKED") {
      return {
        tone: "critical",
        title: t`Certificado do assinante revogado`,
        note: t`A assinatura não é mais confiável. Fale com o laboratório emissor.`,
        icon: "warning",
      };
    }
  }

  if (lifecycle !== "ISSUED") {
    return {
      tone: CERTIFICATE_LIFECYCLE_STATUS.tone(lifecycle),
      title:
        lifecycle === "WITHDRAWN"
          ? t`Certificado retirado`
          : t`Certificado substituído`,
      note: null,
      icon: "warning",
    };
  }

  if (signature.state === "ready") {
    if (signature.overall === "VALID") {
      return {
        tone: "ok",
        title: t`Certificado autêntico`,
        note: t`Assinatura digital íntegra e confiável.`,
        icon: "authentic",
      };
    }
    if (signature.overall === "UNVERIFIABLE") {
      return {
        tone: "warning",
        title: t`Autenticidade não confirmada`,
        note: t`Não foi possível confirmar a assinatura agora. O registro do laboratório existe.`,
        icon: "warning",
      };
    }
    // A verdict only exists for a record that says it is signed, so UNSIGNED
    // here means the file does not carry the signature the record names.
    return {
      tone: "warning",
      title: t`Autenticidade não confirmada`,
      note: t`O arquivo não traz a assinatura registrada. O registro do laboratório existe.`,
      icon: "warning",
    };
  }
  if (signature.state === "failed") {
    return {
      tone: "warning",
      title: t`Autenticidade não confirmada`,
      note: t`A verificação da assinatura não respondeu. O registro do laboratório existe.`,
      icon: "warning",
    };
  }
  if (signature.state === "pending") {
    return found(t`Verificando a assinatura digital…`);
  }
  return found(t`Este certificado não tem assinatura digital.`);
}

function found(note: string): HeroState {
  return {
    tone: "neutral",
    title: t`Registro encontrado`,
    note,
    icon: "found",
  };
}
