import { useId, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm, type FieldErrors } from 'react-hook-form'
import type {
  capaEndpoints,
  EndpointClientInput,
} from '@calibra-facil/contracts'

import { CorrectiveActionIcon } from '@calibra-facil/ui/metrology-icons'
import { DatePicker } from '@calibra-facil/ui/date-picker'
import { Field } from '@calibra-facil/ui/field'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormRow, FormSection } from '@calibra-facil/ui/form-section'
import { Input } from '@calibra-facil/ui/input'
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
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { dashboardKeys } from '@/features/dashboard/keys'
import {
  parseCapaForm,
  type CapaFormData,
  type CapaFormField,
} from '@/features/quality/forms'
import { capaKeys } from '@/features/quality/keys'
import {
  CAPA_CATEGORY_LABELS,
  CAPA_SOURCE_LABELS,
  RCA_METHOD_LABELS,
} from '@/features/quality/labels'
import { useCapaResponsibleMembersData } from '@/features/quality/queries'
import { IconTile } from '@/shared/icon-tile'
import { RadioOptionList, type RadioOption } from '@/shared/radio-option-list'

// proficiency_test / spc_signal CAPAs are opened automatically by the §7.7
// escalation flows: they are not valid manual-creation sources.
const MANUAL_SOURCES = [
  'nc_detection',
  'internal_audit',
  'external_audit',
  'customer_complaint',
  'management_review',
] as const

const CATEGORIES = [
  'method',
  'equipment',
  'personnel',
  'procedure',
  'environment',
  'other',
] as const

const RCA_METHODS = ['5_whys', 'fishbone', 'pareto', 'other'] as const

const CAPA_TYPES: ReadonlyArray<RadioOption<string>> = [
  {
    value: 'corrective',
    label: 'Corretiva',
    hint: 'Corrige um problema que já ocorreu.',
  },
  {
    value: 'preventive',
    label: 'Preventiva',
    hint: 'Evita um problema que pode ocorrer.',
  },
]

const SEVERITIES: ReadonlyArray<RadioOption<string>> = [
  {
    value: 'minor',
    label: 'Menor',
    hint: 'Desvio isolado, sem risco aos resultados já emitidos.',
  },
  {
    value: 'major',
    label: 'Maior',
    hint: 'Pode ter afetado resultados ou o cumprimento de requisitos.',
  },
  {
    value: 'critical',
    label: 'Crítica',
    hint: 'Compromete a validade de resultados emitidos ou a imparcialidade.',
  },
]

type CapaCreateInput = EndpointClientInput<typeof capaEndpoints.create>['body']

/** The inputs in the order they sit on the page: a refusal focuses the first. */
const FIELD_ORDER: ReadonlyArray<CapaFormField> = [
  'title',
  'description',
  'detectionDate',
  'source',
  'sourceReference',
  'category',
  'rootCauseAnalysis',
  'actionPlan',
  'preventiveMeasures',
  'responsibleId',
  'dueDate',
]

/** The two day pickers, kept beside the form (they are not registered inputs). */
type DayField = 'detectionDate' | 'dueDate'

function isDayField(field: CapaFormField): field is DayField {
  return field === 'detectionDate' || field === 'dueDate'
}

