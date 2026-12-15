import { t } from '@lingui/core/macro'
import {
  ConnectEInvoiceDeliverySchema,
  type ConnectEInvoiceDeliveryInput,
  type EInvoiceConnectionConfigInput,
  type EInvoiceConnectionDto,
} from '@calibra-facil/contracts/einvoice-delivery'
import {
  DATEV_DEFAULT_DEBTOR_ACCOUNT,
  DATEV_DEFAULT_REVENUE_ACCOUNTS,
  EINVOICE_DELIVERY_PROVIDER_SPECS,
  LEXWARE_DEFAULT_CATEGORIES,
  type DatevChart,
  type EInvoiceDeliveryChannel,
  type EInvoiceDeliveryEnvironment,
  type EInvoiceDeliveryProvider,
  type LegalInvoiceConnectionConfig,
  type QuickBooksConnectionConfig,
  type XeroConnectionConfig,
} from '@calibra-facil/shared/einvoice-delivery'

import { newHoldedConfig } from './legal-invoice-model'

export type ConnectionDraft = {
  provider: EInvoiceDeliveryProvider
  environment: EInvoiceDeliveryEnvironment
  secret: string
  clientId: string
  partyId: string
  legalEntityId: string
  platformName: string
  baseUrl: string
  tokenUrl: string
  authMode: 'token' | 'client_credentials'
  categoryDomestic: string
  categoryReverseCharge: string
  categoryExport: string
  categoryExempt: string
  attachEInvoice: boolean
  consultantNumber: string
  clientNumber: string
  fiscalYearStartMonth: string
  accountLength: string
  chart: DatevChart
  debtorAccount: string
  revenueDomestic: string
  revenueReducedRate: string
  revenueReverseCharge: string
  revenueExport: string
  revenueExempt: string
  includeEInvoices: boolean
  accounting: QuickBooksConnectionConfig | XeroConnectionConfig | null
  legal: LegalInvoiceConnectionConfig | null
}

export function providersForChannel(
  providers: readonly EInvoiceDeliveryProvider[],
  channel: EInvoiceDeliveryChannel,
): EInvoiceDeliveryProvider[] {
  return providers.filter(
    (provider) =>
      EINVOICE_DELIVERY_PROVIDER_SPECS[provider].channel === channel,
  )
}

export function channelsOf(
  providers: readonly EInvoiceDeliveryProvider[],
): EInvoiceDeliveryChannel[] {
  const channels: EInvoiceDeliveryChannel[] = []
  for (const provider of providers) {
    const channel = EINVOICE_DELIVERY_PROVIDER_SPECS[provider].channel
    if (!channels.includes(channel)) channels.push(channel)
  }
  return channels
}

export function emptyDraft(
  provider: EInvoiceDeliveryProvider,
): ConnectionDraft {
  const chart: DatevChart = 'SKR03'
  const accounts = DATEV_DEFAULT_REVENUE_ACCOUNTS[chart]
  return {
    provider,
    environment: EINVOICE_DELIVERY_PROVIDER_SPECS[provider].hasSandbox
      ? 'sandbox'
      : 'production',
    secret: '',
    clientId: '',
    partyId: '',
    legalEntityId: '',
    platformName: '',
    baseUrl: '',
    tokenUrl: '',
    authMode: 'token',
    categoryDomestic: LEXWARE_DEFAULT_CATEGORIES.domestic,
    categoryReverseCharge: LEXWARE_DEFAULT_CATEGORIES.reverseCharge ?? '',
    categoryExport: LEXWARE_DEFAULT_CATEGORIES.export,
    categoryExempt: LEXWARE_DEFAULT_CATEGORIES.exempt ?? '',
    attachEInvoice: true,
    consultantNumber: '',
    clientNumber: '',
    fiscalYearStartMonth: '1',
    accountLength: '4',
    chart,
    debtorAccount: DATEV_DEFAULT_DEBTOR_ACCOUNT[chart],
    revenueDomestic: accounts.domestic,
    revenueReducedRate: accounts.reducedRate,
    revenueReverseCharge: accounts.reverseCharge,
    revenueExport: accounts.export,
    revenueExempt: accounts.exempt,
    includeEInvoices: true,
    accounting: null,
    legal: null,
  }
}

