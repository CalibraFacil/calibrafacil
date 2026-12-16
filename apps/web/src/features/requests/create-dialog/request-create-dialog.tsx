import { plural, t } from '@lingui/core/macro'
import { useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  CalendarIcon,
  CircleAlertIcon,
  PlusIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { showFieldErrors } from '@calibra-facil/ui/field-errors'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@calibra-facil/ui/combobox'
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
  Popover,
  PopoverPopup,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'
import {
  PropertyPicker,
  PropertyPopover,
} from '@calibra-facil/ui/property-pill'
import { KeyboardShortcuts } from '@calibra-facil/ui/shortcuts'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { Textarea } from '@calibra-facil/ui/textarea'
import { cn } from '@calibra-facil/ui/utils'
import { formatCalendarDate } from '@calibra-facil/shared/format'

import { calibraApi } from '@/utils/api'
import { createSubmitShortcut } from '@/app/shell/shortcuts'
import { useIsMacPlatform } from '@/app/shell/use-mac-platform'
import { useNewServiceOrderCustomersData } from '@/features/service-orders/queries'
import {
  addAssetIds,
  INITIAL_LAB_REQUEST_FORM,
  missingLabRequestFields,
  parseLabRequestForm,
  toggleAssetId,
  type LabRequestFormData,
  type LabRequestFormField,
} from '@/features/requests/forms'
import { requestKeys } from '@/features/requests/keys'
import {
  channelOptions,
  composerDue,
  requestDeliveryOptions,
  splitByDue,
  type ComposerInstrument,
} from './composer-model'

function composerAssetsQueryOptions(customerId: number | null) {
  return queryOptions({
    queryKey: requestKeys.composerAssets(customerId),
    queryFn: async (): Promise<ComposerInstrument[]> => {
      if (!customerId) return []
      const result = await calibraApi.assets.list({
        query: { page: 1, limit: 100, customerId, status: 'ACTIVE' },
      })
      return result.data.map((asset) => ({
        id: asset.id,
        name: asset.name,
        tag: asset.tag,
        status: asset.status,
        nextCalibrationDate: asset.nextCalibrationDate,
      }))
    },
    enabled: Boolean(customerId),
  })
}

export function RequestCreateDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isMac = useIsMacPlatform()
  const [formData, setFormData] = useState<LabRequestFormData>(
    INITIAL_LAB_REQUEST_FORM,
  )
  const [customerSearch, setCustomerSearch] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [errors, setErrors] = useState<
    Partial<Record<LabRequestFormField, string>>
  >({})
  const customerInput = useRef<HTMLInputElement>(null)

  const customers = useNewServiceOrderCustomersData(customerSearch)
  const assets = useQuery(composerAssetsQueryOptions(formData.customerId))
  const instruments = assets.data ?? []
  const byId = new Map(instruments.map((item) => [item.id, item]))
  const selected = formData.assetIds.flatMap((id) => {
    const item = byId.get(id)
    return item ? [item] : []
  })
  const { due, current } = splitByDue(instruments)
  const dueNotSelected = due.filter(
    (item) => !formData.assetIds.includes(item.id),
  )
  const missing = missingLabRequestFields(formData)

  const createMutation = useMutation({
    mutationFn: (
      body: Parameters<typeof calibraApi.calibrationRequests.create>[0]['body'],
    ) => calibraApi.calibrationRequests.create({ body }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: requestKeys.all })
      const id = result.id
      toast.success(t`Solicitação #${id} registrada`)
      onOpenChange(false)
      void navigate({
        to: '/dashboard/requests/$id',
        params: { id: result.publicId },
      })
    },
    onError: (error) => toast.error(error.message),
  })
  const pending = createMutation.isPending

  const update = <TKey extends keyof LabRequestFormData>(
    field: TKey,
    value: LabRequestFormData[TKey],
  ) => {
    setFormData((currentForm) => ({ ...currentForm, [field]: value }))
    if (errors[field]) {
      setErrors((currentErrors) => ({ ...currentErrors, [field]: undefined }))
    }
  }

  const chooseCustomer = (id: number | null, name: string) => {
    setFormData((currentForm) => ({
      ...currentForm,
      customerId: id,
      assetIds: [],
    }))
    setCustomerName(name)
    setCustomerSearch('')
    setErrors({})
  }

  const submit = () => {
    if (pending) return
    const parsed = parseLabRequestForm(formData)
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
    createMutation.mutate(parsed.data)
  }

  const channels = channelOptions()
  const deliveries = requestDeliveryOptions()
  const channelLabel =
    channels.find((option) => option.value === formData.channel)?.label ?? ''
  const channelIcon = channels.find(
    (option) => option.value === formData.channel,
  )?.icon
  const deliveryOption = deliveries.find(
    (option) => option.value === formData.deliveryMethod,
  )
  const carrier = formData.carrierName.trim()
  const modKey = isMac ? '⌘' : t`Ctrl`
  const customerOptions = customers.data?.data ?? []
  const dueCount = dueNotSelected.length

  return (
    <Dialog
      onOpenChange={(next, details) => {
        if (
          !next &&
          details.reason === 'outside-press' &&
          (formData.assetIds.length > 0 || formData.observations.trim())
        ) {
          return
        }
        onOpenChange(next)
      }}
      open={open}
    >
      {open ? (
        <KeyboardShortcuts
          shortcuts={[
            createSubmitShortcut(() => {
              submit()
            }),
          ]}
        />
      ) : null}
      <DialogPopup
        className="max-w-[720px] max-sm:min-h-[calc(100dvh-3rem)]"
        data-testid="request-create-dialog"
        initialFocus={customerInput}
        showCloseButton={false}
      >
        <div className="flex items-center gap-2 px-5 pt-4 sm:px-6">
          <DialogTitle className="font-medium font-sans text-sm">
            {t`Registrar solicitação`}
          </DialogTitle>
          <span className="text-muted-foreground text-sm max-sm:hidden">
            {t`· pedido recebido por telefone ou e-mail`}
          </span>
          <DialogClose
            render={
              <Button
                aria-label={t`Fechar`}
                className="ms-auto"
                size="icon-sm"
                variant="ghost"
              />
            }
          >
            <XIcon />
          </DialogClose>
        </div>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4 pb-5 sm:px-6">
            <Field>
              <FieldLabel>{t`Cliente *`}</FieldLabel>
              <Combobox
                disabled={pending}
                onValueChange={(value) => {
                  const id = value ? Number(value) : null
                  const name =
                    customerOptions.find((item) => item.id === id)?.name ?? ''
                  chooseCustomer(id, name)
                }}
                value={formData.customerId ? String(formData.customerId) : ''}
              >
                <ComboboxInput
                  data-testid="request-customer-input"
                  onChange={(event) => {
                    if (formData.customerId) chooseCustomer(null, '')
                    setCustomerSearch(event.target.value)
                  }}
                  placeholder={t`Buscar por nome, CNPJ/CPF ou e-mail`}
                  ref={customerInput}
                  showClear={Boolean(formData.customerId || customerSearch)}
                  value={customerName || customerSearch}
                />
                <ComboboxContent>
                  <ComboboxEmpty>
                    {customers.isLoading
                      ? t`Carregando clientes…`
                      : t`Nenhum cliente encontrado`}
                  </ComboboxEmpty>
                  <ComboboxList>
                    {customerOptions.map((customer) => (
                      <ComboboxItem
                        key={customer.id}
                        value={String(customer.id)}
                      >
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
              {errors.customerId ? (
                <FieldError>{errors.customerId}</FieldError>
              ) : null}
            </Field>

            <div className="flex flex-col gap-3 border-t pt-4">
              <p className="font-heading font-semibold text-lg leading-tight tracking-tight">
                {t`Quais instrumentos vão para calibração?`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {selected.map((item) => {
                  const state = composerDue(item)
                  return (
                    <span
                      className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border ps-3 pe-1 text-sm sm:h-7"
                      data-testid="request-selected-instrument"
                      key={item.id}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'size-1.5 shrink-0 rounded-full',
                          STATUS_TONE[state.tone].dot,
                        )}
                      />
                      <span className="truncate">{item.name}</span>
                      <span className="font-mono text-muted-foreground text-xs">
                        {item.tag}
                      </span>
                      <Button
                        aria-label={t`Remover ${item.tag}`}
                        className="size-6 rounded-full"
                        onClick={() =>
                          update(
                            'assetIds',
                            toggleAssetId(formData.assetIds, item.id),
                          )
                        }
                        size="icon-xs"
                        variant="ghost"
                      >
                        <XIcon />
                      </Button>
                    </span>
                  )
                })}
                <Popover>
                  <PopoverTrigger
                    disabled={!formData.customerId || pending}
                    render={
                      <Button
                        data-testid="request-add-instrument"
                        size="sm"
                        variant="outline"
                      />
                    }
                  >
                    <PlusIcon />
                    {t`Adicionar instrumento`}
                  </PopoverTrigger>
                  <PopoverPopup
                    align="start"
                    className="w-[min(30rem,calc(100vw-2rem))] gap-0 p-0"
                  >
                    <InstrumentChecklist
                      current={current}
                      due={due}
                      loading={assets.isLoading}
                      onToggle={(id) =>
                        update('assetIds', toggleAssetId(formData.assetIds, id))
                      }
                      selected={formData.assetIds}
                    />
                  </PopoverPopup>
                </Popover>
              </div>
              {formData.customerId && dueCount > 0 ? (
                <p className="flex flex-wrap items-center gap-1.5 text-muted-foreground text-sm">
                  <SparklesIcon aria-hidden className="size-4 text-warning" />
                  {plural(dueCount, {
                    0: 'Nenhum vencido ou a vencer.',
                    one: 'Este cliente tem # instrumento vencido ou a vencer.',
                    other:
                      'Este cliente tem # instrumentos vencidos ou a vencer.',
                  })}
                  <Button
                    className="h-auto p-0"
                    onClick={() =>
                      update(
                        'assetIds',
                        addAssetIds(
                          formData.assetIds,
                          dueNotSelected.map((item) => item.id),
                        ),
                      )
                    }
                    size="sm"
                    variant="link"
                  >
                    {plural(dueCount, {
                      0: 'Adicionar',
                      one: 'Adicionar o vencido',
                      other: 'Adicionar os #',
                    })}
                  </Button>
                </p>
              ) : null}
              {formData.customerId &&
              !assets.isLoading &&
              instruments.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {t`Este cliente não tem instrumentos ativos. Cadastre o instrumento antes de registrar o pedido.`}
                </p>
              ) : null}
              {errors.assetIds ? (
                <FieldError>{errors.assetIds}</FieldError>
              ) : null}
            </div>

            <Field>
              <FieldLabel>{t`Observações`}</FieldLabel>
              <Textarea
                className="min-h-0 resize-none px-0 py-0 text-base max-sm:min-h-0 sm:text-sm"
                disabled={pending}
                onChange={(event) => update('observations', event.target.value)}
                placeholder={t`Quem pediu, o que pediu, prazo combinado`}
                rows={2}
                unstyled
                value={formData.observations}
              />
              {errors.observations ? (
                <FieldError>{errors.observations}</FieldError>
              ) : null}
            </Field>

            <div
              aria-label={t`Propriedades da solicitação`}
              className="flex flex-wrap gap-2"
              role="group"
            >
              <PropertyPicker
                data-testid="request-channel-pill"
                disabled={pending}
                display={channelLabel}
                icon={channelIcon}
                label={t`Canal do pedido`}
                onValueChange={(value) => update('channel', value)}
                options={channels}
                value={formData.channel}
              />
              <PropertyPicker
                disabled={pending}
                display={
                  formData.deliveryMethod === 'carrier' && carrier
                    ? `${deliveryOption?.label ?? ''} · ${carrier}`
                    : (deliveryOption?.label ?? '')
                }
                icon={deliveryOption?.icon}
                keepOpenFor={(value) => value === 'carrier'}
                label={t`Envio`}
                onValueChange={(value) => update('deliveryMethod', value)}
                options={deliveries}
                value={formData.deliveryMethod}
              >
                {formData.deliveryMethod === 'carrier' ? (
                  <Field>
                    <FieldLabel>{t`Transportadora`}</FieldLabel>
                    <Input
                      onChange={(event) =>
                        update('carrierName', event.target.value)
                      }
                      value={formData.carrierName}
                    />
                  </Field>
                ) : null}
              </PropertyPicker>
              <PropertyPopover
                disabled={pending}
                display={
                  formData.requestedDueDate
                    ? t`Prazo ${formatCalendarDate(formData.requestedDueDate)}`
                    : t`Prazo desejado`
                }
                icon={CalendarIcon}
                label={t`Prazo desejado`}
                tone={errors.requestedDueDate ? 'critical' : undefined}
                unset={!formData.requestedDueDate}
              >
                <Field>
                  <FieldLabel>{t`Prazo desejado`}</FieldLabel>
                  <Input
                    onChange={(event) =>
                      update('requestedDueDate', event.target.value)
                    }
                    type="date"
                    value={formData.requestedDueDate}
                  />
                </Field>
              </PropertyPopover>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t bg-muted/72 px-5 py-3 sm:flex-row sm:items-center sm:rounded-b-[calc(var(--radius-2xl)-1px)] sm:px-6">
            <div
              aria-live="polite"
              className="flex min-w-0 flex-1 items-center gap-1.5 text-muted-foreground text-sm"
              data-testid="request-create-status"
            >
              {missing.length > 0 ? (
                <>
                  <CircleAlertIcon aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">
                    {t`Falta: ${missing.join(', ')}`}
                  </span>
                </>
              ) : (
                <span className="truncate">
                  {formData.channel === 'email'
                    ? t`Entra na triagem como pendente, recebida por e-mail.`
                    : t`Entra na triagem como pendente, recebida por telefone.`}
                </span>
              )}
            </div>
            <Button
              data-testid="request-create-submit"
              disabled={missing.length > 0 || pending}
              loading={pending}
              title={t`Registrar (${modKey}+Enter)`}
              type="submit"
            >
              {t`Registrar solicitação`}
              <KbdGroup aria-hidden className="max-sm:hidden">
                <Kbd>{modKey}</Kbd>
                <Kbd>↵</Kbd>
              </KbdGroup>
            </Button>
          </div>
        </form>
      </DialogPopup>
    </Dialog>
  )
}

