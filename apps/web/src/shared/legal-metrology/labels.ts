import { t } from '@lingui/core/macro'
import type {
  LegalMetrologyCapability,
  LegalIntervalSuggestionReason,
  ModelApprovalKind,
  SealIdentifierKind,
} from '@calibra-facil/shared/country/legal-metrology'
import type { LegalMetrologyAuthorizationKind } from '@calibra-facil/shared/country/types'
import type { LegalDueStatus } from '@calibra-facil/shared/legal-due-date'

export function capabilityLabel(capability: LegalMetrologyCapability): string {
  switch (capability) {
    case 'verify':
      return t`Verificar`
    case 'repair':
      return t`Reparar`
    case 'seal':
      return t`Selar`
  }
}

export function sealIdentifiersLabel(kind: SealIdentifierKind | null): string {
  switch (kind) {
    case 'hologram':
      return t`Hologramas`
    case 'sticker':
      return t`Etiquetas de verificação`
    case 'stamp':
      return t`Punções`
    case 'repair_mark':
      return t`Marcas de reparo`
    case 'seal':
    case null:
      return t`Selos`
  }
}

export function authorizationKindDescription(
  kind: LegalMetrologyAuthorizationKind,
): string {
  switch (kind) {
    case 'BR_PERMISSIONARIA':
      return t`Oficina autorizada pela rede Inmetro/Ipem a reparar e selar instrumentos regulamentados.`
    case 'MX_UNIDAD_VERIFICACION':
      return t`Verifica instrumentos e emite o dictamen com holograma; não pode reparar.`
    case 'CA_ASP':
      return t`Prestador registrado na Measurement Canada para examinar dispositivos de pesagem.`
    case 'US_RSA':
      return t`Agência registrada no estado para recolocar dispositivos em serviço. O registro vence a cada ano.`
    case 'FR_ORGANISME_AGREE':
      return t`Organismo aprovado pelo préfet do departamento para a verificação periódica.`
    case 'BE_OIA':
      return t`Organismo de inspeção aprovado para a verificação periódica de balanças.`
    case 'DE_INSTANDSETZER':
      return t`Reparador autorizado a manter o instrumento em uso depois do reparo, desde que a verificação seja pedida logo.`
    case 'AT_EICHSTELLE':
      return t`Empresa autorizada pelo BEV a verificar balanças e pesos.`
    case 'NL_ERKENDE_KEURDER':
      return t`Inspetor reconhecido para a reinspeção depois de reparo ou de selo rompido.`
    case 'GB_APPROVED_VERIFIER':
      return t`Fabricante, instalador ou reparador aprovado para verificar instrumentos.`
    case 'IE_AUTHORISED_VERIFIER':
      return t`Verificador autorizado pela NSAI.`
    case 'ES_OAVM':
      return t`Organismo designado pela comunidade autônoma para verificar instrumentos.`
    case 'PT_OVM':
      return t`Organismo qualificado por tipo de instrumento para a verificação metrológica.`
    case 'IT_ORGANISMO_VERIFICAZIONE':
      return t`Organismo na lista da Unioncamere para a verificação periódica.`
    case 'OTHER':
      return t`Outra autorização de metrologia legal.`
  }
}

export function authorizationKindName(
  kind: LegalMetrologyAuthorizationKind,
  localName: string,
): string {
  return kind === 'OTHER' || localName === '' ? t`Outra autorização` : localName
}

export function modelApprovalKindName(
  kind: ModelApprovalKind,
  localName: string,
): string {
  return kind === 'OTHER' || localName === '' ? t`Outra aprovação` : localName
}

