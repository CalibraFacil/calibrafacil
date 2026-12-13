import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { UsersIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { Field } from '@calibra-facil/ui/field'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormSection } from '@calibra-facil/ui/form-section'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import { calibraApi } from '@/utils/api'
import { dashboardKeys } from '@/features/dashboard/keys'
import {
  parseCompetenceRequestForm,
  type CompetenceRequestFormData,
  type CompetenceRequestFormField,
} from '@/features/personnel/forms'
import { competenceKeys } from '@/features/personnel/keys'
import { useNewCompetenceMatrixData } from '@/features/personnel/queries'
import { IconTile } from '@/shared/icon-tile'

export function NewCompetencePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [formData, setFormData] = useState<CompetenceRequestFormData>({
    userId: '',
    assetTypeId: '',
    scopeDescription: '',
  })
  const [errors, setErrors] = useState<
    Partial<Record<CompetenceRequestFormField, string>>
  >({})
  const fieldId = useId()
  const inputId = (field: CompetenceRequestFormField) => `${fieldId}-${field}`
  // Editing a field clears its own refusal.
  const edit = (patch: Partial<CompetenceRequestFormData>) => {
    setErrors((current) => {
      const next = { ...current }
      if ('userId' in patch) delete next.userId
      if ('scopeDescription' in patch) delete next.scopeDescription
      return next
    })
    setFormData((current) => ({ ...current, ...patch }))
  }

  const { data: matrixData } = useNewCompetenceMatrixData()

  const createMutation = useMutation({
    mutationFn: (payload: {
      userId: string
      assetTypeId?: number
      scopeDescription: string
    }) => calibraApi.competences.create({ body: payload }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: competenceKeys.all })
      void queryClient.invalidateQueries({ queryKey: competenceKeys.counts })
      void queryClient.invalidateQueries({ queryKey: competenceKeys.matrices })
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
      toast.success(t`Solicitação de competência criada`)
      void navigate({
        to: '/dashboard/personnel/$id',
        params: { id: String(result.id) },
      })
    },
    onError: (error) => toast.error(error.message),
  })

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = parseCompetenceRequestForm(formData)
    if (!parsed.success) {
      // The refusal sits on its field, not in a toast on top of it; the first
      // refused input (page order) takes focus.
      setErrors(
        Object.fromEntries(
          parsed.fieldErrors.map((error) => [error.field, error.message]),
        ),
      )
      const first = (['userId', 'scopeDescription'] as const).find((field) =>
        parsed.fieldErrors.some((error) => error.field === field),
      )
      if (first) document.getElementById(inputId(first))?.focus()
      return
    }
    setErrors({})
    createMutation.mutate(parsed.data)
  }

  const selectedTechnician = matrixData?.technicians.find(
    (tech) => tech.userId === formData.userId,
  )
  const selectedAssetType = matrixData?.assetTypes.find(
    (at) => String(at.id) === formData.assetTypeId,
  )

  return (
    <PageContainer width="narrow">
      <PageHeader
        back={{
          label: t`Competências do pessoal`,
          render: <Link to="/dashboard/personnel" />,
        }}
        media={<IconTile icon={UsersIcon} />}
        title={t`Nova solicitação de competência`}
        description={t`Abre o ciclo de qualificação de um técnico para um escopo de calibração: solicitação, treinamento, avaliação e, aprovado, competência ativa.`}
      />

      <form onSubmit={handleSubmit} className="flex flex-col" noValidate>
        <FormSection
          title={t`Técnico`}
          description={t`Quem será qualificado.`}
          disabled={createMutation.isPending}
        >
          <Field label={t`Técnico`} error={errors.userId}>
            <Select
              id={inputId('userId')}
              value={formData.userId}
              onValueChange={(value) => edit({ userId: value ?? '' })}
            >
              <SelectTrigger aria-invalid={errors.userId ? true : undefined}>
                <SelectValue>
                  {selectedTechnician ? (
                    selectedTechnician.userName
                  ) : (
                    <span className="text-muted-foreground">
                      {t`Selecione o técnico`}
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {matrixData?.technicians.map((tech) => (
                  <SelectItem key={tech.userId} value={tech.userId}>
                    {tech.userName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FormSection>

        <FormSection
          title={t`Escopo`}
          description={t`O que o técnico poderá calibrar. Descreva como aparece no certificado: faixa, exatidão e tipo de instrumento.`}
          disabled={createMutation.isPending}
        >
          <Field
            label={t`Tipo de instrumento (opcional)`}
            description={t`Deixe em “Escopo geral” para uma competência que não se limita a um tipo.`}
          >
            <Select
              value={formData.assetTypeId}
              onValueChange={(value) =>
                setFormData((current) => ({
                  ...current,
                  assetTypeId: value ?? '',
                }))
              }
            >
              <SelectTrigger>
                <SelectValue>
                  {selectedAssetType ? selectedAssetType.name : t`Escopo geral`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t`Escopo geral`}</SelectItem>
                {matrixData?.assetTypes.map((assetType) => (
                  <SelectItem key={assetType.id} value={String(assetType.id)}>
                    {assetType.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t`Descrição do escopo`} error={errors.scopeDescription}>
            <Textarea
              id={inputId('scopeDescription')}
              value={formData.scopeDescription}
              onChange={(event) =>
                edit({ scopeDescription: event.target.value })
              }
              placeholder={t`Ex.: Calibração de balanças analíticas até 220 g`}
              rows={3}
            />
          </Field>
        </FormSection>

        <FormActions
          onCancel={() => void navigate({ to: '/dashboard/personnel' })}
          submitLabel={t`Criar solicitação`}
          pending={createMutation.isPending}
        />
      </form>
    </PageContainer>
  )
}
