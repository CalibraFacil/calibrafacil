import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { queryOptions } from '@tanstack/react-query'
import type {
  AutomaticSendMilestone,
  CertificateReleasePolicyMode,
} from '@calibra-facil/shared'

import { financeKeys } from '@/features/finance/keys'
import { calibraApi } from '@/utils/api'

export type FinanceRuleScope =
  | 'customer'
  | 'agreement'
  | 'service'
  | 'organization'

export interface PolicyDTO {
  id: number
  mode: CertificateReleasePolicyMode
  customerId: number | null
  customerName?: string | null
  commercialAgreementId: number | null
  serviceCategory: string | null
  priority: number
  scope: FinanceRuleScope
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface RuleDTO {
  id: number
  milestone: AutomaticSendMilestone
  customerId: number | null
  customerName?: string | null
  commercialAgreementId: number | null
  serviceCategory: string | null
  priority: number
  scope: FinanceRuleScope
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export const MODE_LABEL: Record<
  CertificateReleasePolicyMode,
  MessageDescriptor
> = {
  release_after_invoice: msg`Após emissão da fatura`,
  release_after_first_installment: msg`Após primeira parcela paga`,
  release_after_full_payment: msg`Após pagamento integral`,
  trusted_customer: msg`Cliente de confiança (sempre liberar)`,
  manual_only: msg`Sem retenção por pagamento`,
}

export const MILESTONE_LABEL: Record<
  AutomaticSendMilestone,
  MessageDescriptor
> = {
  certificate_approved: msg`Após aprovação do certificado`,
  service_order_delivered: msg`Após entrega da OS`,
  contract_anniversary: msg`No aniversário do contrato`,
  manual_only: msg`Apenas manual`,
}

export function listPoliciesQueryOptions() {
  return queryOptions<{ data: PolicyDTO[] }>({
    queryKey: financeKeys.certificateReleasePolicies,
    queryFn: () => calibraApi.finance.listCertificateReleasePolicies(),
  })
}

export function listRulesQueryOptions() {
  return queryOptions<{ data: RuleDTO[] }>({
    queryKey: financeKeys.automaticSendRules,
    queryFn: () => calibraApi.finance.listAutomaticSendRules(),
  })
}
