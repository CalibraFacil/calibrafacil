import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import type {
  IdentifierNote,
  IdentifierPrintTarget,
  IdentifierSchemeKey,
  NeverCollectKey,
} from '@calibra-facil/shared/country'

import {
  identifierLocalName,
  type IdentifierBadgeState,
} from './identifiers-model'

const SCHEME_DESCRIPTIONS: Record<IdentifierSchemeKey, MessageDescriptor> = {
  BR_CNPJ: msg`Cadastro Nacional da Pessoa Jurídica`,
  BR_CPF: msg`Cadastro de Pessoas Físicas`,
  MX_RFC: msg`Registro Federal de Contribuintes`,
  CA_BN: msg`Número de empresa (Canadá)`,
  CA_GST_HST: msg`Número de GST/HST`,
  CA_QST: msg`Número de QST (Quebec)`,
  CA_NEQ: msg`Número de empresa do Quebec`,
  CA_PST: msg`Número de PST provincial`,
  US_EIN: msg`Número de identificação do empregador`,
  US_UEI: msg`Identificador para contratos federais`,
  US_STATE_PERMIT: msg`Licença estadual de imposto sobre vendas`,
  FR_SIREN: msg`Número da unidade legal`,
  FR_SIRET: msg`Número do estabelecimento`,
  FR_RCS: msg`Menção do registro de comércio`,
  EU_VAT: msg`Número de IVA intracomunitário`,
  GB_VAT: msg`Número de VAT do Reino Unido`,
  GB_CRN: msg`Número na Companies House`,
  DE_STNR: msg`Número fiscal da empresa`,
  DE_HR: msg`Registro comercial`,
  DE_WIDNR: msg`Número de identificação econômica`,
  AT_FN: msg`Número no registro comercial`,
  BE_KBO: msg`Número de empresa (KBO/BCE)`,
  NL_KVK: msg`Número na Câmara de Comércio`,
  NL_RSIN: msg`Número da entidade jurídica`,
  IE_CRO: msg`Número no registro de empresas`,
  ES_NIF: msg`Número de identificação fiscal`,
  PT_NIF: msg`Número de identificação fiscal`,
  IT_PIVA: msg`Número de IVA`,
  IT_CF: msg`Código fiscal`,
  IT_REA: msg`Registro econômico e administrativo`,
  PL_NIP: msg`Número de identificação fiscal`,
  PL_REGON: msg`Número estatístico`,
  PL_KRS: msg`Número no registro judicial`,
  TAX_ID: msg`Identificador fiscal do país`,
  UNSPECIFIED: msg`Identificador sem tipo`,
}

const NOTE_TEXT: Record<IdentifierNote, MessageDescriptor> = {
  generic_rfc: msg`RFC genérico de cliente sem RFC próprio; o dígito verificador não se aplica.`,
  no_check_digit: msg`Este número não tem dígito verificador; só o formato é conferido.`,
  gb_vat_check_unreliable: msg`Alguns números verdadeiros do Reino Unido falham nesta conta. Confirme no serviço da HMRC antes de faturar.`,
  ca_bn_luhn_unreliable: msg`Alguns números verdadeiros falham nesta conta. Confirme no registro da CRA.`,
  be_starts_with_establishment: msg`Números que começam com 2 a 8 são de estabelecimento. Informe o número da empresa (começa com 0 ou 1).`,
  nl_vat_two_regimes: msg`Os Países Baixos usam duas contas para este número; confirme no VIES.`,
  vat_member_state_unchecked: msg`O formato deste país-membro não é conferido; confirme no VIES.`,
  siret_la_poste: msg`Os estabelecimentos dos Correios franceses seguem outra conta.`,
  wrong_length_for_cnpj_or_cpf: msg`O tamanho não é de CNPJ nem de CPF.`,
}

const NEVER_COLLECT: Record<
  NeverCollectKey,
  { name: string; why: MessageDescriptor }
> = {
  FR_NIR: { name: 'NIR', why: msg`Número da seguridade social` },
  DE_STEUER_ID: { name: 'Steuer-ID', why: msg`Número fiscal pessoal` },
  NL_BSN: { name: 'BSN', why: msg`Número de cidadão` },
  NL_OB_NUMMER: {
    name: 'Omzetbelastingnummer',
    why: msg`Contém o número de cidadão; use o btw-id`,
  },
  BE_NATIONAL_REGISTER: {
    name: 'Rijksregisternummer',
    why: msg`Número do registro nacional de pessoas`,
  },
  PL_PESEL: { name: 'PESEL', why: msg`Número pessoal de identificação` },
  GB_NINO: {
    name: 'National Insurance number',
    why: msg`Número da seguridade social`,
  },
  IE_PPS: { name: 'PPS number', why: msg`Número pessoal do serviço público` },
  US_SSN: { name: 'SSN', why: msg`Número da seguridade social` },
  CA_SIN: { name: 'SIN / NAS', why: msg`Número de seguro social` },
}

export function identifierSchemeName(
  scheme: IdentifierSchemeKey,
  country: string | null,
): string {
  if (scheme === 'TAX_ID' || scheme === 'UNSPECIFIED') {
    return i18n._(SCHEME_DESCRIPTIONS[scheme])
  }
  return identifierLocalName(scheme, country)
}

export function identifierSchemeDescription(
  scheme: IdentifierSchemeKey,
): string {
  if (scheme === 'TAX_ID' || scheme === 'UNSPECIFIED') return ''
  return i18n._(SCHEME_DESCRIPTIONS[scheme])
}

export function identifierNoteText(note: IdentifierNote | null): string | null {
  return note ? i18n._(NOTE_TEXT[note]) : null
}

export function neverCollectName(key: NeverCollectKey): string {
  return NEVER_COLLECT[key].name
}

export function neverCollectReason(key: NeverCollectKey): string {
  return i18n._(NEVER_COLLECT[key].why)
}

export function identifierBadgeLabel(state: IdentifierBadgeState): string {
  switch (state) {
    case 'valid':
      return t`Válido`
    case 'verified':
      return t`Verificado`
    case 'checksum_warning':
      return t`Dígito verificador não confere`
    case 'format_warning':
      return t`Formato não reconhecido`
    case 'unchecked':
      return t`Sem verificação`
    case 'empty':
      return t`Vazio`
  }
}

export function printTargetLabel(target: IdentifierPrintTarget): string {
  switch (target) {
    case 'invoice':
      return t`Sai na cobrança`
    case 'certificate':
      return t`Sai no certificado`
  }
}
