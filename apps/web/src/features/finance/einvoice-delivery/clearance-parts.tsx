import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import {
  BanIcon,
  DownloadIcon,
  ExternalLinkIcon,
  ReceiptIcon,
} from 'lucide-react'
import type {
  EInvoicePaymentDto,
  EInvoiceTransmissionDto,
} from '@calibra-facil/contracts/einvoice-delivery'
import {
  CFDI_CANCELLATION_REASONS,
  CFDI_CANCELLATION_REASON_NAMES,
  CFDI_PAYMENT_FORMS,
  CFDI_PAYMENT_METHOD_NAMES,
  CFDI_PAYMENT_METHODS,
  CFDI_TAX_REGIMES,
  CFDI_USES,
  CFDI_UUID_PATTERN,
  cfdiOptionsProblems,
  isCfdiCancellationReason,
  isCfdiPaymentMethod,
  type CatalogEntry,
  type CfdiCancellationReason,
  type CfdiSendOptions,
} from '@calibra-facil/shared/clearance'
import type { FinancialPaymentMethod } from '@calibra-facil/shared'
import { formatInstant, formatMoney } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'

import { RecordActionDialog } from '@/shared/record-action-dialog'
import { einvoiceDeliveryApi } from '@/utils/einvoice-delivery-api'

import { transmissionStatusLabel, transmissionStatusTone } from './display'

const DEFAULT_OPTIONS: CfdiSendOptions = {
  kind: 'cfdi',
  receiverTaxRegime: '601',
  use: 'G03',
  paymentMethod: 'PUE',
  paymentForm: '03',
}

function entryLabel(catalog: readonly CatalogEntry[], code: string): string {
  const entry = catalog.find((candidate) => candidate.code === code)
  return entry ? `${entry.code} - ${entry.name}` : code
}

