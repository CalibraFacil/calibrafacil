import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  CalendarDaysIcon,
  CloudIcon,
  FileCodeIcon,
  FileDownIcon,
  FileMinusIcon,
  ReceiptTextIcon,
  TriangleAlertIcon,
  UserIcon,
} from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { RECEIVABLE_INSTALLMENT_STATUS } from '@calibra-facil/shared'
import { dateOnlyToInputValue } from '@calibra-facil/shared/calendar-date'
import { formatNumber } from '@calibra-facil/shared/format'
import { einvoiceFormatsForCountry } from '@calibra-facil/einvoice/codes'

import { useFinanceAccess } from '@/hooks/use-finance-access'
import { useCountryModuleEnabled } from '@/hooks/use-lab-country'
import {
  BillingDocumentStatusBadge,
  ExportStatusBadge,
} from '@/features/finance/components/finance-status-badges'
import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import {
  Money,
  billingDocumentLabel,
  installmentToneOf,
} from '@/features/finance/finance-display'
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
import { useFinanceDocumentDetailData } from '@/features/finance/queries'
import {
  useDocumentPdfMutation,
  useExportErpDocumentMutation,
  useIssueDocumentMutation,
  useUpdateDocumentMutation,
  useVoidDocumentMutation,
} from '@/features/finance/mutations'
import {
  FrozenTaxDetails,
  ItemTaxCell,
  TaxTotalsItems,
  TaxWarningsAlert,
} from '@/features/finance/components/document-taxes'
import { hasTaxSystem, taxTreatmentLabel } from '@/features/finance/tax-display'
import { RecordTimeline } from '@calibra-facil/ui/record-timeline'
import { documentActivityEntries } from '@/features/finance/document-activity'
import { NfseSection } from '@/features/nfse/nfse-section'
import { EInvoiceDialog } from '@/features/finance/components/einvoice-dialog'
import { EInvoiceDeliverySection } from '@/features/finance/einvoice-delivery/delivery-section'
import { CreateCreditNoteDialog } from '@/features/finance/credit-notes/create-credit-note-dialog'
import { DocumentCreditSection } from '@/features/finance/credit-notes/document-credit-section'
import { useDocumentCredit } from '@/features/finance/credit-notes/queries'
import { paymentMethodLabel } from '@/features/finance/payment-methods'
import type { BillingDocumentDetails } from '@/features/finance/types'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import { NUMERIC_CELL, ValueTable } from '@/shared/value-table'
import { EmptyValue } from '@calibra-facil/ui/table-cells'

type DialogKind = 'issue' | 'export' | 'void'

const MIN_VOID_REASON = 3

