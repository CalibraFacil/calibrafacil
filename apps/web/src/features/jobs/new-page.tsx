import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { InfoIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { CreateJobInput } from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import { Button } from '@calibra-facil/ui/button'
import { Badge } from '@calibra-facil/ui/badge'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { DatePicker } from '@calibra-facil/ui/date-picker'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@calibra-facil/ui/combobox'
import {
  useJobTechniciansData,
  useNewJobCustomerAssetsData,
  useNewJobCustomersData,
  useNewJobServicesData,
} from '@/features/jobs/queries'
import {
  buildInitialJobFormData,
  parseJobForm,
  type JobFormData,
  type JobFormField,
} from '@/features/jobs/forms'
import type { NewJobSearch } from '@/features/jobs/new-job-search'
import { formatLocalDay, formatPrice } from '@calibra-facil/shared/format'
import { jobKeys } from '@/features/jobs/keys'

export function NewJobPage({ search = {} }: { search?: NewJobSearch }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // REQ-DOM-REP-002: when opened from a repair OS, seed customer + asset (and
  // carry the source OS id) so the technician does not re-enter them.
  const [formData, setFormData] = useState<JobFormData>(() =>
    buildInitialJobFormData(search),
  )
  const [errors, setErrors] = useState<Partial<Record<JobFormField, string>>>(
    {},
  )
  const [customerSearch, setCustomerSearch] = useState('')

  const { data: customersData, isLoading: customersLoading } =
    useNewJobCustomersData(customerSearch)

  const { data: assetsData, isLoading: assetsLoading } =
    useNewJobCustomerAssetsData({
      customerId: formData.customerId,
      enabled: !!formData.customerId,
    })

  const selectedAsset = useMemo(() => {
    if (!formData.assetId || !assetsData?.data) return null
    return assetsData.data.find((a) => a.id === formData.assetId) || null
  }, [formData.assetId, assetsData])

  const { data: servicesData, isLoading: servicesLoading } =
    useNewJobServicesData({
      assetTypeId: selectedAsset?.assetTypeId ?? null,
      enabled: !!selectedAsset,
    })

  const { data: techniciansData, isLoading: techniciansLoading } =
    useJobTechniciansData()

  const selectedCustomer = useMemo(() => {
    if (!formData.customerId || !customersData?.data) return null
    return customersData.data.find((c) => c.id === formData.customerId) || null
  }, [formData.customerId, customersData])

  const selectedService = useMemo(() => {
    if (!formData.serviceId || !servicesData?.data) return null
    return servicesData.data.find((s) => s.id === formData.serviceId) || null
  }, [formData.serviceId, servicesData])

  // Computed display values for combobox inputs
  const selectedCustomerName = useMemo(() => {
    return selectedCustomer?.name || ''
  }, [selectedCustomer])

  const customerInputValue = formData.customerId
    ? selectedCustomerName
    : customerSearch

  const selectedCustomerIsSuspended =
    selectedCustomer?.compliance?.qualificationStatus === 'suspended'

  const selectedAssetDisplayName = useMemo(() => {
    if (!selectedAsset) return ''
    return `${selectedAsset.name} (${selectedAsset.tag})`
  }, [selectedAsset])

  const selectedServiceName = useMemo(() => {
    return selectedService?.name || ''
  }, [selectedService])

  const selectedTechnicianName = useMemo(() => {
    if (!formData.technicianId || !techniciansData?.data) return ''
    const tech = techniciansData.data.find(
      (candidate) => candidate.id === formData.technicianId,
    )
    return tech?.name || ''
  }, [formData.technicianId, techniciansData])

  const createMutation = useMutation({
    mutationFn: (data: CreateJobInput) =>
      calibraApi.jobs.create({ body: data }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: jobKeys.all })
      const code = data.jobId
      toast.success(t`Ordem ${code} criada com sucesso!`)
      navigate({ to: '/dashboard/jobs' })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const parsed = parseJobForm(formData)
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
    createMutation.mutate(parsed.data)
  }

  const updateField = <TKey extends keyof JobFormData>(
    field: TKey,
    value: JobFormData[TKey],
  ) => {
    setFormData((prev) => {
      const newData = { ...prev, [field]: value }

      // Reset dependent fields. Changing customer or asset diverges from the
      // source repair OS, so drop the (now-stale) back-link (DOM-02).
      if (field === 'customerId') {
        newData.assetId = null
        newData.serviceId = null
        newData.sourceServiceOrderId = null
      }
      if (field === 'assetId') {
        newData.serviceId = null
        newData.sourceServiceOrderId = null
      }
      if (field === 'serviceId' && value) {
        const service = servicesData?.data?.find((s) => s.id === Number(value))
        if (service?.tat && !newData.dueDate) {
          const suggestedDueDate = new Date()
          suggestedDueDate.setDate(suggestedDueDate.getDate() + service.tat)
          newData.dueDate = suggestedDueDate
        }
      }

      return newData
    })

    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  const orderSummary = [
    {
      label: t`Cliente`,
      value: selectedCustomer?.name || t`Pendente`,
      complete: Boolean(formData.customerId),
    },
    {
      label: t`Instrumento`,
      value: selectedAsset
        ? `${selectedAsset.name} (${selectedAsset.tag})`
        : t`Pendente`,
      complete: Boolean(formData.assetId),
    },
    {
      label: t`Serviço`,
      value: selectedService?.name || t`Pendente`,
      complete: Boolean(formData.serviceId),
    },
    {
      label: t`Prazo`,
      value: formData.dueDate
        ? formatLocalDay(formData.dueDate)
        : selectedService?.tat
          ? plural(
              { days: selectedService.tat },
              {
                0: '0 dias sugeridos',
                one: '# dia sugerido',
                other: '# dias sugeridos',
              },
            )
          : t`Opcional`,
      complete: Boolean(formData.dueDate),
    },
  ]

  return (
    <PageContainer>
      <PageHeader
        back={{ label: t`Calibrações`, render: <Link to="/dashboard/jobs" /> }}
        title={t`Nova calibração`}
        description={t`Cliente, instrumento e serviço publicado. Prazo e técnico podem ficar para depois.`}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <form id="job-registration-form" onSubmit={handleSubmit}>
          <Panel className="space-y-6 p-5 sm:p-6">
            <FormSection
              step={1}
              title={t`Origem`}
              description={t`Cliente qualificado e instrumento que será calibrado.`}
            >
              <div className="grid gap-5 md:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="customer">
                    <Trans>Cliente *</Trans>
                  </FieldLabel>
                  <Combobox
                    value={
                      formData.customerId ? String(formData.customerId) : ''
                    }
                    onValueChange={(value) => {
                      const customerId = value ? Number(value) : null
                      updateField('customerId', customerId)
                      setCustomerSearch(
                        customersData?.data?.find((c) => c.id === customerId)
                          ?.name ?? '',
                      )
                    }}
                    disabled={createMutation.isPending}
                  >
                    <ComboboxInput
                      id="customer"
                      name="customerId"
                      placeholder={t`Selecionar cliente...`}
                      value={customerInputValue}
                      onChange={(e) => {
                        setCustomerSearch(e.target.value)
                        if (formData.customerId) {
                          updateField('customerId', null)
                        }
                      }}
                      autoComplete="off"
                      showClear={Boolean(formData.customerId)}
                    />
                    <ComboboxContent>
                      <ComboboxList>
                        <ComboboxEmpty>
                          {customersLoading
                            ? t`Carregando...`
                            : t`Nenhum cliente encontrado`}
                        </ComboboxEmpty>
                        {customersData?.data?.map((customer) => (
                          <ComboboxItem
                            key={customer.id}
                            value={String(customer.id)}
                          >
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate">{customer.name}</span>
                              {customer.taxId && (
                                <span className="truncate text-xs text-muted-foreground">
                                  {customer.taxId}
                                </span>
                              )}
                            </div>
                          </ComboboxItem>
                        ))}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                  <FieldDescription>
                    <Trans>
                      A ordem só pode avançar com cliente selecionado.
                    </Trans>
                  </FieldDescription>
                  {errors.customerId && (
                    <FieldError>{errors.customerId}</FieldError>
                  )}
                  {selectedCustomerIsSuspended && (
                    <FieldError>
                      <Trans>
                        Cliente suspenso. Reative a qualificação em Conformidade
                        antes de criar novas ordens de serviço.
                      </Trans>
                    </FieldError>
                  )}
                </Field>

                <Field>
                  <FieldLabel htmlFor="asset">
                    <Trans>Instrumento *</Trans>
                  </FieldLabel>
                  <Combobox
                    value={formData.assetId ? String(formData.assetId) : ''}
                    onValueChange={(value) =>
                      updateField('assetId', value ? Number(value) : null)
                    }
                    disabled={!formData.customerId || createMutation.isPending}
                  >
                    <ComboboxInput
                      id="asset"
                      name="assetId"
                      placeholder={
                        formData.customerId
                          ? t`Selecionar instrumento...`
                          : t`Selecione um cliente primeiro`
                      }
                      value={selectedAssetDisplayName}
                      autoComplete="off"
                      showClear={Boolean(formData.assetId)}
                    />
                    <ComboboxContent>
                      <ComboboxList>
                        <ComboboxEmpty>
                          {assetsLoading
                            ? t`Carregando...`
                            : t`Nenhum instrumento encontrado para este cliente`}
                        </ComboboxEmpty>
                        {assetsData?.data?.map((asset) => (
                          <ComboboxItem key={asset.id} value={String(asset.id)}>
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate">
                                {asset.name}{' '}
                                <span className="text-muted-foreground">
                                  ({asset.tag})
                                </span>
                              </span>
                              <span className="truncate text-xs text-muted-foreground">
                                S/N: {asset.serialNumber}
                                {asset.assetTypeName &&
                                  ` | ${asset.assetTypeName}`}
                              </span>
                            </div>
                          </ComboboxItem>
                        ))}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                  <FieldDescription>
                    <Trans>
                      A seleção do instrumento filtra os serviços compatíveis.
                    </Trans>
                  </FieldDescription>
                  {errors.assetId && <FieldError>{errors.assetId}</FieldError>}
                </Field>
              </div>
            </FormSection>

            <FormSection
              step={2}
              title={t`Serviço`}
              description={t`Catálogo comercial, método vinculado, preço e prazo previsto.`}
            >
              <Field>
                <FieldLabel htmlFor="service">
                  <Trans>Serviço *</Trans>
                </FieldLabel>
                <Combobox
                  value={formData.serviceId ? String(formData.serviceId) : ''}
                  onValueChange={(value) =>
                    updateField('serviceId', value ? Number(value) : null)
                  }
                  disabled={!formData.assetId || createMutation.isPending}
                >
                  <ComboboxInput
                    id="service"
                    name="serviceId"
                    placeholder={
                      formData.assetId
                        ? t`Selecionar serviço...`
                        : t`Selecione um instrumento primeiro`
                    }
                    value={selectedServiceName}
                    autoComplete="off"
                    showClear={Boolean(formData.serviceId)}
                  />
                  <ComboboxContent>
                    <ComboboxList>
                      <ComboboxEmpty>
                        {servicesLoading
                          ? t`Carregando...`
                          : selectedAsset?.assetTypeId
                            ? t`Nenhum serviço encontrado para este tipo de instrumento`
                            : t`Nenhum serviço encontrado`}
                      </ComboboxEmpty>
                      {servicesData?.data?.map((service) => (
                        <ComboboxItem
                          key={service.id}
                          value={String(service.id)}
                        >
                          <div className="flex min-w-0 flex-col gap-1">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="truncate">{service.name}</span>
                              {service.methodName && (
                                <Badge
                                  variant="outline"
                                  className="max-w-64 truncate text-xs"
                                >
                                  {service.methodName}
                                </Badge>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {formatPrice(service.price, service.currency)}
                              {service.tat &&
                                ` | ${plural({ days: service.tat }, { 0: '0 dias', one: '# dia', other: '# dias' })}`}
                            </span>
                          </div>
                        </ComboboxItem>
                      ))}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
                <FieldDescription>
                  <Trans>
                    Apenas serviços ativos e compatíveis são exibidos.
                  </Trans>
                </FieldDescription>
                {errors.serviceId && (
                  <FieldError>{errors.serviceId}</FieldError>
                )}
              </Field>

              {selectedService && (
                <dl className="mt-5 grid gap-4 border-t pt-5 text-sm md:grid-cols-3">
                  <div className="space-y-1">
                    <dt className="text-muted-foreground text-xs">
                      <Trans>Preço</Trans>
                    </dt>
                    <dd className="tabular-nums">
                      {formatPrice(
                        selectedService.price,
                        selectedService.currency,
                      )}
                    </dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-muted-foreground text-xs">
                      <Trans>Prazo</Trans>
                    </dt>
                    <dd className="tabular-nums">
                      {selectedService.tat
                        ? plural(
                            { days: selectedService.tat },
                            {
                              0: '0 dias',
                              one: '# dia',
                              other: '# dias',
                            },
                          )
                        : t`Não definido`}
                    </dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-muted-foreground text-xs">
                      <Trans>Método</Trans>
                    </dt>
                    <dd className="truncate">
                      {selectedService.methodName || t`Não vinculado`}
                    </dd>
                  </div>
                </dl>
              )}
            </FormSection>

            <FormSection
              step={3}
              title={t`Planejamento`}
              description={t`Responsável técnico e data esperada para conclusão.`}
            >
              <div className="grid gap-5 md:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="technician">
                    <Trans>Técnico</Trans>
                  </FieldLabel>
                  <Combobox
                    value={formData.technicianId || ''}
                    onValueChange={(value) =>
                      updateField('technicianId', value || null)
                    }
                    disabled={createMutation.isPending}
                  >
                    <ComboboxInput
                      id="technician"
                      name="technicianId"
                      placeholder={t`Atribuir técnico...`}
                      value={selectedTechnicianName}
                      autoComplete="off"
                      showClear={Boolean(formData.technicianId)}
                    />
                    <ComboboxContent>
                      <ComboboxList>
                        <ComboboxEmpty>
                          {techniciansLoading
                            ? t`Carregando...`
                            : t`Nenhum técnico encontrado`}
                        </ComboboxEmpty>
                        {techniciansData?.data?.map((tech) => (
                          <ComboboxItem key={tech.id} value={tech.id}>
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate">{tech.name}</span>
                              <span className="truncate text-xs text-muted-foreground">
                                {tech.email}
                              </span>
                            </div>
                          </ComboboxItem>
                        ))}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                  <FieldDescription>
                    <Trans>Pode ser atribuído posteriormente.</Trans>
                  </FieldDescription>
                </Field>

                <Field>
                  <FieldLabel htmlFor="dueDate">
                    <Trans>Prazo</Trans>
                  </FieldLabel>
                  <DatePicker
                    id="dueDate"
                    name="dueDate"
                    value={formData.dueDate || undefined}
                    onChange={(date) => updateField('dueDate', date || null)}
                    disabled={createMutation.isPending}
                  />
                  {selectedService?.tat && (
                    <FieldDescription>
                      <InfoIcon className="mr-1 inline size-3" />
                      {plural(
                        { days: selectedService.tat },
                        {
                          0: 'Sugerido com base no TAT do serviço (0 dias).',
                          one: 'Sugerido com base no TAT do serviço (# dia).',
                          other:
                            'Sugerido com base no TAT do serviço (# dias).',
                        },
                      )}
                    </FieldDescription>
                  )}
                </Field>
              </div>
            </FormSection>
          </Panel>
        </form>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Panel className="p-5">
            <h2 className="font-semibold text-[0.9375rem]">
              <Trans>Resumo</Trans>
            </h2>

            <dl className="mt-4 space-y-2.5">
              {orderSummary.map((item) => (
                <div
                  key={item.label}
                  className="flex items-baseline justify-between gap-3"
                >
                  <dt className="flex shrink-0 items-center gap-2 text-muted-foreground text-sm">
                    <span
                      className={`size-1.5 rounded-full ${
                        item.complete ? 'bg-primary' : 'bg-muted-foreground/35'
                      }`}
                    />
                    {item.label}
                  </dt>
                  <dd
                    className={`min-w-0 truncate text-right text-sm ${
                      item.complete
                        ? 'text-foreground'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>

            {selectedService && (
              <div className="mt-4 grid grid-cols-2 gap-3 border-t pt-4">
                <div className="space-y-1">
                  <dt className="text-muted-foreground text-xs">
                    <Trans>Preço</Trans>
                  </dt>
                  <dd className="font-mono text-sm tabular-nums">
                    {formatPrice(
                      selectedService.price,
                      selectedService.currency,
                    )}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-muted-foreground text-xs">
                    <Trans>Prazo de entrega</Trans>
                  </dt>
                  <dd className="text-sm tabular-nums">
                    {selectedService.tat
                      ? plural(
                          { days: selectedService.tat },
                          {
                            0: '0 dias',
                            one: '# dia',
                            other: '# dias',
                          },
                        )
                      : '—'}
                  </dd>
                </div>
                {selectedService.methodName && (
                  <div className="col-span-2 space-y-1">
                    <dt className="text-muted-foreground text-xs">
                      <Trans>Método</Trans>
                    </dt>
                    <dd className="truncate text-sm">
                      {selectedService.methodName}
                    </dd>
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 space-y-2 border-t pt-4">
              <Button
                form="job-registration-form"
                type="submit"
                className="w-full"
                loading={createMutation.isPending}
                disabled={
                  selectedCustomerIsSuspended ||
                  !formData.customerId ||
                  !formData.assetId ||
                  !formData.serviceId
                }
              >
                <Trans>Criar calibração</Trans>
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => navigate({ to: '/dashboard/jobs' })}
                disabled={createMutation.isPending}
              >
                <Trans>Cancelar</Trans>
              </Button>
            </div>

            <p className="mt-4 text-pretty text-xs leading-5 text-muted-foreground">
              <Trans>
                A calibração nasce em rascunho e segue para execução, revisão e
                emissão do certificado.
              </Trans>
            </p>
          </Panel>
        </aside>
      </div>
    </PageContainer>
  )
}

function FormSection({
  step,
  title,
  description,
  children,
}: {
  step: number
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="border-t border-border/60 pt-6 first:border-t-0 first:pt-0">
      <div className="flex items-start gap-3">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs font-medium tabular-nums text-muted-foreground">
          {step}
        </span>
        <div className="min-w-0">
          <h2 className="text-balance text-sm font-semibold">{title}</h2>
          {description && (
            <p className="text-pretty text-xs leading-5 text-muted-foreground">
              {description}
            </p>
          )}
        </div>
      </div>
      <div className="mt-4 min-w-0 sm:pl-9">{children}</div>
    </section>
  )
}