function CatalogSelect({
  label,
  description,
  catalog,
  value,
  onChange,
}: {
  label: string
  description?: string
  catalog: readonly CatalogEntry[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <Field label={label} description={description}>
      <Select
        value={value}
        onValueChange={(next) => {
          if (typeof next === 'string') onChange(next)
        }}
      >
        <SelectTrigger>{entryLabel(catalog, value)}</SelectTrigger>
        <SelectContent>
          {catalog.map((entry) => (
            <SelectItem key={entry.code} value={entry.code}>
              {`${entry.code} - ${entry.name}`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

function optionProblemText(problem: string): string {
  switch (problem) {
    case 'ppd_form':
      return t`Pagamento em parcelas ou a prazo (PPD) usa a forma de pagamento 99 (Por definir); cada pagamento recebido terá o seu complemento.`
    case 'payment_form':
      return t`Pagamento em uma só vez (PUE) pede a forma de pagamento usada, não 99.`
    default:
      return t`Revise as opções do CFDI.`
  }
}

export function CfdiSendDialog({
  open,
  onOpenChange,
  title,
  credit,
  defaults,
  pending,
  onSend,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  credit: boolean
  defaults: CfdiSendOptions | null
  pending: boolean
  onSend: (options: CfdiSendOptions) => void
}) {
  const initial: CfdiSendOptions = credit
    ? {
        ...(defaults ?? DEFAULT_OPTIONS),
        use: 'G02',
        paymentMethod: 'PUE',
        paymentForm:
          defaults && defaults.paymentForm !== '99'
            ? defaults.paymentForm
            : '03',
      }
    : (defaults ?? DEFAULT_OPTIONS)
  const [options, setOptions] = useState<CfdiSendOptions>(initial)
  const problems = cfdiOptionsProblems(
    options,
    credit ? 'credit_note' : 'invoice',
  )
  const set = (key: keyof CfdiSendOptions) => (value: string) =>
    setOptions((current) => ({ ...current, [key]: value }))
  return (
    <RecordActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={
        credit
          ? t`O CalibraFácil sela o CFDI de egreso com o certificado da unidade, relaciona-o ao folio fiscal da fatura original e o timbra no PAC.`
          : t`O CalibraFácil sela o CFDI com o certificado de selo digital da unidade e o timbra no PAC. Um CFDI timbrado só se desfaz pedindo o cancelamento ao SAT.`
      }
      submitLabel={t`Timbrar o CFDI`}
      pending={pending}
      submitDisabled={problems.length > 0}
      error={problems.length > 0 ? optionProblemText(problems[0] ?? '') : null}
      onSubmit={() => onSend(options)}
    >
      <div className="grid gap-4">
        <CatalogSelect
          label={t`Regime fiscal do cliente`}
          description={t`Como consta na Constancia de Situación Fiscal do cliente.`}
          catalog={CFDI_TAX_REGIMES}
          value={options.receiverTaxRegime}
          onChange={set('receiverTaxRegime')}
        />
        <CatalogSelect
          label={t`Uso do CFDI`}
          catalog={CFDI_USES}
          value={options.use}
          onChange={set('use')}
        />
        {credit ? null : (
          <Field label={t`Método de pagamento`}>
            <Select
              value={options.paymentMethod}
              onValueChange={(next) => {
                if (typeof next === 'string' && isCfdiPaymentMethod(next)) {
                  setOptions((current) => ({
                    ...current,
                    paymentMethod: next,
                    paymentForm:
                      next === 'PPD'
                        ? '99'
                        : current.paymentForm === '99'
                          ? '03'
                          : current.paymentForm,
                  }))
                }
              }}
            >
              <SelectTrigger>
                {`${options.paymentMethod} - ${CFDI_PAYMENT_METHOD_NAMES[options.paymentMethod]}`}
              </SelectTrigger>
              <SelectContent>
                {CFDI_PAYMENT_METHODS.map((method) => (
                  <SelectItem key={method} value={method}>
                    {`${method} - ${CFDI_PAYMENT_METHOD_NAMES[method]}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <CatalogSelect
          label={t`Forma de pagamento`}
          catalog={CFDI_PAYMENT_FORMS}
          value={options.paymentForm}
          onChange={set('paymentForm')}
        />
      </div>
    </RecordActionDialog>
  )
}

export function CancelCfdiDialog({
  row,
  onOpenChange,
  onDone,
}: {
  row: EInvoiceTransmissionDto | null
  onOpenChange: (open: boolean) => void
  onDone: () => Promise<void>
}) {
  const [reason, setReason] = useState<CfdiCancellationReason>('02')
  const [replacement, setReplacement] = useState('')
  const cancel = useMutation({
    mutationFn: (id: number) =>
      einvoiceDeliveryApi.cancelTransmission({
        params: { id },
        body: {
          reason,
          replacement: reason === '01' ? replacement.trim() : null,
        },
      }),
    onSuccess: async (result) => {
      onOpenChange(false)
      await onDone()
      toast.success(
        result.data.status === 'CANCELLED'
          ? t`CFDI cancelado`
          : t`Cancelamento pedido ao SAT; o cliente tem prazo para aceitar ou recusar.`,
      )
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const replacementMissing =
    reason === '01' && !CFDI_UUID_PATTERN.test(replacement.trim())
  const uuid = row?.clearanceNumber ?? ''
  return (
    <RecordActionDialog
      open={row !== null}
      onOpenChange={onOpenChange}
      title={t`Pedir o cancelamento do CFDI ${uuid}?`}
      description={t`O pedido vai ao SAT pelo PAC. Conforme o valor e a data, o cliente precisa aceitar o cancelamento; o CalibraFácil consulta o SAT até a resposta.`}
      submitLabel={t`Pedir cancelamento`}
      destructive
      pending={cancel.isPending}
      submitDisabled={replacementMissing}
      onSubmit={() => {
        if (row) cancel.mutate(row.id)
      }}
    >
      <div className="grid gap-4">
        <Field label={t`Motivo`}>
          <Select
            value={reason}
            onValueChange={(next) => {
              if (typeof next === 'string' && isCfdiCancellationReason(next)) {
                setReason(next)
              }
            }}
          >
            <SelectTrigger>
              {`${reason} - ${CFDI_CANCELLATION_REASON_NAMES[reason]}`}
            </SelectTrigger>
            <SelectContent>
              {CFDI_CANCELLATION_REASONS.map((code) => (
                <SelectItem key={code} value={code}>
                  {`${code} - ${CFDI_CANCELLATION_REASON_NAMES[code]}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {reason === '01' ? (
          <Field
            label={t`Folio fiscal (UUID) do CFDI que substitui este`}
            description={t`Timbre primeiro o CFDI correto; o motivo 01 o relaciona a este.`}
            error={
              replacement.trim() && replacementMissing
                ? t`Um folio fiscal tem o formato 8-4-4-4-12 (letras e números).`
                : undefined
            }
          >
            <Input
              className="font-mono"
              value={replacement}
              onChange={(event) => setReplacement(event.target.value)}
            />
          </Field>
        ) : null}
      </div>
    </RecordActionDialog>
  )
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(url)
}

function receiptLabel(row: EInvoiceTransmissionDto): string {
  if (row.status === 'CANCELLED' && row.channel === 'cfdi') {
    return t`Baixar acuse de cancelamento`
  }
  return row.channel === 'ksef' ? t`Baixar UPO` : t`Baixar XML timbrado`
}

export function ClearanceDetails({
  row,
  canSend,
  onCancel,
}: {
  row: EInvoiceTransmissionDto
  canSend: boolean
  onCancel: () => void
}) {
  const receipt = useMutation({
    mutationFn: () => einvoiceDeliveryApi.getTransmissionReceipt(row.id),
    onSuccess: ({ blob, fileName }) => download(blob, fileName),
    onError: (error) => {
      toast.error(error.message)
    },
  })
  if (row.channel !== 'ksef' && row.channel !== 'cfdi') return null
  const numberLabel =
    row.channel === 'ksef' ? t`Número KSeF` : t`Folio fiscal (UUID)`
  const clearedAt = row.clearanceAt
    ? formatInstant(row.clearanceAt, 'date-time')
    : null
  const reason =
    row.cancelReason && isCfdiCancellationReason(row.cancelReason)
      ? `${row.cancelReason} - ${CFDI_CANCELLATION_REASON_NAMES[row.cancelReason]}`
      : null
  return (
    <div className="flex flex-col gap-2">
      <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        {row.clearanceNumber ? (
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">{numberLabel}</dt>
            <dd className="break-all font-mono">{row.clearanceNumber}</dd>
          </div>
        ) : null}
        {clearedAt ? (
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">
              {row.channel === 'ksef' ? t`Registrada em` : t`Timbrada em`}
            </dt>
            <dd className="tabular-nums">{clearedAt}</dd>
          </div>
        ) : null}
        {reason ? (
          <div className="flex gap-1.5 sm:col-span-2">
            <dt className="text-muted-foreground">
              {t`Motivo do cancelamento`}
            </dt>
            <dd>
              {reason}
              {row.cancelReplacement ? (
                <span className="font-mono"> · {row.cancelReplacement}</span>
              ) : null}
            </dd>
          </div>
        ) : null}
      </dl>
      <div className="flex flex-wrap gap-2">
        {row.verificationUrl ? (
          <Button
            size="sm"
            variant="outline"
            render={
              <a href={row.verificationUrl} target="_blank" rel="noreferrer" />
            }
          >
            <ExternalLinkIcon />
            {row.channel === 'ksef'
              ? t`Verificar no KSeF`
              : t`Verificar no SAT`}
          </Button>
        ) : null}
        {row.hasReceipt ? (
          <Button
            size="sm"
            variant="outline"
            loading={receipt.isPending}
            onClick={() => receipt.mutate()}
          >
            <DownloadIcon />
            {receiptLabel(row)}
          </Button>
        ) : null}
        {row.channel === 'cfdi' && row.status === 'CLEARED' && canSend ? (
          <Button size="sm" variant="ghost" onClick={onCancel}>
            <BanIcon />
            {t`Pedir cancelamento`}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

const PAYMENT_FORM_OF: Record<FinancialPaymentMethod, string> = {
  CREDIT_CARD: '04',
  PIX: '03',
  BOLETO: '03',
  BANK_TRANSFER: '03',
  CASH: '01',
  OTHER: '03',
}

function paymentFormOf(method: string): string {
  const known = Object.entries(PAYMENT_FORM_OF).find(([key]) => key === method)
  return known ? known[1] : '03'
}

export function PaymentComplements({
  payments,
  currency,
  canSend,
  onIssue,
  pending,
}: {
  payments: readonly EInvoicePaymentDto[]
  currency: string
  canSend: boolean
  onIssue: (payment: EInvoicePaymentDto, paymentForm: string) => void
  pending: boolean
}) {
  const [choosing, setChoosing] = useState<EInvoicePaymentDto | null>(null)
  const [form, setForm] = useState('03')
  if (payments.length === 0) return null
  return (
    <div className="flex flex-col gap-2 px-4 py-3.5">
      <div className="flex flex-col gap-0.5">
        <span className="font-medium text-sm">{t`Complementos de pagamento`}</span>
        <span className="text-pretty text-muted-foreground text-xs">
          {t`O CFDI foi emitido em parcelas ou a prazo (PPD): cada pagamento recebido pede o seu complemento, até o dia 5 do mês seguinte ao pagamento.`}
        </span>
      </div>
      <ul className="flex flex-col divide-y">
        {payments.map((payment) => {
          const latest = payment.transmissions[0] ?? null
          const live =
            latest !== null &&
            latest.status !== 'FAILED' &&
            latest.status !== 'CANCELLED'
          const received = formatInstant(payment.receivedAt, 'date')
          const amount = formatMoney(payment.amountCents, currency)
          const installment = payment.installmentNumber
          return (
            <li
              key={payment.receiptId}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="tabular-nums">{received}</span>
                <span className="tabular-nums">{amount}</span>
                <span className="text-muted-foreground text-xs">
                  {t`Parcela ${installment}`}
                </span>
                {latest ? (
                  <StatusBadge tone={transmissionStatusTone(latest.status)}>
                    {transmissionStatusLabel(latest.status)}
                  </StatusBadge>
                ) : null}
                {latest?.clearanceNumber ? (
                  <span className="font-mono text-xs">
                    {latest.clearanceNumber}
                  </span>
                ) : null}
              </span>
              {live ? null : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canSend}
                  onClick={() => {
                    setForm(paymentFormOf(payment.method))
                    setChoosing(payment)
                  }}
                >
                  <ReceiptIcon />
                  {t`Emitir complemento`}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      <RecordActionDialog
        open={choosing !== null}
        onOpenChange={(open) => {
          if (!open) setChoosing(null)
        }}
        title={t`Emitir o complemento de pagamento?`}
        description={t`O CalibraFácil sela um CFDI de pagamento (Pagos 2.0) que relaciona este recebimento ao folio fiscal da fatura e o timbra no PAC.`}
        submitLabel={t`Emitir complemento`}
        pending={pending}
        submitDisabled={form === '99'}
        onSubmit={() => {
          if (choosing) {
            onIssue(choosing, form)
            setChoosing(null)
          }
        }}
      >
        <CatalogSelect
          label={t`Forma de pagamento recebida`}
          catalog={CFDI_PAYMENT_FORMS.filter((entry) => entry.code !== '99')}
          value={form}
          onChange={setForm}
        />
      </RecordActionDialog>
    </div>
  )
}
