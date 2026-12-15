import type { EInvoiceFormat } from '@calibra-facil/einvoice/codes'
import type { CreateCreditNoteInput } from '@calibra-facil/contracts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'

import { calibraApi } from '@/utils/api'
import { financeKeys } from '@/features/finance/keys'

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

function useCreditReconcile() {
  const queryClient = useQueryClient()
  return (documentId: number) => {
    for (const queryKey of [
      financeKeys.creditNotes,
      financeKeys.documentCredit(documentId),
      financeKeys.documentDetail(documentId),
    ]) {
      void queryClient.invalidateQueries({ queryKey, refetchType: 'active' })
    }
  }
}

export function useCreateCreditNoteMutation() {
  const reconcile = useCreditReconcile()
  return useMutation({
    mutationFn: (input: { documentId: number; body: CreateCreditNoteInput }) =>
      calibraApi.creditNotes.createCreditNote({
        params: { id: input.documentId },
        body: input.body,
      }),
    onSuccess: (_result, input) => reconcile(input.documentId),
    onError: (error) =>
      toast.error(errorText(error, t`Falha ao criar a nota de crédito`)),
  })
}

export function useIssueCreditNoteMutation() {
  const reconcile = useCreditReconcile()
  return useMutation({
    mutationFn: (id: number) =>
      calibraApi.creditNotes.issueCreditNote({ params: { id } }),
    onSuccess: (result) => reconcile(result.data.documentId),
    onError: (error) =>
      toast.error(errorText(error, t`Falha ao emitir a nota de crédito`)),
  })
}

export function useVoidCreditNoteMutation() {
  const reconcile = useCreditReconcile()
  return useMutation({
    mutationFn: (input: { id: number; reason: string }) =>
      calibraApi.creditNotes.voidCreditNote({
        params: { id: input.id },
        body: { reason: input.reason },
      }),
    onSuccess: (result) => reconcile(result.data.documentId),
    onError: (error) =>
      toast.error(errorText(error, t`Falha ao anular a nota de crédito`)),
  })
}

export function useCreditNotePdfMutation() {
  return useMutation({
    mutationFn: async (id: number) => {
      const blob = await calibraApi.creditNotes.getCreditNotePdf(id)
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    },
    onError: (error) => toast.error(errorText(error, t`Falha ao gerar o PDF`)),
  })
}

export function useCreditNoteEInvoiceMutation() {
  return useMutation({
    mutationFn: async (input: { id: number; format: EInvoiceFormat }) => {
      const file = await calibraApi.creditNotes.getCreditNoteEInvoice(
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
    onError: (error) =>
      toast.error(
        errorText(error, t`Falha ao gerar a nota de crédito eletrônica`),
      ),
  })
}
