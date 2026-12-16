import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import {
  FileCodeIcon,
  FileTextIcon,
  InfoIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SendIcon,
} from 'lucide-react'
import type {
  EInvoiceChannelOptionDto,
  EInvoicePaymentDto,
  EInvoiceTransmissionDto,
} from '@calibra-facil/contracts/einvoice-delivery'
import type { CfdiSendOptions } from '@calibra-facil/shared/clearance'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  isBookkeepingChannel,
  isLegalInvoiceChannel,
} from '@calibra-facil/shared/einvoice-delivery'
import { formatInstant, formatMoney } from '@calibra-facil/shared/format'

import { financeKeys } from '@/features/finance/keys'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { einvoiceDeliveryApi } from '@/utils/einvoice-delivery-api'

import {
  CancelCfdiDialog,
  CfdiSendDialog,
  ClearanceDetails,
  PaymentComplements,
} from './clearance-parts'
import {
  blockText,
  channelName,
  deliveryErrorText,
  legalDetailText,
  legalIssuerLabel,
  legalStatusLabel,
  legalStatusTone,
  mappingProblems,
  problemTexts,
  providerStatusText,
  processingRuleLabel,
  providerName,
  sendActionLabel,
  transmissionStatusLabel,
  transmissionStatusTone,
} from './display'
import {
  deliveryQueryOptions,
  einvoiceDeliveryKeys,
  type DeliveryTarget,
} from './queries'

const POLL_MS = 8000

function needsPolling(transmissions: readonly EInvoiceTransmissionDto[]) {
  return transmissions.some(
    (row) =>
      row.status === 'QUEUED' ||
      row.status === 'SUBMITTED' ||
      row.status === 'CANCEL_REQUESTED',
  )
}

function when(value: string | null): string | null {
  return value ? formatInstant(value, 'date-time') : null
}

