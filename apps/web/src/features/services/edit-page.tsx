import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { showFieldErrors } from '@calibra-facil/ui/field-errors'
import { TriangleAlertIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { formatCentsForEditing } from '@calibra-facil/shared/money'
import type { UpdateServiceInput } from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import {
  usePublishedMethodsData,
  useServiceAssetTypesData,
  useServiceDetailData,
} from '@/features/services/queries'
import {
  parseServiceEditForm,
  type ServiceFormData,
  type ServiceFormField,
} from '@/features/services/forms'
import type {
  PublishedMethodOption,
  ServiceAssetTypeOption,
  ServiceDetail,
} from '@/features/services/types'
import { ServiceFormFields } from '@/features/services/new-page'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { serviceKeys } from '@/features/services/keys'

export function EditServicePage({ id }: { id: string }) {
  const {
    data: serviceData,
    isLoading: serviceLoading,
    error: serviceError,
  } = useServiceDetailData(id)

  const { data: methodsData, isLoading: methodsLoading } =
    usePublishedMethodsData()
  const { data: assetTypesData, isLoading: assetTypesLoading } =
    useServiceAssetTypesData()

  if (serviceLoading || methodsLoading || assetTypesLoading) {
    return (
      <PageContainer aria-busy="true">
        <PageHeader title={t`Editar serviço`} />
        {Array.from({ length: 3 }).map((_section, index) => (
          <Skeleton key={index} className="h-40 rounded-xl" />
        ))}
      </PageContainer>
    )
  }

  if (serviceError || !serviceData) {
    return (
      <PageContainer>
        <PageHeader
          back={{
            label: t`Catálogo de serviços`,
            render: <Link to="/dashboard/services" />,
          }}
          title={t`Editar serviço`}
        />
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>
            {serviceError
              ? t`Não foi possível carregar o serviço.`
              : t`Serviço não encontrado.`}
          </AlertTitle>
          {serviceError ? (
            <AlertDescription>{serviceError.message}</AlertDescription>
          ) : null}
        </Alert>
      </PageContainer>
    )
  }

  return (
    <EditServiceForm
      key={serviceData.id}
      routeId={id}
      serviceData={serviceData}
      methodsData={methodsData?.data ?? []}
      assetTypesData={assetTypesData?.data ?? []}
      methodsLoading={methodsLoading}
      assetTypesLoading={assetTypesLoading}
    />
  )
}

function EditServiceForm({
  routeId,
  serviceData,
  methodsData,
  assetTypesData,
  methodsLoading,
  assetTypesLoading,
}: {
  routeId: string
  serviceData: ServiceDetail
  methodsData: Array<PublishedMethodOption>
  assetTypesData: Array<ServiceAssetTypeOption>
  methodsLoading: boolean
  assetTypesLoading: boolean
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const initialFormData: ServiceFormData = {
    name: serviceData.name,
    description: serviceData.description || '',
    methodId: serviceData.methodId,
    assetTypeId: serviceData.assetTypeId,
    price:
      serviceData.price !== null
        ? formatCentsForEditing(serviceData.price)
        : '',
    tat: serviceData.tat !== null ? String(serviceData.tat) : '',
    isActive: serviceData.isActive,
  }
  const [initial] = useState(initialFormData)
  const [formData, setFormData] = useState<ServiceFormData>(initial)
  const isDirty = JSON.stringify(formData) !== JSON.stringify(initial)
  const [errors, setErrors] = useState<
    Partial<Record<ServiceFormField, string>>
  >({})
  const [isAssetTypeLocked, setIsAssetTypeLocked] = useState(() => {
    const method = methodsData.find((m) => m.id === serviceData.methodId)
    return !!method?.assetTypeId
  })

  const updateMutation = useMutation({
    mutationFn: (data: UpdateServiceInput) =>
      calibraApi.services.update({
        params: { id: serviceData.id },
        body: data,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceKeys.all })
      queryClient.invalidateQueries({
        queryKey: serviceKeys.detail(serviceData.publicId),
      })
      toast.success(t`Serviço atualizado com sucesso!`)
      navigate({ to: '/dashboard/services' })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const isSaving = updateMutation.isPending

  const selectedMethodName = useMemo(() => {
    if (!formData.methodId) return ''
    return methodsData.find((m) => m.id === formData.methodId)?.name || ''
  }, [formData.methodId, methodsData])

  const selectedAssetTypeName = useMemo(() => {
    if (!formData.assetTypeId) return ''
    return (
      assetTypesData.find((at) => at.id === formData.assetTypeId)?.name || ''
    )
  }, [formData.assetTypeId, assetTypesData])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const parsed = parseServiceEditForm(formData, serviceData.currency)
    if (!parsed.success) {
      showFieldErrors(
        e.currentTarget,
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
    updateMutation.mutate(parsed.data)
  }

  const updateField = <TKey extends keyof ServiceFormData>(
    field: TKey,
    value: ServiceFormData[TKey],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  const updateMethodId = (methodId: number | null) => {
    const method = methodsData.find((m) => m.id === methodId)
    setIsAssetTypeLocked(!!method?.assetTypeId)
    setFormData((prev) => ({
      ...prev,
      methodId,
      assetTypeId: method?.assetTypeId ?? prev.assetTypeId,
    }))
    if (errors.methodId || errors.assetTypeId) {
      setErrors((prev) => ({
        ...prev,
        methodId: undefined,
        assetTypeId: undefined,
      }))
    }
  }

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: serviceData.name,
          render: (
            <Link to="/dashboard/services/$id" params={{ id: routeId }} />
          ),
        }}
        title={t`Editar serviço`}
        description={t`As alterações ficam registradas no histórico do serviço.`}
      />

      <form onSubmit={handleSubmit} className="flex flex-col">
        <ServiceFormFields
          formData={formData}
          errors={errors}
          disabled={isSaving}
          methods={methodsData}
          assetTypes={assetTypesData}
          methodsLoading={methodsLoading}
          assetTypesLoading={assetTypesLoading}
          isAssetTypeLocked={isAssetTypeLocked}
          currency={serviceData.currency}
          selectedMethodName={selectedMethodName}
          selectedAssetTypeName={selectedAssetTypeName}
          updateField={updateField}
          updateMethodId={updateMethodId}
        />

        <FormActions
          onCancel={() =>
            navigate({
              to: '/dashboard/services/$id',
              params: { id: routeId },
            })
          }
          submitLabel={t`Salvar alterações`}
          pending={isSaving}
          submitDisabled={!isDirty}
          status={isDirty ? t`Alterações não salvas` : undefined}
        />
      </form>
    </PageContainer>
  )
}
