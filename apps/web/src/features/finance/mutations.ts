import type { EInvoiceFormat } from '@calibra-facil/einvoice/codes'
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { plural, t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'

import { calibraApi } from '@/utils/api'
import type { FinancialPaymentMethod } from '@calibra-facil/shared'
import { financeKeys } from '@/features/finance/keys'
import { runBulk } from '@/features/finance/bulk-outcome'
import type { FinanceReceiptsData } from '@/features/finance/types'

export type ReceiveInstallmentInput = {
  installmentId: number
  amountCents: number
  paymentMethod: FinancialPaymentMethod
  reference?: string
  notes?: string
  receivedAt: string
}

function patchReceiptPaid(
  cache: FinanceReceiptsData | undefined,
  input: ReceiveInstallmentInput,
): FinanceReceiptsData | undefined {
  if (!cache) return cache
  return {
    ...cache,
    data: cache.data.map((row) =>
      row.installmentId === input.installmentId
        ? {
            ...row,
            installmentStatus: 'PAID',
            paidAt: input.receivedAt,
            paymentMethod: input.paymentMethod,
            paymentReference: input.reference ?? row.paymentReference,
          }
        : row,
    ),
  }
}

function reconcile(
  queryClient: QueryClient,
  keys: ReadonlyArray<readonly string[]>,
) {
  for (const queryKey of keys) {
    queryClient.invalidateQueries({ queryKey, refetchType: 'active' })
  }
}

const ISSUE_SETTLED_KEYS = [
  financeKeys.documents,
  financeKeys.receipts,
  financeKeys.cashForecast,
  financeKeys.overview,
] as const

export function useReceiveInstallmentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReceiveInstallmentInput) =>
      calibraApi.finance.receiveInstallment({
        params: { id: input.installmentId },
        body: {
          amountCents: input.amountCents,
          paymentMethod: input.paymentMethod,
          reference: input.reference || undefined,
          notes: input.notes || undefined,
          receivedAt: input.receivedAt,
        },
      }),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: financeKeys.receipts })
      const previous = queryClient.getQueryData<FinanceReceiptsData>(
        financeKeys.receipts,
      )
      queryClient.setQueryData<FinanceReceiptsData>(
        financeKeys.receipts,
        (cache) => patchReceiptPaid(cache, input),
      )
      return { previous }
    },
    onSuccess: () => {
      toast.success(t`Baixa registrada`)
      reconcile(queryClient, [
        financeKeys.receipts,
        financeKeys.overview,
        financeKeys.documents,
      ])
    },
    onError: (error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData<FinanceReceiptsData>(
          financeKeys.receipts,
          context.previous,
        )
      }
      toast.error(
        error instanceof Error ? error.message : t`Falha ao registrar baixa`,
      )
    },
  })
}

export function useIssueDocumentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (documentId: number | string) =>
      calibraApi.finance.issueDocument({ params: { id: documentId } }),
    onSuccess: () => {
      reconcile(queryClient, ISSUE_SETTLED_KEYS)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao emitir documento`,
      )
    },
  })
}

type UpdateDocumentBody = Parameters<
  typeof calibraApi.finance.updateDocument
>[0]['body']

export type UpdateDocumentInput = {
  id: number | string
  dueDate?: string
  notes?: string
  discountCents?: number
  items?: UpdateDocumentBody['items']
  resetTaxes?: boolean
  taxCurrencyRate?: string | null
  taxCurrencyRateSource?: string | null
}

export function useUpdateDocumentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateDocumentInput) =>
      calibraApi.finance.updateDocument({
        params: { id: input.id },
        body: {
          dueDate: input.dueDate,
          notes: input.notes,
          discountCents: input.discountCents,
          ...(input.items ? { items: input.items } : {}),
          ...(input.resetTaxes ? { resetTaxes: true } : {}),
          ...(input.taxCurrencyRate === undefined
            ? {}
            : {
                taxCurrencyRate: input.taxCurrencyRate,
                taxCurrencyRateSource: input.taxCurrencyRateSource ?? null,
              }),
        },
      }),
    onSuccess: () => {
      reconcile(queryClient, [financeKeys.documents, financeKeys.overview])
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao atualizar documento`,
      )
    },
  })
}