export function draftFromConnection(
  connection: Pick<
    EInvoiceConnectionDto,
    'provider' | 'environment' | 'config'
  >,
): ConnectionDraft {
  const draft = {
    ...emptyDraft(connection.provider),
    environment: connection.environment,
  }
  const config = connection.config
  switch (config.provider) {
    case 'billit':
      return { ...draft, partyId: config.partyId }
    case 'storecove':
      return { ...draft, legalEntityId: String(config.legalEntityId) }
    case 'pennylane':
      return draft
    case 'afnor_pa':
      return {
        ...draft,
        platformName: config.platformName,
        baseUrl: config.baseUrl,
        tokenUrl: config.tokenUrl ?? '',
        authMode: config.authMode,
      }
    case 'lexware_office':
      return {
        ...draft,
        categoryDomestic: config.categories.domestic,
        categoryReverseCharge: config.categories.reverseCharge ?? '',
        categoryExport: config.categories.export,
        categoryExempt: config.categories.exempt ?? '',
        attachEInvoice: config.attachEInvoice,
      }
    case 'datev':
      return {
        ...draft,
        consultantNumber: config.consultantNumber,
        clientNumber: config.clientNumber,
        fiscalYearStartMonth: String(config.fiscalYearStartMonth),
        accountLength: String(config.accountLength),
        chart: config.chart,
        debtorAccount: config.debtorAccount,
        revenueDomestic: config.revenueAccounts.domestic,
        revenueReducedRate: config.revenueAccounts.reducedRate,
        revenueReverseCharge: config.revenueAccounts.reverseCharge,
        revenueExport: config.revenueAccounts.export,
        revenueExempt: config.revenueAccounts.exempt,
        includeEInvoices: config.includeEInvoices,
      }
    case 'quickbooks_online':
    case 'xero':
      return { ...draft, accounting: config }
    case 'fatture_in_cloud':
    case 'moloni':
    case 'holded':
      return { ...draft, legal: config }
  }
}

export function withChart(draft: ConnectionDraft, chart: DatevChart) {
  const accounts = DATEV_DEFAULT_REVENUE_ACCOUNTS[chart]
  return {
    ...draft,
    chart,
    revenueDomestic: accounts.domestic,
    revenueReducedRate: accounts.reducedRate,
    revenueReverseCharge: accounts.reverseCharge,
    revenueExport: accounts.export,
    revenueExempt: accounts.exempt,
  }
}

