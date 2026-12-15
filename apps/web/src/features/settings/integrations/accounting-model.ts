import { t } from '@lingui/core/macro'
import {
  isAccountingOAuthError,
  isTaxableKey,
} from '@calibra-facil/shared/accounting-sync'
import {
  type OAuthEInvoiceDeliveryProvider,
  type QuickBooksConnectionConfig,
  type XeroConnectionConfig,
} from '@calibra-facil/shared/einvoice-delivery'

import { taxKeyLabel } from '@/features/finance/einvoice-delivery/display'

import type { AccountingOAuthOutcome } from './search'

export type AccountingConfig = QuickBooksConnectionConfig | XeroConnectionConfig

export type MappingRow = {
  key: string
  label: string
  code: string | null
  required: boolean
}

function mappingOf(config: AccountingConfig): Record<string, string> {
  return config.provider === 'quickbooks_online'
    ? config.taxCodes
    : config.taxTypes
}

export function usesAutomatedSalesTax(config: AccountingConfig): boolean {
  return (
    config.provider === 'quickbooks_online' &&
    config.companyCountry === 'US' &&
    config.salesTax === 'automated'
  )
}

function keyNeedsCode(config: AccountingConfig, key: string): boolean {
  if (config.provider === 'xero') return true
  if (config.companyCountry !== 'US') return true
  return config.salesTax === 'codes' && isTaxableKey(key)
}

export function mappingRows(
  config: AccountingConfig,
  taxKeys: readonly string[],
): MappingRow[] {
  if (usesAutomatedSalesTax(config)) return []
  const mapping = mappingOf(config)
  const keys = [
    ...taxKeys,
    ...Object.keys(mapping).filter((key) => !taxKeys.includes(key)),
  ]
  return keys
    .filter((key) => keyNeedsCode(config, key) || mapping[key] !== undefined)
    .map((key) => ({
      key,
      label: taxKeyLabel(key),
      code: mapping[key] ?? null,
      required: keyNeedsCode(config, key),
    }))
}

export function withTaxCode(
  config: AccountingConfig,
  key: string,
  code: string | null,
): AccountingConfig {
  const next = { ...mappingOf(config) }
  if (code) next[key] = code
  else delete next[key]
  return config.provider === 'quickbooks_online'
    ? { ...config, taxCodes: next }
    : { ...config, taxTypes: next }
}

export function missingSettings(
  config: AccountingConfig,
  taxKeys: readonly string[],
): string[] {
  const missing: string[] = []
  if (config.provider === 'quickbooks_online' && !config.itemId) {
    missing.push(t`o item de serviço`)
  }
  if (config.provider === 'xero' && !config.accountCode) {
    missing.push(t`a conta de receita`)
  }
  const unmapped = mappingRows(config, taxKeys).filter(
    (row) => row.required && !row.code,
  ).length
  if (unmapped > 0) {
    missing.push(
      unmapped === 1
        ? t`1 código de imposto`
        : t`${unmapped} códigos de imposto`,
    )
  }
  return missing
}

export function accountingOAuthMessage(
  outcome: AccountingOAuthOutcome,
  providerName: (provider: OAuthEInvoiceDeliveryProvider) => string,
): string {
  if (outcome.result === 'connected') {
    const name = providerName(outcome.provider)
    return t`${name} conectado. Escolha abaixo como os documentos entram nele.`
  }
  const reason = isAccountingOAuthError(outcome.reason) ? outcome.reason : null
  switch (reason) {
    case 'denied':
      return t`A autorização foi cancelada no provedor. Nada foi conectado.`
    case 'exchange_failed':
      return t`O provedor não confirmou a autorização. Tente conectar de novo.`
    case 'app_missing':
      return t`Este servidor ainda não tem o aplicativo do provedor configurado. Peça a quem administra o servidor.`
    case 'no_company':
      return t`A autorização não trouxe nenhuma empresa. Conecte de novo e escolha a empresa.`
    case 'not_offered':
      return t`Este provedor não atende o país desta unidade.`
    case 'invalid_state':
    case null:
      return t`A autorização expirou ou foi aberta em outra sessão. Conecte de novo a partir desta página.`
  }
}
