import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import type { CreateNonConformanceInput } from '@calibra-facil/schemas/quality'

import { NonconformityIcon } from '@calibra-facil/ui/metrology-icons'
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
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import { calibraApi } from '@/utils/api'
import { dashboardKeys } from '@/features/dashboard/keys'
import {
  parseNonConformanceForm,
  type NonConformanceFormData,
} from '@/features/quality/forms'
import { nonConformanceKeys } from '@/features/quality/keys'
import {
  assetNcDescription,
  serviceOrderNcDescription,
  standardNcDescription,
  type NewNcSearch,
} from '@/features/quality/nc-new-search'
import { useNonConformanceJobsData } from '@/features/quality/queries'
import { standardDetailQueryOptions } from '@/features/standards/queries'
import { IconTile } from '@/shared/icon-tile'
import { RadioOptionList, type RadioOption } from '@/shared/radio-option-list'

function ncTypes(): ReadonlyArray<RadioOption<NonConformanceFormData['type']>> {
  return [
    {
      value: 'work',
      label: t`Trabalho`,
      hint: t`Leitura fora de faixa, padrão inadequado ou método não seguido.`,
    },
    {
      value: 'equipment',
      label: t`Equipamento`,
      hint: t`Falha de um instrumento ou item fora de tolerância.`,
    },
    {
      value: 'documentation',
      label: t`Documentação`,
      hint: t`Erro em documento, certificado ou registro.`,
    },
    {
      value: 'out_of_tolerance',
      label: t`Fora de tolerância`,
      hint: t`Resultado “como encontrado” fora de tolerância: exige notificar o cliente e avaliar o impacto (7.10).`,
    },
  ]
}

/**
 * "Registrar NC". Raised from a source record (spec §3.7), the form starts
 * pre-filled from it: a calibration is selected as the NC's job; a standard,
 * an instrument or a service order (which the NC row cannot link) is named in
 * the description. The form waits
 * for the standard before it mounts, so its defaults are the standard's.
 */
const NO_SOURCE: NewNcSearch = {}

export function NewNCPage({ search = NO_SOURCE }: { search?: NewNcSearch }) {
  const standardQuery = useQuery({
    ...standardDetailQueryOptions(String(search.standardId ?? '')),
    enabled: search.standardId !== undefined,
  })
  if (search.standardId !== undefined && standardQuery.isPending) {
    return (
      <PageContainer width="narrow" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </PageContainer>
    )
  }
  const standard = standardQuery.data
  const standardName = standard?.name ?? ''
  const jobCode = search.jobCode ?? search.jobId ?? ''
  const orderCode = search.serviceOrderCode ?? `#${search.serviceOrderId}`
  const assetCode = search.assetCode ?? `#${search.assetId}`
  return (
    <NewNCForm
      search={search}
      initialDescription={
        standard
          ? standardNcDescription(standard)
          : search.assetId !== undefined
            ? assetNcDescription(search)
            : serviceOrderNcDescription(search)
      }
      sourceLabel={
        standard
          ? t`Aberta a partir do padrão ${standardName}.`
          : search.jobId
            ? t`Aberta a partir da calibração ${jobCode}.`
            : search.serviceOrderId
              ? t`Aberta a partir da ordem de serviço ${orderCode}.`
              : search.assetId
                ? t`Aberta a partir do instrumento ${assetCode}.`
                : null
      }
    />
  )
}

