import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Building2Icon,
  CircleAlertIcon,
  CircleCheckIcon,
  CoinsIcon,
  EllipsisIcon,
  Maximize2Icon,
  PackageIcon,
  XIcon,
} from 'lucide-react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { showFieldErrors } from '@calibra-facil/ui/field-errors'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogClose,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldError, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Kbd, KbdGroup } from '@calibra-facil/ui/kbd'
import {
  PropertyChip,
  PropertyPicker,
  PropertyPopover,
} from '@calibra-facil/ui/property-pill'
import { KeyboardShortcuts } from '@calibra-facil/ui/shortcuts'
import { Switch } from '@calibra-facil/ui/switch'
import { Textarea } from '@calibra-facil/ui/textarea'
import { formatNumber } from '@calibra-facil/shared/format'

import { calibraApi } from '@/utils/api'
import { createSubmitShortcut } from '@/app/shell/shortcuts'
import { useIsMacPlatform } from '@/app/shell/use-mac-platform'
import { useDashboardUnits } from '@/hooks/use-dashboard-units'
import { assetKeys } from '@/features/assets/keys'
import {
  AssetCreateForm,
  type CreatedAsset,
} from '@/features/assets/components/asset-create-form'
import { EntityFormSheet } from '@/features/service-orders/components/entity-form-sheet'
import {
  applyServiceOrderFieldChange,
  INITIAL_SERVICE_ORDER_FORM,
  missingServiceOrderFields,
  nextInstrumentFormData,
  parseServiceOrderForm,
  type ServiceOrderCreatePayload,
  type ServiceOrderFormData,
  type ServiceOrderFormField,
} from '@/features/service-orders/forms'
import { serviceOrderKeys } from '@/features/service-orders/keys'
import { intakeInstrumentSearchQueryOptions } from '@/features/service-orders/queries'
import type { IntakeInstrument } from '@/features/service-orders/types'
import { ChosenInstrument, InstrumentSearch } from './instrument-search'
import {
  deliveryMethodOptions,
  intakeTypeOptions,
  optionIcon,
  optionLabel,
  priorityOptions,
  priorityTone,
  serviceLocationOptions,
} from './intake-model'

type CreatedOrderLink = { publicId: string; serviceOrderNumber: string }
type ChosenCustomer = { id: number; name: string; suspended: boolean }

