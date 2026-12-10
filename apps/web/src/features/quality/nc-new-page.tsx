import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import { calibraApi } from '@/utils/api'
import { dashboardKeys } from '@/features/dashboard/keys'
import {
  parseNonConformanceForm,
  type NonConformanceFormData,
} from '@/features/quality/forms'
import { nonConformanceKeys } from '@/features/quality/keys'
import { useNonConformanceJobsData } from '@/features/quality/queries'
import { IconTile } from '@/shared/icon-tile'
import { RadioOptionList, type RadioOption } from '@/shared/radio-option-list'

const NC_TYPES: ReadonlyArray<RadioOption<NonConformanceFormData['type']>> = [
  {
    value: 'work',
    label: 'Trabalho',
    hint: 'Leitura fora de faixa, padrão inadequado ou método não seguido.',
  },
  {
    value: 'equipment',
    label: 'Equipamento',
    hint: 'Falha de um instrumento ou item fora de tolerância.',
  },
  {
    value: 'documentation',
    label: 'Documentação',
    hint: 'Erro em documento, certificado ou registro.',
  },
  {
    value: 'out_of_tolerance',
    label: 'Fora de tolerância',
    hint: 'Resultado “como encontrado” fora de tolerância: exige notificar o cliente e avaliar o impacto (7.10).',
  },
]

const DESCRIPTION_PLACEHOLDER =
  'O que foi observado, onde, como foi detectado e qual o impacto potencial.'

export function NewNCPage() {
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
    defaultValues: { type: 'work', description: '', jobId: '' },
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
      toast.success(`NC ${result.ncNumber} registrada com sucesso`)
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
          label: 'Não conformidades',
          render: <Link to="/dashboard/nc" />,
        }}
        media={<IconTile icon={NonconformityIcon} />}
        title="Registrar não conformidade"
        description="O registro abre o tratamento de um trabalho não conforme: depois dele vêm a disposição e a resolução."
      />

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col"
        noValidate
      >
        <FormSection
          title="Tipo"
          description="Escolha o que melhor descreve o que foi detectado."
        >
          <RadioOptionList
            aria-label="Tipo de não conformidade"
            value={typeValue}
            onValueChange={(value) => setValue('type', value)}
            options={NC_TYPES}
            disabled={createMutation.isPending}
          />
        </FormSection>

        <FormSection
          title="Detecção"
          description="Quando foi detectada e a que trabalho se refere."
          disabled={createMutation.isPending}
        >
          <FormRow>
            <Field label="Data da detecção">
              <DatePicker
                value={detectedDate}
                onChange={setDetectedDate}
                placeholder="Selecione a data"
              />
            </Field>
            <Field label="Hora">
              <Input
                type="time"
                value={detectedTime}
                onChange={(event) => setDetectedTime(event.target.value)}
                className="appearance-none [&::-webkit-calendar-picker-indicator]:hidden"
              />
            </Field>
          </FormRow>
          <Field
            label="Calibração (opcional)"
            description="Vincule se a NC estiver ligada a um trabalho específico."
          >
            <Select
              value={jobIdValue || ''}
              onValueChange={(value) => setValue('jobId', value ?? '')}
            >
              <SelectTrigger>
                <SelectValue>
                  {selectedJob ? (
                    <span className="font-mono">{selectedJob.jobId}</span>
                  ) : (
                    <span className="text-muted-foreground">
                      Nenhuma calibração vinculada
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="min-w-[280px]">
                <SelectItem value="">Nenhuma</SelectItem>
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
          title="Descrição"
          description="O texto aparece na lista e no histórico da NC."
          disabled={createMutation.isPending}
        >
          <Field
            label="Descrição da não conformidade"
            description="Mínimo de 10 caracteres."
            error={errors.description?.message}
          >
            <Textarea
              {...register('description', {
                required: 'Descrição é obrigatória',
                minLength: {
                  value: 10,
                  message: 'Descrição deve ter pelo menos 10 caracteres',
                },
              })}
              placeholder={DESCRIPTION_PLACEHOLDER}
              rows={6}
            />
          </Field>
        </FormSection>

        <FormActions
          onCancel={() => void navigate({ to: '/dashboard/nc' })}
          submitLabel="Registrar NC"
          pending={createMutation.isPending}
        />
      </form>
    </PageContainer>
  )
}
