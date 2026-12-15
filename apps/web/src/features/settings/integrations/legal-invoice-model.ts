import { t } from '@lingui/core/macro'
import { isTaxableKey } from '@calibra-facil/shared/accounting-sync'
import type {
  HoldedConnectionConfig,
  LegalInvoiceConnectionConfig,
} from '@calibra-facil/shared/einvoice-delivery'

import { taxKeyLabel } from '@/features/finance/einvoice-delivery/display'

export type LegalMappingKind = 'tax' | 'exemption'

export type LegalMappingRow = {
  key: string
  label: string
  kind: LegalMappingKind
  code: string | null
}

export function newHoldedConfig(): HoldedConnectionConfig {
  return {
    provider: 'holded',
    invoiceSeriesId: null,
    creditNoteSeriesId: null,
    taxes: {},
    approveDocuments: true,
    webhookId: null,
  }
}

function rowKind(
  config: LegalInvoiceConnectionConfig,
  key: string,
): LegalMappingKind {
  if (config.provider !== 'moloni') return 'tax'
  return isTaxableKey(key) ? 'tax' : 'exemption'
}

function codeOf(
  config: LegalInvoiceConnectionConfig,
  key: string,
  kind: LegalMappingKind,
): string | null {
  if (config.provider === 'fatture_in_cloud')
    return config.vatTypes[key] ?? null
  if (config.provider === 'holded') return config.taxes[key] ?? null
  return kind === 'tax'
    ? (config.taxes[key] ?? null)
    : (config.exemptions[key] ?? null)
}

function mappedKeys(config: LegalInvoiceConnectionConfig): string[] {
  if (config.provider === 'fatture_in_cloud')
    return Object.keys(config.vatTypes)
  if (config.provider === 'holded') return Object.keys(config.taxes)
  return [...Object.keys(config.taxes), ...Object.keys(config.exemptions)]
}

export function legalMappingRows(
  config: LegalInvoiceConnectionConfig,
  taxKeys: readonly string[],
): LegalMappingRow[] {
  const keys = [
    ...taxKeys,
    ...mappedKeys(config).filter((key) => !taxKeys.includes(key)),
  ]
  return [...new Set(keys)].map((key) => {
    const kind = rowKind(config, key)
    return {
      key,
      label: taxKeyLabel(key),
      kind,
      code: codeOf(config, key, kind),
    }
  })
}

function without(
  mapping: Record<string, string>,
  key: string,
  code: string | null,
): Record<string, string> {
  const next = { ...mapping }
  if (code) next[key] = code
  else delete next[key]
  return next
}

export function withLegalCode(
  config: LegalInvoiceConnectionConfig,
  row: Pick<LegalMappingRow, 'key' | 'kind'>,
  code: string | null,
): LegalInvoiceConnectionConfig {
  if (config.provider === 'fatture_in_cloud') {
    return { ...config, vatTypes: without(config.vatTypes, row.key, code) }
  }
  if (config.provider === 'holded') {
    return { ...config, taxes: without(config.taxes, row.key, code) }
  }
  return row.kind === 'tax'
    ? { ...config, taxes: without(config.taxes, row.key, code) }
    : { ...config, exemptions: without(config.exemptions, row.key, code) }
}

export function legalMissingSettings(
  config: LegalInvoiceConnectionConfig,
  taxKeys: readonly string[],
): string[] {
  const missing: string[] = []
  if (config.provider === 'moloni') {
    if (!config.invoiceSetId) missing.push(t`a série das faturas`)
    if (!config.creditNoteSetId) missing.push(t`a série das notas de crédito`)
    if (!config.productId) missing.push(t`o artigo de serviço`)
    if (!config.maturityDateId) missing.push(t`o prazo de vencimento`)
    if (!config.paymentMethodId) missing.push(t`o meio de pagamento`)
  }
  const unmapped = legalMappingRows(config, taxKeys).filter(
    (row) => !row.code,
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

export function legalCodeLabel(kind: LegalMappingKind): string {
  return kind === 'exemption' ? t`Motivo de isenção` : t`Código de imposto`
}