function NewNCForm({
  search,
  initialDescription,
  sourceLabel,
}: {
  search: NewNcSearch
  initialDescription: string
  sourceLabel: string | null
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const now = new Date()
  const [detectedDate, setDetectedDate] = useState<Date | undefined>(now)
  const [detectedTime, setDetectedTime] = useState(
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
  )

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<NonConformanceFormData>({
    defaultValues: {
      type: search.type ?? 'work',
      description: initialDescription,
      jobId: search.jobId ? String(search.jobId) : '',
    },
  })

  const typeValue = watch('type')
  const jobIdValue = watch('jobId')
  const { data: jobsData } = useNonConformanceJobsData()
  const selectedJob = jobsData?.data.find((j) => String(j.id) === jobIdValue)

  const createMutation = useMutation({
    mutationFn: (payload: CreateNonConformanceInput) =>
      calibraApi.nonConformances.create({ body: payload }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: nonConformanceKeys.all })
      void queryClient.invalidateQueries({
        queryKey: nonConformanceKeys.summaries,
      })
      // A new NC starts without a disposition: the sidebar badge counts it.
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
      const ncNumber = result.ncNumber
      toast.success(t`NC ${ncNumber} registrada com sucesso`)
      void navigate({
        to: '/dashboard/nc/$id',
        params: { id: String(result.id) },
      })
    },
    onError: (error) => toast.error(error.message),
  })

  const onSubmit = (data: NonConformanceFormData) => {
    const parsed = parseNonConformanceForm(data, detectedDate, detectedTime)
    if (!parsed.success) {
      for (const issue of parsed.fieldErrors) {
        setError(issue.field, { type: 'validate', message: issue.message })
      }
      toast.error(parsed.message)
      return
    }
    createMutation.mutate(parsed.data)
  }

  return (
    <PageContainer width="narrow">
      <PageHeader
        back={{
          label: t`Não conformidades`,
          render: <Link to="/dashboard/nc" />,
        }}
        media={<IconTile icon={NonconformityIcon} />}
        title={t`Registrar não conformidade`}
        description={
          sourceLabel
            ? t`${sourceLabel} Depois do registro vêm a disposição e a resolução.`
            : t`O registro abre o tratamento de um trabalho não conforme: depois dele vêm a disposição e a resolução.`
        }
      />

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col"
        noValidate
      >
        <FormSection
          title={t`Tipo`}
          description={t`Escolha o que melhor descreve o que foi detectado.`}
        >
          <RadioOptionList
            aria-label={t`Tipo de não conformidade`}
            value={typeValue}
            onValueChange={(value) => setValue('type', value)}
            options={ncTypes()}
            disabled={createMutation.isPending}
          />
        </FormSection>

        <FormSection
          title={t`Detecção`}
          description={t`Quando foi detectada e a que trabalho se refere.`}
          disabled={createMutation.isPending}
        >
          <FormRow>
            <Field label={t`Data da detecção`}>
              <DatePicker
                value={detectedDate}
                onChange={setDetectedDate}
                placeholder={t`Selecione a data`}
              />
            </Field>
            <Field label={t`Hora`}>
              <Input
                type="time"
                value={detectedTime}
                onChange={(event) => setDetectedTime(event.target.value)}
                className="appearance-none [&::-webkit-calendar-picker-indicator]:hidden"
              />
            </Field>
          </FormRow>
          <Field
            label={t`Calibração (opcional)`}
            description={t`Vincule se a NC estiver ligada a um trabalho específico.`}
          >
            <Select
              value={jobIdValue || ''}
              onValueChange={(value) => setValue('jobId', value ?? '')}
            >
              <SelectTrigger>
                <SelectValue>
                  {selectedJob ? (
                    <span className="font-mono">{selectedJob.jobId}</span>
                  ) : jobIdValue && jobIdValue === String(search.jobId) ? (
                    // The source job may be past the first page of the list.
                    <span className="font-mono">
                      {search.jobCode ?? `#${jobIdValue}`}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {t`Nenhuma calibração vinculada`}
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="min-w-[280px]">
                <SelectItem value="">{t`Nenhuma`}</SelectItem>
                {search.jobId &&
                !jobsData?.data.some((job) => job.id === search.jobId) ? (
                  <SelectItem value={String(search.jobId)}>
                    {search.jobCode ?? `#${search.jobId}`}
                  </SelectItem>
                ) : null}
                {jobsData?.data.map((job) => (
                  <SelectItem key={job.id} value={String(job.id)}>
                    {job.jobId} ({job.status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FormSection>

        <FormSection
          title={t`Descrição`}
          description={t`O texto aparece na lista e no histórico da NC.`}
          disabled={createMutation.isPending}
        >
          <Field
            label={t`Descrição da não conformidade`}
            description={t`Mínimo de 10 caracteres.`}
            error={errors.description?.message}
          >
            <Textarea
              {...register('description', {
                required: t`Descrição é obrigatória`,
                minLength: {
                  value: 10,
                  message: t`Descrição deve ter pelo menos 10 caracteres`,
                },
              })}
              placeholder={t`O que foi observado, onde, como foi detectado e qual o impacto potencial.`}
              rows={6}
            />
          </Field>
        </FormSection>

        <FormActions
          onCancel={() => void navigate({ to: '/dashboard/nc' })}
          submitLabel={t`Registrar NC`}
          pending={createMutation.isPending}
        />
      </form>
    </PageContainer>
  )
}