function documentTitle(document: BillingDocumentDetails) {
  return billingDocumentLabel(document)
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
  const nfseEnabled = useCountryModuleEnabled('nfse')
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidTouched, setVoidTouched] = useState(false)
  const [einvoiceOpen, setEInvoiceOpen] = useState(false)
  const [creditOpen, setCreditOpen] = useState(false)

  const documentQuery = useFinanceDocumentDetailData(id)
  const document = documentQuery.data?.data
  const creditQuery = useDocumentCredit(
    document?.id ?? 0,
    Boolean(document) && document?.status !== 'DRAFT',
  )
  const credit = creditQuery.data?.data

  const issueMutation = useIssueDocumentMutation()
  const exportMutation = useExportErpDocumentMutation()
  const updateMutation = useUpdateDocumentMutation()
  const voidMutation = useVoidDocumentMutation()
  const pdfMutation = useDocumentPdfMutation()

  if (!document) {
    if (documentQuery.isPending) return <DocumentDetailSkeleton />
    return (
      <PageContainer width="narrow">
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={ReceiptTextIcon}
            title={
              documentQuery.isError
                ? t`Não foi possível carregar o documento`
                : t`Documento não encontrado`
            }
            description={
              documentQuery.isError
                ? documentQuery.error.message
                : t`Ele pode ter sido removido ou o link está incorreto.`
            }
            actions={
              <>
                {documentQuery.isError ? (
                  <Button
                    variant="outline"
                    loading={documentQuery.isFetching}
                    onClick={() => void documentQuery.refetch()}
                  >
                    {t`Tentar novamente`}
                  </Button>
                ) : null}
                <Button render={<Link to="/dashboard/finance/receivables" />}>
                  {t`Voltar aos recebíveis`}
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

  const dueOn = formatFinanceDate(document.dueDate)
  const itemCount = document.items.length
  const paidAmount = formatFinanceMoney(paidCents, document.currency)
  const discountAmount = formatFinanceMoney(
    document.discountCents,
    document.currency,
  )
  const exportedOn = document.exportedAt
    ? formatFinanceDate(document.exportedAt)
    : ''
  const meta: PageMetaItem[] = [
    { icon: UserIcon, label: document.customerName },
    { label: document.unitName },
    {
      icon: CalendarDaysIcon,
      label: t`Vence ${dueOn}`,
      tone: document.status === 'OVERDUE' ? 'critical' : undefined,
    },
  ]

  const exportAction: PageAction | null = canExport
    ? {
        label: exported ? t`Reenviar ao ERP` : t`Enviar ao ERP`,
        icon: CloudIcon,
        onClick: () => setDialog('export'),
      }
    : null
  const primaryAction = isDraft ? (
    <Button onClick={() => setDialog('issue')}>{t`Emitir documento`}</Button>
  ) : canExport && !exported ? (
    <Button onClick={() => setDialog('export')}>
      <CloudIcon />
      {t`Enviar ao ERP`}
    </Button>
  ) : undefined
  const pdfAction: PageAction = {
    label: t`Baixar PDF`,
    icon: FileDownIcon,
    onClick: () => pdfMutation.mutate(document.id),
  }
  const offersEInvoice =
    einvoiceFormatsForCountry(document.sellerCountry).length > 0
  const einvoiceAction: PageAction | null =
    offersEInvoice && ['ISSUED', 'PAID', 'OVERDUE'].includes(document.status)
      ? {
          label: t`Baixar fatura eletrônica`,
          icon: FileCodeIcon,
          onClick: () => setEInvoiceOpen(true),
        }
      : null
  const creditAction: PageAction | null =
    credit?.creditable && financeAccess.data?.canManageFinancial
      ? {
          label:
            credit.rule.allowed && credit.rule.instrument === 'credit_statement'
              ? t`Emitir documento de crédito`
              : t`Emitir nota de crédito`,
          icon: FileMinusIcon,
          onClick: () => setCreditOpen(true),
        }
      : null
  const actions: PageAction[] = [
    pdfAction,
    ...(einvoiceAction ? [einvoiceAction] : []),
    ...(creditAction ? [creditAction] : []),
    ...(exportAction && (isDraft || exported) ? [exportAction] : []),
  ]
  const showTaxes = hasTaxSystem(document)
  const itemColumns = showTaxes ? 6 : 5
  const taxAmount = formatFinanceMoney(document.taxCents, document.currency)
  const resetTaxesAction =
    isDraft && showTaxes
      ? [
          {
            label: t`Reaplicar impostos padrão`,
            onClick: () =>
              updateMutation.mutate(
                {
                  id: document.id,
                  discountCents: document.discountCents,
                  resetTaxes: true,
                },
                {
                  onSuccess: () =>
                    toast.success(t`Impostos padrão reaplicados`),
                },
              ),
          },
        ]
      : []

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
          toast.success(t`Documento emitido`)
          setDialog(null)
        },
      })
    } else if (dialog === 'export') {
      exportMutation.mutate(document.id, {
        onSuccess: () => {
          toast.success(t`Documento enviado ao ERP`)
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
            toast.success(t`Documento anulado`)
            closeVoid()
          },
        },
      )
    }
  }

  const dialogCopy = {
    issue: {
      title: t`Emitir ${title}?`,
      description: t`O documento recebe número e suas parcelas são geradas. Depois de emitido, vencimento, desconto e itens não podem mais ser editados; só é possível anulá-lo.`,
      confirm: t`Emitir documento`,
      pending: issueMutation.isPending,
    },
    export: {
      title: exported
        ? t`Reenviar ${title} ao ERP?`
        : t`Enviar ${title} ao ERP?`,
      description: exported
        ? t`O documento já consta como enviado. Reenviar o envia de novo à integração financeira.`
        : t`O documento é enviado à integração financeira e passa a constar como enviado. Se falhar, continua na fila para nova tentativa.`,
      confirm: exported ? t`Reenviar documento` : t`Enviar documento`,
      pending: exportMutation.isPending,
    },
    void: {
      title: t`Anular ${title}?`,
      description:
        paidCents > 0
          ? t`O documento passa a anulado e não pode ser reativado. Todas as parcelas são anuladas, inclusive as já recebidas (${paidAmount} já recebidos serão anulados). As OS ficam liberadas para um novo faturamento e o motivo é registrado na auditoria.`
          : t`O documento passa a anulado e não pode ser reativado. Todas as parcelas são anuladas, inclusive as já recebidas. As OS ficam liberadas para um novo faturamento e o motivo é registrado na auditoria.`,
      confirm: t`Anular documento`,
      pending: voidMutation.isPending,
    },
  } as const
  const copy = dialog ? dialogCopy[dialog] : dialogCopy.issue

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Recebíveis`,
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
                ...resetTaxesAction,
                {
                  label: t`Anular documento`,
                  destructive: true,
                  onClick: () => setDialog('void'),
                },
              ]
        }
      />

      {isVoid ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>{t`Documento anulado`}</AlertTitle>
          <AlertDescription>
            {document.voidReason ?? t`Sem motivo registrado.`}
          </AlertDescription>
        </Alert>
      ) : null}

      {isDraft ? <TaxWarningsAlert document={document} /> : null}

      <StatStrip columns={3} aria-label={t`Valores do documento`}>
        <SignalTile
          label={t`Total`}
          value={formatFinanceMoney(document.totalCents, document.currency)}
          hint={
            document.taxCents > 0
              ? t`com ${taxAmount} de impostos`
              : document.discountCents > 0
                ? t`com ${discountAmount} de desconto`
                : plural(itemCount, {
                    0: '0 itens',
                    one: '# item',
                    other: '# itens',
                  })
          }
        />
        <SignalTile
          label={t`Recebido`}
          tone={paidCents > 0 ? 'ok' : 'neutral'}
          value={formatFinanceMoney(paidCents, document.currency)}
          hint={
            isDraft ? t`documento ainda não emitido` : t`baixas registradas`
          }
        />
        <SignalTile
          label={t`Em aberto`}
          tone={
            document.status === 'OVERDUE'
              ? 'critical'
              : openCents > 0
                ? 'info'
                : 'neutral'
          }
          value={formatFinanceMoney(openCents, document.currency)}
          hint={
            document.status === 'OVERDUE' ? t`em atraso` : t`vence ${dueOn}`
          }
        />
      </StatStrip>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {isDraft ? (
            <DraftAdjustments
              key={`${document.id}:${document.dueDate}:${document.discountCents}:${document.notes ?? ''}:${document.taxCurrencyRate ?? ''}:${document.buyerReference ?? ''}:${document.purchaseOrderReference ?? ''}`}
              document={document}
              showReferences={offersEInvoice}
              isSaving={updateMutation.isPending}
              onSave={(draft) =>
                updateMutation.mutate(
                  {
                    id: document.id,
                    dueDate: draft.dueDate || undefined,
                    notes: draft.notes,
                    discountCents: draft.discountCents,
                    ...(offersEInvoice
                      ? {
                          buyerReference: draft.buyerReference.trim() || null,
                          purchaseOrderReference:
                            draft.purchaseOrderReference.trim() || null,
                        }
                      : {}),
                    ...(document.taxCurrency
                      ? {
                          taxCurrencyRate: draft.taxCurrencyRate.trim() || null,
                          taxCurrencyRateSource:
                            draft.taxCurrencyRateSource.trim() || null,
                        }
                      : {}),
                  },
                  { onSuccess: () => toast.success(t`Rascunho atualizado`) },
                )
              }
            />
          ) : null}

          <section aria-labelledby="doc-items" className="flex flex-col gap-2">
            <h2
              id="doc-items"
              className="flex min-h-7 items-center px-0.5 font-medium text-muted-foreground text-sm"
            >
              {t`Itens`}
            </h2>
            <ValueTable label={t`Itens do documento`} minWidth="min-w-[36rem]">
              <TableHeader>
                <TableRow>
                  <TableHead>{t`Descrição`}</TableHead>
                  <TableHead>{t`Calibração`}</TableHead>
                  <TableHead numeric>{t`Qtd.`}</TableHead>
                  <TableHead numeric>{t`Unitário`}</TableHead>
                  {showTaxes ? <TableHead>{t`Imposto`}</TableHead> : null}
                  <TableHead numeric>{t`Total`}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {document.items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={itemColumns}
                      className="h-20 text-center text-muted-foreground"
                    >
                      {t`Este documento não tem itens.`}
                    </TableCell>
                  </TableRow>
                ) : (
                  document.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell wrap>{item.description}</TableCell>
                      <TableCell className="font-mono">
                        {item.jobDisplayId ?? t`Manual`}
                      </TableCell>
                      <TableCell numeric className={NUMERIC_CELL}>
                        {formatNumber(item.quantity)}
                      </TableCell>
                      <TableCell numeric>
                        <Money
                          cents={item.unitPriceCents}
                          currency={document.currency}
                        />
                      </TableCell>
                      {showTaxes ? (
                        <TableCell wrap>
                          <ItemTaxCell
                            document={document}
                            item={item}
                            pending={updateMutation.isPending}
                            onChange={(code) =>
                              updateMutation.mutate(
                                {
                                  id: document.id,
                                  discountCents: document.discountCents,
                                  items: [
                                    {
                                      id: item.id,
                                      description: item.description,
                                      quantity: item.quantity,
                                      unitPriceCents: item.unitPriceCents,
                                      taxes: code.lines.map((line) => ({
                                        taxType: line.taxType,
                                        category: line.category,
                                        ratePercent: line.ratePercent,
                                        jurisdiction: line.jurisdiction,
                                        exemptionReasonCode:
                                          line.exemptionReasonCode,
                                        exemptionText: line.exemptionText,
                                      })),
                                    },
                                  ],
                                },
                                {
                                  onSuccess: () =>
                                    toast.success(
                                      t`Imposto do item atualizado`,
                                    ),
                                },
                              )
                            }
                          />
                        </TableCell>
                      ) : null}
                      <TableCell numeric>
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
                {t`Parcelas`}
              </h2>
              <ValueTable
                label={t`Parcelas do documento`}
                minWidth="min-w-[34rem]"
              >
                <TableHeader>
                  <TableRow>
                    <TableHead>{t`Parcela`}</TableHead>
                    <TableHead>{t`Status`}</TableHead>
                    <TableHead>{t`Vencimento`}</TableHead>
                    <TableHead>{t`Recebimento`}</TableHead>
                    <TableHead numeric>{t`Valor`}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {document.installments.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="h-20 text-center text-muted-foreground"
                      >
                        {t`Sem parcelas.`}
                      </TableCell>
                    </TableRow>
                  ) : (
                    document.installments.map((installment) => {
                      const status = RECEIVABLE_INSTALLMENT_STATUS.parse(
                        installment.status,
                      )
                      return (
                        <TableRow key={installment.id}>
                          <TableCell className={NUMERIC_CELL}>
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
                          <TableCell>
                            {formatFinanceDate(installment.dueDate)}
                          </TableCell>
                          <TableCell
                            empty={t`Não recebida`}
                            className="text-muted-foreground"
                          >
                            {installment.paidAt ? (
                              `${formatFinanceDate(installment.paidAt)}${
                                installment.paymentMethod
                                  ? ` · ${paymentMethodLabel(installment.paymentMethod)}`
                                  : ''
                              }`
                            ) : (
                              <EmptyValue />
                            )}
                          </TableCell>
                          <TableCell numeric>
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

          {credit && !isDraft ? (
            <DocumentCreditSection credit={credit} />
          ) : null}

          {isDraft ? null : (
            <EInvoiceDeliverySection
              target={{ kind: 'document', id: document.id }}
              title={title}
              canSend={Boolean(financeAccess.data?.canExportFinancial)}
              onOpenEInvoice={
                offersEInvoice ? () => setEInvoiceOpen(true) : undefined
              }
            />
          )}

          {isDraft || isVoid || !nfseEnabled ? null : (
            <NfseSection
              billingDocumentId={document.id}
              currency={document.currency}
              canManage={Boolean(financeAccess.data?.canManageFinancial)}
              customerId={document.customerId}
              customerName={document.customerName}
            />
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title={t`Detalhes`}>
            <DetailsList>
              <DetailsItem label={t`Cliente`} icon={UserIcon}>
                {document.customerName}
              </DetailsItem>
              <DetailsItem
                label={t({ message: 'Unidade', context: 'organization unit' })}
              >
                {document.unitName}
              </DetailsItem>
              <DetailsItem label={t`Status`}>
                <BillingDocumentStatusBadge status={document.status} />
              </DetailsItem>
              <DetailsItem label={t`Envio ao ERP`}>
                <span className="flex flex-col items-start gap-0.5">
                  <ExportStatusBadge status={document.exportStatus} />
                  {document.exportedAt ? (
                    <span className="text-muted-foreground text-xs">
                      {t`em ${exportedOn}`}
                    </span>
                  ) : null}
                </span>
              </DetailsItem>
              <DetailsItem label={t`Emissão`} icon={CalendarDaysIcon}>
                {document.issueDate
                  ? formatFinanceDate(document.issueDate)
                  : null}
              </DetailsItem>
              <DetailsItem label={t`Vencimento`} icon={CalendarDaysIcon}>
                {formatFinanceDate(document.dueDate)}
              </DetailsItem>
              <DetailsItem label={t`Subtotal`} className="tabular-nums">
                {formatFinanceMoney(document.subtotalCents, document.currency)}
              </DetailsItem>
              <DetailsItem label={t`Desconto`} className="tabular-nums">
                {formatFinanceMoney(document.discountCents, document.currency)}
              </DetailsItem>
              {showTaxes ? (
                <DetailsItem label={t`Tratamento fiscal`}>
                  {taxTreatmentLabel(document.taxTreatment)}
                </DetailsItem>
              ) : null}
              <TaxTotalsItems document={document} />
              {document.buyerReference ? (
                <DetailsItem label={t`Referência do comprador`}>
                  <span className="font-mono">{document.buyerReference}</span>
                </DetailsItem>
              ) : null}
              {document.purchaseOrderReference ? (
                <DetailsItem label={t`Pedido de compra`}>
                  <span className="font-mono">
                    {document.purchaseOrderReference}
                  </span>
                </DetailsItem>
              ) : null}
              <DetailsItem
                label={t`Total`}
                className="font-medium tabular-nums"
              >
                {formatFinanceMoney(document.totalCents, document.currency)}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          {isDraft ? null : <FrozenTaxDetails document={document} />}

          {document.notes && !isDraft ? (
            <DetailsSection title={t`Observações`}>
              <Panel className="p-3.5 text-pretty text-sm">
                {document.notes}
              </Panel>
            </DetailsSection>
          ) : null}

          <RecordTimeline
            label={t`Histórico do documento`}
            entries={documentActivityEntries({
              audit: document.audit,
              receipts: document.receipts,
              currency: document.currency,
            })}
            className="border-t pt-6"
          />
        </aside>
      </div>

      {einvoiceOpen ? (
        <EInvoiceDialog
          target={{ kind: 'document', id: document.id }}
          title={title}
          onClose={() => setEInvoiceOpen(false)}
        />
      ) : null}

      {creditOpen && credit ? (
        <CreateCreditNoteDialog
          credit={credit}
          documentTitle={title}
          onClose={() => setCreditOpen(false)}
        />
      ) : null}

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
            label={t`Motivo da anulação`}
            description={t`Obrigatório: fica registrado na auditoria do documento.`}
            error={
              voidTouched && voidReason.trim().length < MIN_VOID_REASON
                ? t`Descreva o motivo (mínimo de 3 caracteres).`
                : undefined
            }
          >
            <Textarea
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder={t`Ex.: documento emitido em duplicidade`}
            />
          </Field>
        ) : null}
      </ConfirmActionDialog>
    </PageContainer>
  )
}

function DraftAdjustments({
  document,
  showReferences,
  isSaving,
  onSave,
}: {
  document: BillingDocumentDetails
  showReferences: boolean
  isSaving: boolean
  onSave: (draft: {
    dueDate: string
    discountCents: number
    notes: string
    taxCurrencyRate: string
    taxCurrencyRateSource: string
    buyerReference: string
    purchaseOrderReference: string
  }) => void
}) {
  const initialDueDate = dateOnlyToInputValue(document.dueDate)
  const [dueDate, setDueDate] = useState(initialDueDate)
  const [discountCents, setDiscountCents] = useState(document.discountCents)
  const [discountValid, setDiscountValid] = useState(true)
  const [notes, setNotes] = useState(document.notes ?? '')
  const [taxCurrencyRate, setTaxCurrencyRate] = useState(
    document.taxCurrencyRate ?? '',
  )
  const [taxCurrencyRateSource, setTaxCurrencyRateSource] = useState(
    document.taxCurrencyRateSource ?? '',
  )
  const [buyerReference, setBuyerReference] = useState(
    document.buyerReference ?? '',
  )
  const [purchaseOrderReference, setPurchaseOrderReference] = useState(
    document.purchaseOrderReference ?? '',
  )
  const taxCurrency = document.taxCurrency
  const dirty =
    buyerReference.trim() !== (document.buyerReference ?? '') ||
    purchaseOrderReference.trim() !== (document.purchaseOrderReference ?? '') ||
    dueDate !== initialDueDate ||
    discountCents !== document.discountCents ||
    notes.trim() !== (document.notes ?? '').trim() ||
    taxCurrencyRate.trim() !== (document.taxCurrencyRate ?? '') ||
    taxCurrencyRateSource.trim() !== (document.taxCurrencyRateSource ?? '')

  return (
    <form
      aria-labelledby="draft-adjustments"
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        onSave({
          dueDate,
          discountCents,
          notes,
          taxCurrencyRate,
          taxCurrencyRateSource,
          buyerReference,
          purchaseOrderReference,
        })
      }}
    >
      <div className="flex flex-col gap-0.5 px-0.5">
        <h2
          id="draft-adjustments"
          className="font-medium text-muted-foreground text-sm"
        >
          {t`Ajustes do rascunho`}
        </h2>
        <p className="text-muted-foreground text-xs">
          {t`Vencimento, desconto e observações só podem mudar até a emissão.`}
        </p>
      </div>
      <Panel className="flex flex-col gap-5 p-4 sm:p-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t`Vencimento`}>
            <Input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </Field>
          <Field label={t`Desconto`}>
            <CurrencyInput
              valueCents={discountCents}
              onValueChange={setDiscountCents}
              onValidityChange={setDiscountValid}
              currency={document.currency}
            />
          </Field>
        </div>
        {taxCurrency ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label={t`Câmbio para ${taxCurrency}`}
              description={t`Quantas unidades de ${taxCurrency} vale 1 unidade da moeda do documento. O total do imposto também sai nessa moeda.`}
            >
              <Input
                inputMode="decimal"
                value={taxCurrencyRate}
                onChange={(event) => setTaxCurrencyRate(event.target.value)}
              />
            </Field>
            <Field label={t`Fonte do câmbio`}>
              <Input
                value={taxCurrencyRateSource}
                placeholder={t`Ex.: taxa publicada pelo fisco no período`}
                onChange={(event) =>
                  setTaxCurrencyRateSource(event.target.value)
                }
              />
            </Field>
          </div>
        ) : null}
        {showReferences ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label={t`Referência do comprador`}
              description={t`A referência que o cliente pediu para constar. Vazio usa a do cadastro do cliente.`}
            >
              <Input
                value={buyerReference}
                onChange={(event) => setBuyerReference(event.target.value)}
              />
            </Field>
            <Field label={t`Pedido de compra`}>
              <Input
                value={purchaseOrderReference}
                onChange={(event) =>
                  setPurchaseOrderReference(event.target.value)
                }
              />
            </Field>
          </div>
        ) : null}
        <Field label={t`Observações`}>
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
      </Panel>
      <FormActions
        sticky={false}
        className="border-t-0 bg-transparent px-0 py-0 backdrop-blur-none"
        submitLabel={t`Salvar rascunho`}
        pending={isSaving}
        submitDisabled={!dirty || !discountValid}
        status={dirty ? t`Alterações não salvas` : undefined}
      />
    </form>
  )
}
