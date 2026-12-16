import { t } from '@lingui/core/macro'

import {
  nfseIssueBlockerSchema,
  type NfseIssueBlocker,
} from '@calibra-facil/contracts/nfse-blockers'
import {
  NFSE_CERTIFICATE_REFUSAL_MESSAGES,
  NFSE_IBSCBS_GAP_LABELS,
} from '@calibra-facil/schemas'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { isRecord } from '@calibra-facil/shared/record'

export type BlockerLine = { code: string; text: string }

function erpText(
  blocker: Extract<NfseIssueBlocker, { code: 'erp_issues_notes' }>,
): string {
  const erp = blocker.erpName
  const unit = blocker.unitName
  if (blocker.scope === 'all_units') {
    return t`A integração com o ${erp} vale para todas as unidades: as cobranças vão para o ${erp} como venda ou ordem de serviço, e é lá que a NFS-e é emitida. Emitir também por aqui geraria duas notas para o mesmo serviço. Para emitir por aqui, limite a integração às unidades que emitem no ${erp}, mude-a para enviar só contas a receber ou desative-a; se a nota é emitida no ${erp}, vincule-a a este documento.`
  }
  return unit
    ? t`As cobranças da unidade ${unit} vão para o ${erp} como venda ou ordem de serviço, e é lá que a NFS-e desta unidade é emitida. Emitir também por aqui geraria duas notas para o mesmo serviço. Para emitir por aqui, mude a integração desta unidade para enviar só contas a receber, ou desative-a; se a nota é emitida no ${erp}, vincule-a a este documento.`
    : t`As cobranças desta unidade vão para o ${erp} como venda ou ordem de serviço, e é lá que a NFS-e desta unidade é emitida. Emitir também por aqui geraria duas notas para o mesmo serviço. Para emitir por aqui, mude a integração desta unidade para enviar só contas a receber, ou desative-a; se a nota é emitida no ${erp}, vincule-a a este documento.`
}

