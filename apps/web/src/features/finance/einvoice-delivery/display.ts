import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import type {
  EInvoiceChannelBlock,
  EInvoiceChannelOptionDto,
  EInvoiceTransmissionDto,
} from '@calibra-facil/contracts/einvoice-delivery'
import {
  EINVOICE_PROBLEM_CODES,
  type EInvoiceProblem,
} from '@calibra-facil/einvoice/codes'
import {
  parseAccountingTaxKey,
  type AccountingTaxKeyPart,
} from '@calibra-facil/shared/accounting-sync'
import { formatNumber } from '@calibra-facil/shared/format'
import {
  EINVOICE_DELIVERY_ERROR_TEXT,
  isBookkeepingChannel,
  isLegalInvoiceChannel,
  EINVOICE_TRANSMISSION_STATUS,
  LEGAL_INVOICE_STATUS,
  type LegalInvoiceStatus,
  einvoiceDeliveryProviderName,
  isEInvoiceDeliveryProvider,
  type EInvoiceDeliveryChannel,
  type EInvoiceDeliveryErrorCode,
  type EInvoiceDeliveryProvider,
} from '@calibra-facil/shared/einvoice-delivery'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { translateUiText } from '@calibra-facil/shared/ui-text'

import { einvoiceProblemText } from '@/features/finance/einvoice-display'

const CHANNEL_NAMES: Record<
  'peppol' | 'fr_platform' | 'ksef' | 'cfdi',
  MessageDescriptor
> = {
  peppol: msg`Rede Peppol`,
  fr_platform: msg`Plataforma credenciada (França)`,
  ksef: msg`KSeF (Polônia)`,
  cfdi: msg`CFDI (México)`,
}

export function channelName(channel: EInvoiceDeliveryChannel): string {
  if (channel === 'lexware_office') return 'Lexware Office'
  if (channel === 'datev') return 'DATEV'
  if (channel === 'quickbooks_online') return 'QuickBooks Online'
  if (channel === 'xero') return 'Xero'
  if (channel === 'fatture_in_cloud') return 'Fatture in Cloud'
  if (channel === 'moloni') return 'Moloni'
  if (channel === 'holded') return 'Holded'
  return i18n._(CHANNEL_NAMES[channel])
}

export function providerName(provider: EInvoiceDeliveryProvider): string {
  if (provider === 'afnor_pa') return t`Outra plataforma credenciada`
  return einvoiceDeliveryProviderName(provider)
}

export function sendActionLabel(channel: EInvoiceDeliveryChannel): string {
  switch (channel) {
    case 'peppol':
      return t`Enviar pela rede Peppol`
    case 'fr_platform':
      return t`Enviar à plataforma credenciada`
    case 'lexware_office':
      return t`Enviar ao Lexware Office`
    case 'datev':
      return t`Exportar para o DATEV`
    case 'quickbooks_online':
      return t`Lançar no QuickBooks Online`
    case 'xero':
      return t`Lançar no Xero`
    case 'fatture_in_cloud':
      return t`Emitir no Fatture in Cloud`
    case 'moloni':
      return t`Emitir no Moloni`
    case 'holded':
      return t`Emitir no Holded`
    case 'ksef':
      return t`Enviar ao KSeF`
    case 'cfdi':
      return t`Timbrar o CFDI`
  }
}

function problemOf(raw: string): EInvoiceProblem | null {
  const [code, line] = raw.split(':')
  const known = EINVOICE_PROBLEM_CODES.find((entry) => entry === code)
  if (!known) return null
  return { code: known, line: line ? Number(line) : null }
}

