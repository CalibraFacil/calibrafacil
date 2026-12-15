import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  CalendarDaysIcon,
  FileCodeIcon,
  FileDownIcon,
  FileMinusIcon,
  InfoIcon,
  TriangleAlertIcon,
  UserIcon,
} from 'lucide-react'
import { t } from '@lingui/core/macro'
import { formatNumber } from '@calibra-facil/shared/format'
import { einvoiceFormatsForCountry } from '@calibra-facil/einvoice/codes'
import type { CreditNoteDetails } from '@calibra-facil/contracts'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Field } from '@calibra-facil/ui/field'
import { PageContainer } from '@calibra-facil/ui/page-container'
import {
  PageHeader,
  type PageAction,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { RecordTimeline } from '@calibra-facil/ui/record-timeline'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useFinanceAccess } from '@/hooks/use-finance-access'
import { EInvoiceDeliverySection } from '@/features/finance/einvoice-delivery/delivery-section'
import { CreditNoteStatusBadge } from '@/features/finance/components/finance-status-badges'
import { EInvoiceDialog } from '@/features/finance/components/einvoice-dialog'
import { Money } from '@/features/finance/finance-display'
import { taxTreatmentLabel } from '@/features/finance/tax-display'
import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import { NUMERIC_CELL, ValueTable } from '@/shared/value-table'

import {
  canVoidCreditNote,
  creditInstrumentLabel,
  creditNoteReasonLabel,
  creditNoteTitle,
  creditStatementText,
  creditVoidBlockedText,
} from './credit-note-display'
import { creditNoteActivityEntries } from './credit-note-activity'
import {
  useCreditNotePdfMutation,
  useIssueCreditNoteMutation,
  useVoidCreditNoteMutation,
} from './mutations'
import { useCreditNoteDetail } from './queries'

const MIN_REASON = 3

type DialogKind = 'issue' | 'void'

function DetailSkeleton() {
  return (
    <PageContainer aria-busy="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    </PageContainer>
  )
}