export function nfseBlockerText(blocker: NfseIssueBlocker): string {
  switch (blocker.code) {
    case 'certificate_refused':
      return translateUiText(NFSE_CERTIFICATE_REFUSAL_MESSAGES[blocker.refusal])
    case 'place_municipality_unknown':
      if (blocker.servicePlace === 'customer') {
        return t`O município do cliente não foi reconhecido: confira a cidade e a UF no cadastro do cliente, que precisam ser as da tabela do IBGE.`
      }
      return blocker.servicePlace === 'provider'
        ? t`O código IBGE do município do laboratório não existe na tabela nacional.`
        : t`O município do local da prestação não existe na tabela nacional.`
    case 'erp_issues_notes':
      return erpText(blocker)
    case 'ibscbs_settings_incomplete': {
      const missing = blocker.gaps
        .map((gap) => NFSE_IBSCBS_GAP_LABELS[gap])
        .join('; ')
      return t`A partir da data de competência 01/01/2027, a NFS-e precisa declarar IBS e CBS. Complete as configurações de IBS e CBS em Configurações → NFS-e (falta ${missing}), ou emita esta nota pelo Emissor Nacional e depois use “Vincular NFS-e” neste documento.`
    }
    case 'profile_missing':
      return t`As configurações fiscais da NFS-e ainda não foram preenchidas para esta unidade.`
    case 'emitter_cnpj_missing':
      return t`O CNPJ do laboratório (ou da unidade) está em branco ou é inválido.`
    case 'certificate_missing':
      return t`Nenhum certificado foi escolhido para assinar e transmitir a NFS-e.`
    case 'production_not_enabled':
      return t`A unidade está em produção sem a confirmação de um administrador. Confirme o ambiente em Configurações → NFS-e.`
    case 'currency_not_brl':
      return t`A NFS-e é emitida em reais e este documento está em outra moeda. A conversão é uma decisão fiscal do contador: emita pelo emissor nacional e vincule a nota.`
    case 'substitute_not_linked':
      return t`Uma NFS-e deste documento foi substituída por outra, que já cobre o serviço. Vincule a nota substituta a este documento; emitir uma nova geraria uma terceira nota.`
    case 'already_linked':
      return t`Este documento já tem uma NFS-e vinculada, emitida fora do sistema. Desvincule-a antes de emitir outra por aqui.`
    case 'nothing_to_invoice':
      return t`Todas as linhas deste documento já têm NFS-e (em rascunho, enviada ou autorizada).`
    case 'material_lines':
      return t`Este documento tem linhas de material ou peça. Peças e partes aplicadas em manutenção ou conserto ficam sujeitas ao ICMS e vão em nota de mercadoria (NF-e), não na NFS-e, e este sistema não emite NF-e. Fature os serviços em um documento sem as linhas de material, ou emita a NFS-e pelo emissor nacional e vincule-a aqui. Insumos consumidos na própria calibração fazem parte do preço do serviço, não são uma linha à parte.`
    case 'lines_without_codes':
      return t`Há linhas sem códigos fiscais: o serviço delas não tem código de tributação nacional cadastrado e a unidade não definiu um serviço padrão. O sistema não escolhe um código fiscal: peça os códigos ao contador e cadastre-os em Configurações → NFS-e.`
    case 'discount_with_mixed_codes':
      return t`Este documento tem um desconto e linhas com códigos fiscais diferentes, que viram notas separadas. A nota tem um desconto só, e a qual delas ele pertence é uma decisão fiscal: fature os serviços em documentos separados ou emita pelo emissor nacional e vincule as notas.`
    case 'amount_not_positive':
      return t`O valor dos serviços de uma das notas não é maior que zero.`
    case 'negative_lines':
      return t`Este documento tem linhas com valor negativo (créditos ou abatimentos). A nota declara descontos em campo próprio, e como um abatimento entra nela é uma decisão fiscal do contador: fature sem a linha negativa, usando o desconto do documento, ou emita pelo emissor nacional e vincule a nota.`
    case 'total_mismatch':
      return t`A soma das notas preparadas não fecha com o total do documento de cobrança. Nada foi preparado: confira os itens e o desconto do documento.`
    case 'provider_cnpj_invalid':
      return t`O CNPJ do laboratório (emitente) é inválido.`
    case 'provider_not_in_simples':
      return t`Esta versão emite NFS-e apenas para prestadores do Simples Nacional (MEI ou ME/EPP). Um prestador não optante precisa destacar IBS e CBS na nota, o que ainda não é feito aqui: emita pelo emissor nacional e vincule a nota.`
    case 'provider_municipality_unknown':
      return t`O código IBGE do município do laboratório não existe na tabela nacional.`
    case 'simples_regime_missing':
      return t`Falta o regime de apuração do Simples Nacional (ME/EPP) nas configurações da NFS-e.`
    case 'series_out_of_range':
      return t`A série da DPS deve ficar entre 1 e 49999.`
    case 'number_invalid':
      return t`O número da DPS é inválido.`
    case 'competence_date_invalid':
      return t`A data de competência é inválida.`
    case 'competence_after_issue':
      return t`A data de competência não pode ser posterior à data de emissão.`
    case 'competence_requires_ibscbs':
      return t`A partir da data de competência 01/01/2027, a NFS-e de um optante do Simples Nacional precisa declarar IBS e CBS, e faltam dados para isso. Complete os campos de IBS e CBS em Configurações → NFS-e, ou emita esta nota pelo Emissor Nacional e depois use “Vincular NFS-e” neste documento.`
    case 'nbs_required_with_ibscbs':
      return t`Uma nota que declara IBS e CBS precisa do código NBS do serviço. Informe-o nos códigos fiscais do serviço, em Configurações → NFS-e.`
    case 'ibscbs_operation_invalid':
      return t`O indicador da operação do IBS e da CBS tem 6 dígitos. Confira os códigos fiscais do serviço.`
    case 'ibscbs_classification_invalid':
      return t`A situação tributária do IBS e da CBS tem 3 dígitos e a classificação tributária tem 6, começando pelos 3 da situação. Confira os códigos fiscais do serviço.`
    case 'ibscbs_simples_regime_missing':
      return t`Falta a forma de pagar o IBS e a CBS no Simples Nacional (ME/EPP), que o sistema nacional passa a exigir. Escolha-a com o contador em Configurações → NFS-e.`
    case 'simples_activity_missing':
      return t`Falta a atividade do Simples Nacional do serviço (ME/EPP), que o sistema nacional passa a exigir. Informe-a nos códigos fiscais do serviço, em Configurações → NFS-e.`
    case 'simples_activity_mismatch':
      return t`A atividade do Simples Nacional não combina com o código de tributação nacional do serviço. Confira os códigos fiscais do serviço com o contador.`
    case 'customer_tax_id_invalid':
      return t`O CNPJ ou CPF do cliente está em branco ou é inválido. Corrija o cadastro do cliente.`
    case 'customer_name_missing':
      return t`A razão social (ou o nome) do cliente está em branco.`
    case 'customer_address_incomplete':
      return t`O endereço do cliente está incompleto: são necessários CEP, logradouro, número, bairro e um município reconhecido.`
    case 'customer_address_required_for_retention':
      return t`Com retenção do ISS pelo tomador, o endereço completo do cliente é obrigatório na nota.`
    case 'national_tax_code_invalid':
      return t`O código de tributação nacional do serviço é inválido.`
    case 'description_missing':
      return t`A descrição do serviço está em branco.`
    case 'discount_exceeds_amount':
      return t`O desconto não pode ser maior ou igual ao valor do serviço.`
    case 'retention_rate_missing':
      return t`Com retenção do ISS pelo tomador, a alíquota do ISS do serviço é obrigatória (a alíquota efetiva do prestador do Simples Nacional).`
    case 'retention_not_allowed_for_mei':
      return t`O MEI não informa retenção nem alíquota do ISS na nota.`
    case 'retention_outside_incidence':
      return t`O ISS deste serviço é devido no município do laboratório, e o cliente fica em outro município. O sistema nacional recusa a retenção pelo tomador nesse caso: nos códigos fiscais do serviço, use ISS não retido, ou confirme a classificação com o contador.`
  }
}

export function blockerLines(
  blockers: ReadonlyArray<NfseIssueBlocker>,
): BlockerLine[] {
  return blockers.map((blocker) => ({
    code: blocker.code,
    text: nfseBlockerText(blocker),
  }))
}

const blockerListSchema = nfseIssueBlockerSchema.array()

export function cannotIssueBlockers(error: unknown): NfseIssueBlocker[] {
  if (!(error instanceof Error) || !('payload' in error)) return []
  const payload = error.payload
  if (!isRecord(payload) || payload.code !== 'nfse_cannot_issue') return []
  const details = payload.details
  if (!isRecord(details)) return []
  const parsed = blockerListSchema.safeParse(details.blockers)
  return parsed.success ? parsed.data : []
}