export function useVoidDocumentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: number | string; reason: string }) =>
      calibraApi.finance.voidDocument({
        params: { id: input.id },
        body: { reason: input.reason },
      }),
    onSuccess: () => {
      reconcile(queryClient, [
        financeKeys.documents,
        financeKeys.receipts,
        financeKeys.overview,
      ])
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao anular documento`,
      )
    },
  })
}

export function useBulkIssueDocumentsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ids: ReadonlyArray<number>) =>
      runBulk(ids, (id) =>
        calibraApi.finance.issueDocument({ params: { id } }),
      ),
    onSettled: () => {
      reconcile(queryClient, ISSUE_SETTLED_KEYS)
    },
  })
}

export function useBulkExportErpDocumentsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ids: ReadonlyArray<number>) =>
      runBulk(ids, (id) =>
        calibraApi.finance.exportErpDocument({ params: { id } }),
      ),
    onSettled: () => {
      reconcile(queryClient, [
        financeKeys.documents,
        financeKeys.erp,
        financeKeys.overview,
      ])
    },
  })
}

export function useExportErpDocumentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (documentId: number | string) =>
      calibraApi.finance.exportErpDocument({ params: { id: documentId } }),
    onSuccess: () => {
      reconcile(queryClient, [
        financeKeys.documents,
        financeKeys.erp,
        financeKeys.overview,
      ])
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao exportar para o ERP`,
      )
    },
  })
}

export function useActivateContractMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number | string) =>
      calibraApi.finance.activateContract({ params: { id } }),
    onSuccess: () => {
      reconcile(queryClient, [financeKeys.contracts, financeKeys.overview])
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao ativar contrato`,
      )
    },
  })
}

export function useCancelContractMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number | string) =>
      calibraApi.finance.cancelContract({ params: { id } }),
    onSuccess: () => {
      reconcile(queryClient, [financeKeys.contracts, financeKeys.overview])
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao cancelar contrato`,
      )
    },
  })
}

type SendSummary = {
  total: number
  ok: number
  failed: number
  firstError: string | null
  exportFailed: number
  firstExportError: string | null
}

export type SendOutcome = SendSummary & {
  failedIds: number[]
}

export function summarizeSendResults(
  results: ReadonlyArray<unknown>,
): SendSummary {
  let ok = 0
  let firstError: string | null = null
  let exportFailed = 0
  let firstExportError: string | null = null
  for (const result of results) {
    const succeeded =
      typeof result === 'object' &&
      result !== null &&
      'ok' in result &&
      result.ok === true
    if (succeeded) {
      ok += 1
      if ('exportStatus' in result && result.exportStatus === 'failed') {
        exportFailed += 1
        if (
          firstExportError === null &&
          'exportError' in result &&
          typeof result.exportError === 'string'
        ) {
          firstExportError = result.exportError
        }
      }
      continue
    }
    if (
      firstError === null &&
      typeof result === 'object' &&
      result !== null &&
      'error' in result &&
      typeof result.error === 'string'
    ) {
      firstError = result.error
    }
  }
  return {
    total: results.length,
    ok,
    failed: results.length - ok,
    firstError,
    exportFailed,
    firstExportError,
  }
}

export const BILLING_SEND_BATCH_SIZE = 50