export function ServiceOrderCreateDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isMac = useIsMacPlatform()
  const { hasMultiUnit, currentUnitLabel } = useDashboardUnits()
  const [formData, setFormData] = useState<ServiceOrderFormData>(
    INITIAL_SERVICE_ORDER_FORM,
  )
  const [instrument, setInstrument] = useState<IntakeInstrument | null>(null)
  const [customer, setCustomer] = useState<ChosenCustomer | null>(null)
  const [errors, setErrors] = useState<
    Partial<Record<ServiceOrderFormField, string>>
  >({})
  const [createMore, setCreateMore] = useState(false)
  const [created, setCreated] = useState<CreatedOrderLink[]>([])
  const [searchKey, setSearchKey] = useState(0)
  const [newInstrumentTag, setNewInstrumentTag] = useState<string | null>(null)
  const searchListOpen = useRef(false)
  const searchInput = useRef<HTMLInputElement>(null)
  const defectInput = useRef<HTMLTextAreaElement>(null)

  const sealingApplies = instrument?.metrologyRegime === 'LEGAL'
  const effectiveForm: ServiceOrderFormData = {
    ...formData,
    removedSealingMarkNumber: sealingApplies
      ? formData.removedSealingMarkNumber
      : '',
  }
  const missing = missingServiceOrderFields(effectiveForm)
  const suspended = customer?.suspended === true

  const createMutation = useMutation({
    mutationFn: async ({
      payload,
    }: {
      payload: ServiceOrderCreatePayload
      more: boolean
    }) => calibraApi.serviceOrders.create({ body: payload }),
    onSuccess: (result, { more }) => {
      void queryClient.invalidateQueries({ queryKey: serviceOrderKeys.all })
      void queryClient.invalidateQueries({ queryKey: assetKeys.all })
      const { publicId, serviceOrderNumber } = result.data
      const openOrder = () =>
        void navigate({
          to: '/dashboard/service-orders/$publicId',
          params: { publicId },
        })
      if (!more) {
        toast.success(t`OS criada com comprovante e etiqueta em processamento`)
        onOpenChange(false)
        openOrder()
        return
      }
      setCreated((current) => [{ publicId, serviceOrderNumber }, ...current])
      setFormData(nextInstrumentFormData)
      setInstrument(null)
      setErrors({})
      setSearchKey((key) => key + 1)
      focusWhenReady(() => searchInput.current)
      toast.success(t`${serviceOrderNumber} criada`, {
        description: t`Comprovante e etiqueta em processamento.`,
        action: { label: t`Abrir OS`, onClick: openOrder },
      })
    },
    onError: (error) => toast.error(error.message),
  })
  const pending = createMutation.isPending

  const updateField = <TKey extends keyof ServiceOrderFormData>(
    field: TKey,
    value: ServiceOrderFormData[TKey],
  ) => {
    setFormData((current) =>
      applyServiceOrderFieldChange(current, field, value),
    )
    if (errors[field]) {
      setErrors((current) => ({ ...current, [field]: undefined }))
    }
  }

  const chooseInstrument = (next: IntakeInstrument) => {
    setInstrument(next)
    setCustomer({
      id: next.customerId,
      name: next.customerName,
      suspended: next.customerSuspended,
    })
    setFormData((current) => ({
      ...current,
      customerId: next.customerId,
      assetId: next.id,
      removedSealingMarkNumber:
        next.metrologyRegime === 'LEGAL'
          ? current.removedSealingMarkNumber
          : '',
    }))
    setErrors((current) => ({
      ...current,
      customerId: undefined,
      assetId: undefined,
    }))
    focusWhenReady(() => defectInput.current)
  }

  const clearInstrument = () => {
    setInstrument(null)
    setFormData((current) => ({ ...current, assetId: null }))
    setSearchKey((key) => key + 1)
    focusWhenReady(() => searchInput.current)
  }

  const instrumentCreated = async (asset: CreatedAsset) => {
    setNewInstrumentTag(null)
    void queryClient.invalidateQueries({ queryKey: assetKeys.all })
    const assetName = asset.name
    toast.success(t`Instrumento "${assetName}" criado e selecionado`)
    const found = await queryClient
      .fetchQuery(intakeInstrumentSearchQueryOptions(asset.tag))
      .then((result) => result.data.find((match) => match.id === asset.id))
      .catch(() => undefined)
    chooseInstrument(
      found ?? {
        id: asset.id,
        name: asset.name,
        tag: asset.tag,
        serialNumber: asset.serialNumber,
        manufacturer: asset.manufacturer,
        model: asset.model,
        assetTypeName: asset.assetTypeName,
        assetTypeSlug: asset.assetTypeSlug,
        status: asset.status,
        metrologyRegime: asset.metrologyRegime,
        lastCalibrationDate: asset.lastCalibrationDate,
        nextCalibrationDate: asset.nextCalibrationDate,
        customerId: asset.customerId,
        customerName: customer?.id === asset.customerId ? customer.name : '',
        customerTaxId: null,
        customerSuspended: false,
        openServiceOrder: null,
      },
    )
  }

  const submit = (more: boolean) => {
    if (pending || newInstrumentTag !== null) return
    if (suspended) {
      toast.error(
        t`Cliente suspenso. Regularize a qualificação antes de abrir uma nova OS.`,
      )
      return
    }
    const parsed = parseServiceOrderForm(effectiveForm)
    if (!parsed.success) {
      showFieldErrors(
        null,
        () =>
          setErrors(
            Object.fromEntries(
              parsed.fieldErrors.map((error) => [error.field, error.message]),
            ),
          ),
        parsed.message,
      )
      return
    }
    setErrors({})
    createMutation.mutate({ payload: parsed.data, more })
  }

  const changeOpen = (next: boolean, details?: { reason?: string }) => {
    if (!next && details?.reason === 'escape-key' && searchListOpen.current) {
      return
    }
    if (!next && newInstrumentTag !== null) return
    if (
      !next &&
      details?.reason === 'outside-press' &&
      (formData.claimedDefect.trim() || formData.intakeCondition.trim())
    ) {
      return
    }
    onOpenChange(next)
  }

  const locations = serviceLocationOptions()
  const intakeTypes = intakeTypeOptions()
  const deliveries = deliveryMethodOptions()
  const priorities = priorityOptions()
  const carrierName = formData.carrierName.trim()
  const thirdPartyName = formData.thirdPartyName.trim()
  const intakeDisplay =
    formData.intakeType === 'carrier' && carrierName
      ? `${optionLabel(intakeTypes, formData.intakeType)} · ${carrierName}`
      : formData.intakeType === 'third_party' && thirdPartyName
        ? `${optionLabel(intakeTypes, formData.intakeType)} · ${thirdPartyName}`
        : optionLabel(intakeTypes, formData.intakeType)
  const intakeIncomplete =
    (formData.intakeType === 'carrier' && !carrierName) ||
    (formData.intakeType === 'third_party' && !thirdPartyName)
  const extras = [
    formData.invoiceRemittanceNumber,
    formData.invoiceRemittanceKey,
    formData.clientVisibleNotes,
    formData.internalNotes,
    sealingApplies ? formData.removedSealingMarkNumber : '',
  ].filter((value) => value.trim()).length
  const modKey = isMac ? '⌘' : t`Ctrl`
  const blocked = missing.length > 0 || suspended || pending

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      {open ? (
        <KeyboardShortcuts
          shortcuts={[
            createSubmitShortcut((event) => {
              if (newInstrumentTag !== null) return false
              submit(createMore || event.shiftKey)
            }),
          ]}
        />
      ) : null}
      <DialogPopup
        className="max-w-[760px] max-sm:min-h-[calc(100dvh-3rem)]"
        data-testid="service-order-create-dialog"
        initialFocus={searchInput}
        showCloseButton={false}
      >
        <div className="flex items-center gap-2 px-5 pt-4 sm:px-6">
          {hasMultiUnit ? (
            <>
              <span className="inline-flex h-7 max-w-40 items-center gap-1.5 rounded-md border px-2 text-sm">
                <Building2Icon
                  aria-hidden
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <span className="truncate">{currentUnitLabel}</span>
              </span>
              <span aria-hidden className="text-muted-foreground">
                ›
              </span>
            </>
          ) : null}
          <DialogTitle className="font-medium font-sans text-sm">
            {t`Nova OS`}
          </DialogTitle>
          <div className="ms-auto flex items-center gap-1">
            <Button
              aria-label={t`Abrir na página completa`}
              onClick={() => onOpenChange(false)}
              render={
                <Link
                  search={{
                    customerId: formData.customerId ?? undefined,
                    assetId: formData.assetId ?? undefined,
                  }}
                  to="/dashboard/service-orders/new"
                />
              }
              size="icon-sm"
              title={t`Abrir na página completa`}
              variant="ghost"
            >
              <Maximize2Icon />
            </Button>
            <DialogClose
              render={
                <Button aria-label={t`Fechar`} size="icon-sm" variant="ghost" />
              }
            >
              <XIcon />
            </DialogClose>
          </div>
        </div>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            submit(createMore)
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4 pb-5 sm:px-6">
            {instrument ? (
              <ChosenInstrument
                disabled={pending}
                instrument={instrument}
                onClear={clearInstrument}
              />
            ) : (
              <InstrumentSearch
                disabled={pending}
                inputRef={searchInput}
                key={searchKey}
                onCreateInstrument={setNewInstrumentTag}
                onListOpenChange={(listOpen) => {
                  searchListOpen.current = listOpen
                }}
                onSelect={chooseInstrument}
                preferredCustomerId={customer?.id ?? null}
              />
            )}
            {errors.assetId || errors.customerId ? (
              <FieldError>{errors.assetId ?? errors.customerId}</FieldError>
            ) : null}
            {suspended ? (
              <FieldError>
                {t`Cliente suspenso. Regularize a qualificação antes de abrir uma nova OS.`}
              </FieldError>
            ) : null}
            {instrument?.openServiceOrder ? (
              <OpenOrderNotice order={instrument.openServiceOrder} />
            ) : null}

            <div className="flex flex-col gap-3 border-t pt-4">
              <Field>
                <FieldLabel>{t`Defeito reclamado *`}</FieldLabel>
                <Textarea
                  className="min-h-0 resize-none px-0 py-0 text-base max-sm:min-h-0 sm:text-sm"
                  disabled={pending}
                  onChange={(event) =>
                    updateField('claimedDefect', event.target.value)
                  }
                  placeholder={t`O que o cliente relata`}
                  ref={defectInput}
                  rows={1}
                  unstyled
                  value={formData.claimedDefect}
                />
                {errors.claimedDefect ? (
                  <FieldError>{errors.claimedDefect}</FieldError>
                ) : null}
              </Field>
              <Field>
                <FieldLabel>{t`Condição aparente *`}</FieldLabel>
                <Textarea
                  className="min-h-0 resize-none px-0 py-0 text-base max-sm:min-h-0 sm:text-sm"
                  disabled={pending}
                  onChange={(event) =>
                    updateField('intakeCondition', event.target.value)
                  }
                  placeholder={t`Estado físico, danos, lacres, embalagem`}
                  rows={1}
                  unstyled
                  value={formData.intakeCondition}
                />
                {errors.intakeCondition ? (
                  <FieldError>{errors.intakeCondition}</FieldError>
                ) : null}
              </Field>
            </div>

            <div
              aria-label={t`Propriedades da OS`}
              className="flex flex-wrap gap-2"
              role="group"
            >
              {customer ? (
                <PropertyChip
                  icon={Building2Icon}
                  tone={customer.suspended ? 'critical' : undefined}
                >
                  {customer.name}
                </PropertyChip>
              ) : null}
              <PropertyPicker
                disabled={pending}
                display={optionLabel(
                  locations,
                  formData.isExternalService ? 'field' : 'lab',
                )}
                icon={optionIcon(
                  locations,
                  formData.isExternalService ? 'field' : 'lab',
                )}
                label={t`Local do serviço`}
                onValueChange={(value) =>
                  updateField('isExternalService', value === 'field')
                }
                options={locations}
                value={formData.isExternalService ? 'field' : 'lab'}
              />
              {formData.isExternalService ? null : (
                <>
                  <PropertyPicker
                    data-testid="intake-type-pill"
                    disabled={pending}
                    display={intakeDisplay}
                    icon={optionIcon(intakeTypes, formData.intakeType)}
                    keepOpenFor={(value) =>
                      value === 'carrier' || value === 'third_party'
                    }
                    label={t`Tipo de entrada`}
                    onValueChange={(value) => updateField('intakeType', value)}
                    options={intakeTypes}
                    tone={
                      intakeIncomplete &&
                      (errors.carrierName || errors.thirdPartyName)
                        ? 'critical'
                        : undefined
                    }
                    value={formData.intakeType}
                  >
                    {formData.intakeType === 'carrier' ? (
                      <>
                        <Field>
                          <FieldLabel>{t`Transportadora *`}</FieldLabel>
                          <Input
                            onChange={(event) =>
                              updateField('carrierName', event.target.value)
                            }
                            value={formData.carrierName}
                          />
                          {errors.carrierName ? (
                            <FieldError>{errors.carrierName}</FieldError>
                          ) : null}
                        </Field>
                        <Field>
                          <FieldLabel>{t`Documento da transportadora`}</FieldLabel>
                          <Input
                            onChange={(event) =>
                              updateField('carrierDocument', event.target.value)
                            }
                            value={formData.carrierDocument}
                          />
                        </Field>
                      </>
                    ) : null}
                    {formData.intakeType === 'third_party' ? (
                      <>
                        <Field>
                          <FieldLabel>{t`Portador *`}</FieldLabel>
                          <Input
                            onChange={(event) =>
                              updateField('thirdPartyName', event.target.value)
                            }
                            value={formData.thirdPartyName}
                          />
                          {errors.thirdPartyName ? (
                            <FieldError>{errors.thirdPartyName}</FieldError>
                          ) : null}
                        </Field>
                        <Field>
                          <FieldLabel>{t`Documento`}</FieldLabel>
                          <Input
                            onChange={(event) =>
                              updateField(
                                'thirdPartyDocument',
                                event.target.value,
                              )
                            }
                            value={formData.thirdPartyDocument}
                          />
                        </Field>
                        <Field>
                          <FieldLabel>{t`Telefone`}</FieldLabel>
                          <Input
                            inputMode="tel"
                            onChange={(event) =>
                              updateField('thirdPartyPhone', event.target.value)
                            }
                            value={formData.thirdPartyPhone}
                          />
                        </Field>
                      </>
                    ) : null}
                  </PropertyPicker>
                  <PropertyPicker
                    disabled={pending}
                    display={optionLabel(deliveries, formData.deliveryMethod)}
                    icon={optionIcon(deliveries, formData.deliveryMethod)}
                    label={t`Devolução`}
                    onValueChange={(value) =>
                      updateField('deliveryMethod', value)
                    }
                    options={deliveries}
                    value={formData.deliveryMethod}
                  />
                </>
              )}
              <PropertyPicker
                disabled={pending}
                display={
                  formData.priority === 'normal'
                    ? t`Prioridade`
                    : optionLabel(priorities, formData.priority)
                }
                icon={optionIcon(priorities, formData.priority)}
                label={t`Prioridade`}
                onValueChange={(value) => updateField('priority', value)}
                options={priorities}
                tone={priorityTone(formData.priority)}
                unset={formData.priority === 'normal'}
                value={formData.priority}
              />
              <PropertyPopover
                disabled={pending}
                display={formData.accessories.trim() || t`Acessórios`}
                icon={PackageIcon}
                label={t`Acessórios recebidos`}
                unset={!formData.accessories.trim()}
              >
                <Field>
                  <FieldLabel>{t`Acessórios recebidos`}</FieldLabel>
                  <Input
                    onChange={(event) =>
                      updateField('accessories', event.target.value)
                    }
                    placeholder={t`Fonte, cabo, maleta, adaptadores`}
                    value={formData.accessories}
                  />
                </Field>
              </PropertyPopover>
              <PropertyPopover
                disabled={pending}
                display={
                  formData.evaluationFeeCents.trim()
                    ? t`Taxa ${formData.evaluationFeeCents.trim()}`
                    : t`Taxa de avaliação`
                }
                icon={CoinsIcon}
                label={t`Taxa de avaliação`}
                tone={errors.evaluationFeeCents ? 'critical' : undefined}
                unset={!formData.evaluationFeeCents.trim()}
              >
                <Field>
                  <FieldLabel>{t`Taxa de avaliação`}</FieldLabel>
                  <Input
                    className="tabular-nums"
                    inputMode="decimal"
                    onChange={(event) =>
                      updateField('evaluationFeeCents', event.target.value)
                    }
                    placeholder={formatNumber(0, {
                      decimals: 2,
                      grouping: false,
                    })}
                    value={formData.evaluationFeeCents}
                  />
                  {errors.evaluationFeeCents ? (
                    <FieldError>{errors.evaluationFeeCents}</FieldError>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      {t`Opcional, aplicada se o orçamento for recusado.`}
                    </p>
                  )}
                </Field>
              </PropertyPopover>
              <PropertyPopover
                className="w-[min(24rem,calc(100vw-2rem))]"
                disabled={pending}
                display={extras > 0 ? t`Mais · ${extras}` : t`Mais`}
                icon={EllipsisIcon}
                label={t`Mais campos`}
                unset={extras === 0}
              >
                <Field>
                  <FieldLabel>{t`NF de remessa`}</FieldLabel>
                  <Input
                    onChange={(event) =>
                      updateField('invoiceRemittanceNumber', event.target.value)
                    }
                    value={formData.invoiceRemittanceNumber}
                  />
                </Field>
                <Field>
                  <FieldLabel>{t`Chave NF-e`}</FieldLabel>
                  <Input
                    className="font-mono"
                    onChange={(event) =>
                      updateField('invoiceRemittanceKey', event.target.value)
                    }
                    value={formData.invoiceRemittanceKey}
                  />
                </Field>
                {sealingApplies ? (
                  <Field>
                    <FieldLabel>{t`Marca de selagem retirada`}</FieldLabel>
                    <Input
                      onChange={(event) =>
                        updateField(
                          'removedSealingMarkNumber',
                          event.target.value,
                        )
                      }
                      placeholder={t`Nº da marca de selagem retirada`}
                      value={formData.removedSealingMarkNumber}
                    />
                  </Field>
                ) : null}
                <Field>
                  <FieldLabel>{t`Observação visível ao cliente`}</FieldLabel>
                  <Textarea
                    onChange={(event) =>
                      updateField('clientVisibleNotes', event.target.value)
                    }
                    size="sm"
                    value={formData.clientVisibleNotes}
                  />
                </Field>
                <Field>
                  <FieldLabel>{t`Observação interna`}</FieldLabel>
                  <Textarea
                    onChange={(event) =>
                      updateField('internalNotes', event.target.value)
                    }
                    size="sm"
                    value={formData.internalNotes}
                  />
                </Field>
              </PropertyPopover>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t bg-muted/72 px-5 py-3 sm:flex-row sm:items-center sm:rounded-b-[calc(var(--radius-2xl)-1px)] sm:px-6">
            <div
              aria-live="polite"
              className="flex min-w-0 flex-1 items-center gap-1.5 text-muted-foreground text-sm"
              data-testid="service-order-create-status"
            >
              {created.length > 0 ? (
                <>
                  <CircleCheckIcon
                    aria-hidden
                    className="size-4 shrink-0 text-success"
                  />
                  <span className="shrink-0">{t`Criadas agora:`}</span>
                  <span className="flex min-w-0 flex-wrap gap-x-1.5">
                    {created.slice(0, 4).map((order) => (
                      <Link
                        className="font-mono text-link text-xs hover:underline"
                        key={order.publicId}
                        onClick={() => onOpenChange(false)}
                        params={{ publicId: order.publicId }}
                        to="/dashboard/service-orders/$publicId"
                      >
                        {order.serviceOrderNumber}
                      </Link>
                    ))}
                    {created.length > 4 ? (
                      <span className="text-xs">+{created.length - 4}</span>
                    ) : null}
                  </span>
                </>
              ) : missing.length > 0 ? (
                <>
                  <CircleAlertIcon aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">
                    {t`Falta: ${missing.join(', ')}`}
                  </span>
                </>
              ) : (
                <span className="truncate">
                  {t`Gera o número, o comprovante de recebimento e a etiqueta.`}
                </span>
              )}
            </div>
            <div className="flex items-center justify-end gap-3">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={createMore}
                  data-testid="service-order-create-more"
                  disabled={pending}
                  onCheckedChange={setCreateMore}
                />
                {t`Criar mais`}
              </label>
              <Button
                data-testid="service-order-create-submit"
                disabled={blocked}
                loading={pending}
                title={t`Criar OS (${modKey}+Enter)`}
                type="submit"
              >
                {t`Criar OS`}
                <KbdGroup aria-hidden className="max-sm:hidden">
                  <Kbd>{modKey}</Kbd>
                  <Kbd>↵</Kbd>
                </KbdGroup>
              </Button>
            </div>
          </div>
        </form>

        <EntityFormSheet
          description={t`Cadastro mínimo: ele já fica selecionado na OS ao salvar.`}
          onOpenChange={(sheetOpen) => {
            if (!sheetOpen) setNewInstrumentTag(null)
          }}
          open={newInstrumentTag !== null}
          title={t`Novo instrumento`}
        >
          {newInstrumentTag !== null ? (
            <AssetCreateForm
              defaultCustomerId={customer?.id ?? null}
              defaultTag={newInstrumentTag}
              onCancel={() => setNewInstrumentTag(null)}
              onSaved={(asset) => void instrumentCreated(asset)}
              variant="sheet"
            />
          ) : null}
        </EntityFormSheet>
      </DialogPopup>
    </Dialog>
  )
}

function OpenOrderNotice({
  order,
}: {
  order: NonNullable<IntakeInstrument['openServiceOrder']>
}) {
  const number = order.serviceOrderNumber
  return (
    <p className="text-muted-foreground text-sm">
      <Trans>
        Este instrumento já está no laboratório em{' '}
        <Link
          className="font-mono text-link hover:underline"
          params={{ publicId: order.publicId }}
          to="/dashboard/service-orders/$publicId"
        >
          {number}
        </Link>
        . Abra outra OS só para um serviço separado.
      </Trans>
    </p>
  )
}

function focusWhenReady(read: () => HTMLElement | null, triesLeft = 30): void {
  requestAnimationFrame(() => {
    const node = read()
    if (node && !node.matches(':disabled')) node.focus()
    else if (triesLeft > 0) focusWhenReady(read, triesLeft - 1)
  })
}