function InstrumentChecklist({
  due,
  current,
  selected,
  loading,
  onToggle,
}: {
  due: ComposerInstrument[]
  current: ComposerInstrument[]
  selected: readonly number[]
  loading: boolean
  onToggle: (id: number) => void
}) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const matches = (item: ComposerInstrument) =>
    !query ||
    item.name.toLowerCase().includes(query) ||
    item.tag.toLowerCase().includes(query)
  const sections = [
    { id: 'due', label: t`Vencidos e a vencer`, items: due.filter(matches) },
    {
      id: 'current',
      label: t`Em dia · ${current.length}`,
      items: current.filter(matches),
    },
  ].filter((section) => section.items.length > 0)

  return (
    <div className="flex max-h-[min(26rem,60dvh)] flex-col">
      <div className="border-b px-3">
        <input
          aria-label={t`Buscar instrumento`}
          className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t`Buscar por nome ou tag…`}
          value={search}
        />
      </div>
      <div className="min-h-0 overflow-y-auto p-1">
        {loading ? (
          <p className="px-2 py-2 text-muted-foreground text-sm">
            {t`Carregando instrumentos…`}
          </p>
        ) : null}
        {!loading && sections.length === 0 ? (
          <p className="px-2 py-2 text-muted-foreground text-sm">
            {t`Nenhum instrumento encontrado.`}
          </p>
        ) : null}
        {sections.map((section) => (
          <div className="flex flex-col" key={section.id}>
            <p className="px-2 pt-2 pb-1 text-muted-foreground text-xs">
              {section.label}
            </p>
            {section.items.map((item) => {
              const state = composerDue(item)
              return (
                <label
                  className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-accent sm:min-h-9"
                  data-testid="request-instrument-option"
                  key={item.id}
                >
                  <Checkbox
                    checked={selected.includes(item.id)}
                    onCheckedChange={() => onToggle(item.id)}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {item.name}{' '}
                    <span className="font-mono text-muted-foreground text-xs">
                      {item.tag}
                    </span>
                  </span>
                  <StatusBadge tone={state.tone}>{state.text}</StatusBadge>
                </label>
              )
            })}
          </div>
        ))}
      </div>
      <p className="border-t px-3 py-2 text-muted-foreground text-xs">
        {t`Só instrumentos ativos deste cliente.`}
      </p>
    </div>
  )
}