const CLEARANCE_PROBLEMS: Record<string, MessageDescriptor> = {
  seller_nip_missing: msg`O laboratório não tem NIP no cadastro.`,
  seller_not_polish: msg`O emissor não é um laboratório polonês.`,
  unsupported_rate: msg`Uma alíquota do documento não tem campo no FA(3) (23, 8 ou 5%, 0%, isento, fora do país).`,
  foreign_currency_tax_missing: msg`Em moeda estrangeira, o FA(3) pede o imposto em złoty: informe a taxa de câmbio do imposto no documento (um só grupo de imposto).`,
  original_missing: msg`A nota de crédito não tem o documento original.`,
  no_lines: msg`O documento não tem itens.`,
  issuer_rfc_missing: msg`Informe o RFC do emissor na integração.`,
  receiver_rfc_missing: msg`O cliente mexicano não tem RFC no cadastro.`,
  receiver_postal_code: msg`O endereço do cliente não tem um código postal de 5 algarismos (o do domicílio fiscal).`,
  receiver_country: msg`O país do cliente estrangeiro não está na lista do CFDI que o CalibraFácil conhece.`,
  currency_not_supported: msg`O CFDI sai em pesos mexicanos (MXN) por enquanto.`,
  unsupported_tax: msg`Um imposto do documento não cabe no CFDI (IVA de 16, 8 ou 0%, isento ou não objeto).`,
}

export function problemTexts(problems: readonly string[]): string[] {
  return problems.flatMap((raw) => {
    const clearance = CLEARANCE_PROBLEMS[raw]
    if (clearance) return [i18n._(clearance)]
    const problem = problemOf(raw)
    return problem ? [einvoiceProblemText(problem)] : []
  })
}

export function blockText(option: EInvoiceChannelOptionDto): string | null {
  const block: EInvoiceChannelBlock | null = option.block
  if (!block) return null
  const channel = channelName(option.channel)
  switch (block) {
    case 'not_issued':
      return t`Emita o documento para enviá-lo.`
    case 'not_connected':
      return t`A unidade deste documento ainda não conectou este canal (${channel}). Conecte em Configurações → Integrações.`
    case 'connection_inactive':
      return t`A integração com ${channel} está desativada ou pede uma nova chave. Veja em Configurações → Integrações.`
    case 'already_sent':
      return t`Já há um envio em andamento por este canal.`
    case 'recipient_missing':
      if (option.channel === 'fr_platform') {
        return t`Informe o SIREN ou o SIRET do cliente no cadastro dele: é por ele que a plataforma encontra quem recebe a fatura.`
      }
      if (isLegalInvoiceChannel(option.channel)) {
        return t`O cliente não tem número fiscal. Informe no cadastro dele o número de IVA ou o número fiscal do país, que a fatura legal exige.`
      }
      return t`O cliente não tem identificador Peppol. Informe o número de empresa, o número de IVA ou o endereço Peppol no cadastro do cliente.`
    case 'recipient_not_registered':
      return t`O cliente não está registrado na rede Peppol com este identificador.`
    case 'document_invalid':
      return t`A fatura eletrônica ainda não passa nas regras deste canal.`
    case 'currency_not_supported':
      return isLegalInvoiceChannel(option.channel)
        ? t`O ${channel} só emite por aqui documentos em euro.`
        : t`O Lexware Office só recebe documentos em euro.`
    case 'category_missing':
      return t`Escolha em Configurações → Integrações a categoria do Lexware Office para este tratamento fiscal (autoliquidação ou isenção).`
    case 'export_only':
      return t`O DATEV recebe uma exportação por período, em Configurações → Integrações.`
    case 'mapping_missing':
      return t`Em Configurações → Integrações, escolha no ${channel} o que falta para este documento:`
    case 'original_not_cleared':
      return option.channel === 'ksef'
        ? t`A fatura original ainda não tem número KSeF: a correção vai depois que o KSeF registrar a original.`
        : t`A fatura original ainda não tem CFDI timbrado: timbre a original antes do egreso.`
    case 'certificate_missing':
      return t`A unidade ainda não enviou o certificado de selo digital (CSD). Envie em Configurações → Integrações.`
  }
}

