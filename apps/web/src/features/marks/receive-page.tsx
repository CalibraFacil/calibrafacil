import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleCheckIcon, PaperclipIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { labCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import {
  MARK_TYPE_REGISTRY,
  allowedSupplyModels,
  resolveSupplyModel,
  stockedMarkTypes,
  type MarkTypeId,
} from '@calibra-facil/shared/country/marks'
import type { SupplyModel } from '@calibra-facil/shared/marks'
import type { MarkAuthorizationDto } from '@calibra-facil/contracts'
import { Button } from '@calibra-facil/ui/button'
import { Card } from '@calibra-facil/ui/card'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'

import { calibraApi } from '@/utils/api'

import { markTypeLabel, refusalLabel, supplyModelLabel } from './display'
import {
  parseReceiveForm,
  rangeFeedback,
  type ReceiveFormValues,
} from './forms'
import { markKeys } from './keys'
import { MarksLayout } from './marks-layout'
import { useMarkOverview } from './queries'

function emptyValues(
  authorization: MarkAuthorizationDto | null,
  series: string | undefined,
): ReceiveFormValues {
  const markType = authorization
    ? (stockedMarkTypes(authorization.kind)[0]?.id ?? null)
    : null
  return {
    authorizationId: authorization?.id ?? null,
    markType,
    supplyModel: markType
      ? resolveSupplyModel(markType, authorization?.markSupply)
      : null,
    rememberSupplyModel: false,
    firstNumber: '',
    lastNumber: '',
    quantity: '',
    receivedOn: labCalendarDayKey(new Date()),
    feeSlipNumber: '',
    feeAmount: '',
    feePaidOn: '',
    authorityRequestRef: '',
    authorityRequestDate: '',
    authorityRequestQuantity: '',
    handoverMethod: '',
    handoverOn: '',
    handoverBy: '',
    handoverTrackingCode: '',
    supplierName: '',
    supplierTaxId: '',
    invoiceNumber: '',
    invoiceDate: '',
    invoiceFiledWithAuthorityOn: '',
    packLotCode: '',
    validFrom: '',
    validUntil: '',
    notes: '',
    distributeToUserId: '',
    confirmsLegacySeries: series ?? '',
    feeProofAttachmentId: null,
    invoiceAttachmentId: null,
    handoverReceiptAttachmentId: null,
  }
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t px-5 py-5 first:border-t-0">
      <h2 className="font-medium text-sm">{title}</h2>
      {children}
    </section>
  )
}

function AttachButton({
  attached,
  onAttached,
}: {
  attached: boolean
  onAttached: (id: number) => void
}) {
  const upload = useMutation({
    mutationFn: (file: File) =>
      calibraApi.marks.uploadAttachment(file, { fileName: file.name }),
    onSuccess: (response) => onAttached(response.data.id),
    onError: (error) => toast.error(error.message),
  })
  return (
    <label className="inline-flex h-8 w-fit cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 text-muted-foreground text-sm">
      <PaperclipIcon className="size-4" />
      {attached
        ? t`Arquivo anexado`
        : upload.isPending
          ? t`Enviando…`
          : t`Anexar PDF ou foto`}
      <input
        type="file"
        accept="application/pdf,image/*"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) upload.mutate(file)
        }}
      />
    </label>
  )
}

export function MarksReceivePage({ series }: { series?: string }) {
  const overview = useMarkOverview()
  const authorization = overview.data?.data.authorizations[0] ?? null
  if (!overview.data) {
    return (
      <MarksLayout active={null} title={t`Receber marcas`}>
        <Skeleton className="h-96" />
      </MarksLayout>
    )
  }
  return (
    <ReceiveForm
      key={authorization?.id ?? 0}
      authorization={authorization}
      series={series}
    />
  )
}