/** The first day (local midnight) a due date may take: today. */
function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export function NewCAPAPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const [detectionDate, setDetectionDate] = useState<Date | undefined>(
    new Date(),
  )
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined)
  // What the last submit refused on the two pickers (the rest is the form's).
  const [dayErrors, setDayErrors] = useState<Partial<Record<DayField, string>>>(
    {},
  )
  const fieldId = useId()
  const inputId = (field: CapaFormField) => `${fieldId}-${field}`

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    getValues,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CapaFormData>({
    defaultValues: {
      title: '',
      description: '',
      source: 'nc_detection',
      sourceReference: '',
      type: 'corrective',
      severity: 'minor',
      category: 'procedure',
      actionPlan: '',
      responsibleId: '',
      rootCauseAnalysis: '',
      rootCauseAnalysisMethod: '',
      preventiveMeasures: '',
    },
  })

  const sourceValue = watch('source')
  const typeValue = watch('type')
  const severityValue = watch('severity')
  const categoryValue = watch('category')
  const rcaMethodValue = watch('rootCauseAnalysisMethod')
  const responsibleIdValue = watch('responsibleId')

  const { data: membersData } = useCapaResponsibleMembersData({
    enabled: !cloudOnlyUnavailable,
  })
  const selectedMember = membersData?.data?.find(
    (m) => m.id === responsibleIdValue,
  )

  const createMutation = useMutation({
    mutationFn: (payload: CapaCreateInput) =>
      calibraApi.capas.create({ body: payload }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: capaKeys.all })
      void queryClient.invalidateQueries({ queryKey: capaKeys.summaries })
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
      toast.success(`${result.capaNumber} criada com sucesso`)
      void navigate({
        to: '/dashboard/capa/$id',
        params: { id: String(result.id) },
      })
    },
    onError: (error) => toast.error(error.message),
  })

  // Each refusal sits on its field (never a toast on top of it), and the first
  // one in page order takes focus. `alsoFailing` are the inputs the form's own
  // rules already marked.
  const refuse = (
    issues: ReadonlyArray<{ field: CapaFormField; message: string }>,
    alsoFailing: ReadonlyArray<CapaFormField> = [],
  ) => {
    const days: Partial<Record<DayField, string>> = {}
    for (const issue of issues) {
      if (isDayField(issue.field)) {
        days[issue.field] ??= issue.message
      } else if (!alsoFailing.includes(issue.field)) {
        setError(issue.field, { type: 'validate', message: issue.message })
      }
    }
    setDayErrors(days)
    const first = FIELD_ORDER.find(
      (field) =>
        alsoFailing.includes(field) ||
        issues.some((issue) => issue.field === field),
    )
    if (first) document.getElementById(inputId(first))?.focus()
  }

  // A text rule of the form refused (a required title): the days and the rest
  // are reported in the same pass, not one refusal per attempt.
  const onInvalid = (formErrors: FieldErrors<CapaFormData>) => {
    const parsed = parseCapaForm(getValues(), detectionDate, dueDate)
    refuse(
      parsed.success ? [] : parsed.fieldErrors,
      FIELD_ORDER.filter(
        (field) => !isDayField(field) && formErrors[field] !== undefined,
      ),
    )
  }

  const onSubmit = (data: CapaFormData) => {
    const parsed = parseCapaForm(data, detectionDate, dueDate)
    if (!parsed.success) {
      refuse(parsed.fieldErrors)
      return
    }
    setDayErrors({})

    const { source } = parsed.data
    if (source === 'proficiency_test' || source === 'spc_signal') {
      toast.error('Origem inválida para criação manual de CAPA')
      return
    }

    createMutation.mutate({ ...parsed.data, source })
  }

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState title="Criação de CAPA indisponível offline" />
    )
  }

  const pending = createMutation.isPending

  return (
    <PageContainer width="narrow">
      <PageHeader
        back={{
          label: 'Ações corretivas',
          render: <Link to="/dashboard/capa" />,
        }}
        media={<IconTile icon={CorrectiveActionIcon} />}
        title="Nova ação corretiva (CAPA)"
        description="Registre o problema e o plano de tratamento. A investigação, a implementação, a verificação de eficácia e o fechamento seguem na página da CAPA."
      />

      <form
        onSubmit={handleSubmit(onSubmit, onInvalid)}
        className="flex flex-col"
        noValidate
      >
        <FormSection
          title="Identificação"
          description="O que aconteceu e de onde veio."
          disabled={pending}
        >
          <Field label="Título" error={errors.title?.message}>
            <Input
              id={inputId('title')}
              {...register('title', {
                required: 'Título é obrigatório',
                minLength: {
                  value: 5,
                  message: 'Título deve ter pelo menos 5 caracteres',
                },
              })}
              placeholder="Título resumido da ação corretiva"
            />
          </Field>
          <Field
            label="Descrição"
            description="Inclua evidências e impacto."
            error={errors.description?.message}
          >
            <Textarea
              id={inputId('description')}
              {...register('description', {
                required: 'Descrição é obrigatória',
                minLength: {
                  value: 10,
                  message: 'Descrição deve ter pelo menos 10 caracteres',
                },
              })}
              placeholder="Descreva detalhadamente o problema encontrado, incluindo evidências e impacto..."
              rows={4}
            />
          </Field>
          <FormRow>
            <Field label="Data de detecção" error={dayErrors.detectionDate}>
              <DatePicker
                id={inputId('detectionDate')}
                value={detectionDate}
                onChange={(date) => {
                  setDayErrors((current) => ({
                    ...current,
                    detectionDate: undefined,
                  }))
                  setDetectionDate(date)
                }}
                placeholder="Selecione a data"
              />
            </Field>
            <Field label="Origem">
              <Select
                id={inputId('source')}
                value={sourceValue}
                onValueChange={(value) => setValue('source', value ?? '')}
              >
                <SelectTrigger>
                  <SelectValue>
                    {CAPA_SOURCE_LABELS[sourceValue] ?? 'Selecione a origem'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {MANUAL_SOURCES.map((source) => (
                    <SelectItem key={source} value={source}>
                      {CAPA_SOURCE_LABELS[source]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FormRow>
          <Field
            label="Referência da origem (opcional)"
            description="Número da NC, calibração, reclamação ou auditoria que originou esta CAPA."
          >
            <Input
              {...register('sourceReference')}
              placeholder="Ex.: NC-2026-0001"
            />
          </Field>
        </FormSection>

        <FormSection
          title="Classificação"
          description="Define a prioridade e como a CAPA será acompanhada."
          disabled={pending}
        >
          <Field label="Tipo">
            <RadioOptionList
              aria-label="Tipo da CAPA"
              value={typeValue}
              onValueChange={(value) => setValue('type', value)}
              options={CAPA_TYPES}
            />
          </Field>
          <Field label="Severidade">
            <RadioOptionList
              aria-label="Severidade"
              value={severityValue}
              onValueChange={(value) => setValue('severity', value)}
              options={SEVERITIES}
            />
          </Field>
          <Field label="Categoria">
            <Select
              value={categoryValue}
              onValueChange={(value) => setValue('category', value ?? '')}
            >
              <SelectTrigger>
                <SelectValue>
                  {CAPA_CATEGORY_LABELS[categoryValue] ??
                    'Selecione a categoria'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {CAPA_CATEGORY_LABELS[category]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FormSection>

        <FormSection
          title="Causa raiz"
          description="Opcional agora: pode ser preenchida depois, durante a investigação."
          disabled={pending}
        >
          <Field label="Método de análise">
            <Select
              value={rcaMethodValue}
              onValueChange={(value) =>
                setValue('rootCauseAnalysisMethod', value ?? '')
              }
            >
              <SelectTrigger>
                <SelectValue>
                  {RCA_METHOD_LABELS[rcaMethodValue] ?? 'Nenhum'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Nenhum</SelectItem>
                {RCA_METHODS.map((method) => (
                  <SelectItem key={method} value={method}>
                    {RCA_METHOD_LABELS[method]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Análise de causa raiz">
            <Textarea
              {...register('rootCauseAnalysis')}
              placeholder={
                rcaMethodValue === '5_whys'
                  ? '1. Por quê? ...\n2. Por quê? ...\n3. Por quê? ...\n4. Por quê? ...\n5. Por quê? (causa raiz) ...'
                  : rcaMethodValue === 'fishbone'
                    ? 'Mão de obra:\nMétodo:\nMáquina:\nMaterial:\nMeio ambiente:\nMedição:'
                    : 'Descreva a análise de causa raiz...'
              }
              rows={6}
            />
          </Field>
        </FormSection>

        <FormSection
          title="Plano de ação"
          description="O que será feito, por quem e até quando."
          disabled={pending}
        >
          <Field
            label="Plano de ação corretiva"
            description="Mínimo de 10 caracteres."
            error={errors.actionPlan?.message}
          >
            <Textarea
              id={inputId('actionPlan')}
              {...register('actionPlan', {
                required: 'Plano de ação é obrigatório',
                minLength: {
                  value: 10,
                  message: 'Plano de ação deve ter pelo menos 10 caracteres',
                },
              })}
              placeholder="Descreva as ações a serem tomadas para corrigir o problema e prevenir recorrência..."
              rows={4}
            />
          </Field>
          <Field label="Medidas preventivas (opcional)">
            <Textarea
              {...register('preventiveMeasures')}
              placeholder="Descreva medidas para prevenir que o problema ocorra novamente..."
              rows={3}
            />
          </Field>
          <FormRow>
            <Field label="Responsável" error={errors.responsibleId?.message}>
              <Select
                id={inputId('responsibleId')}
                value={responsibleIdValue}
                onValueChange={(value) => {
                  clearErrors('responsibleId')
                  setValue('responsibleId', value ?? '')
                }}
              >
                <SelectTrigger
                  aria-invalid={errors.responsibleId ? true : undefined}
                >
                  <SelectValue>
                    {selectedMember ? (
                      selectedMember.name
                    ) : (
                      <span className="text-muted-foreground">
                        Selecione o responsável
                      </span>
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {membersData?.data?.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name} ({member.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Prazo" error={dayErrors.dueDate}>
              <DatePicker
                id={inputId('dueDate')}
                value={dueDate}
                onChange={(date) => {
                  setDayErrors((current) => ({
                    ...current,
                    dueDate: undefined,
                  }))
                  setDueDate(date)
                }}
                placeholder="Selecione a data alvo"
                // A target day already past is no target: today is the first.
                calendarProps={{ disabled: { before: startOfToday() } }}
              />
            </Field>
          </FormRow>
        </FormSection>

        <FormActions
          onCancel={() => void navigate({ to: '/dashboard/capa' })}
          submitLabel="Criar CAPA"
          pending={pending}
        />
      </form>
    </PageContainer>
  )
}
