import { t } from "@lingui/core/macro";
import { formatInstant } from "@calibra-facil/shared/format";

import type { VerificationData } from "./queries";

type IssuedSigning = NonNullable<VerificationData["signing"]>;
type SigningProfile = NonNullable<IssuedSigning["profile"]>;

export function signingProfileOf(
  data: VerificationData,
): SigningProfile | null {
  if (data.signing?.profile) return data.signing.profile;
  return data.digitalSignature.signed ? "icp_brasil" : null;
}

export function signedMethodSentence(data: VerificationData): string {
  const profile = signingProfileOf(data);
  const level = data.signing?.level ?? null;
  if (profile === "eu_seal_qualified_certificate") {
    return level === "B-LT"
      ? t`Selado com um selo eletrônico avançado com certificado qualificado (UE), com carimbo do tempo e os dados de validação embutidos, para ser verificado por anos (PAdES B-LT).`
      : t`Selado com um selo eletrônico avançado com certificado qualificado (UE), com carimbo do tempo.`;
  }
  if (profile === "pades_advanced") {
    return t`Assinado digitalmente com um certificado de assinatura avançada e carimbo do tempo (PAdES B-T). Não é uma assinatura qualificada.`;
  }
  return t`Assinatura digital com certificado A1 (PAdES/PKCS#7).`;
}

export function chainLabel(data: VerificationData): string {
  const profile = signingProfileOf(data);
  if (profile === "eu_seal_qualified_certificate")
    return t`Lista de confiança da UE`;
  if (profile === "pades_advanced") return t`Cadeia de certificação`;
  return t`Cadeia ICP-Brasil`;
}

export function trustListLabel(list: "eu" | "uk"): string {
  return list === "uk"
    ? t`Lista de confiança do Reino Unido`
    : t`Lista de confiança da UE`;
}

export type UnsignedMethod =
  | { kind: "named_release"; title: string; sentence: string }
  | { kind: "electronic_signature"; title: string; sentence: string }
  | { kind: "none"; sentence: string };

export function unsignedMethod(data: VerificationData): UnsignedMethod {
  const released = data.signing?.releasedBy;
  if (data.signing?.profile === "named_release" && released) {
    const name = released.name;
    const role = released.role;
    return {
      kind: "named_release",
      title: t`Liberado por pessoa nomeada`,
      sentence: role
        ? t`Liberado por ${name} (${role}), sem assinatura digital. O certificado nomeia, por escrito, a pessoa que o liberou e a sua função, como o organismo de acreditação aceita.`
        : t`Liberado por ${name}, sem assinatura digital. O certificado nomeia, por escrito, a pessoa que o liberou, como o organismo de acreditação aceita.`,
    };
  }
  const record = data.signing?.electronicSignature;
  if (data.signing?.profile === "esign_simple" && record) {
    const name = record.signerName;
    const when = formatInstant(record.signedAt, "date-time");
    return {
      kind: "electronic_signature",
      title: t`Assinatura eletrônica`,
      sentence: t`Assinado eletronicamente por ${name} em ${when}, ao aprovar o certificado. O laboratório guarda o registro: quem assinou, a declaração de intenção, o instante e a trilha de auditoria. O PDF não traz assinatura digital.`,
    };
  }
  return {
    kind: "none",
    sentence: t`Este certificado não possui assinatura digital. A verificação criptográfica está disponível para certificados emitidos pela nuvem.`,
  };
}