function ReceiveForm({
  authorization,
  series,
}: {
  authorization: MarkAuthorizationDto | null
  series: string | undefined
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [values, setValues] = useState(() => emptyValues(authorization, series))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = <K extends keyof ReceiveFormValues>(
    key: K,
    value: ReceiveFormValues[K],
  ) => setValues((current) => ({ ...current, [key]: value }))
  const types = authorization ? stockedMarkTypes(authorization.kind) : []
  const info = values.markType ? MARK_TYPE_REGISTRY[values.markType] : null
  const serial = info?.tracking === 'serial'
  const feedback = rangeFeedback(
    values.markType,
    values.firstNumber,
    values.lastNumber,
    values.quantity,
  )
  const receive = useMutation({
    mutationFn: async () => {
      const parsed = parseReceiveForm(values)
      if (!parsed.ok) {
        setErrors(parsed.errors)
        throw new Error(t`Confira os campos destacados.`)
      }
      return calibraApi.marks.receiveLot({ body: parsed.payload })
    },
    onSuccess: async (response) => {
      toast.success(t`Marcas recebidas`)
      await queryClient.invalidateQueries({ queryKey: markKeys.all })
      await navigate({
        to: '/dashboard/marks/lots/$lotId',
        params: { lotId: response.data.publicId },
      })
    },
    onError: (error) => toast.error(error.message),
  })
  const error = (key: string) =>
    errors[key] ? refusalLabel(errors[key]) : undefined
  const chooseType = (markType: MarkTypeId) => {
    setValues((current) => ({
      ...current,
      markType,
      supplyModel: resolveSupplyModel(markType, authorization?.markSupply),
    }))
  }
  const origin = values.supplyModel
  const count = feedback.state === 'ok' ? feedback.count : 0
  const firstDisplay = feedback.state === 'ok' ? feedback.first : ''
  const lastDisplay = feedback.state === 'ok' ? feedback.last : ''
  return (
    <MarksLayout active={null} title={t`Receber marcas`}>
      <Card className="max-w-3xl p-0">
        <Group title={t`O que chegou`}>
          <Field label={t`Tipo de marca`}>
            <NativeSelect
              className="w-full"
              value={values.markType ?? ''}
              onChange={(event) => {
                const next = types.find(
                  (type) => type.id === event.target.value,
                )
                if (next) chooseType(next.id)
              }}
            >
              {types.map((type) => (
                <NativeSelectOption key={type.id} value={type.id}>
                  {markTypeLabel(type.id)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          {values.markType ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {allowedSupplyModels(values.markType).map(
                (model: SupplyModel) => (
                  <label
                    key={model}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm ${origin === model ? 'border-foreground ring-1 ring-foreground' : ''}`}
                  >
                    <input
                      type="radio"
                      name="origin"
                      className="sr-only"
                      checked={origin === model}
                      onChange={() => set('supplyModel', model)}
                    />
                    {supplyModelLabel(model)}
                  </label>
                ),
              )}
            </div>
          ) : null}
          {values.markType &&
          origin &&
          origin !==
            resolveSupplyModel(values.markType, authorization?.markSupply) ? (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={values.rememberSupplyModel}
                onCheckedChange={(checked) =>
                  set('rememberSupplyModel', Boolean(checked))
                }
              />
              {t`Usar sempre esta origem para este tipo de marca`}
            </label>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-3">
            {serial ? (
              <>
                <Field label={t`Primeiro número`} error={error('firstNumber')}>
                  <Input
                    className="font-mono"
                    value={values.firstNumber}
                    onChange={(event) => set('firstNumber', event.target.value)}
                  />
                </Field>
                <Field label={t`Último número`} error={error('lastNumber')}>
                  <Input
                    className="font-mono"
                    value={values.lastNumber}
                    onChange={(event) => set('lastNumber', event.target.value)}
                  />
                </Field>
              </>
            ) : null}
            <Field label={t`Quantidade`} error={error('quantity')}>
              <Input
                inputMode="numeric"
                value={values.quantity}
                onChange={(event) => set('quantity', event.target.value)}
              />
            </Field>
          </div>
          {serial && feedback.state === 'ok' ? (
            <p className="flex items-center gap-1.5 text-sm text-success-foreground">
              <CircleCheckIcon className="size-4" />
              {t`${count} números, de ${firstDisplay} a ${lastDisplay}. Dígitos conferidos.`}
            </p>
          ) : serial && feedback.state === 'refused' ? (
            <p role="alert" className="text-destructive-foreground text-sm">
              {refusalLabel(feedback.reason)}
            </p>
          ) : null}
          <Field label={t`Data do recebimento`}>
            <Input
              type="date"
              value={values.receivedOn}
              onChange={(event) => set('receivedOn', event.target.value)}
            />
          </Field>
        </Group>
        {origin === 'authority_fee_slip' ? (
          <Group title={t`GRU e retirada no órgão`}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t`Número da solicitação no órgão`}>
                <Input
                  value={values.authorityRequestRef}
                  onChange={(event) =>
                    set('authorityRequestRef', event.target.value)
                  }
                />
              </Field>
              <Field label={t`Data da solicitação`}>
                <Input
                  type="date"
                  value={values.authorityRequestDate}
                  onChange={(event) =>
                    set('authorityRequestDate', event.target.value)
                  }
                />
              </Field>
              <Field label={t`Número da GRU`}>
                <Input
                  value={values.feeSlipNumber}
                  onChange={(event) => set('feeSlipNumber', event.target.value)}
                />
              </Field>
              <Field label={t`Valor pago`}>
                <Input
                  inputMode="decimal"
                  value={values.feeAmount}
                  onChange={(event) => set('feeAmount', event.target.value)}
                />
              </Field>
              <Field label={t`Data do pagamento`}>
                <Input
                  type="date"
                  value={values.feePaidOn}
                  onChange={(event) => set('feePaidOn', event.target.value)}
                />
              </Field>
              <Field label={t`Retirada no órgão em`}>
                <Input
                  type="date"
                  value={values.handoverOn}
                  onChange={(event) => set('handoverOn', event.target.value)}
                />
              </Field>
              <Field label={t`Retirada por`}>
                <Input
                  value={values.handoverBy}
                  onChange={(event) => set('handoverBy', event.target.value)}
                />
              </Field>
            </div>
            <AttachButton
              attached={values.feeProofAttachmentId !== null}
              onAttached={(id) => set('feeProofAttachmentId', id)}
            />
          </Group>
        ) : null}
        {origin === 'approved_supplier' ? (
          <Group title={t`Pedido de numeração e nota fiscal`}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t`Pedido de numeração no órgão`}>
                <Input
                  value={values.authorityRequestRef}
                  onChange={(event) =>
                    set('authorityRequestRef', event.target.value)
                  }
                />
              </Field>
              <Field label={t`Quantidade liberada`}>
                <Input
                  inputMode="numeric"
                  value={values.authorityRequestQuantity}
                  onChange={(event) =>
                    set('authorityRequestQuantity', event.target.value)
                  }
                />
              </Field>
              <Field label={t`Fornecedor habilitado`}>
                <Input
                  value={values.supplierName}
                  onChange={(event) => set('supplierName', event.target.value)}
                />
              </Field>
              <Field label={t`CNPJ do fornecedor`}>
                <Input
                  value={values.supplierTaxId}
                  onChange={(event) => set('supplierTaxId', event.target.value)}
                />
              </Field>
              <Field label={t`Número da nota fiscal`}>
                <Input
                  value={values.invoiceNumber}
                  onChange={(event) => set('invoiceNumber', event.target.value)}
                />
              </Field>
              <Field label={t`Data da nota`}>
                <Input
                  type="date"
                  value={values.invoiceDate}
                  onChange={(event) => set('invoiceDate', event.target.value)}
                />
              </Field>
              <Field label={t`Nota anexada no sistema do órgão em`}>
                <Input
                  type="date"
                  value={values.invoiceFiledWithAuthorityOn}
                  onChange={(event) =>
                    set('invoiceFiledWithAuthorityOn', event.target.value)
                  }
                />
              </Field>
              <Field label={t`Lote da embalagem`}>
                <Input
                  value={values.packLotCode}
                  onChange={(event) => set('packLotCode', event.target.value)}
                />
              </Field>
            </div>
            <AttachButton
              attached={values.invoiceAttachmentId !== null}
              onAttached={(id) => set('invoiceAttachmentId', id)}
            />
          </Group>
        ) : null}
        {origin === 'authority_free' || origin === 'accreditation_body' ? (
          <Group title={t`Entrega das marcas`}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t`Número do pedido`}>
                <Input
                  value={values.authorityRequestRef}
                  onChange={(event) =>
                    set('authorityRequestRef', event.target.value)
                  }
                />
              </Field>
              <Field label={t`Entregue em`}>
                <Input
                  type="date"
                  value={values.handoverOn}
                  onChange={(event) => set('handoverOn', event.target.value)}
                />
              </Field>
              {info?.periodBound ? (
                <>
                  <Field label={t`Válido de`}>
                    <Input
                      type="date"
                      value={values.validFrom}
                      onChange={(event) => set('validFrom', event.target.value)}
                    />
                  </Field>
                  <Field label={t`Válido até`}>
                    <Input
                      type="date"
                      value={values.validUntil}
                      onChange={(event) =>
                        set('validUntil', event.target.value)
                      }
                    />
                  </Field>
                </>
              ) : null}
            </div>
            <AttachButton
              attached={values.handoverReceiptAttachmentId !== null}
              onAttached={(id) => set('handoverReceiptAttachmentId', id)}
            />
          </Group>
        ) : null}
        {origin === 'own' ? (
          <Group title={t`Fornecedor`}>
            <Field label={t`Fornecedor`}>
              <Input
                value={values.supplierName}
                onChange={(event) => set('supplierName', event.target.value)}
              />
            </Field>
          </Group>
        ) : null}
        {values.confirmsLegacySeries ? (
          <Group title={t`Série informada antes`}>
            <p className="font-mono text-sm">{values.confirmsLegacySeries}</p>
            <p className="text-muted-foreground text-xs">
              {t`Ao receber, esta linha sai da lista de séries informadas antes.`}
            </p>
          </Group>
        ) : null}
        <div className="flex gap-2 border-t px-5 py-3">
          <Button
            loading={receive.isPending}
            disabled={!authorization}
            onClick={() => receive.mutate()}
          >
            {t`Receber marcas`}
          </Button>
          <Button
            variant="outline"
            onClick={() => void navigate({ to: '/dashboard/marks' })}
          >
            {t`Cancelar`}
          </Button>
        </div>
      </Card>
    </MarksLayout>
  )
}
