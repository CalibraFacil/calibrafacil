import { t } from '@lingui/core/macro'
import type {
  SigningProfile,
  SigningTrustList,
} from '@calibra-facil/shared/signing-profile'
import { SIGNING_PROFILE_TRAITS } from '@calibra-facil/shared/signing-profile'
import type {
  SubjectIdentifier,
  SubjectIdentifierScheme,
} from '@calibra-facil/shared/subject-identifier'

export type SigningProfileCopy = {
  name: string
  summary: string
}

export function signingProfileCopy(
  profile: SigningProfile,
): SigningProfileCopy {
  switch (profile) {
    case 'icp_brasil':
      return {
        name: t`Assinatura ICP-Brasil`,
        summary: t`Assinatura digital PAdES com certificado A1 ICP-Brasil, com carimbo do tempo quando o servidor tem uma autoridade de carimbo configurada.`,
      }
    case 'eu_seal_qualified_certificate':
      return {
        name: t`Selo eletrônico avançado com certificado qualificado (UE)`,
        summary: t`O laboratório sela cada certificado com um selo eletrônico avançado, baseado em um certificado qualificado de selo eletrônico de um prestador da lista de confiança da UE. A assinatura leva carimbo do tempo e os dados de validação, para ser verificada por anos sem depender do emissor (PAdES B-LT).`,
      }
    case 'pades_advanced':
      return {
        name: t`Assinatura digital avançada`,
        summary: t`Assinatura PAdES com um certificado de uma autoridade certificadora reconhecida, com carimbo do tempo (PAdES B-T). Não é uma assinatura qualificada.`,
      }
    case 'named_release':
      return {
        name: t`Liberação nominal, sem assinatura digital`,
        summary: t`O certificado sai sem assinatura digital e nomeia, por escrito, a pessoa que o liberou e a sua função, como o organismo de acreditação aceita.`,
      }
    case 'esign_simple':
      return {
        name: t`Assinatura eletrônica (ESIGN)`,
        summary: t`Quem aprova assina eletronicamente ao aprovar: o registro guarda quem assinou, a declaração de intenção, o instante e a trilha de auditoria. O PDF não leva assinatura digital.`,
      }
  }
}

export function trustListName(list: SigningTrustList): string {
  return list === 'uk'
    ? t`Lista de confiança do Reino Unido`
    : t`Lista de confiança da UE`
}

export function trustListRegion(list: SigningTrustList): string {
  return list === 'uk' ? t`Reino Unido` : t`União Europeia`
}

export function usesCertificate(profile: SigningProfile): boolean {
  return SIGNING_PROFILE_TRAITS[profile].needsCertificate
}

export function needsTimestampAuthority(profile: SigningProfile): boolean {
  return SIGNING_PROFILE_TRAITS[profile].requiresTimestamp
}

export function walletCopy(profile: SigningProfile): {
  pageTitle: string
  pageDescription: string
  walletDescription: string
  emptyDescription: string
  uploadTitle: string
  uploadDescription: string
} {
  if (profile === 'eu_seal_qualified_certificate') {
    return {
      pageTitle: t`Assinatura dos certificados`,
      pageDescription: t`Cada unidade mantém os seus certificados qualificados de selo eletrônico (.p12/.pfx) e escolhe o padrão que sela os certificados de calibração.`,
      walletDescription: t`Certificados de selo desta unidade. O padrão sela os certificados de calibração.`,
      emptyDescription: t`Adicione um certificado qualificado de selo eletrônico da organização, emitido por um prestador da lista de confiança da UE.`,
      uploadTitle: t`Adicionar certificado qualificado de selo eletrônico`,
      uploadDescription: t`Envie o certificado de selo da organização (arquivo .p12 ou .pfx). Ele precisa ser qualificado, de selo e trazer o identificador da organização.`,
    }
  }
  if (profile === 'pades_advanced') {
    return {
      pageTitle: t`Assinatura dos certificados`,
      pageDescription: t`Cada unidade mantém os seus certificados de assinatura (.p12/.pfx) e escolhe o padrão que assina os certificados de calibração.`,
      walletDescription: t`Certificados de assinatura desta unidade. O padrão assina os certificados de calibração.`,
      emptyDescription: t`Adicione um certificado de assinatura de uma autoridade certificadora reconhecida para assinar os certificados de calibração desta unidade.`,
      uploadTitle: t`Adicionar certificado de assinatura`,
      uploadDescription: t`Envie um certificado de assinatura (arquivo .p12 ou .pfx) de uma autoridade certificadora reconhecida.`,
    }
  }
  if (profile === 'icp_brasil') {
    return {
      pageTitle: t`Certificados ICP-Brasil`,
      pageDescription: t`Cada unidade mantém a sua carteira de certificados A1 (.p12/.pfx) e escolhe o padrão que assina os certificados de calibração.`,
      walletDescription: t`Certificados A1 desta unidade. O padrão assina os certificados de calibração.`,
      emptyDescription: t`Adicione um certificado ICP-Brasil A1 para assinar digitalmente os certificados de calibração desta unidade.`,
      uploadTitle: t`Adicionar certificado ICP-Brasil`,
      uploadDescription: t`Envie um certificado digital A1 (arquivo .p12 ou .pfx) para assinar seus certificados de calibração.`,
    }
  }
  return {
    pageTitle: t`Assinatura dos certificados`,
    pageDescription: t`Como os certificados de calibração deste laboratório são liberados e assinados.`,
    walletDescription: '',
    emptyDescription: '',
    uploadTitle: '',
    uploadDescription: '',
  }
}