export function legalPresetLabel(id: string): string {
  switch (id) {
    case 'BR.nawi':
      return t`Balanças: 1 ano, até o fim do ano seguinte`
    case 'MX.nawi.annual':
      return t`Balanças com modelo aprovado e até 10 anos: todo ano, de 1º de janeiro a 31 de maio`
    case 'MX.nawi.semiannual':
      return t`Demais balanças: a cada semestre, de janeiro a março e de julho a setembro`
    case 'CA.nawi.retail_food':
      return t`Varejo de alimentos: 5 anos`
    case 'CA.nawi.dairy':
      return t`Laticínios: 2 anos`
    case 'CA.nawi.downstream_petroleum':
      return t`Distribuição de petróleo: 2 anos`
    case 'CA.nawi.fishing':
      return t`Pesca: 1 ano`
    case 'CA.nawi.forestry':
      return t`Setor florestal: 1 ano`
    case 'CA.nawi.grain_licensed':
      return t`Grãos, armazém licenciado: 1 ano`
    case 'CA.nawi.grain_other':
      return t`Grãos, outros estabelecimentos: 2 anos`
    case 'CA.nawi.mining':
      return t`Mineração: 2 anos`
    case 'CA.nawi.retail_petroleum':
      return t`Varejo de combustíveis: 2 anos`
    case 'CA.nawi.recommended_only':
      return t`Outros setores: frequência só recomendada, sem data legal`
    case 'US.nawi':
      return t`Cada estado define: sem data legal nacional`
    case 'US.nawi.annual_practice':
      return t`Prática comum nos estados: 1 ano`
    case 'FR.nawi':
      return t`Balanças: 1 ano`
    case 'FR.nawi.direct_sale_30kg':
      return t`Até 30 kg, em venda direta ao público: 2 anos`
    case 'BE.nawi':
      return t`Balanças: 4 anos`
    case 'DE.nawi':
      return t`Balanças: 2 anos, até 31 de dezembro`
    case 'DE.nawi.over_3000kg':
      return t`Balanças a partir de 3000 kg: 3 anos, até 31 de dezembro`
    case 'DE.nawi.non_self_indicating':
      return t`Balanças não autoindicadoras, finas ou abaixo de 350 kg: 4 anos, até 31 de dezembro`
    case 'DE.weights':
      return t`Pesos: 4 anos, até 31 de dezembro`
    case 'AT.nawi':
      return t`Balanças: 2 anos depois do ano da verificação`
    case 'AT.weights':
      return t`Pesos: 2 anos depois do ano da verificação`
    case 'AT.weights.fine':
      return t`Pesos E1, E2 e F1: 4 anos depois do ano da verificação`
    case 'NL.nawi':
    case 'GB.nawi':
    case 'IE.nawi':
      return t`Sem periodicidade legal: nenhuma data é calculada`
    case 'ES.nawi':
      return t`Balanças: 2 anos, pedir com 1 mês de antecedência`
    case 'PT.nawi':
      return t`Balanças: 1 ano, pedir com 30 dias de antecedência`
    case 'IT.nawi':
      return t`Balanças: 3 anos, pedir com 5 dias de antecedência`
    case 'IT.weights':
      return t`Pesos: 4 anos, pedir com 5 dias de antecedência`
    case 'PL.nawi':
      return t`Balanças: 25 meses (a forma de contar ainda não está clara)`
    default:
      return id
  }
}

export function suggestionReasonLabel(
  reason: LegalIntervalSuggestionReason,
): string | null {
  switch (reason) {
    case 'country_default':
      return null
    case 'mx_approved_recent':
      return t`O modelo tem aprovação e o instrumento tem até 10 anos.`
    case 'mx_age_unknown':
      return t`Sem a idade do instrumento comprovada, vale a regra semestral.`
    case 'mx_old_or_unapproved':
      return t`O modelo não tem aprovação registrada ou o instrumento tem mais de 10 anos.`
  }
}

export function confirmWithAuthorityText(): string {
  return t`Confirme com a autoridade de metrologia legal: a fonte desta regra não é definitiva.`
}

export function legalDueStatusLabel(status: LegalDueStatus): string | null {
  switch (status) {
    case 'overdue':
      return t`Vencida`
    case 'window_open':
      return t`Janela aberta`
    case 'request_now':
      return t`Pedir a verificação agora`
    case 'not_due':
      return t`Em dia`
    case 'no_due_date':
      return null
  }
}
