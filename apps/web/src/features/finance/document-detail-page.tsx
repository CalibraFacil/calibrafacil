import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Alert02Icon,
  Calendar03Icon,
  CloudIcon,
  Invoice02Icon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  RECEIVABLE_INSTALLMENT_STATUS,
  type FinancialPaymentMethod,
} from '@calibra-facil/shared'
import { dateOnlyToInputValue } from '@calibra-facil/shared/calendar-date'
import { formatNumber } from '@calibra-facil/shared/format'

import { useFinanceAccess } from '@/hooks/use-finance-access'
import {
  BillingDocumentStatusBadge,
  ExportStatusBadge,
} from '@/features/finance/components/finance-status-badges'
import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import { Money, installmentToneOf } from '@/features/finance/finance-display'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { CurrencyInput } from '@/components/ui/currency-input'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Field } from '@calibra-facil/ui/field'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { Input } from '@calibra-facil/ui/input'
import { PageContainer } from '@calibra-facil/ui/page-container'
import {
  PageHeader,
  type PageAction,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import { cn } from '@calibra-facil/ui/utils'
import { useFinanceDocumentDetailData } from '@/features/finance/queries'
import {
  useExportErpDocumentMutation,
  useIssueDocumentMutation,
  useUpdateDocumentMutation,
  useVoidDocumentMutation,
} from '@/features/finance/mutations'
import { DocumentTimeline } from '@/features/finance/document-timeline'
import type { BillingDocumentDetails } from '@/features/finance/types'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import { NUMERIC_CELL, ValueTable } from '@/shared/value-table'

const PAYMENT_METHOD_LABELS: Record<FinancialPaymentMethod, string> = {
  BANK_TRANSFER: 'Transferência bancária',
  PIX: 'Pix',
  BOLETO: 'Boleto',
  CREDIT_CARD: 'Cartão de crédito',
  CASH: 'Dinheiro',
  OTHER: 'Outro',
}

type DialogKind = 'issue' | 'export' | 'void'

/** The reason of a void is audited: the API refuses fewer than 3 characters. */
const MIN_VOID_REASON = 3

function documentTitle(document: BillingDocumentDetails) {
  return document.documentNumber ?? `Rascunho #${document.id}`
}

function DocumentDetailSkeleton() {
  return (
    <PageContainer aria-busy="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    </PageContainer>
  )
}

export function FinanceDocumentDetailsPage({ id }: { id: string }) {
  const financeAccess = useFinanceAccess()
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidTouched, setVoidTouched] = useState(false)

  const documentQuery = useFinanceDocumentDetailData(id)
  const document = documentQuery.data?.data

  const issueMutation = useIssueDocumentMutation()
  const exportMutation = useExportErpDocumentMutation()
  const updateMutation = useUpdateDocumentMutation()
  const voidMutation = useVoidDocumentMutation()

  if (!document) {
    if (documentQuery.isPending) return <DocumentDetailSkeleton />
    return (
      <PageContainer width="narrow">
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={Invoice02Icon}
            title={
              documentQuery.isError
                ? 'Não foi possível carregar o documento'
                : 'Documento não encontrado'
            }
            description={
              documentQuery.isError
                ? documentQuery.error.message
                : 'Ele pode ter sido removido ou o link está incorreto.'
            }
            actions={
              <>
                {documentQuery.isError ? (
                  <Button
                    variant="outline"
                    loading={documentQuery.isFetching}
                    onClick={() => void documentQuery.refetch()}
                  >
                    Tentar novamente
                  </Button>
                ) : null}
                <Button render={<Link to="/dashboard/finance/receivables" />}>
                  Voltar aos recebíveis
                </Button>
              </>
            }
          />
        </div>
      </PageContainer>
    )
  }

  const isDraft = document.status === 'DRAFT'
  const isVoid = document.status === 'VOID'
  const canExport =
    Boolean(financeAccess.data?.canExportFinancial) &&
    ['ISSUED', 'PAID', 'OVERDUE'].includes(document.status)
  const exported = document.exportStatus === 'EXPORTED'
  const title = documentTitle(document)

  const paidCents = document.installments
    .filter((installment) => installment.status === 'PAID')
    .reduce((sum, installment) => sum + installment.amountCents, 0)
  const openCents = document.installments
    .filter(
      (installment) =>
        installment.status === 'OPEN' || installment.status === 'OVERDUE',
    )
    .reduce((sum, installment) => sum + installment.amountCents, 0)

  const meta: PageMetaItem[] = [
    { icon: UserIcon, label: document.customerName },
    { label: document.unitName },
    {
      icon: Calendar03Icon,
      label: `Vence ${formatFinanceDate(document.dueDate)}`,
      tone: document.status === 'OVERDUE' ? 'critical' : undefined,
    },
  ]

  const exportAction: PageAction | null = canExport
    ? {
        label: exported ? 'Reenviar ao ERP' : 'Enviar ao ERP',
        icon: CloudIcon,
        onClick: () => setDialog('export'),
      }
    : null
  // One filled button: the next step of the lifecycle.
  const primaryAction = isDraft ? (
    <Button onClick={() => setDialog('issue')}>Emitir documento</Button>
  ) : canExport && !exported ? (
    <Button onClick={() => setDialog('export')}>
      <HugeiconsIcon icon={CloudIcon} />
      Enviar ao ERP
    </Button>
  ) : undefined
  const actions: PageAction[] =
    exportAction && (isDraft || exported) ? [exportAction] : []

  function closeVoid() {
    setDialog(null)
    setVoidReason('')
    setVoidTouched(false)
  }

  function confirmDialog() {
    if (!document) return
    if (dialog === 'issue') {
      issueMutation.mutate(document.id, {
        onSuccess: () => {
          toast.success('Documento emitido')
          setDialog(null)
        },
      })
    } else if (dialog === 'export') {
      exportMutation.mutate(document.id, {
        onSuccess: () => {
          toast.success('Documento enviado ao ERP')
          setDialog(null)
        },
      })
    } else if (dialog === 'void') {
      if (voidReason.trim().length < MIN_VOID_REASON) {
        setVoidTouched(true)
        return
      }
      voidMutation.mutate(
        { id: document.id, reason: voidReason.trim() },
        {
          onSuccess: () => {
            toast.success('Documento anulado')
            closeVoid()
          },
        },
      )
    }
  }

  const dialogCopy = {
    issue: {
      title: `Emitir ${title}?`,
      description:
        'O documento recebe número e suas parcelas são geradas. Depois de emitido, vencimento, desconto e itens não podem mais ser editados; só é possível anulá-lo.',
      confirm: 'Emitir documento',
      pending: issueMutation.isPending,
    },
    export: {
      title: `${exported ? 'Reenviar' : 'Enviar'} ${title} ao ERP?`,
      description: exported
        ? 'O documento já consta como enviado. Reenviar o envia de novo à integração financeira.'
        : 'O documento é enviado à integração financeira e passa a constar como enviado. Se falhar, continua na fila para nova tentativa.',
      confirm: exported ? 'Reenviar documento' : 'Enviar documento',
      pending: exportMutation.isPending,
    },
    void: {
      title: `Anular ${title}?`,
      description: `O documento passa a anulado e não pode ser reativado. Todas as parcelas são anuladas, inclusive as já recebidas${
        paidCents > 0
          ? ` (${formatFinanceMoney(paidCents, document.currency)} já recebidos serão anulados)`
          : ''
      }. As OS ficam liberadas para um novo faturamento e o motivo é registrado na auditoria.`,
      confirm: 'Anular documento',
      pending: voidMutation.isPending,
    },
  } as const
  const copy = dialog ? dialogCopy[dialog] : dialogCopy.issue

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: 'Recebíveis',
          render: <Link to="/dashboard/finance/receivables" />,
        }}
        title={
          document.documentNumber ? (
            <span className="font-mono">{title}</span>
          ) : (
            title
          )
        }
        titleAdornment={
          <span className="flex flex-wrap items-center gap-1.5">
            <BillingDocumentStatusBadge status={document.status} />
            {isDraft || isVoid ? null : (
              <ExportStatusBadge status={document.exportStatus} />
            )}
          </span>
        }
        meta={meta}
        primaryAction={primaryAction}
        actions={actions}
        menuActions={
          isVoid
            ? undefined
            : [
                {
                  label: 'Anular documento',
                  destructive: true,
                  onClick: () => setDialog('void'),
                },
              ]
        }
      />

      {isVoid ? (
        <Alert variant="warning">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Documento anulado</AlertTitle>
          <AlertDescription>
            {document.voidReason ?? 'Sem motivo registrado.'}
          </AlertDescription>
        </Alert>
      ) : null}

      <StatStrip columns={3} aria-label="Valores do documento">
        <SignalTile
          label="Total"
          value={formatFinanceMoney(document.totalCents, document.currency)}
          hint={
            document.discountCents > 0
              ? `com ${formatFinanceMoney(document.discountCents, document.currency)} de desconto`
              : `${formatNumber(document.items.length)} ${document.items.length === 1 ? 'item' : 'itens'}`
          }
        />
        <SignalTile
          label="Recebido"
          tone={paidCents > 0 ? 'ok' : 'neutral'}
          value={formatFinanceMoney(paidCents, document.currency)}
          hint={isDraft ? 'documento ainda não emitido' : 'baixas registradas'}
        />
        <SignalTile
          label="Em aberto"
          tone={
            document.status === 'OVERDUE'
              ? 'critical'
              : openCents > 0
                ? 'info'
                : 'neutral'
          }
          value={formatFinanceMoney(openCents, document.currency)}
          hint={
            document.status === 'OVERDUE'
              ? 'em atraso'
              : `vence ${formatFinanceDate(document.dueDate)}`
          }
        />
      </StatStrip>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {isDraft ? (
            <DraftAdjustments
              key={`${document.id}:${document.dueDate}:${document.discountCents}:${document.notes ?? ''}`}
              document={document}
              isSaving={updateMutation.isPending}
              onSave={(draft) =>
                updateMutation.mutate(
                  {
                    id: document.id,
                    dueDate: draft.dueDate
                      ? new Date(draft.dueDate).toISOString()
                      : undefined,
                    notes: draft.notes,
                    discountCents: draft.discountCents,
                  },
                  { onSuccess: () => toast.success('Rascunho atualizado') },
                )
              }
            />
          ) : null}

          <section aria-labelledby="doc-items" className="flex flex-col gap-2">
            <h2
              id="doc-items"
              className="flex min-h-7 items-center px-0.5 font-medium text-muted-foreground text-sm"
            >
              Itens
            </h2>
            <ValueTable label="Itens do documento" minWidth="min-w-[36rem]">
              <TableHeader>
                <TableRow>
                  <TableHead>Descrição</TableHead>
                  <TableHead>OS</TableHead>
                  <TableHead className="text-end">Qtd.</TableHead>
                  <TableHead className="text-end">Unitário</TableHead>
                  <TableHead className="text-end">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {document.items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="h-20 text-center text-muted-foreground"
                    >
                      Este documento não tem itens.
                    </TableCell>
                  </TableRow>
                ) : (
                  document.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-normal">
                        {item.description}
                      </TableCell>
                      <TableCell className="font-mono text-[0.8125rem] whitespace-nowrap">
                        {item.jobDisplayId ?? 'Manual'}
                      </TableCell>
                      <TableCell className={NUMERIC_CELL}>
                        {formatNumber(item.quantity)}
                      </TableCell>
                      <TableCell className="text-end">
                        <Money
                          cents={item.unitPriceCents}
                          currency={document.currency}
                        />
                      </TableCell>
                      <TableCell className="text-end">
                        <Money
                          cents={item.totalCents}
                          currency={document.currency}
                          className="font-medium"
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </ValueTable>
          </section>

          {isDraft ? null : (
            <section
              aria-labelledby="doc-installments"
              className="flex flex-col gap-2"
            >
              <h2
                id="doc-installments"
                className="flex min-h-7 items-center px-0.5 font-medium text-muted-foreground text-sm"
              >
                Parcelas
              </h2>
              <ValueTable
                label="Parcelas do documento"
                minWidth="min-w-[34rem]"
              >
                <TableHeader>
                  <TableRow>
                    <TableHead>Parcela</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Recebimento</TableHead>
                    <TableHead className="text-end">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {document.installments.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="h-20 text-center text-muted-foreground"
                      >
                        Sem parcelas.
                      </TableCell>
                    </TableRow>
                  ) : (
                    document.installments.map((installment) => {
                      const status = RECEIVABLE_INSTALLMENT_STATUS.parse(
                        installment.status,
                      )
                      return (
                        <TableRow key={installment.id}>
                          <TableCell className={cn(NUMERIC_CELL, 'text-start')}>
                            {installment.installmentNumber}
                          </TableCell>
                          <TableCell>
                            <StatusBadge
                              tone={installmentToneOf(installment.status)}
                            >
                              {status
                                ? RECEIVABLE_INSTALLMENT_STATUS.label(status)
                                : installment.status}
                            </StatusBadge>
                          </TableCell>
                          <TableCell className="tabular-nums whitespace-nowrap">
                            {formatFinanceDate(installment.dueDate)}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {installment.paidAt
                              ? `${formatFinanceDate(installment.paidAt)}${
                                  installment.paymentMethod
                                    ? ` · ${PAYMENT_METHOD_LABELS[installment.paymentMethod]}`
                                    : ''
                                }`
                              : '—'}
                          </TableCell>
                          <TableCell className="text-end">
                            <Money
                              cents={installment.amountCents}
                              currency={installment.currency}
                              tone={
                                installment.status === 'OVERDUE'
                                  ? 'critical'
                                  : 'neutral'
                              }
                              className="font-medium"
                            />
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </ValueTable>
            </section>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Detalhes">
            <DetailsList>
              <DetailsItem label="Cliente" icon={UserIcon}>
                {document.customerName}
              </DetailsItem>
              <DetailsItem label="Unidade">{document.unitName}</DetailsItem>
              <DetailsItem label="Status">
                <BillingDocumentStatusBadge status={document.status} />
              </DetailsItem>
              <DetailsItem label="Envio ao ERP">
                <span className="flex flex-col items-start gap-0.5">
                  <ExportStatusBadge status={document.exportStatus} />
                  {document.exportedAt ? (
                    <span className="text-muted-foreground text-xs">
                      em {formatFinanceDate(document.exportedAt)}
                    </span>
                  ) : null}
                </span>
              </DetailsItem>
              <DetailsItem label="Emissão" icon={Calendar03Icon}>
                {document.issueDate
                  ? formatFinanceDate(document.issueDate)
                  : null}
              </DetailsItem>
              <DetailsItem label="Vencimento" icon={Calendar03Icon}>
                {formatFinanceDate(document.dueDate)}
              </DetailsItem>
              <DetailsItem label="Subtotal" className="tabular-nums">
                {formatFinanceMoney(document.subtotalCents, document.currency)}
              </DetailsItem>
              <DetailsItem label="Desconto" className="tabular-nums">
                {formatFinanceMoney(document.discountCents, document.currency)}
              </DetailsItem>
              <DetailsItem label="Total" className="font-medium tabular-nums">
                {formatFinanceMoney(document.totalCents, document.currency)}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          {document.notes && !isDraft ? (
            <DetailsSection title="Observações">
              <Panel className="p-3.5 text-pretty text-sm">
                {document.notes}
              </Panel>
            </DetailsSection>
          ) : null}

          <DetailsSection title="Histórico">
            <Panel className="p-4">
              <DocumentTimeline
                audit={document.audit}
                receipts={document.receipts}
                currency={document.currency}
              />
            </Panel>
          </DetailsSection>
        </aside>
      </div>

      <ConfirmActionDialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (open) return
          if (dialog === 'void') closeVoid()
          else setDialog(null)
        }}
        title={copy.title}
        description={copy.description}
        confirmLabel={copy.confirm}
        destructive={dialog === 'void'}
        pending={copy.pending}
        onConfirm={confirmDialog}
        finalFocus={() => pageHeaderFocusTarget()}
      >
        {dialog === 'void' ? (
          <Field
            label="Motivo da anulação"
            description="Obrigatório: fica registrado na auditoria do documento."
            error={
              voidTouched && voidReason.trim().length < MIN_VOID_REASON
                ? 'Descreva o motivo (mínimo de 3 caracteres).'
                : undefined
            }
          >
            <Textarea
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="Ex.: documento emitido em duplicidade"
            />
          </Field>
        ) : null}
      </ConfirmActionDialog>
    </PageContainer>
  )
}

function DraftAdjustments({
  document,
  isSaving,
  onSave,
}: {
  document: BillingDocumentDetails
  isSaving: boolean
  onSave: (draft: {
    dueDate: string
    discountCents: number
    notes: string
  }) => void
}) {
  const initialDueDate = dateOnlyToInputValue(document.dueDate)
  const [dueDate, setDueDate] = useState(initialDueDate)
  const [discountCents, setDiscountCents] = useState(document.discountCents)
  const [discountValid, setDiscountValid] = useState(true)
  const [notes, setNotes] = useState(document.notes ?? '')
  const dirty =
    dueDate !== initialDueDate ||
    discountCents !== document.discountCents ||
    notes.trim() !== (document.notes ?? '').trim()

  return (
    <form
      aria-labelledby="draft-adjustments"
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        onSave({ dueDate, discountCents, notes })
      }}
    >
      <div className="flex flex-col gap-0.5 px-0.5">
        <h2
          id="draft-adjustments"
          className="font-medium text-muted-foreground text-sm"
        >
          Ajustes do rascunho
        </h2>
        <p className="text-muted-foreground text-xs">
          Vencimento, desconto e observações só podem mudar até a emissão.
        </p>
      </div>
      <Panel className="flex flex-col gap-5 p-4 sm:p-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Vencimento">
            <Input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </Field>
          <Field label="Desconto">
            <CurrencyInput
              valueCents={discountCents}
              onValueChange={setDiscountCents}
              onValidityChange={setDiscountValid}
              currency={document.currency}
            />
          </Field>
        </div>
        <Field label="Observações">
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
      </Panel>
      <FormActions
        sticky={false}
        className="border-t-0 bg-transparent px-0 py-0 backdrop-blur-none"
        submitLabel="Salvar rascunho"
        pending={isSaving}
        submitDisabled={!dirty || !discountValid}
        status={dirty ? 'Alterações não salvas' : undefined}
      />
    </form>
  )
}