const REJECTION_CODES = [
  'CERTIFICATE_EXPIRED',
  'CERTIFICATE_NOT_YET_VALID',
  'INVALID_KEY_USAGE',
  'INVALID_CHAIN',
  'TRUST_STORE_UNAVAILABLE',
  'NOT_QUALIFIED',
  'NOT_A_SEAL',
  'MISSING_ORGANIZATION_IDENTIFIER',
  'NOT_ON_EU_TRUSTED_LIST',
  'NOT_ON_TRUSTED_LIST',
] as const

type RejectionCode = (typeof REJECTION_CODES)[number]

function rejectionCodeOf(payload: unknown): RejectionCode | null {
  if (typeof payload !== 'object' || payload === null) return null
  const details: unknown = Reflect.get(payload, 'details')
  if (typeof details !== 'object' || details === null) return null
  if (Reflect.get(details, 'profile') === 'icp_brasil') return null
  const reason: unknown = Reflect.get(details, 'reason')
  return REJECTION_CODES.find((code) => code === reason) ?? null
}

function rejectionText(code: RejectionCode): string | null {
  switch (code) {
    case 'NOT_QUALIFIED':
      return t`O certificado não é qualificado: falta a declaração de conformidade com o regulamento europeu de identificação eletrônica.`
    case 'NOT_A_SEAL':
      return t`O certificado não é um selo eletrônico da organização. Um certificado de assinatura de uma pessoa não serve para este perfil.`
    case 'MISSING_ORGANIZATION_IDENTIFIER':
      return t`O certificado não traz o identificador da organização (por exemplo, o número de IVA).`
    case 'NOT_ON_EU_TRUSTED_LIST':
      return t`O emissor do certificado não consta como prestador qualificado de selos na lista de confiança da UE.`
    case 'NOT_ON_TRUSTED_LIST':
      return t`O emissor do certificado não consta como prestador qualificado de selos na lista de confiança do Reino Unido nem na da UE.`
    case 'INVALID_CHAIN':
      return t`O certificado não encadeia a uma autoridade certificadora reconhecida por este perfil de assinatura.`
    default:
      return null
  }
}

export function uploadRejectionMessage(error: Error): string {
  const payload: unknown =
    'payload' in error ? Reflect.get(error, 'payload') : undefined
  const code = rejectionCodeOf(payload)
  return (code ? rejectionText(code) : null) ?? error.message
}

export function subjectIdentifierLabel(
  scheme: SubjectIdentifierScheme,
): string {
  switch (scheme) {
    case 'BR_CNPJ':
      return 'CNPJ'
    case 'BR_CPF':
      return 'CPF'
    case 'EU_VAT':
      return t`Número de IVA intracomunitário`
    case 'GB_VAT':
      return t`Número de VAT (Reino Unido)`
    case 'NTR':
      return t`Registro comercial`
    case 'PSD':
      return t`Autorização de serviços de pagamento`
    case 'LEI':
      return 'LEI'
    case 'VAT':
      return t`Número fiscal`
  }
}

export function subjectIdentifierText(identifier: SubjectIdentifier): string {
  const label = subjectIdentifierLabel(identifier.scheme)
  const country =
    identifier.scheme === 'NTR' || identifier.scheme === 'PSD'
      ? identifier.country
      : null
  return country
    ? `${label} (${country}) ${identifier.value}`
    : `${label} ${identifier.value}`
}