export function mappingProblems(option: EInvoiceChannelOptionDto): string[] {
  if (option.block !== 'mapping_missing') return []
  return option.problems.map((problem) => {
    if (problem === 'item') return t`o item de serviço das linhas`
    if (problem === 'account') return t`a conta de receita das linhas`
    if (problem === 'series') return t`a série de numeração`
    if (problem === 'product') return t`o artigo de serviço`
    return t`o código de imposto de ${taxKeyLabel(problem)}`
  })
}

export function transmissionStatusLabel(
  status: EInvoiceTransmissionDto['status'],
  channel?: EInvoiceDeliveryChannel,
): string {
  if (channel && isLegalInvoiceChannel(channel)) {
    if (status === 'SUBMITTED') return t`Em emissão`
    if (status === 'DELIVERED') return t`Emitida`
    if (status === 'REJECTED') return t`Recusada ou anulada`
    if (status === 'FAILED') return t`Não emitida`
  }
  if (channel && isBookkeepingChannel(channel)) {
    if (status === 'DELIVERED') {
      return t({ message: 'Lançada', context: 'accounting posting' })
    }
    if (status === 'REJECTED') return t`Anulada no provedor`
  }
  return EINVOICE_TRANSMISSION_STATUS.label(status)
}

const PROVIDER_STATUS_TOKENS: Record<string, MessageDescriptor> = {
  created: msg({ message: 'Lançada', context: 'accounting posting' }),
  open: msg`Em aberto`,
  OPEN: msg`Em aberto`,
  AUTHORISED: msg`Aprovada, em aberto`,
  DRAFT: msg`Rascunho`,
  SUBMITTED: msg`Aguardando aprovação`,
  PAID: msg`Paga`,
  paid: msg`Paga`,
  applied: msg`Crédito usado por inteiro`,
  partially_paid: msg`Paga em parte`,
  PARTIALLY_PAID: msg`Paga em parte`,
  VOIDED: msg`Anulada`,
  voided: msg`Anulada`,
  DELETED: msg`Excluída`,
  deleted: msg`Excluída`,
  already_in_quickbooks: msg`Já estava no QuickBooks com este número`,
  already_in_xero: msg`Já estava no Xero com este número`,
  allocated: msg`Abatida da fatura`,
  pdf_unavailable: msg`PDF não gerado`,
  closed: msg`Fechada`,
  draft: msg`Rascunho`,
  approved: msg`Aprovada`,
  cancelled: msg`Anulada`,
}

const SDI_STATUS_TOKENS: Record<string, MessageDescriptor> = {
  not_sent: msg`Ainda não transmitida ao SdI`,
  attempt: msg`Transmitindo ao SdI`,
  pending: msg`Em verificação no SdI`,
  processing: msg`O SdI está entregando ao cliente`,
  missing: msg`Em verificação no SdI`,
  sent: msg`Entregue pelo SdI`,
  not_delivered: msg`O SdI não conseguiu entregar`,
  discarded: msg`Descartada pelo SdI`,
  error: msg`Erro na transmissão ao SdI`,
  accepted: msg`Aceita pelo órgão público`,
  manual_accepted: msg`Aceita pelo órgão público`,
  rejected: msg`Recusada pelo órgão público`,
  manual_rejected: msg`Recusada pelo órgão público`,
  no_response: msg`Prazo de resposta encerrado`,
}

export function providerStatusText(status: string): string {
  return status
    .split(' · ')
    .map((part) => {
      const [token = '', code] = part.split(':')
      if (token === 'sdi' && code) {
        const sdi = SDI_STATUS_TOKENS[code]
        return sdi ? i18n._(sdi) : code
      }
      if (
        token === 'created_pdf_not_attached' ||
        token === 'pdf_not_attached'
      ) {
        return code ? t`PDF não anexado (${code})` : t`PDF não anexado`
      }
      if (token === 'not_allocated') {
        return code
          ? t`Não abatida da fatura (${code})`
          : t`Não abatida da fatura`
      }
      const known = PROVIDER_STATUS_TOKENS[token]
      return known ? i18n._(known) : part
    })
    .join(' · ')
}

