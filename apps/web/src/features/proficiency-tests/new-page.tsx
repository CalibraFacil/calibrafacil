import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'

import { ProficiencyTestIcon } from '@calibra-facil/ui/metrology-icons'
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
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import {
  parsePtRoundForm,
  type PtRoundFormData,
} from '@/features/proficiency-tests/forms'
import {
  useCreatePtRound,
  usePtStandardOptionsData,
} from '@/features/proficiency-tests/queries'
import { PT_ACTIVITY_TYPE_LABELS } from '@/features/proficiency-tests/types'
import { IconTile } from '@/shared/icon-tile'
import { RadioOptionList, type RadioOption } from '@/shared/radio-option-list'

const ACTIVITY_OPTIONS: ReadonlyArray<
  RadioOption<PtRoundFormData['activityType']>
> = [
  {
    value: 'proficiency_test',
    label: PT_ACTIVITY_TYPE_LABELS.proficiency_test,
    hint: 'Rodada organizada por um provedor, com valor designado e escore.',
  },
  {
    value: 'interlab_comparison',
    label: PT_ACTIVITY_TYPE_LABELS.interlab_comparison,
    hint: 'Comparação de resultados entre laboratórios participantes.',
  },
]

export function NewProficiencyTestPage() {
  const navigate = useNavigate()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const [registrationDate, setRegistrationDate] = useState<Date | undefined>(
    undefined,
  )
  const [participationDate, setParticipationDate] = useState<Date | undefined>(
    undefined,
  )

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PtRoundFormData>({
    defaultValues: {
      activityType: 'proficiency_test',
      provider: '',
      providerAccreditation: '',
      ptRound: '',
      scopePart: '',
      metrologyKind: '',
      standardId: '',
      notes: '',
    },
  })

  const activityTypeValue = watch('activityType')
  const standardIdValue = watch('standardId')

  const { data: standardsData } = usePtStandardOptionsData({
    enabled: !cloudOnlyUnavailable,
  })
  const selectedStandard = standardsData?.data.find(
    (standard) => String(standard.id) === standardIdValue,
  )

  const createMutation = useCreatePtRound()

  const onSubmit = (data: PtRoundFormData) => {
    const parsed = parsePtRoundForm(data, registrationDate, participationDate)
    if (!parsed.success) {
      for (const issue of parsed.fieldErrors) {
        setError(issue.field, { type: 'validate', message: issue.message })
      }
      toast.error(parsed.message)
      return
    }

    createMutation.mutate(parsed.data, {
      onSuccess: (result) => {
        toast.success(`Ensaio ${result.ptRound} registrado com sucesso`)
        void navigate({
          to: '/dashboard/proficiency-tests/$id',
          params: { id: String(result.id) },
        })
      },
      onError: (error) => toast.error(error.message),
    })
  }

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title="Registro de EP indisponível offline" />
  }

  const pending = createMutation.isPending

  return (
    <PageContainer width="narrow">
      <PageHeader
        back={{
          label: 'Ensaios de proficiência',
          render: <Link to="/dashboard/proficiency-tests" />,
        }}
        media={<IconTile icon={ProficiencyTestIcon} />}
        title="Novo ensaio de proficiência"
        description="Registre a inscrição na rodada. Resultados e escores entram depois, quando o provedor emitir o relatório final: o ensaio nasce como pendente."
      />

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col"
        noValidate
      >
        <FormSection
          title="Atividade"
          description="Em que o laboratório vai participar e como a rodada é identificada."
          disabled={pending}
        >
          <RadioOptionList
            aria-label="Tipo de atividade"
            value={activityTypeValue}
            onValueChange={(value) => setValue('activityType', value)}
            options={ACTIVITY_OPTIONS}
          />
          <Field
            label="Identificação da rodada"
            description="Use o código da rodada do provedor ou um identificador interno único."
            error={errors.ptRound?.message}
          >
            <Input
              {...register('ptRound', { required: 'Rodada é obrigatória' })}
              placeholder="Ex.: EP-MASSA-2026-01"
            />
          </Field>
        </FormSection>

        <FormSection
          title="Provedor"
          description="Quem organiza a rodada e emite o relatório final."
          disabled={pending}
        >
          <FormRow>
            <Field label="Provedor" error={errors.provider?.message}>
              <Input
                {...register('provider', {
                  required: 'Provedor é obrigatório',
                  minLength: {
                    value: 2,
                    message: 'Provedor deve ter pelo menos 2 caracteres',
                  },
                })}
                placeholder="Ex.: Rede Metrológica RS"
              />
            </Field>
            <Field
              label="Acreditação do provedor (opcional)"
              description="Registre a acreditação, se houver."
            >
              <Input
                {...register('providerAccreditation')}
                placeholder="Ex.: CGCRE EP0001"
              />
            </Field>
          </FormRow>
        </FormSection>

        <FormSection
          title="Escopo"
          description="Qual parte do escopo do laboratório esta rodada cobre."
          disabled={pending}
        >
          <FormRow>
            <Field
              label="Parte do escopo"
              description="Escreva igual ao plano de participação para manter o histórico por escopo."
              error={errors.scopePart?.message}
            >
              <Input
                {...register('scopePart', {
                  required: 'Parte do escopo é obrigatória',
                  minLength: {
                    value: 2,
                    message: 'Escopo deve ter pelo menos 2 caracteres',
                  },
                })}
                placeholder="Ex.: Massa, pesos classe M1"
              />
            </Field>
            <Field label="Grandeza (opcional)">
              <Input
                {...register('metrologyKind')}
                placeholder="Ex.: massa, dimensional, pressão"
              />
            </Field>
          </FormRow>
          <Field
            label="Padrão de referência utilizado (opcional)"
            description="Vincule o padrão usado na participação para rastrear o histórico dele."
          >
            <Select
              value={standardIdValue}
              onValueChange={(value) => setValue('standardId', value ?? '')}
            >
              <SelectTrigger>
                <SelectValue>
                  {selectedStandard ? (
                    `${selectedStandard.name} (${selectedStandard.serialNumber})`
                  ) : (
                    <span className="text-muted-foreground">
                      Nenhum padrão vinculado
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Nenhum padrão vinculado</SelectItem>
                {standardsData?.data.map((standard) => (
                  <SelectItem key={standard.id} value={String(standard.id)}>
                    {standard.name} ({standard.serialNumber})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FormSection>

        <FormSection
          title="Cronograma"
          description="Datas de inscrição e participação, se já definidas."
          disabled={pending}
        >
          <FormRow>
            <Field label="Data de inscrição (opcional)">
              <DatePicker
                value={registrationDate}
                onChange={setRegistrationDate}
                placeholder="Selecione a data"
              />
            </Field>
            <Field
              label="Data de participação (opcional)"
              description="Pode ser preenchida depois, quando a rodada acontecer."
            >
              <DatePicker
                value={participationDate}
                onChange={setParticipationDate}
                placeholder="Selecione a data"
              />
            </Field>
          </FormRow>
        </FormSection>

        <FormSection
          title="Observações"
          description="Itens ensaiados, condições de participação e notas do plano."
          disabled={pending}
        >
          <Field label="Observações (opcional)">
            <Textarea
              {...register('notes')}
              placeholder="Itens ensaiados, condições de participação, observações do plano…"
              rows={4}
            />
          </Field>
        </FormSection>

        <FormActions
          onCancel={() => void navigate({ to: '/dashboard/proficiency-tests' })}
          submitLabel="Registrar ensaio"
          pending={pending}
        />
      </form>
    </PageContainer>
  )
}