export async function sendInBatches(
  serviceOrderIds: ReadonlyArray<number>,
  send: (batch: number[]) => Promise<{ data: ReadonlyArray<unknown> }>,
): Promise<SendOutcome> {
  const results: unknown[] = []
  const sentIds = new Set<number>()
  for (
    let start = 0;
    start < serviceOrderIds.length;
    start += BILLING_SEND_BATCH_SIZE
  ) {
    const batch = serviceOrderIds.slice(start, start + BILLING_SEND_BATCH_SIZE)
    try {
      // oxlint-disable-next-line no-await-in-loop
      const response = await send(batch)
      results.push(...response.data)
      response.data.forEach((result, index) => {
        if (summarizeSendResults([result]).ok === 0) return
        const id =
          typeof result === 'object' &&
          result !== null &&
          'serviceOrderId' in result &&
          typeof result.serviceOrderId === 'number'
            ? result.serviceOrderId
            : batch[index]
        if (id !== undefined) sentIds.add(id)
      })
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : t`Falha ao enviar para o financeiro`
      results.push(...batch.map(() => ({ ok: false, error: message })))
    }
  }
  return {
    ...summarizeSendResults(results),
    failedIds: serviceOrderIds.filter((id) => !sentIds.has(id)),
  }
}

function sentOrdersLabel(count: number) {
  return plural(count, {
    0: '0 ordens enviadas',
    one: '# ordem enviada',
    other: '# ordens enviadas',
  })
}

export function useSendBillingReadinessMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (serviceOrderIds: number[]) => ({
      outcome: await sendInBatches(serviceOrderIds, (batch) =>
        calibraApi.finance.sendBillingReadiness({
          body: { serviceOrderIds: batch },
        }),
      ),
    }),
    onSuccess: ({ outcome }) => {
      if (outcome.failed === 0 && outcome.exportFailed > 0) {
        const exportError = outcome.firstExportError
        const sent = sentOrdersLabel(outcome.ok)
        toast.warning(
          exportError
            ? t`${sent} ao financeiro, mas a exportação ao ERP falhou: ${exportError} O documento foi emitido; exporte-o de novo na fila do ERP.`
            : t`${sent} ao financeiro, mas a exportação ao ERP falhou. O documento foi emitido; exporte-o de novo na fila do ERP.`,
        )
      } else if (outcome.failed === 0) {
        const sent = sentOrdersLabel(outcome.ok)
        toast.success(t`${sent} ao financeiro`)
      } else if (outcome.ok === 0) {
        const firstError = outcome.firstError
        toast.error(
          firstError
            ? t`Nenhuma ordem foi enviada: ${firstError}`
            : t`Nenhuma ordem foi enviada.`,
        )
      } else {
        const sent = sentOrdersLabel(outcome.ok)
        const failed = outcome.failed
        const firstError = outcome.firstError
        toast.warning(
          outcome.failed === 1
            ? firstError
              ? t`${sent}; ${failed} falhou e segue selecionada: ${firstError}`
              : t`${sent}; ${failed} falhou e segue selecionada.`
            : firstError
              ? t`${sent}; ${failed} falharam e seguem selecionadas: ${firstError}`
              : t`${sent}; ${failed} falharam e seguem selecionadas.`,
        )
      }
      reconcile(queryClient, [
        financeKeys.billingReadiness,
        financeKeys.documents,
        financeKeys.erp,
        financeKeys.overview,
      ])
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao enviar para o financeiro`,
      )
    },
  })
}

export function useDocumentPdfMutation() {
  return useMutation({
    mutationFn: async (id: number | string) => {
      const blob = await calibraApi.finance.getDocumentPdf(id)
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao gerar o PDF`,
      )
    },
  })
}

export function useDocumentEInvoiceMutation() {
  return useMutation({
    mutationFn: async (input: {
      id: number | string
      format: EInvoiceFormat
    }) => {
      const file = await calibraApi.finance.getDocumentEInvoice(
        input.id,
        input.format,
      )
      const url = URL.createObjectURL(file.blob)
      const link = window.document.createElement('a')
      link.href = url
      link.download = file.fileName
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      return file.fileName
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao gerar a fatura eletrônica`,
      )
    },
  })
}