function optional(value: string): string | null {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function configOfDraft(draft: ConnectionDraft): EInvoiceConnectionConfigInput {
  switch (draft.provider) {
    case 'billit':
      return { provider: 'billit', partyId: draft.partyId.trim() }
    case 'storecove':
      return {
        provider: 'storecove',
        legalEntityId: Number(draft.legalEntityId.trim()),
      }
    case 'pennylane':
      return { provider: 'pennylane' }
    case 'afnor_pa':
      return {
        provider: 'afnor_pa',
        platformName: draft.platformName.trim(),
        baseUrl: draft.baseUrl.trim(),
        tokenUrl:
          draft.authMode === 'client_credentials'
            ? optional(draft.tokenUrl)
            : null,
        authMode: draft.authMode,
      }
    case 'lexware_office':
      return {
        provider: 'lexware_office',
        categories: {
          domestic: draft.categoryDomestic.trim(),
          reverseCharge: optional(draft.categoryReverseCharge),
          export: draft.categoryExport.trim(),
          exempt: optional(draft.categoryExempt),
        },
        attachEInvoice: draft.attachEInvoice,
      }
    case 'datev':
      return {
        provider: 'datev',
        consultantNumber: draft.consultantNumber.trim(),
        clientNumber: draft.clientNumber.trim(),
        fiscalYearStartMonth: Number(draft.fiscalYearStartMonth),
        accountLength: Number(draft.accountLength),
        chart: draft.chart,
        debtorAccount: draft.debtorAccount.trim(),
        revenueAccounts: {
          domestic: draft.revenueDomestic.trim(),
          reducedRate: draft.revenueReducedRate.trim(),
          reverseCharge: draft.revenueReverseCharge.trim(),
          export: draft.revenueExport.trim(),
          exempt: draft.revenueExempt.trim(),
        },
        includeEInvoices: draft.includeEInvoices,
      }
    case 'quickbooks_online':
      return draft.accounting?.provider === 'quickbooks_online'
        ? draft.accounting
        : {
            provider: 'quickbooks_online',
            realmId: '',
            companyCountry: null,
            itemId: null,
            salesTax: 'codes',
            taxCodes: {},
            attachPdf: true,
          }
    case 'xero':
      return draft.accounting?.provider === 'xero'
        ? draft.accounting
        : {
            provider: 'xero',
            tenantId: '',
            tenants: [],
            accountCode: null,
            taxTypes: {},
            invoiceStatus: 'AUTHORISED',
            attachPdf: true,
            allocateCreditNotes: true,
          }
    case 'holded':
      return draft.legal?.provider === 'holded'
        ? draft.legal
        : newHoldedConfig()
    case 'fatture_in_cloud':
    case 'moloni':
      if (draft.legal?.provider === draft.provider) return draft.legal
      return newHoldedConfig()
  }
}

export type DraftResult =
  | { ok: true; value: ConnectEInvoiceDeliveryInput }
  | { ok: false; field: string; message: string }

function fieldMessage(field: string): string {
  switch (field) {
    case 'secret':
      return t`Cole a chave de acesso inteira (pelo menos 8 caracteres).`
    case 'clientId':
      return t`Informe o client ID.`
    case 'partyId':
      return t`O Party ID do Billit tem só algarismos.`
    case 'legalEntityId':
      return t`Informe o número da entidade legal do Storecove.`
    case 'platformName':
      return t`Informe o nome da plataforma.`
    case 'baseUrl':
    case 'tokenUrl':
      return t`Informe um endereço https completo.`
    case 'consultantNumber':
      return t`O número do consultor DATEV tem de 4 a 7 algarismos.`
    case 'clientNumber':
      return t`O número do cliente DATEV tem até 5 algarismos.`
    case 'categories':
      return t`Escolha as categorias do Lexware Office.`
    default:
      return t`Revise os campos da integração.`
  }
}

function issueField(path: readonly PropertyKey[]): string {
  const keys = path.filter((key): key is string => typeof key === 'string')
  const last = keys.at(-1) ?? ''
  if (keys.includes('categories')) return 'categories'
  if (keys.includes('revenueAccounts')) return 'revenueAccounts'
  return last
}

export function parseConnectionDraft(
  draft: ConnectionDraft,
  unitId: number,
  options: { requireSecret: boolean },
): DraftResult {
  const spec = EINVOICE_DELIVERY_PROVIDER_SPECS[draft.provider]
  const needsSecret = spec.hasSecret && options.requireSecret
  const secret = optional(draft.secret)
  if (needsSecret && (!secret || secret.length < 8)) {
    return { ok: false, field: 'secret', message: fieldMessage('secret') }
  }
  if (
    needsSecret &&
    draft.provider === 'afnor_pa' &&
    draft.authMode === 'client_credentials' &&
    !optional(draft.clientId)
  ) {
    return { ok: false, field: 'clientId', message: fieldMessage('clientId') }
  }
  const parsed = ConnectEInvoiceDeliverySchema.safeParse({
    unitId,
    environment: spec.hasSandbox ? draft.environment : 'production',
    config: configOfDraft(draft),
    secret: spec.hasSecret ? (secret ?? 'x'.repeat(8)) : null,
    clientId: optional(draft.clientId),
  })
  if (!parsed.success) {
    const field = issueField(parsed.error.issues[0]?.path ?? [])
    return { ok: false, field, message: fieldMessage(field) }
  }
  return {
    ok: true,
    value: { ...parsed.data, secret: spec.hasSecret ? secret : null },
  }
}