const TAX_TYPE_NAMES: Record<string, string> = {
  VAT: 'VAT',
  GST: 'GST',
  HST: 'HST',
  PST: 'PST',
  QST: 'QST',
  IVA: 'IVA',
}

function taxPartLabel(part: AccountingTaxKeyPart): string {
  const rate = `${formatNumber(Number(part.ratePercent))}%`
  const region = part.jurisdiction ? ` (${part.jurisdiction})` : ''
  if (part.taxType === 'US_SALES_TAX') {
    return part.category === 'standard'
      ? t`Imposto sobre vendas ${rate}${region}`
      : t`Isento de imposto sobre vendas${region}`
  }
  const name = TAX_TYPE_NAMES[part.taxType] ?? part.taxType
  switch (part.category) {
    case 'standard':
      return `${name} ${rate}${region}`
    case 'zero_rated':
      return t`${name} alíquota zero`
    case 'exempt':
      return t`${name} isento`
    case 'reverse_charge':
      return t`${name} autoliquidação`
    case 'outside_scope':
      return t`${name} fora do campo de incidência`
  }
}

export function taxKeyLabel(key: string): string {
  const parts = parseAccountingTaxKey(key)
  if (parts === null) return key
  if (parts.length === 0) return t`Sem imposto`
  return parts.map(taxPartLabel).join(' + ')
}

export function legalStatusLabel(status: LegalInvoiceStatus): string {
  return LEGAL_INVOICE_STATUS.label(status)
}

export function legalStatusTone(status: LegalInvoiceStatus): SignalTone {
  return LEGAL_INVOICE_STATUS.tone(status)
}

export function legalDetailText(detail: string | null): string | null {
  if (!detail) return null
  if (detail === 'verifactu') return t`Série com registro VERI*FACTU no Holded`
  if (detail === 'verifactu_excluded') {
    return t`Série fora do VERI*FACTU no Holded`
  }
  return detail
}

export function legalIssuerLabel(channel: EInvoiceDeliveryChannel): string {
  switch (channel) {
    case 'fatture_in_cloud':
      return t`Fatura eletrônica pelo SdI`
    case 'moloni':
      return t`Fatura de programa certificado pela AT`
    case 'holded':
      return t`Fatura de programa de faturação conforme`
    default:
      return channelName(channel)
  }
}

export function transmissionStatusTone(
  status: EInvoiceTransmissionDto['status'],
): SignalTone {
  return EINVOICE_TRANSMISSION_STATUS.tone(status)
}

export function deliveryErrorText(code: EInvoiceDeliveryErrorCode): string {
  return translateUiText(EINVOICE_DELIVERY_ERROR_TEXT[code])
}

export function processingRuleLabel(rule: string | null): string | null {
  switch (rule) {
    case 'B2B':
      return t`Fatura eletrônica entre empresas na França`
    case 'B2BInt':
      return t`Cliente no exterior: a plataforma faz o e-reporting`
    case 'B2C':
      return t`Cliente pessoa física: a plataforma faz o e-reporting`
    case 'B2G':
      return t`Órgão público`
    default:
      return null
  }
}

const AUDIT_EVENT_LABELS: Record<string, MessageDescriptor> = {
  queued: msg`Fatura eletrônica na fila de envio`,
  submitted: msg`Fatura eletrônica enviada ao provedor`,
  delivered: msg`Fatura eletrônica entregue`,
  in_review: msg`Fatura eletrônica em análise pelo cliente`,
  accepted: msg`Fatura eletrônica aceita pelo cliente`,
  rejected: msg`Fatura eletrônica recusada`,
  paid: msg`Pagamento informado pela rede`,
  failed: msg`Envio da fatura eletrônica falhou`,
  retry_scheduled: msg`Nova tentativa de envio agendada`,
  requeued: msg`Fatura eletrônica enviada de novo`,
  cleared: msg`Fatura registrada pelo fisco`,
  cancel_requested: msg`Cancelamento do CFDI pedido`,
  cancelled: msg`CFDI cancelado`,
  cancel_refused: msg`O cliente recusou o cancelamento do CFDI`,
}

