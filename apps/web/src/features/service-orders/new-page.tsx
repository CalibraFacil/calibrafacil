import { t } from '@lingui/core/macro'
import { formatNumber } from '@calibra-facil/shared/format'
import {
  assetRouteId,
  clientRouteId,
} from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { PencilLineIcon, PlusIcon } from 'lucide-react'

import { calibraApi } from '@/utils/api'
import { getPortalBaseUrl } from '@/app/config/runtime'
import {
  useNewServiceOrderAssetsData,
  useNewServiceOrderCustomersData,
} from '@/features/service-orders/queries'
import type { NewServiceOrderCustomer } from '@/features/service-orders/types'
import type { NewServiceOrderSearch } from '@/features/service-orders/new-order-prefill'
import { customerDetailQueryOptions } from '@/features/customers/queries'
import {
  nextInstrumentFormData,
  parseServiceOrderForm,
  submitIntentFromKey,
  type ServiceOrderCreatePayload,
  type ServiceOrderFormData,
  type ServiceOrderFormField,
  type ServiceOrderSubmitIntent,
} from '@/features/service-orders/forms'
import {
  CustomerCreateForm,
  getCustomerInvitationId,
  type CreatedCustomer,
} from '@/features/customers/components/customer-create-form'
import type { UpdatedCustomer } from '@/features/customers/components/customer-edit-form'
import {
  AssetCreateForm,
  type CreatedAsset,
} from '@/features/assets/components/asset-create-form'
import type { UpdatedAsset } from '@/features/assets/components/asset-edit-form'
import { EntityFormSheet } from '@/features/service-orders/components/entity-form-sheet'
import {
  AssetEditSheetBody,
  CustomerEditSheetBody,
} from '@/features/service-orders/components/entity-edit-sheet-bodies'
import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { Kbd, KbdGroup } from '@calibra-facil/ui/kbd'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { Textarea } from '@calibra-facil/ui/textarea'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormRow, FormSection } from '@calibra-facil/ui/form-section'
import { OnSiteVisitIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { RecordIconTile } from '@/shared/related-records'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@calibra-facil/ui/combobox'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { useIsMacPlatform } from '@/app/shell/use-mac-platform'
import { serviceOrderKeys } from '@/features/service-orders/keys'
import { customerKeys } from '@/features/customers/keys'
import { assetKeys } from '@/features/assets/keys'

type EntitySheetKind =
  | 'customer-create'
  | 'customer-edit'
  | 'asset-create'
  | 'asset-edit'

const initialFormData: ServiceOrderFormData = {
  customerId: null,
  assetId: null,
  intakeType: 'counter',
  isExternalService: false,
  priority: 'normal',
  deliveryMethod: 'pickup_at_lab',
  claimedDefect: '',
  intakeCondition: '',
  accessories: '',
  removedSealingMarkNumber: '',
  invoiceRemittanceNumber: '',
  invoiceRemittanceKey: '',
  carrierName: '',
  carrierDocument: '',
  thirdPartyName: '',
  thirdPartyDocument: '',
  thirdPartyPhone: '',
  clientVisibleNotes: '',
  internalNotes: '',
  evaluationFeeCents: '',
}

function parseIntakeType(value: string): ServiceOrderFormData['intakeType'] {
  switch (value) {
    case 'carrier':
    case 'third_party':
    case 'internal':
    case 'warranty_return':
      return value
    default:
      return 'counter'
  }
}

function parsePriority(value: string): ServiceOrderFormData['priority'] {
  switch (value) {
    case 'urgent':
    case 'contract':
    case 'warranty':
      return value
    default:
      return 'normal'
  }
}

function parseDeliveryMethod(
  value: string,
): ServiceOrderFormData['deliveryMethod'] {
  switch (value) {
    case 'ship_to_client':
    case 'third_party_pickup':
      return value
    default:
      return 'pickup_at_lab'
  }
}

const NO_PREFILL: NewServiceOrderSearch = {}

export function NewServiceOrderPage({
  prefill = NO_PREFILL,
}: {
  /** Customer and instrument chosen by the record that opened the form. */
  prefill?: NewServiceOrderSearch
} = {}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [formData, setFormData] = useState<ServiceOrderFormData>(() => ({
    ...initialFormData,
    customerId: prefill.customerId ?? null,
    assetId: prefill.assetId ?? null,
  }))
  const [customerSearch, setCustomerSearch] = useState('')
  const [assetSearch, setAssetSearch] = useState('')
  const [errors, setErrors] = useState<
    Partial<Record<ServiceOrderFormField, string>>
  >({})
  const [sheetKind, setSheetKind] = useState<EntitySheetKind | null>(null)
  // Records created/edited inline are merged into the selectors so they are
  // immediately selectable, even before the underlying list query refetches.
  const [pendingCustomerOption, setPendingCustomerOption] =
    useState<NewServiceOrderCustomer | null>(null)
  const [pendingAssetOption, setPendingAssetOption] = useState<
    CreatedAsset | UpdatedAsset | null
  >(null)
  // "Salvar e abrir outra" remounts the instrument field (a fresh `key`, so its
  // typed text and open list reset) and asks for focus on it. The section is
  // a disabled fieldset while the save is pending, so the focus waits for the
  // field to be enabled again.
  const [instrumentFieldKey, setInstrumentFieldKey] = useState(0)
  const instrumentInputRef = useRef<HTMLInputElement>(null)
  // Orders created in this sitting, newest first, so the counter can reach
  // each receipt without leaving the form.
  const [createdOrders, setCreatedOrders] = useState<CreatedOrderLink[]>([])
  const isMac = useIsMacPlatform()

  const { data: customersData, isLoading: customersLoading } =
    useNewServiceOrderCustomersData(customerSearch)
  const { data: assetsData, isLoading: assetsLoading } =
    useNewServiceOrderAssetsData({
      customerId: formData.customerId,
      search: assetSearch,
    })

  // A prefilled customer beyond the picker's first page: read it so the
  // field shows its name.
  const prefillMissing =
    prefill.customerId !== undefined &&
    customersData !== undefined &&
    !customersData.data.some((item) => item.id === prefill.customerId)
  const { data: prefillCustomer } = useQuery({
    ...customerDetailQueryOptions(String(prefill.customerId ?? 0)),
    enabled: prefillMissing,
  })

  const customerOptions = useMemo(() => {
    const base = customersData?.data ?? []
    if (
      prefillCustomer &&
      !base.some((item) => item.id === prefillCustomer.id)
    ) {
      return [
        {
          id: prefillCustomer.id,
          name: prefillCustomer.name,
          taxId: prefillCustomer.taxId,
          email: prefillCustomer.email,
          phone: prefillCustomer.phone,
          compliance: prefillCustomer.compliance,
        },
        ...base,
      ]
    }
    if (
      pendingCustomerOption &&
      !base.some((item) => item.id === pendingCustomerOption.id)
    ) {
      return [pendingCustomerOption, ...base]
    }
    return base
  }, [customersData?.data, pendingCustomerOption, prefillCustomer])

  const assetOptions = useMemo(() => {
    const base = assetsData?.data ?? []
    if (
      pendingAssetOption &&
      pendingAssetOption.customerId === formData.customerId &&
      !base.some((item) => item.id === pendingAssetOption.id)
    ) {
      return [pendingAssetOption, ...base]
    }
    return base
  }, [assetsData?.data, pendingAssetOption, formData.customerId])

  const selectedCustomer = useMemo(() => {
    if (!formData.customerId) return null
    return (
      customerOptions.find((item) => item.id === formData.customerId) ?? null
    )
  }, [customerOptions, formData.customerId])

  const selectedAsset = useMemo(() => {
    if (!formData.assetId) return null
    return assetOptions.find((item) => item.id === formData.assetId) ?? null
  }, [assetOptions, formData.assetId])

  const selectedCustomerName = selectedCustomer?.name ?? ''
  const selectedAssetLabel = selectedAsset
    ? `${selectedAsset.name} (${selectedAsset.tag})`
    : ''
  const selectedCustomerIsSuspended =
    selectedCustomer?.compliance?.qualificationStatus === 'suspended'

  const createMutation = useMutation({
    mutationFn: async ({
      payload,
    }: {
      payload: ServiceOrderCreatePayload
      intent: ServiceOrderSubmitIntent
    }) => calibraApi.serviceOrders.create({ body: payload }),
    // Nothing is shown as created until the server answers: the toast, the
    // link and the cleared instrument all wait for it.
    onSuccess: (result, { intent }) => {
      queryClient.invalidateQueries({ queryKey: serviceOrderKeys.all })
      const { publicId, serviceOrderNumber } = result.data
      if (intent === 'save') {
        toast.success(t`OS criada com comprovante e etiqueta em processamento`)
        navigate({
          to: '/dashboard/service-orders/$publicId',
          params: { publicId },
        })
        return
      }
      setCreatedOrders((current) => [
        { publicId, serviceOrderNumber },
        ...current,
      ])
      setFormData(nextInstrumentFormData)
      setAssetSearch('')
      setPendingAssetOption(null)
      setErrors({})
      setInstrumentFieldKey((key) => key + 1)
      focusWhenEnabled(() => instrumentInputRef.current)
      toast.success(t`${serviceOrderNumber} criada`, {
        description: t`Comprovante e etiqueta em processamento.`,
        action: {
          label: t`Abrir OS`,
          onClick: () =>
            navigate({
              to: '/dashboard/service-orders/$publicId',
              params: { publicId },
            }),
        },
      })
    },
    onError: (error) => toast.error(error.message),
  })

  const updateField = <TKey extends keyof ServiceOrderFormData>(
    field: TKey,
    value: ServiceOrderFormData[TKey],
  ) => {
    setFormData((current) => {
      const next = { ...current, [field]: value }
      if (field === 'customerId') {
        next.assetId = null
        setAssetSearch('')
      }
      if (field === 'intakeType' && value !== 'carrier') {
        next.carrierName = ''
        next.carrierDocument = ''
      }
      if (field === 'intakeType' && value !== 'third_party') {
        next.thirdPartyName = ''
        next.thirdPartyDocument = ''
        next.thirdPartyPhone = ''
      }
      if (field === 'intakeType' && value === 'warranty_return') {
        next.priority = 'warranty'
      }
      // Service location reshapes the section: an external (in-loco) job has no
      // lab intake, so force valid, non-contradictory hidden defaults and clear
      // the now-irrelevant intake-channel fields. Priority is location-agnostic
      // and preserved.
      if (field === 'isExternalService') {
        next.deliveryMethod = 'pickup_at_lab'
        if (value === true) {
          next.intakeType = 'internal'
          next.carrierName = ''
          next.carrierDocument = ''
          next.thirdPartyName = ''
          next.thirdPartyDocument = ''
          next.thirdPartyPhone = ''
        } else {
          next.intakeType = 'counter'
        }
      }
      return next
    })

    if (errors[field]) {
      setErrors((current) => ({ ...current, [field]: undefined }))
    }
  }

  const closeSheet = () => setSheetKind(null)

  const handleCustomerSaved = (customer: CreatedCustomer) => {
    setPendingCustomerOption({
      id: customer.id,
      name: customer.name,
      taxId: customer.taxId,
      email: customer.email,
      phone: customer.phone ?? null,
      compliance: customer.compliance,
    })
    // A different customer means any pending asset belongs to the old owner.
    setPendingAssetOption(null)
    updateField('customerId', customer.id)
    setCustomerSearch('')
    closeSheet()
    queryClient.invalidateQueries({ queryKey: customerKeys.all })
    const customerName = customer.name
    toast.success(t`Cliente "${customerName}" criado e selecionado`)

    const invitationId = getCustomerInvitationId(customer)
    if (invitationId) {
      toast(t`Convite do portal gerado`, {
        description: t`Copie o link e envie ao cliente para acessar o portal.`,
        action: {
          label: t`Copiar convite`,
          onClick: () => {
            void navigator.clipboard.writeText(
              `${getPortalBaseUrl()}/accept-invite?token=${invitationId}`,
            )
            toast.success(t`Link copiado!`)
          },
        },
      })
    }
  }

  const handleCustomerUpdated = (customer: UpdatedCustomer) => {
    setPendingCustomerOption({
      id: customer.id,
      name: customer.name ?? '',
      taxId: customer.taxId ?? null,
      email: customer.email ?? null,
      phone: customer.phone ?? null,
      compliance: customer.compliance,
    })
    closeSheet()
    queryClient.invalidateQueries({ queryKey: customerKeys.all })
  }

  const handleAssetSaved = (asset: CreatedAsset) => {
    setPendingAssetOption(asset)
    updateField('assetId', asset.id)
    setAssetSearch('')
    closeSheet()
    queryClient.invalidateQueries({ queryKey: assetKeys.all })
    const assetName = asset.name
    toast.success(t`Instrumento "${assetName}" criado e selecionado`)
  }

  const handleAssetUpdated = (asset: UpdatedAsset) => {
    setPendingAssetOption(asset)
    closeSheet()
    queryClient.invalidateQueries({ queryKey: assetKeys.all })
  }

  const submit = (intent: ServiceOrderSubmitIntent) => {
    if (selectedCustomerIsSuspended || createMutation.isPending) return

    // The marca de selagem only applies to instruments subject to legal metrology — never
    // carry a typed value into the payload if the chosen asset isn't subject.
    const parsed = parseServiceOrderForm({
      ...formData,
      removedSealingMarkNumber:
        selectedAsset?.metrologyRegime === 'LEGAL'
          ? formData.removedSealingMarkNumber
          : '',
    })
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.fieldErrors.map((error) => [error.field, error.message]),
        ),
      )
      toast.error(parsed.message)
      return
    }

    setErrors({})
    createMutation.mutate({ payload: parsed.data, intent })
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    submit('save')
  }

  // Ctrl/⌘+Enter works from any field (a textarea keeps a plain Enter);
  // adding Shift is "Salvar e abrir outra".
  const handleKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
    const intent = submitIntentFromKey(event)
    if (!intent) return
    event.preventDefault()
    submit(intent)
  }

  const submitBlocked =
    selectedCustomerIsSuspended ||
    !formData.customerId ||
    !formData.assetId ||
    createMutation.isPending

  const modKey = isMac ? '⌘' : t`Ctrl`
  const assetDetail = selectedAsset
    ? [
        selectedAsset.assetTypeName,
        selectedAsset.manufacturer,
        selectedAsset.model,
        selectedAsset.serialNumber
          ? serialLabel(selectedAsset.serialNumber)
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : ''

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Ordens de serviço`,
          render: <Link to="/dashboard/service-orders" />,
        }}
        media={<RecordIconTile kind="service-order" />}
        title={t`Nova ordem de serviço`}
        description={t`Registre a entrada do instrumento no laboratório e emita o comprovante de recebimento.`}
      />

      <form
        id="service-order-form"
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
        className="flex flex-col"
      >
        <FormSection
          title={t`Instrumento`}
          description={t`Cliente e instrumento que estão dando entrada. A OS é uma por instrumento.`}
          disabled={createMutation.isPending}
        >
          <Field>
            <div className="flex items-center justify-between gap-3">
              <FieldLabel>{t`Cliente *`}</FieldLabel>
              <div className="flex items-center gap-1">
                {formData.customerId ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setSheetKind('customer-edit')}
                  >
                    <PencilLineIcon />
                    {t`Editar`}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setSheetKind('customer-create')}
                >
                  <PlusIcon />
                  {t`Novo cliente`}
                </Button>
              </div>
            </div>
            <Combobox
              value={formData.customerId ? String(formData.customerId) : ''}
              onValueChange={(value) => {
                updateField('customerId', value ? Number(value) : null)
                setCustomerSearch('')
              }}
              disabled={createMutation.isPending}
            >
              <ComboboxInput
                placeholder={t`Buscar por nome, CNPJ/CPF ou e-mail`}
                value={selectedCustomerName || customerSearch}
                onChange={(event) => {
                  if (formData.customerId) {
                    updateField('customerId', null)
                  }
                  setCustomerSearch(event.target.value)
                }}
                showClear={!!formData.customerId || !!customerSearch}
              />
              <ComboboxContent>
                <ComboboxList>
                  <ComboboxEmpty>
                    {customersLoading
                      ? t`Carregando clientes…`
                      : t`Nenhum cliente encontrado`}
                  </ComboboxEmpty>
                  {customerOptions.map((customer) => (
                    <ComboboxItem key={customer.id} value={String(customer.id)}>
                      <div className="flex flex-col">
                        <span>{customer.name}</span>
                        <span className="text-muted-foreground text-xs">
                          {[customer.taxId, customer.email]
                            .filter(Boolean)
                            .join(' | ') || t`Sem documento/e-mail`}
                        </span>
                      </div>
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
            {errors.customerId && <FieldError>{errors.customerId}</FieldError>}
            {selectedCustomerIsSuspended && (
              <FieldError>
                {t`Cliente suspenso. Regularize a qualificação antes de abrir uma nova OS.`}
              </FieldError>
            )}
          </Field>

          <Field>
            <div className="flex items-center justify-between gap-3">
              <FieldLabel>{t`Instrumento *`}</FieldLabel>
              <div className="flex items-center gap-1">
                {formData.assetId ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setSheetKind('asset-edit')}
                  >
                    <PencilLineIcon />
                    {t`Editar`}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={!formData.customerId}
                  onClick={() => setSheetKind('asset-create')}
                >
                  <PlusIcon />
                  {t`Novo instrumento`}
                </Button>
              </div>
            </div>
            <Combobox
              key={instrumentFieldKey}
              value={formData.assetId ? String(formData.assetId) : ''}
              onValueChange={(value) => {
                updateField('assetId', value ? Number(value) : null)
                setAssetSearch('')
              }}
              disabled={!formData.customerId || createMutation.isPending}
            >
              <ComboboxInput
                ref={instrumentInputRef}
                placeholder={
                  formData.customerId
                    ? t`Buscar por nome, patrimônio, série ou modelo`
                    : t`Selecione um cliente primeiro`
                }
                value={selectedAssetLabel || assetSearch}
                onChange={(event) => {
                  if (formData.assetId) {
                    updateField('assetId', null)
                  }
                  setAssetSearch(event.target.value)
                }}
                showClear={!!formData.assetId || !!assetSearch}
              />
              <ComboboxContent>
                <ComboboxList>
                  <ComboboxEmpty>
                    {assetsLoading
                      ? t`Carregando instrumentos…`
                      : t`Nenhum instrumento encontrado para este cliente`}
                  </ComboboxEmpty>
                  {assetOptions.map((asset) => (
                    <ComboboxItem key={asset.id} value={String(asset.id)}>
                      <div className="flex flex-col">
                        <span>
                          {asset.name}{' '}
                          <span className="text-muted-foreground">
                            ({asset.tag})
                          </span>
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {[
                            asset.assetTypeName,
                            asset.manufacturer,
                            asset.model,
                            asset.serialNumber
                              ? serialLabel(asset.serialNumber)
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' | ')}
                        </span>
                      </div>
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
            {errors.assetId && <FieldError>{errors.assetId}</FieldError>}
            <FieldDescription>
              {assetDetail ||
                t`Os dados do instrumento ficam congelados no comprovante.`}
            </FieldDescription>
          </Field>
        </FormSection>

        <FormSection
          title={t`Atendimento`}
          description={t`Onde e como o serviço começa.`}
          disabled={createMutation.isPending}
        >
          <Field>
            <FieldLabel>{t`Local do serviço`}</FieldLabel>
            <div>
              <SegmentedControl
                name="service-location"
                value={formData.isExternalService ? 'field' : 'lab'}
                onValueChange={(value) =>
                  updateField('isExternalService', value === 'field')
                }
                options={[
                  { value: 'lab', label: t`No laboratório` },
                  { value: 'field', label: t`No cliente` },
                ]}
              />
            </div>
          </Field>

          {formData.isExternalService ? (
            <div className="flex items-start gap-3 rounded-xl border bg-muted/40 p-3.5 text-sm">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background text-primary shadow-xs/5">
                <OnSiteVisitIcon className="size-4.5" />
              </span>
              <div className="flex flex-col gap-0.5">
                <p>{t`O técnico atende no endereço cadastrado do cliente.`}</p>
                {formData.customerId ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto w-fit p-0"
                    onClick={() => setSheetKind('customer-edit')}
                  >
                    {t`Conferir endereço do cliente`}
                  </Button>
                ) : (
                  <p className="text-muted-foreground">
                    {t`Selecione o cliente para confirmar o endereço.`}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <>
              <FormRow>
                <Field>
                  <FieldLabel>{t`Tipo de entrada`}</FieldLabel>
                  <NativeSelect
                    value={formData.intakeType}
                    onChange={(event) =>
                      updateField(
                        'intakeType',
                        parseIntakeType(event.target.value),
                      )
                    }
                    className="w-full"
                  >
                    <NativeSelectOption value="counter">
                      {t`Balcão`}
                    </NativeSelectOption>
                    <NativeSelectOption value="carrier">
                      {t`Transportadora`}
                    </NativeSelectOption>
                    <NativeSelectOption value="third_party">
                      {t`Portador terceiro`}
                    </NativeSelectOption>
                    <NativeSelectOption value="internal">
                      {t`Interna`}
                    </NativeSelectOption>
                    <NativeSelectOption value="warranty_return">
                      {t`Retorno em garantia`}
                    </NativeSelectOption>
                  </NativeSelect>
                </Field>

                <Field>
                  <FieldLabel>{t`Devolução`}</FieldLabel>
                  <NativeSelect
                    value={formData.deliveryMethod}
                    onChange={(event) =>
                      updateField(
                        'deliveryMethod',
                        parseDeliveryMethod(event.target.value),
                      )
                    }
                    className="w-full"
                  >
                    <NativeSelectOption value="pickup_at_lab">
                      {t`Retirada no laboratório`}
                    </NativeSelectOption>
                    <NativeSelectOption value="ship_to_client">
                      {t`Envio ao cliente`}
                    </NativeSelectOption>
                    <NativeSelectOption value="third_party_pickup">
                      {t`Retirada por terceiro`}
                    </NativeSelectOption>
                  </NativeSelect>
                </Field>
              </FormRow>

              {formData.intakeType === 'carrier' && (
                <FormRow>
                  <Field>
                    <FieldLabel>{t`Transportadora *`}</FieldLabel>
                    <Input
                      value={formData.carrierName}
                      onChange={(event) =>
                        updateField('carrierName', event.target.value)
                      }
                    />
                    {errors.carrierName && (
                      <FieldError>{errors.carrierName}</FieldError>
                    )}
                  </Field>
                  <Field>
                    <FieldLabel>{t`Documento da transportadora`}</FieldLabel>
                    <Input
                      value={formData.carrierDocument}
                      onChange={(event) =>
                        updateField('carrierDocument', event.target.value)
                      }
                    />
                  </Field>
                </FormRow>
              )}

              {formData.intakeType === 'third_party' && (
                <FormRow columns={3}>
                  <Field>
                    <FieldLabel>{t`Portador *`}</FieldLabel>
                    <Input
                      value={formData.thirdPartyName}
                      onChange={(event) =>
                        updateField('thirdPartyName', event.target.value)
                      }
                    />
                    {errors.thirdPartyName && (
                      <FieldError>{errors.thirdPartyName}</FieldError>
                    )}
                  </Field>
                  <Field>
                    <FieldLabel>{t`Documento`}</FieldLabel>
                    <Input
                      value={formData.thirdPartyDocument}
                      onChange={(event) =>
                        updateField('thirdPartyDocument', event.target.value)
                      }
                    />
                  </Field>
                  <Field>
                    <FieldLabel>{t`Telefone`}</FieldLabel>
                    <Input
                      value={formData.thirdPartyPhone}
                      onChange={(event) =>
                        updateField('thirdPartyPhone', event.target.value)
                      }
                    />
                  </Field>
                </FormRow>
              )}
            </>
          )}

          <Field>
            <FieldLabel>{t`Prioridade`}</FieldLabel>
            <NativeSelect
              value={formData.priority}
              onChange={(event) =>
                updateField('priority', parsePriority(event.target.value))
              }
              className="w-full sm:max-w-xs"
            >
              <NativeSelectOption value="normal">{t`Normal`}</NativeSelectOption>
              <NativeSelectOption value="urgent">{t`Urgente`}</NativeSelectOption>
              <NativeSelectOption value="contract">{t`Contrato`}</NativeSelectOption>
              <NativeSelectOption value="warranty">{t`Garantia`}</NativeSelectOption>
            </NativeSelect>
            <FieldDescription>
              {t`Em garantia, o comprovante destaca o serviço como atendimento em garantia.`}
            </FieldDescription>
          </Field>
        </FormSection>

        <FormSection
          title={t`Estado na entrada`}
          description={t`Defeito reclamado, condição aparente e o que veio junto.`}
          disabled={createMutation.isPending}
        >
          <FormRow>
            <Field>
              <FieldLabel>{t`Defeito reclamado *`}</FieldLabel>
              <Textarea
                value={formData.claimedDefect}
                onChange={(event) =>
                  updateField('claimedDefect', event.target.value)
                }
                placeholder={t`Descreva a reclamação do cliente`}
              />
              {errors.claimedDefect && (
                <FieldError>{errors.claimedDefect}</FieldError>
              )}
            </Field>
            <Field>
              <FieldLabel>{t`Condição aparente *`}</FieldLabel>
              <Textarea
                value={formData.intakeCondition}
                onChange={(event) =>
                  updateField('intakeCondition', event.target.value)
                }
                placeholder={t`Estado físico, danos, sujeira, marcas de selagem, embalagem`}
              />
              {errors.intakeCondition && (
                <FieldError>{errors.intakeCondition}</FieldError>
              )}
            </Field>
          </FormRow>

          <FormRow>
            <Field>
              <FieldLabel>{t`Acessórios recebidos`}</FieldLabel>
              <Input
                value={formData.accessories}
                onChange={(event) =>
                  updateField('accessories', event.target.value)
                }
                placeholder={t`Fonte, cabo, maleta, adaptadores`}
              />
            </Field>
            <Field>
              <FieldLabel>{t`Taxa de avaliação`}</FieldLabel>
              <Input
                value={formData.evaluationFeeCents}
                onChange={(event) =>
                  updateField('evaluationFeeCents', event.target.value)
                }
                inputMode="decimal"
                placeholder={formatNumber(0, { decimals: 2, grouping: false })}
                className="tabular-nums"
              />
              <FieldDescription>
                {t`Opcional, aplicada se o orçamento for recusado.`}
              </FieldDescription>
            </Field>
          </FormRow>

          {selectedAsset?.metrologyRegime === 'LEGAL' ? (
            <Field>
              <FieldLabel>{t`Marca de selagem retirada`}</FieldLabel>
              <Input
                value={formData.removedSealingMarkNumber}
                onChange={(event) =>
                  updateField('removedSealingMarkNumber', event.target.value)
                }
                placeholder={t`Nº da marca de selagem retirada`}
              />
              <FieldDescription>
                {t`Marca de selagem (metrologia legal) rompida na entrada para abrir o instrumento.`}
              </FieldDescription>
            </Field>
          ) : null}
        </FormSection>

        <FormSection
          title={t`Documentos e observações`}
          description={t`Nota fiscal de remessa e recados para o cliente e para a equipe.`}
          disabled={createMutation.isPending}
        >
          <FormRow>
            <Field>
              <FieldLabel>{t`NF de remessa`}</FieldLabel>
              <Input
                value={formData.invoiceRemittanceNumber}
                onChange={(event) =>
                  updateField('invoiceRemittanceNumber', event.target.value)
                }
              />
            </Field>
            <Field>
              <FieldLabel>{t`Chave NF-e`}</FieldLabel>
              <Input
                value={formData.invoiceRemittanceKey}
                onChange={(event) =>
                  updateField('invoiceRemittanceKey', event.target.value)
                }
                className="font-mono"
              />
            </Field>
          </FormRow>

          <FormRow>
            <Field>
              <FieldLabel>{t`Observação visível ao cliente`}</FieldLabel>
              <Textarea
                value={formData.clientVisibleNotes}
                onChange={(event) =>
                  updateField('clientVisibleNotes', event.target.value)
                }
              />
            </Field>
            <Field>
              <FieldLabel>{t`Observação interna`}</FieldLabel>
              <Textarea
                value={formData.internalNotes}
                onChange={(event) =>
                  updateField('internalNotes', event.target.value)
                }
              />
            </Field>
          </FormRow>
        </FormSection>

        <FormActions
          status={
            <CounterStatus
              ready={Boolean(formData.customerId && formData.assetId)}
              created={createdOrders}
            />
          }
        >
          <Button
            type="button"
            variant="ghost"
            onClick={() => navigate({ to: '/dashboard/service-orders' })}
            disabled={createMutation.isPending}
            className="max-sm:flex-1"
          >
            {t`Cancelar`}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => submit('save-and-another')}
            disabled={submitBlocked}
            loading={
              createMutation.isPending &&
              createMutation.variables?.intent === 'save-and-another'
            }
            title={t`Salvar e abrir outra (${modKey}+Shift+Enter)`}
            className="max-sm:flex-1"
          >
            {t`Salvar e abrir outra`}
            <ShortcutHint mac={isMac} shift />
          </Button>
          <Button
            type="submit"
            disabled={submitBlocked}
            loading={
              createMutation.isPending &&
              createMutation.variables?.intent === 'save'
            }
            title={t`Salvar (${modKey}+Enter)`}
            className="max-sm:flex-1"
          >
            {t`Salvar`}
            <ShortcutHint mac={isMac} />
          </Button>
        </FormActions>
      </form>

      <EntityFormSheet
        open={sheetKind === 'customer-create'}
        onOpenChange={(open) => {
          if (!open) closeSheet()
        }}
        title={t`Novo cliente`}
        description={t`Cadastre o cliente sem sair da ordem de serviço; ele já fica selecionado ao salvar.`}
      >
        <CustomerCreateForm
          variant="sheet"
          onSaved={handleCustomerSaved}
          onCancel={closeSheet}
        />
      </EntityFormSheet>

      <EntityFormSheet
        open={sheetKind === 'customer-edit'}
        onOpenChange={(open) => {
          if (!open) closeSheet()
        }}
        title={t`Editar cliente`}
        description={t`Atualize os dados do cliente sem perder o preenchimento da OS.`}
      >
        {selectedCustomer ? (
          <CustomerEditSheetBody
            customerSlug={clientRouteId({
              name: selectedCustomer.name,
              taxId: selectedCustomer.taxId,
            })}
            onSaved={handleCustomerUpdated}
            onCancel={closeSheet}
          />
        ) : null}
      </EntityFormSheet>

      <EntityFormSheet
        open={sheetKind === 'asset-create'}
        onOpenChange={(open) => {
          if (!open) closeSheet()
        }}
        title={t`Novo instrumento`}
        description={t`Cadastre o instrumento para o cliente da OS; ele já fica selecionado ao salvar.`}
      >
        {formData.customerId ? (
          <AssetCreateForm
            variant="sheet"
            defaultCustomerId={formData.customerId}
            lockCustomer
            lockedCustomerName={selectedCustomer?.name}
            onSaved={handleAssetSaved}
            onCancel={closeSheet}
          />
        ) : null}
      </EntityFormSheet>

      <EntityFormSheet
        open={sheetKind === 'asset-edit'}
        onOpenChange={(open) => {
          if (!open) closeSheet()
        }}
        title={t`Editar instrumento`}
        description={t`Atualize os dados do instrumento sem perder o preenchimento da OS.`}
      >
        {selectedAsset ? (
          <AssetEditSheetBody
            assetSlug={assetRouteId({ tag: selectedAsset.tag })}
            onSaved={handleAssetUpdated}
            onCancel={closeSheet}
          />
        ) : null}
      </EntityFormSheet>
    </PageContainer>
  )
}

function serialLabel(serialNumber: string) {
  return t`S/N ${serialNumber}`
}

/**
 * Focuses the field as soon as it is enabled (it sits in a `<fieldset
 * disabled>` while a save is pending, and focus on a disabled control is
 * ignored), checking once per frame for about half a second.
 */
function focusWhenEnabled(read: () => HTMLInputElement | null, triesLeft = 30) {
  requestAnimationFrame(() => {
    const node = read()
    if (node && !node.matches(':disabled')) node.focus()
    else if (triesLeft > 0) focusWhenEnabled(read, triesLeft - 1)
  })
}

type CreatedOrderLink = { publicId: string; serviceOrderNumber: string }

/** The key hint of a submit button; hidden on touch-width screens. */
function ShortcutHint({
  mac,
  shift = false,
}: {
  mac: boolean
  shift?: boolean
}) {
  return (
    <KbdGroup aria-hidden="true" className="max-sm:hidden">
      <Kbd>{mac ? '⌘' : t`Ctrl`}</Kbd>
      {shift ? <Kbd>⇧</Kbd> : null}
      <Kbd>↵</Kbd>
    </KbdGroup>
  )
}

/**
 * The left of the save bar: what is missing, or what the save does, then the
 * orders already created in this sitting (newest first, capped) as links.
 */
function CounterStatus({
  ready,
  created,
}: {
  ready: boolean
  created: CreatedOrderLink[]
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span>
        {ready
          ? t`Gera o número da OS, o comprovante de recebimento e a etiqueta.`
          : t`Escolha o cliente e o instrumento para criar a OS.`}
      </span>
      {created.length > 0 ? (
        <span className="flex flex-wrap items-center gap-x-1.5 text-xs">
          {t`Criadas agora:`}
          {created.slice(0, 5).map((order) => (
            <Link
              key={order.publicId}
              to="/dashboard/service-orders/$publicId"
              params={{ publicId: order.publicId }}
              className="font-mono text-link hover:underline"
            >
              {order.serviceOrderNumber}
            </Link>
          ))}
          {created.length > 5 ? <span>+{created.length - 5}</span> : null}
        </span>
      ) : null}
    </div>
  )
}
