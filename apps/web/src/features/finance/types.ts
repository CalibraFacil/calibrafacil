import type {
  BillingDocumentDetails as ContractBillingDocumentDetails,
  BillingDocumentListItem as ContractBillingDocumentListItem,
  ContractListItem as ContractContractListItem,
  ErpExportRow,
  FinanceOverview,
  ReceiptRow as ContractReceiptRow,
} from '@calibra-facil/contracts'

export type BillingDocumentDetails = ContractBillingDocumentDetails
export type BillingDocumentListItem = ContractBillingDocumentListItem
export type ContractListItem = ContractContractListItem
export type FinanceOverviewResponse = FinanceOverview
export type ErpExportsResponse = { data: ErpExportRow[] }
export type ReceiptRow = ContractReceiptRow
export type FinanceReceiptsData = {
  data: ReceiptRow[]
  window: { total: number; limit: number; overdueCents: number }
}

export type FinanceSearchQueryInput = {
  search: string
}

export type FinanceBillingMode = 'single' | 'consolidated'

type FinanceContractCustomerOption = {
  id: number
  name: string
}

export type FinanceContractCustomerOptionsData = {
  data: FinanceContractCustomerOption[]
}

export type FinanceContractServiceOption = {
  id: number
  name: string
  price: number | null
  currency: string
}

export type FinanceContractServiceOptionsData = {
  data: FinanceContractServiceOption[]
}

export type ReceivablesAttention = {
  blocked: number | null
  blockedCents: number
  ready: number | null
  readyCents: number
  leakage: number | null
  leakageCents: number
}
