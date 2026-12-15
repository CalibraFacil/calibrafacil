import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { CircleAlertIcon, FileDownIcon } from 'lucide-react'

import type { EInvoiceFormat } from '@calibra-facil/einvoice/codes'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import {
  einvoiceFileKind,
  einvoiceFormatDescription,
  einvoiceFormatName,
  einvoiceProblemText,
} from '@/features/finance/einvoice-display'
import { financeKeys } from '@/features/finance/keys'
import { useDocumentEInvoiceMutation } from '@/features/finance/mutations'
import { useCreditNoteEInvoiceMutation } from '@/features/finance/credit-notes/mutations'
import { calibraApi } from '@/utils/api'

export type EInvoiceTarget =
  | { kind: 'document'; id: number }
  | { kind: 'creditNote'; id: number }

function useEInvoiceOptions(target: EInvoiceTarget) {
  return useQuery({
    queryKey:
      target.kind === 'document'
        ? financeKeys.documentEInvoice(target.id)
        : financeKeys.creditNoteEInvoice(target.id),
    queryFn: () =>
      target.kind === 'document'
        ? calibraApi.finance.getDocumentEInvoiceOptions({
            params: { id: target.id },
          })
        : calibraApi.creditNotes.getCreditNoteEInvoiceOptions({
            params: { id: target.id },
          }),
  })
}

export function EInvoiceDialog({
  target,
  title,
  onClose,
}: {
  target: EInvoiceTarget
  title: string
  onClose: () => void
}) {
  const query = useEInvoiceOptions(target)
  const documentDownload = useDocumentEInvoiceMutation()
  const creditNoteDownload = useCreditNoteEInvoiceMutation()
  const download =
    target.kind === 'document' ? documentDownload : creditNoteDownload
  function startDownload(format: EInvoiceFormat) {
    if (target.kind === 'document') {
      documentDownload.mutate({ id: target.id, format })
    } else {
      creditNoteDownload.mutate({ id: target.id, format })
    }
  }
  const pendingFormat: EInvoiceFormat | null = download.isPending
    ? (download.variables?.format ?? null)
    : null
  const formats = query.data?.data.formats ?? []

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {target.kind === 'document'
              ? t`Baixar fatura eletrônica`
              : t`Baixar nota de crédito eletrônica`}
          </DialogTitle>
          <DialogDescription>
            {t`Os formatos aceitos no país do laboratório para ${title}. O arquivo é gerado dos dados congelados na emissão; o envio ao cliente ou à plataforma continua por sua conta.`}
          </DialogDescription>
        </DialogHeader>
        {query.isError ? (
          <Alert variant="error">
            <CircleAlertIcon />
            <AlertDescription>{query.error.message}</AlertDescription>
          </Alert>
        ) : !query.data ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : formats.length === 0 ? (
          <Alert variant="info">
            <AlertDescription>
              {t`O país do laboratório não usa a fatura eletrônica europeia. Os formatos nacionais chegam pelas integrações com sistemas de faturação.`}
            </AlertDescription>
          </Alert>
        ) : (
          <ul
            className="flex flex-col divide-y rounded-lg border"
            data-testid="einvoice-formats"
          >
            {formats.map((option) => {
              const ready = option.problems.length === 0
              const name = einvoiceFormatName(option.format)
              return (
                <li
                  key={option.format}
                  className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2 font-medium text-sm">
                      {name}
                      <StatusBadge tone={ready ? 'ok' : 'warning'}>
                        {ready ? t`Pronto` : t`Falta informação`}
                      </StatusBadge>
                    </span>
                    <span className="text-pretty text-muted-foreground text-xs">
                      {einvoiceFormatDescription(option.format)}
                    </span>
                    {ready ? null : (
                      <ul className="mt-1 flex list-disc flex-col gap-1 ps-4 text-pretty text-sm">
                        {option.problems.map((problem) => (
                          <li key={`${problem.code}:${problem.line ?? ''}`}>
                            {einvoiceProblemText(problem)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    disabled={
                      !ready ||
                      (download.isPending && pendingFormat !== option.format)
                    }
                    loading={pendingFormat === option.format}
                    aria-label={t`Baixar ${name}`}
                    onClick={() => startDownload(option.format)}
                  >
                    <FileDownIcon />
                    {einvoiceFileKind(option.format)}
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t`Fechar`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
