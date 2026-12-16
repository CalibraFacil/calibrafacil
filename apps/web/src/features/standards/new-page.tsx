import { t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { showFieldErrors } from '@calibra-facil/ui/field-errors'

import { FormActions } from '@calibra-facil/ui/form-actions'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { calibraApi } from '@/utils/api'
import { StandardFormSections } from '@/features/standards/components/standard-form-sections'
import {
  createStandardFormData,
  parseStandardForm,
  type StandardFormData,
  type StandardFormField,
} from '@/features/standards/forms'
import type { CreateReferenceStandardInput } from '@calibra-facil/schemas'
import { standardKeys } from '@/features/standards/keys'

export function NewStandardPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [formData, setFormData] = useState<StandardFormData>(
    createStandardFormData(),
  )
  const [errors, setErrors] = useState<
    Partial<Record<StandardFormField, string>>
  >({})

  const createMutation = useMutation({
    mutationFn: async (data: CreateReferenceStandardInput) =>
      calibraApi.standards.create({ body: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: standardKeys.all })
      toast.success(t`Padrão criado com sucesso.`)
      navigate({ to: '/dashboard/standards' })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const isSaving = createMutation.isPending

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()

    const parsed = parseStandardForm(formData)
    if (!parsed.success) {
      showFieldErrors(
        event.currentTarget,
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

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Padrões de referência`,
          render: <Link to="/dashboard/standards" />,
        }}
        title={t`Novo padrão`}
        description={t`Cadastre o padrão como massa, canal ambiental, pressão, dimensional ou outra grandeza metrológica.`}
      />

      <form onSubmit={handleSubmit} className="flex flex-col">
        <StandardFormSections
          formData={formData}
          errors={errors}
          disabled={isSaving}
          onChange={(nextData) => {
            setFormData(nextData)
            setErrors({})
          }}
        />
        <FormActions
          onCancel={() => navigate({ to: '/dashboard/standards' })}
          submitLabel={t`Criar padrão`}
          pending={isSaving}
          status={t`Padrões ativos ficam disponíveis para vincular como rastreabilidade nas calibrações.`}
        />
      </form>
    </PageContainer>
  )
}
