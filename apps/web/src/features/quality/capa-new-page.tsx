import { useId, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { t } from '@lingui/core/macro'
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

function capaTypes(): ReadonlyArray<RadioOption<string>> {
  return [
    {
      value: 'corrective',
      label: t`Corretiva`,
      hint: t`Corrige um problema que já ocorreu.`,
    },
    {
      value: 'preventive',
      label: t`Preventiva`,
      hint: t`Evita um problema que pode ocorrer.`,
    },
  ]
}

function severities(): ReadonlyArray<RadioOption<string>> {
  return [
    {
      value: 'minor',
      label: t`Menor`,
      hint: t`Desvio isolado, sem risco aos resultados já emitidos.`,
    },
    {
      value: 'major',
      label: t`Maior`,
      hint: t`Pode ter afetado resultados ou o cumprimento de requisitos.`,
    },
    {
      value: 'critical',
      label: t`Crítica`,
      hint: t`Compromete a validade de resultados emitidos ou a imparcialidade.`,
    },
  ]
}

/** The label of a known key, or null (the caller shows its own placeholder). */
function knownLabel(
  map: Record<string, MessageDescriptor>,
  key: string,
): string | null {
  const descriptor = map[key]
  return descriptor ? i18n._(descriptor) : null
}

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
      const capaNumber = result.capaNumber
      toast.success(t`${capaNumber} criada com sucesso`)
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
      toast.error(t`Origem inválida para criação manual de CAPA`)
      return
    }

    createMutation.mutate({ ...parsed.data, source })
  }

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState title={t`Criação de CAPA indisponível offline`} />
    )
  }

  const pending = createMutation.isPending

  return (
    <PageContainer width="narrow">
      <PageHeader
        back={{
          label: t`Ações corretivas`,
          render: <Link to="/dashboard/capa" />,
        }}
        media={<IconTile icon={CorrectiveActionIcon} />}
        title={t`Nova ação corretiva (CAPA)`}
        description={t`Registre o problema e o plano de tratamento. A investigação, a implementação, a verificação de eficácia e o fechamento seguem na página da CAPA.`}
      />

      <form
        onSubmit={handleSubmit(onSubmit, onInvalid)}
        className="flex flex-col"
        noValidate
      >
        <FormSection
          title={t`Identificação`}
          description={t`O que aconteceu e de onde veio.`}
          disabled={pending}
        >
          <Field label={t`Título`} error={errors.title?.message}>
            <Input
              id={inputId('title')}
              {...register('title', {
                required: t`Título é obrigatório`,
                minLength: {
                  value: 5,
                  message: t`Título deve ter pelo menos 5 caracteres`,
                },
              })}
              placeholder={t`Título resumido da ação corretiva`}
            />
          </Field>
          <Field
            label={t`Descrição`}
            description={t`Inclua evidências e impacto.`}
            error={errors.description?.message}
          >
            <Textarea
              id={inputId('description')}
              {...register('description', {
                required: t`Descrição é obrigatória`,
                minLength: {
                  value: 10,
                  message: t`Descrição deve ter pelo menos 10 caracteres`,
                },
              })}
              placeholder={t`Descreva detalhadamente o problema encontrado, incluindo evidências e impacto...`}
              rows={4}
            />
          </Field>
          <FormRow>
            <Field label={t`Data de detecção`} error={dayErrors.detectionDate}>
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
                placeholder={t`Selecione a data`}
              />
            </Field>
            <Field label={t`Origem`}>
              <Select
                id={inputId('source')}
                value={sourceValue}
                onValueChange={(value) => setValue('source', value ?? '')}
              >
                <SelectTrigger>
                  <SelectValue>
                    {knownLabel(CAPA_SOURCE_LABELS, sourceValue) ??
                      t`Selecione a origem`}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {MANUAL_SOURCES.map((source) => (
                    <SelectItem key={source} value={source}>
                      {knownLabel(CAPA_SOURCE_LABELS, source)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FormRow>
          <Field
            label={t`Referência da origem (opcional)`}
            description={t`Número da NC, calibração, reclamação ou auditoria que originou esta CAPA.`}
          >
            <Input
              {...register('sourceReference')}
              placeholder={t`Ex.: NC-2026-0001`}
            />
          </Field>
        </FormSection>

        <FormSection
          title={t`Classificação`}
          description={t`Define a prioridade e como a CAPA será acompanhada.`}
          disabled={pending}
        >
          <Field label={t`Tipo`}>
            <RadioOptionList
              aria-label={t`Tipo da CAPA`}
              value={typeValue}
              onValueChange={(value) => setValue('type', value)}
              options={capaTypes()}
            />
          </Field>
          <Field label={t`Severidade`}>
            <RadioOptionList
              aria-label={t`Severidade`}
              value={severityValue}
              onValueChange={(value) => setValue('severity', value)}
              options={severities()}
            />
          </Field>
          <Field label={t`Categoria`}>
            <Select
              value={categoryValue}
              onValueChange={(value) => setValue('category', value ?? '')}
            >
              <SelectTrigger>
                <SelectValue>
                  {knownLabel(CAPA_CATEGORY_LABELS, categoryValue) ??
                    t`Selecione a categoria`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {knownLabel(CAPA_CATEGORY_LABELS, category)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FormSection>

        <FormSection
          title={t`Causa raiz`}
          description={t`Opcional agora: pode ser preenchida depois, durante a investigação.`}
          disabled={pending}
        >
          <Field label={t`Método de análise`}>
            <Select
              value={rcaMethodValue}
              onValueChange={(value) =>
                setValue('rootCauseAnalysisMethod', value ?? '')
              }
            >
              <SelectTrigger>
                <SelectValue>
                  {knownLabel(RCA_METHOD_LABELS, rcaMethodValue) ?? t`Nenhum`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t`Nenhum`}</SelectItem>
                {RCA_METHODS.map((method) => (
                  <SelectItem key={method} value={method}>
                    {knownLabel(RCA_METHOD_LABELS, method)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t`Análise de causa raiz`}>
            <Textarea
              {...register('rootCauseAnalysis')}
              placeholder={
                rcaMethodValue === '5_whys'
                  ? t`1. Por quê? ...\n2. Por quê? ...\n3. Por quê? ...\n4. Por quê? ...\n5. Por quê? (causa raiz) ...`
                  : rcaMethodValue === 'fishbone'
                    ? t`Mão de obra:\nMétodo:\nMáquina:\nMaterial:\nMeio ambiente:\nMedição:`
                    : t`Descreva a análise de causa raiz...`
              }
              rows={6}
            />
          </Field>
        </FormSection>

        <FormSection
          title={t`Plano de ação`}
          description={t`O que será feito, por quem e até quando.`}
          disabled={pending}
        >
          <Field
            label={t`Plano de ação corretiva`}
            description={t`Mínimo de 10 caracteres.`}
            error={errors.actionPlan?.message}
          >
            <Textarea
              id={inputId('actionPlan')}
              {...register('actionPlan', {
                required: t`Plano de ação é obrigatório`,
                minLength: {
                  value: 10,
                  message: t`Plano de ação deve ter pelo menos 10 caracteres`,
                },
              })}
              placeholder={t`Descreva as ações a serem tomadas para corrigir o problema e prevenir recorrência...`}
              rows={4}
            />
          </Field>
          <Field label={t`Medidas preventivas (opcional)`}>
            <Textarea
              {...register('preventiveMeasures')}
              placeholder={t`Descreva medidas para prevenir que o problema ocorra novamente...`}
              rows={3}
            />
          </Field>
          <FormRow>
            <Field label={t`Responsável`} error={errors.responsibleId?.message}>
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
                        {t`Selecione o responsável`}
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
            <Field label={t`Prazo`} error={dayErrors.dueDate}>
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
                placeholder={t`Selecione a data alvo`}
                // A target day already past is no target: today is the first.
                calendarProps={{ disabled: { before: startOfToday() } }}
              />
            </Field>
          </FormRow>
        </FormSection>

        <FormActions
          onCancel={() => void navigate({ to: '/dashboard/capa' })}
          submitLabel={t`Criar CAPA`}
          pending={pending}
        />
      </form>
    </PageContainer>
  )
}
