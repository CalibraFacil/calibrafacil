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
  EINVOICE_DELIVERY_ERROR_TEXT,
  EINVOICE_TRANSMISSION_STATUS,
  einvoiceDeliveryProviderName,
  isEInvoiceDeliveryProvider,
  type EInvoiceDeliveryChannel,
  type EInvoiceDeliveryErrorCode,
  type EInvoiceDeliveryProvider,
} from '@calibra-facil/shared/einvoice-delivery'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { translateUiText } from '@calibra-facil/shared/ui-text'

import { einvoiceProblemText } from '@/features/finance/einvoice-display'

const CHANNEL_NAMES: Record<'peppol' | 'fr_platform', MessageDescriptor> = {
  peppol: msg`Rede Peppol`,
  fr_platform: msg`Plataforma credenciada (França)`,
}

export function channelName(channel: EInvoiceDeliveryChannel): string {
  if (channel === 'lexware_office') return 'Lexware Office'
  if (channel === 'datev') return 'DATEV'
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
  }
}

function problemOf(raw: string): EInvoiceProblem | null {
  const [code, line] = raw.split(':')
  const known = EINVOICE_PROBLEM_CODES.find((entry) => entry === code)
  if (!known) return null
  return { code: known, line: line ? Number(line) : null }
}

export function problemTexts(problems: readonly string[]): string[] {
  return problems.flatMap((raw) => {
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
      return option.channel === 'fr_platform'
        ? t`Informe o SIREN ou o SIRET do cliente no cadastro dele: é por ele que a plataforma encontra quem recebe a fatura.`
        : t`O cliente não tem identificador Peppol. Informe o número de empresa, o número de IVA ou o endereço Peppol no cadastro do cliente.`
    case 'recipient_not_registered':
      return t`O cliente não está registrado na rede Peppol com este identificador.`
    case 'document_invalid':
      return t`A fatura eletrônica ainda não passa nas regras deste canal.`
    case 'currency_not_supported':
      return t`O Lexware Office só recebe documentos em euro.`
    case 'category_missing':
      return t`Escolha em Configurações → Integrações a categoria do Lexware Office para este tratamento fiscal (autoliquidação ou isenção).`
    case 'export_only':
      return t`O DATEV recebe uma exportação por período, em Configurações → Integrações.`
  }
}

export function transmissionStatusLabel(
  status: EInvoiceTransmissionDto['status'],
): string {
  return EINVOICE_TRANSMISSION_STATUS.label(status)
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
}

function auditEvent(action: string): string | null {
  const marker = '.einvoice_'
  const index = action.indexOf(marker)
  return index < 0 ? null : action.slice(index + marker.length)
}

export function deliveryAuditLabel(action: string): string | null {
  const event = auditEvent(action)
  const label = event ? AUDIT_EVENT_LABELS[event] : undefined
  return label ? i18n._(label) : null
}

export function deliveryAuditTone(action: string): SignalTone | null {
  const event = auditEvent(action)
  if (!event) return null
  if (event === 'failed' || event === 'rejected') return 'critical'
  if (event === 'retry_scheduled' || event === 'in_review') return 'warning'
  if (event === 'delivered' || event === 'accepted' || event === 'paid') {
    return 'ok'
  }
  return 'info'
}

export function deliveryAuditMeta(changes: unknown): string | null {
  if (typeof changes !== 'object' || changes === null) return null
  const provider: unknown = Reflect.get(changes, 'provider')
  const code: unknown =
    Reflect.get(changes, 'providerStatusCode') ??
    Reflect.get(changes, 'providerCode')
  const name = isEInvoiceDeliveryProvider(provider)
    ? providerName(provider)
    : null
  if (!name) return null
  return typeof code === 'string' && code ? `${name} · ${code}` : name
}