const LEGAL_EVENT_LABELS: Record<string, MessageDescriptor> = {
  queued: msg`Emissão da fatura legal na fila`,
  submitted: msg`Documento enviado ao emissor`,
  delivered: msg`Fatura legal emitida`,
  accepted: msg`Fatura legal aceita pelo órgão público`,
  rejected: msg`Fatura legal recusada ou anulada`,
  paid: msg`Pagamento registrado no emissor`,
  failed: msg`Emissão da fatura legal falhou`,
  retry_scheduled: msg`Nova tentativa de emissão agendada`,
  requeued: msg`Emissão da fatura legal refeita`,
  legal_updated: msg`Situação da fatura legal atualizada`,
}

const ACCOUNTING_EVENT_LABELS: Record<string, MessageDescriptor> = {
  queued: msg`Lançamento contábil na fila`,
  submitted: msg`Enviado à contabilidade`,
  delivered: msg`Lançado na contabilidade`,
  rejected: msg`Lançamento anulado na contabilidade`,
  paid: msg`Pagamento registrado na contabilidade`,
  failed: msg`Lançamento na contabilidade falhou`,
  retry_scheduled: msg`Nova tentativa de lançamento agendada`,
  requeued: msg`Lançamento contábil refeito`,
}

type AuditFamily = 'einvoice' | 'accounting' | 'legal_invoice'

const AUDIT_FAMILIES: readonly AuditFamily[] = [
  'legal_invoice',
  'einvoice',
  'accounting',
]

function auditEvent(
  action: string,
): { event: string; family: AuditFamily } | null {
  for (const family of AUDIT_FAMILIES) {
    const marker = `.${family}_`
    const index = action.indexOf(marker)
    if (index >= 0) {
      return { event: action.slice(index + marker.length), family }
    }
  }
  return null
}

export function deliveryAuditLabel(action: string): string | null {
  const found = auditEvent(action)
  if (!found) return null
  const labels =
    found.family === 'accounting'
      ? ACCOUNTING_EVENT_LABELS
      : found.family === 'legal_invoice'
        ? LEGAL_EVENT_LABELS
        : AUDIT_EVENT_LABELS
  const label = labels[found.event]
  return label ? i18n._(label) : null
}

export function deliveryAuditTone(action: string): SignalTone | null {
  const event = auditEvent(action)?.event
  if (!event) return null
  if (event === 'failed' || event === 'rejected') return 'critical'
  if (
    event === 'retry_scheduled' ||
    event === 'in_review' ||
    event === 'cancel_requested' ||
    event === 'cancel_refused'
  ) {
    return 'warning'
  }
  if (
    event === 'delivered' ||
    event === 'accepted' ||
    event === 'paid' ||
    event === 'cleared'
  ) {
    return 'ok'
  }
  return 'info'
}

export function deliveryAuditMeta(changes: unknown): string | null {
  if (typeof changes !== 'object' || changes === null) return null
  const provider: unknown = Reflect.get(changes, 'provider')
  const code: unknown =
    Reflect.get(changes, 'clearanceNumber') ??
    Reflect.get(changes, 'providerStatusCode') ??
    Reflect.get(changes, 'providerCode')
  const legalNumber: unknown = Reflect.get(changes, 'legalNumber')
  const name = isEInvoiceDeliveryProvider(provider)
    ? providerName(provider)
    : null
  if (!name) return null
  const parts = [name]
  if (typeof legalNumber === 'string' && legalNumber) parts.push(legalNumber)
  if (typeof code === 'string' && code) parts.push(code)
  return parts.join(' · ')
}
