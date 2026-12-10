import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon } from '@hugeicons/core-free-icons'
import type { UpdateMaterialInput } from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import { useMaterialDetailData } from '@/features/materials/queries'
import {
  parseMaterialEditForm,
  type MaterialFormData,
  type MaterialFormField,
} from '@/features/materials/forms'
import type { MaterialDetail } from '@/features/materials/types'
import { MaterialFormFields } from '@/features/materials/new-page'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { materialKeys } from '@/features/materials/keys'

export function EditMaterialPage({ id }: { id: string }) {
  const {
    data: materialData,
    isLoading: materialLoading,
    error: materialError,
  } = useMaterialDetailData(id)

  if (materialLoading) {
    return (
      <PageContainer aria-busy="true">
        <PageHeader title="Editar material" />
        {Array.from({ length: 2 }).map((_section, index) => (
          <Skeleton key={index} className="h-40 rounded-xl" />
        ))}
      </PageContainer>
    )
  }

  if (materialError || !materialData) {
    return (
      <PageContainer>
        <PageHeader
          back={{
            label: 'Peças e materiais',
            render: <Link to="/dashboard/materials" />,
          }}
          title="Editar material"
        />
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>
            {materialError
              ? 'Não foi possível carregar o material.'
              : 'Material não encontrado.'}
          </AlertTitle>
          {materialError ? (
            <AlertDescription>{materialError.message}</AlertDescription>
          ) : null}
        </Alert>
      </PageContainer>
    )
  }

  return <EditMaterialForm key={materialData.id} materialData={materialData} />
}

function EditMaterialForm({ materialData }: { materialData: MaterialDetail }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [initial] = useState<MaterialFormData>(() => ({
    name: materialData.name,
    description: materialData.description || '',
    sku: materialData.sku || '',
    unit: materialData.unit,
    unitCostCents:
      materialData.unitCostCents !== null
        ? (materialData.unitCostCents / 100).toFixed(2).replace('.', ',')
        : '',
    unitPriceCents:
      materialData.unitPriceCents !== null
        ? (materialData.unitPriceCents / 100).toFixed(2).replace('.', ',')
        : '',
    controlsStock: materialData.controlsStock,
    isActive: materialData.isActive,
  }))
  const [formData, setFormData] = useState<MaterialFormData>(initial)
  const isDirty = JSON.stringify(formData) !== JSON.stringify(initial)
  const [errors, setErrors] = useState<
    Partial<Record<MaterialFormField, string>>
  >({})

  const updateMutation = useMutation({
    mutationFn: (data: UpdateMaterialInput) =>
      calibraApi.materials.update({
        params: { id: materialData.id },
        body: data,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: materialKeys.all })
      queryClient.invalidateQueries({
        queryKey: materialKeys.detail(String(materialData.id)),
      })
      toast.success('Material atualizado com sucesso!')
      navigate({ to: '/dashboard/materials' })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const isSaving = updateMutation.isPending

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const parsed = parseMaterialEditForm(formData)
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
    updateMutation.mutate(parsed.data)
  }

  const updateField = <TKey extends keyof MaterialFormData>(
    field: TKey,
    value: MaterialFormData[TKey],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: 'Peças e materiais',
          render: <Link to="/dashboard/materials" />,
        }}
        title="Editar material"
        description={materialData.name}
      />

      <form onSubmit={handleSubmit} className="flex flex-col">
        <MaterialFormFields
          formData={formData}
          errors={errors}
          disabled={isSaving}
          updateField={updateField}
        />

        <FormActions
          onCancel={() => navigate({ to: '/dashboard/materials' })}
          submitLabel="Salvar alterações"
          pending={isSaving}
          submitDisabled={!isDirty}
          status={isDirty ? 'Alterações não salvas' : undefined}
        />
      </form>
    </PageContainer>
  )
}