export function EInvoiceDeliverySection({
  target,
  title,
  canSend,
  onOpenEInvoice,
}: {
  target: DeliveryTarget
  title: string
  canSend: boolean
  onOpenEInvoice?: () => void
}) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState<EInvoiceChannelOptionDto | null>(
    null,
  )
  const [cancelling, setCancelling] = useState<EInvoiceTransmissionDto | null>(
    null,
  )
  const delivery = useQuery({
    ...deliveryQueryOptions(target),
    refetchInterval: (query) =>
      needsPolling(query.state.data?.data.transmissions ?? [])
        ? POLL_MS
        : false,
  })

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: einvoiceDeliveryKeys.target(target),
      }),
      queryClient.invalidateQueries({
        queryKey:
          target.kind === 'document'
            ? financeKeys.documents
            : financeKeys.creditNotes,
      }),
    ])
  }

  const sendMutation = useMutation({
    mutationFn: ({
      option,
      options,
    }: {
      option: EInvoiceChannelOptionDto
      options: CfdiSendOptions | null
    }) =>
      target.kind === 'document'
        ? einvoiceDeliveryApi.sendDocument({
            params: { id: target.id },
            body: { channel: option.channel, ...(options ? { options } : {}) },
          })
        : einvoiceDeliveryApi.sendCreditNote({
            params: { id: target.id },
            body: { channel: option.channel, ...(options ? { options } : {}) },
          }),
    onSuccess: async (result, { option }) => {
      setConfirming(null)
      await refresh()
      const latest = result.data.transmissions.find(
        (row) => row.channel === option.channel,
      )
      if (latest?.status === 'FAILED') {
        toast.error(t`O envio não foi aceito. Veja o motivo abaixo.`)
      } else if (latest?.status === 'QUEUED') {
        toast.warning(
          t`O provedor não respondeu agora. O CalibraFácil tenta de novo sozinho.`,
        )
      } else if (isLegalInvoiceChannel(option.channel)) {
        toast.success(t`Documento enviado ao ${channelName(option.channel)}`)
      } else if (latest?.status === 'CLEARED') {
        toast.success(
          option.channel === 'ksef'
            ? t`Fatura registrada no KSeF`
            : t`CFDI timbrado`,
        )
      } else if (isBookkeepingChannel(option.channel)) {
        toast.success(t`Documento lançado em ${channelName(option.channel)}`)
      } else {
        toast.success(t`Fatura eletrônica enviada`)
      }
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const complementMutation = useMutation({
    mutationFn: ({
      payment,
      paymentForm,
    }: {
      payment: EInvoicePaymentDto
      paymentForm: string
    }) =>
      einvoiceDeliveryApi.sendPaymentComplement({
        params: { id: target.id, receiptId: payment.receiptId },
        body: { paymentForm },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success(t`Complemento de pagamento emitido`)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const retryMutation = useMutation({
    mutationFn: (id: number) =>
      einvoiceDeliveryApi.retryTransmission({ params: { id } }),
    onSuccess: async () => {
      await refresh()
      toast.success(t`Envio refeito`)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const refreshMutation = useMutation({
    mutationFn: (id: number) =>
      einvoiceDeliveryApi.refreshTransmission({ params: { id } }),
    onSuccess: async () => {
      await refresh()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  if (delivery.isPending) {
    return <Skeleton className="h-24 w-full rounded-xl" />
  }
  if (delivery.isError) {
    return (
      <Alert variant="error">
        <AlertDescription>{delivery.error.message}</AlertDescription>
      </Alert>
    )
  }
  const data = delivery.data.data
  if (
    data.channels.length === 0 &&
    data.transmissions.length === 0 &&
    !data.publicBuyer
  ) {
    return null
  }
  const confirmChannel = confirming ? channelName(confirming.channel) : ''

  return (
    <section
      aria-labelledby="einvoice-delivery"
      className="flex flex-col gap-2"
    >
      <div className="flex flex-col gap-0.5 px-0.5">
        <h2
          id="einvoice-delivery"
          className="flex min-h-7 items-center font-medium text-muted-foreground text-sm"
        >
          {t`Envio eletrônico`}
        </h2>
        <p className="text-muted-foreground text-xs">
          {t`A fatura eletrônica vai pelo canal que a unidade conectou. O arquivo enviado fica guardado aqui, como foi.`}
        </p>
      </div>

      {data.publicBuyer ? (
        <Alert variant="info">
          <InfoIcon />
          <AlertTitle>{t`Cliente do setor público`}</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>
              {t`Para órgãos públicos alemães, a XRechnung segue pelo portal de faturas do órgão (ou pela rede Peppol). Baixe-a e envie por lá.`}
            </span>
            {onOpenEInvoice ? (
              <Button size="sm" variant="outline" onClick={onOpenEInvoice}>
                <FileCodeIcon />
                {t`Baixar XRechnung`}
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col divide-y rounded-xl border bg-card">
        {data.channels.map((option) => (
          <ChannelRow
            key={option.channel}
            option={option}
            latest={
              data.transmissions.find(
                (row) => row.channel === option.channel,
              ) ?? null
            }
            canSend={canSend}
            onSend={() => setConfirming(option)}
          />
        ))}
        {data.transmissions.map((row) => (
          <TransmissionRow
            key={row.id}
            row={row}
            canSend={canSend}
            busy={retryMutation.isPending || refreshMutation.isPending}
            documentTax={{ cents: data.taxCents, currency: data.currency }}
            onRetry={() => retryMutation.mutate(row.id)}
            onRefresh={() => refreshMutation.mutate(row.id)}
            onCancel={() => setCancelling(row)}
          />
        ))}
        {target.kind === 'document' ? (
          <PaymentComplements
            payments={data.payments}
            currency="MXN"
            canSend={canSend}
            pending={complementMutation.isPending}
            onIssue={(payment, paymentForm) =>
              complementMutation.mutate({ payment, paymentForm })
            }
          />
        ) : null}
      </div>

      {confirming?.channel === 'cfdi' ? (
        <CfdiSendDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirming(null)
          }}
          title={t`Timbrar ${title} como CFDI?`}
          credit={target.kind === 'creditNote'}
          defaults={data.cfdiDefaults}
          pending={sendMutation.isPending}
          onSend={(options) => {
            if (confirming) sendMutation.mutate({ option: confirming, options })
          }}
        />
      ) : null}
      <CancelCfdiDialog
        row={cancelling}
        onOpenChange={(open) => {
          if (!open) setCancelling(null)
        }}
        onDone={refresh}
      />
      <ConfirmActionDialog
        open={confirming !== null && confirming.channel !== 'cfdi'}
        onOpenChange={(open) => {
          if (!open) setConfirming(null)
        }}
        title={t`Enviar ${title} por ${confirmChannel}?`}
        description={
          confirming && isLegalInvoiceChannel(confirming.channel)
            ? t`O ${confirmChannel} emite a fatura legal, com o número dele, a partir deste documento. O documento do CalibraFácil fica como demonstrativo, ligado à fatura legal. Uma fatura legal emitida não se apaga: se houver erro, emita uma nota de crédito.`
            : confirming?.channel === 'ksef'
              ? t`O CalibraFácil gera o FA(3), envia ao KSeF e guarda o número KSeF e o recibo oficial (UPO). No KSeF a fatura não se cancela: um erro se corrige com uma nota de crédito, que vai como faktura korygująca.`
              : confirming && isBookkeepingChannel(confirming.channel)
                ? t`O CalibraFácil lança o documento com o mesmo número em ${confirmChannel}, encontra ou cria o cliente, anexa o PDF e acompanha o pagamento. O que foi enviado fica guardado aqui, como foi.`
                : t`O CalibraFácil gera a fatura eletrônica, guarda o arquivo como foi enviado e acompanha a entrega e a resposta do cliente. Um documento enviado não se corrige: se houver erro, emita uma nota de crédito.`
        }
        confirmLabel={confirming ? sendActionLabel(confirming.channel) : ''}
        pending={sendMutation.isPending}
        onConfirm={() => {
          if (confirming) {
            sendMutation.mutate({ option: confirming, options: null })
          }
        }}
      />
    </section>
  )
}

function ChannelRow({
  option,
  latest,
  canSend,
  onSend,
}: {
  option: EInvoiceChannelOptionDto
  latest: EInvoiceTransmissionDto | null
  canSend: boolean
  onSend: () => void
}) {
  const blocked = blockText(option)
  const problems = [
    ...problemTexts(option.problems),
    ...mappingProblems(option),
  ]
  const rule = processingRuleLabel(option.processingRule)
  const showSend = option.channel !== 'datev' && option.block !== 'already_sent'
  return (
    <div className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-sm">
            {channelName(option.channel)}
          </span>
          {option.provider &&
          providerName(option.provider) !== channelName(option.channel) ? (
            <span className="text-muted-foreground text-xs">
              {providerName(option.provider)}
            </span>
          ) : null}
          {option.environment === 'sandbox' ? (
            <Badge variant="outline">{t`Ambiente de teste`}</Badge>
          ) : null}
          {latest ? (
            <StatusBadge tone={transmissionStatusTone(latest.status)}>
              {transmissionStatusLabel(latest.status, latest.channel)}
            </StatusBadge>
          ) : null}
        </div>
        {option.recipientIdentifier ? (
          <span className="text-muted-foreground text-xs">
            {t`Destinatário`}{' '}
            <span className="font-mono">
              {option.recipientScheme}:{option.recipientIdentifier}
            </span>
          </span>
        ) : null}
        {rule ? (
          <span className="text-muted-foreground text-xs">{rule}</span>
        ) : null}
        {blocked && option.block !== 'already_sent' ? (
          <span className="text-pretty text-muted-foreground text-xs">
            {blocked}
          </span>
        ) : null}
        {problems.length > 0 ? (
          <ul className="list-disc ps-4 text-muted-foreground text-xs">
            {problems.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {showSend ? (
        <Button
          size="sm"
          variant={option.block ? 'outline' : 'default'}
          disabled={!canSend || option.block !== null}
          onClick={onSend}
          className="self-start shrink-0"
        >
          <SendIcon />
          {sendActionLabel(option.channel)}
        </Button>
      ) : null}
    </div>
  )
}

function TransmissionRow({
  row,
  canSend,
  busy,
  documentTax,
  onRetry,
  onRefresh,
  onCancel,
}: {
  row: EInvoiceTransmissionDto
  canSend: boolean
  busy: boolean
  documentTax: { cents: number; currency: string }
  onRetry: () => void
  onRefresh: () => void
  onCancel: () => void
}) {
  const taxDiffers =
    row.providerTaxCents !== null &&
    row.providerTaxCents !== documentTax.cents &&
    row.status !== 'FAILED' &&
    row.status !== 'REJECTED'
  const providerTax = formatMoney(row.providerTaxCents, documentTax.currency)
  const ourTax = formatMoney(documentTax.cents, documentTax.currency)
  const sentAt = when(row.submittedAt ?? row.createdAt)
  const nextAttempt = when(row.nextAttemptAt)
  const attempts = row.attempts
  const live =
    row.status === 'QUEUED' ||
    row.status === 'SUBMITTED' ||
    row.status === 'DELIVERED' ||
    row.status === 'IN_REVIEW' ||
    row.status === 'ACCEPTED' ||
    row.status === 'CANCEL_REQUESTED' ||
    (row.status === 'CLEARED' && row.channel === 'cfdi')
  return (
    <div className="flex flex-col gap-2 px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge tone={transmissionStatusTone(row.status)}>
            {transmissionStatusLabel(row.status, row.channel)}
          </StatusBadge>
          <span>{channelName(row.channel)}</span>
          {providerName(row.provider) !== channelName(row.channel) ? (
            <span className="text-muted-foreground text-xs">
              {providerName(row.provider)}
            </span>
          ) : null}
          {sentAt ? (
            <span className="text-muted-foreground text-xs tabular-nums">
              {sentAt}
            </span>
          ) : null}
        </div>
        <div className="flex gap-2">
          {row.status === 'FAILED' && canSend ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onRetry}
            >
              <RotateCcwIcon />
              {t`Enviar de novo`}
            </Button>
          ) : null}
          {live ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={onRefresh}
            >
              <RefreshCwIcon />
              {t`Consultar agora`}
            </Button>
          ) : null}
        </div>
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        {row.providerReference ? (
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">{t`Código no provedor`}</dt>
            <dd className="font-mono">{row.providerReference}</dd>
          </div>
        ) : null}
        {row.providerStatus ? (
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">{t`Situação no provedor`}</dt>
            <dd>
              {providerStatusText(row.providerStatus)}
              {row.providerStatusCode &&
              row.providerStatusCode !== row.providerStatus
                ? ` (${row.providerStatusCode})`
                : ''}
            </dd>
          </div>
        ) : null}
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">{t`Arquivo`}</dt>
          <dd className="truncate font-mono">{row.fileName}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">SHA-256</dt>
          <dd className="truncate font-mono" title={row.payloadSha256}>
            {row.payloadSha256.slice(0, 16)}…
          </dd>
        </div>
      </dl>
      {isLegalInvoiceChannel(row.channel) ? (
        <LegalInvoiceBlock row={row} />
      ) : null}
      <ClearanceDetails row={row} canSend={canSend} onCancel={onCancel} />
      {taxDiffers ? (
        <Alert variant="warning">
          <AlertDescription>
            {t`${channelName(row.channel)} calculou ${providerTax} de imposto; o documento mostra ${ourTax}. Confira os códigos de imposto da integração ou o endereço do cliente.`}
          </AlertDescription>
        </Alert>
      ) : null}
      {row.responseReason &&
      row.status !== 'FAILED' &&
      !isBookkeepingChannel(row.channel) ? (
        <p className="text-pretty text-sm">
          <span className="text-muted-foreground">{t`Resposta do cliente:`}</span>{' '}
          {row.responseReason}
        </p>
      ) : null}
      {row.lastErrorCode ? (
        <Alert variant={row.status === 'FAILED' ? 'error' : 'warning'}>
          <AlertDescription className="flex flex-col gap-1">
            <span>{deliveryErrorText(row.lastErrorCode)}</span>
            {row.lastErrorProviderCode || row.lastErrorMessage ? (
              <span className="font-mono text-xs">
                {[row.lastErrorProviderCode, row.lastErrorMessage]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            ) : null}
            {row.status === 'QUEUED' && nextAttempt ? (
              <span className="text-xs">
                {t`Tentativa ${attempts}; a próxima é em ${nextAttempt}.`}
              </span>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

function LegalInvoiceBlock({ row }: { row: EInvoiceTransmissionDto }) {
  const download = useMutation({
    mutationFn: (file: 'pdf' | 'xml') =>
      einvoiceDeliveryApi.getLegalInvoiceFile(row.id, file),
    onSuccess: (result) => saveBlob(result.blob, result.fileName),
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const detail = legalDetailText(row.legalDetail)
  const at = when(row.legalStatusAt)
  const ready = row.providerReference !== null && row.legalNumber !== null
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-muted/40 p-3 ring-1 ring-inset ring-border/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-muted-foreground text-xs">
            {legalIssuerLabel(row.channel)}
          </span>
          <span className="font-medium font-mono text-sm tabular-nums">
            {row.legalNumber ?? t`Número ainda não atribuído`}
          </span>
        </div>
        {row.legalStatus ? (
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={legalStatusTone(row.legalStatus)}>
              {legalStatusLabel(row.legalStatus)}
            </StatusBadge>
            {row.legalStatusCode ? (
              <span className="font-mono text-muted-foreground text-xs">
                {row.legalStatusCode}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {detail || at ? (
        <p className="text-pretty text-muted-foreground text-xs">
          {[detail, at].filter(Boolean).join(' · ')}
        </p>
      ) : null}
      <p className="text-pretty text-muted-foreground text-xs">
        {t`Esta é a fatura com valor fiscal. O documento do CalibraFácil é um demonstrativo.`}
      </p>
      {ready ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={download.isPending}
            onClick={() => download.mutate('pdf')}
          >
            <FileTextIcon />
            {t`PDF do emissor`}
          </Button>
          {row.channel === 'fatture_in_cloud' ? (
            <Button
              size="sm"
              variant="outline"
              disabled={download.isPending}
              onClick={() => download.mutate('xml')}
            >
              <FileCodeIcon />
              {t`XML FatturaPA`}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