function CreditLinesTable({ creditNote }: { creditNote: CreditNoteDetails }) {
  return (
    <ValueTable label={t`Linhas creditadas`} minWidth="min-w-[34rem]">
      <TableHeader>
        <TableRow>
          <TableHead>{t`Descrição`}</TableHead>
          <TableHead numeric>{t`Qtd.`}</TableHead>
          <TableHead numeric>{t`Unitário`}</TableHead>
          <TableHead numeric>{t`Imposto`}</TableHead>
          <TableHead numeric>{t`Total`}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {creditNote.items.map((item) => (
          <TableRow key={item.id}>
            <TableCell wrap>{item.description}</TableCell>
            <TableCell numeric className={NUMERIC_CELL}>
              {formatNumber(item.quantity)}
            </TableCell>
            <TableCell numeric>
              <Money
                cents={item.unitPriceCents}
                currency={creditNote.currency}
              />
            </TableCell>
            <TableCell numeric>
              <Money
                cents={item.taxes.reduce((sum, tax) => sum + tax.taxCents, 0)}
                currency={creditNote.currency}
              />
            </TableCell>
            <TableCell numeric>
              <Money
                cents={item.totalCents}
                currency={creditNote.currency}
                className="font-medium"
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ValueTable>
  )
}

export function CreditNoteDetailPage({ id }: { id: string }) {
  const financeAccess = useFinanceAccess()
  const query = useCreditNoteDetail(id)
  const creditNote = query.data?.data
  const issueMutation = useIssueCreditNoteMutation()
  const voidMutation = useVoidCreditNoteMutation()
  const pdfMutation = useCreditNotePdfMutation()
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidTouched, setVoidTouched] = useState(false)
  const [einvoiceOpen, setEInvoiceOpen] = useState(false)

  if (!creditNote) {
    if (query.isPending) return <DetailSkeleton />
    return (
      <PageContainer width="narrow">
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={FileMinusIcon}
            title={
              query.isError
                ? t`Não foi possível carregar a nota de crédito`
                : t`Nota de crédito não encontrada`
            }
            description={
              query.isError
                ? query.error.message
                : t`Ela pode ter sido removida ou o link está incorreto.`
            }
            actions={
              <Button render={<Link to="/dashboard/finance/credit-notes" />}>
                {t`Voltar às notas de crédito`}
              </Button>
            }
          />
        </div>
      </PageContainer>
    )
  }

  const canManage = Boolean(financeAccess.data?.canManageFinancial)
  const isDraft = creditNote.status === 'DRAFT'
  const isIssued = creditNote.status === 'ISSUED'
  const isVoid = creditNote.status === 'VOID'
  const title = creditNoteTitle(creditNote)
  const statement = creditNote.instrument === 'credit_statement'
  const voidable = canVoidCreditNote(creditNote)
  const originalNumber = creditNote.document.documentNumber ?? ''
  const series = creditNote.rule.allowed ? creditNote.rule.series : ''
  const offersEInvoice =
    isIssued && einvoiceFormatsForCountry(creditNote.sellerCountry).length > 0

  const meta: PageMetaItem[] = [
    { icon: UserIcon, label: creditNote.customerName },
    { label: creditNote.unitName },
    ...(creditNote.issueDate
      ? [
          {
            icon: CalendarDaysIcon,
            label: formatFinanceDate(creditNote.issueDate),
          },
        ]
      : []),
  ]
  const actions: PageAction[] = [
    {
      label: t`Baixar PDF`,
      icon: FileDownIcon,
      onClick: () => pdfMutation.mutate(creditNote.id),
    },
    ...(offersEInvoice
      ? [
          {
            label: t`Baixar nota de crédito eletrônica`,
            icon: FileCodeIcon,
            onClick: () => setEInvoiceOpen(true),
          },
        ]
      : []),
  ]
  const primaryAction =
    isDraft && canManage ? (
      <Button onClick={() => setDialog('issue')}>
        {statement ? t`Emitir documento de crédito` : t`Emitir nota de crédito`}
      </Button>
    ) : undefined
  const menuActions =
    canManage && voidable
      ? [
          {
            label: isDraft ? t`Descartar rascunho` : t`Anular nota de crédito`,
            destructive: true,
            onClick: () => setDialog('void'),
          },
        ]
      : undefined

  function closeDialog() {
    setDialog(null)
    setVoidReason('')
    setVoidTouched(false)
  }

  function confirm() {
    if (!creditNote) return
    if (dialog === 'issue') {
      issueMutation.mutate(creditNote.id, {
        onSuccess: () => {
          toast.success(t`Nota de crédito emitida`)
          closeDialog()
        },
      })
      return
    }
    if (voidReason.trim().length < MIN_REASON) {
      setVoidTouched(true)
      return
    }
    voidMutation.mutate(
      { id: creditNote.id, reason: voidReason.trim() },
      {
        onSuccess: () => {
          toast.success(
            isDraft ? t`Rascunho descartado` : t`Nota de crédito anulada`,
          )
          closeDialog()
        },
      },
    )
  }

  const total = formatFinanceMoney(creditNote.totalCents, creditNote.currency)
  const dialogCopy =
    dialog === 'void'
      ? {
          title: isDraft ? t`Descartar ${title}?` : t`Anular ${title}?`,
          description: isDraft
            ? t`O rascunho deixa de contar no saldo do documento de origem e não pode ser recuperado. O motivo fica no histórico.`
            : t`A nota de crédito passa a anulada e o valor volta a ser devido no documento de origem. O número continua usado na série e o motivo fica no histórico.`,
          confirm: isDraft ? t`Descartar rascunho` : t`Anular nota de crédito`,
          pending: voidMutation.isPending,
        }
      : {
          title: statement
            ? t`Emitir documento de crédito de ${total}?`
            : t`Emitir nota de crédito de ${total}?`,
          description: t`Recebe o próximo número da série ${series} e não pode mais ser editada. O cliente passa a ter ${total} de crédito sobre ${originalNumber}.`,
          confirm: statement
            ? t`Emitir documento de crédito`
            : t`Emitir nota de crédito`,
          pending: issueMutation.isPending,
        }

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Notas de crédito`,
          render: <Link to="/dashboard/finance/credit-notes" />,
        }}
        title={
          creditNote.creditNoteNumber ? (
            <span className="font-mono">{title}</span>
          ) : (
            title
          )
        }
        titleAdornment={<CreditNoteStatusBadge status={creditNote.status} />}
        meta={meta}
        primaryAction={primaryAction}
        actions={actions}
        menuActions={menuActions}
      />

      {isDraft ? (
        <Alert variant="info">
          <InfoIcon />
          <AlertTitle>{t`Rascunho: revise e emita`}</AlertTitle>
          <AlertDescription>
            {t`As linhas e os impostos abaixo seguem ${originalNumber}. Ao emitir, a nota recebe o número da série ${series} e passa a valer como crédito ao cliente.`}
          </AlertDescription>
        </Alert>
      ) : null}
      {isVoid ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>
            {creditNote.creditNoteNumber
              ? t`Nota de crédito anulada`
              : t`Rascunho descartado`}
          </AlertTitle>
          <AlertDescription>
            {creditNote.voidReason ?? t`Sem motivo registrado.`}
          </AlertDescription>
        </Alert>
      ) : null}
      {statement && !isVoid ? (
        <Alert variant="info">
          <InfoIcon />
          <AlertDescription>{creditStatementText()}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section
            aria-labelledby="credit-lines"
            className="flex flex-col gap-2"
          >
            <h2
              id="credit-lines"
              className="flex min-h-7 items-center px-0.5 font-medium text-muted-foreground text-sm"
            >
              {t`Linhas creditadas`}
            </h2>
            <CreditLinesTable creditNote={creditNote} />
          </section>

          <DetailsSection title={t`Motivo`}>
            <Panel className="flex flex-col gap-1 p-3.5 text-pretty text-sm">
              <span className="font-medium">
                {creditNoteReasonLabel(creditNote.reasonCode)}
              </span>
              <span>{creditNote.reason}</span>
            </Panel>
          </DetailsSection>

          {isIssued && !voidable && canManage ? (
            <p className="px-0.5 text-muted-foreground text-xs">
              {creditVoidBlockedText()}
            </p>
          ) : null}

          {isIssued && !statement ? (
            <EInvoiceDeliverySection
              target={{ kind: 'creditNote', id: creditNote.id }}
              title={title}
              canSend={Boolean(financeAccess.data?.canExportFinancial)}
            />
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title={t`Detalhes`}>
            <DetailsList>
              <DetailsItem label={t`Documento de origem`}>
                <Link
                  to="/dashboard/finance/documents/$id"
                  params={{ id: creditNote.document.publicId }}
                  className="font-mono hover:underline"
                >
                  {originalNumber}
                </Link>
              </DetailsItem>
              <DetailsItem label={t`Tipo`}>
                {creditInstrumentLabel(creditNote.instrument)}
              </DetailsItem>
              <DetailsItem label={t`Abrangência`}>
                {creditNote.scope === 'full'
                  ? t`Crédito total`
                  : t`Crédito parcial`}
              </DetailsItem>
              <DetailsItem label={t`Tratamento fiscal`}>
                {taxTreatmentLabel(creditNote.taxTreatment)}
              </DetailsItem>
              <DetailsItem label={t`Subtotal`} className="tabular-nums">
                {formatFinanceMoney(
                  creditNote.subtotalCents - creditNote.discountCents,
                  creditNote.currency,
                )}
              </DetailsItem>
              <DetailsItem label={t`Impostos`} className="tabular-nums">
                {formatFinanceMoney(creditNote.taxCents, creditNote.currency)}
              </DetailsItem>
              <DetailsItem
                label={t`Total creditado`}
                className="font-medium tabular-nums"
              >
                {total}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          {creditNote.legalMentions.length > 0 ? (
            <DetailsSection title={t`Menções legais`}>
              <Panel className="flex flex-col gap-1.5 p-3.5 text-pretty text-sm">
                {creditNote.legalMentions.map((mention) => (
                  <p key={`${mention.key}-${mention.text}`}>{mention.text}</p>
                ))}
              </Panel>
            </DetailsSection>
          ) : null}

          {creditNote.notes ? (
            <DetailsSection title={t`Observações`}>
              <Panel className="p-3.5 text-pretty text-sm">
                {creditNote.notes}
              </Panel>
            </DetailsSection>
          ) : null}

          <RecordTimeline
            label={t`Histórico da nota de crédito`}
            entries={creditNoteActivityEntries(creditNote.audit)}
            className="border-t pt-6"
          />
        </aside>
      </div>

      {einvoiceOpen ? (
        <EInvoiceDialog
          target={{ kind: 'creditNote', id: creditNote.id }}
          title={title}
          onClose={() => setEInvoiceOpen(false)}
        />
      ) : null}

      <ConfirmActionDialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) closeDialog()
        }}
        title={dialogCopy.title}
        description={dialogCopy.description}
        confirmLabel={dialogCopy.confirm}
        destructive={dialog === 'void'}
        pending={dialogCopy.pending}
        onConfirm={confirm}
        finalFocus={() => pageHeaderFocusTarget()}
      >
        {dialog === 'void' ? (
          <Field
            label={isDraft ? t`Motivo do descarte` : t`Motivo da anulação`}
            description={t`Obrigatório: fica registrado no histórico.`}
            error={
              voidTouched && voidReason.trim().length < MIN_REASON
                ? t`Descreva o motivo (mínimo de 3 caracteres).`
                : undefined
            }
          >
            <Textarea
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
            />
          </Field>
        ) : null}
      </ConfirmActionDialog>
    </PageContainer>
  )
}
