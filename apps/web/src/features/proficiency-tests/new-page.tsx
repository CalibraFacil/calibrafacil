import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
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
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'
import { CloudOnlyOfflineState } from '@/runtime/sync-status-controls'
import {
  parsePtRoundForm,
  type PtRoundFormData,
} from '@/features/proficiency-tests/forms'
import {
  useCreatePtRound,
  usePtStandardOptionsData,
} from '@/features/proficiency-tests/queries'
import { ptActivityTypeLabel } from '@/features/proficiency-tests/types'
import { IconTile } from '@/shared/icon-tile'
import { RadioOptionList, type RadioOption } from '@/shared/radio-option-list'

function activityOptions(): ReadonlyArray<
  RadioOption<PtRoundFormData['activityType']>
> {
  return [
    {
      value: 'proficiency_test',
      label: ptActivityTypeLabel('proficiency_test'),
      hint: t`Rodada organizada por um provedor, com valor designado e escore.`,
    },
    {
      value: 'interlab_comparison',
      label: ptActivityTypeLabel('interlab_comparison'),
      hint: t`Comparação de resultados entre laboratórios participantes.`,
    },
  ]
}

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
        const ptRound = result.ptRound
        toast.success(t`Ensaio ${ptRound} registrado com sucesso`)
        void navigate({
          to: '/dashboard/proficiency-tests/$id',
          params: { id: result.publicId },
        })
      },
      onError: (error) => toast.error(error.message),
    })
  }

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState title={t`Registro de EP indisponível offline`} />
    )
  }

  const pending = createMutation.isPending

  return (
    <PageContainer width="narrow">
      <PageHeader
        back={{
          label: t`Ensaios de proficiência`,
          render: <Link to="/dashboard/proficiency-tests" />,
        }}
        media={<IconTile icon={ProficiencyTestIcon} />}
        title={t`Novo ensaio de proficiência`}
        description={t`Registre a inscrição na rodada. Resultados e escores entram depois, quando o provedor emitir o relatório final: o ensaio nasce como pendente.`}
      />

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col"
        noValidate
      >
        <FormSection
          title={t`Atividade`}
          description={t`Em que o laboratório vai participar e como a rodada é identificada.`}
          disabled={pending}
        >
          <RadioOptionList
            aria-label={t`Tipo de atividade`}
            value={activityTypeValue}
            onValueChange={(value) => setValue('activityType', value)}
            options={activityOptions()}
          />
          <Field
            label={t`Identificação da rodada`}
            description={t`Use o código da rodada do provedor ou um identificador interno único.`}
            error={errors.ptRound?.message}
          >
            <Input
              {...register('ptRound', { required: t`Rodada é obrigatória` })}
              placeholder={t`Ex.: EP-MASSA-2026-01`}
            />
          </Field>
        </FormSection>

        <FormSection
          title={t`Provedor`}
          description={t`Quem organiza a rodada e emite o relatório final.`}
          disabled={pending}
        >
          <FormRow>
            <Field label={t`Provedor`} error={errors.provider?.message}>
              <Input
                {...register('provider', {
                  required: t`Provedor é obrigatório`,
                  minLength: {
                    value: 2,
                    message: t`Provedor deve ter pelo menos 2 caracteres`,
                  },
                })}
                placeholder={t`Ex.: Rede Metrológica RS`}
              />
            </Field>
            <Field
              label={t`Acreditação do provedor (opcional)`}
              description={t`Registre a acreditação, se houver.`}
            >
              <Input
                {...register('providerAccreditation')}
                placeholder={t`Ex.: CGCRE EP0001`}
              />
            </Field>
          </FormRow>
        </FormSection>

        <FormSection
          title={t`Escopo`}
          description={t`Qual parte do escopo do laboratório esta rodada cobre.`}
          disabled={pending}
        >
          <FormRow>
            <Field
              label={t`Parte do escopo`}
              description={t`Escreva igual ao plano de participação para manter o histórico por escopo.`}
              error={errors.scopePart?.message}
            >
              <Input
                {...register('scopePart', {
                  required: t`Parte do escopo é obrigatória`,
                  minLength: {
                    value: 2,
                    message: t`Escopo deve ter pelo menos 2 caracteres`,
                  },
                })}
                placeholder={t`Ex.: Massa, pesos classe M1`}
              />
            </Field>
            <Field label={t`Grandeza (opcional)`}>
              <Input
                {...register('metrologyKind')}
                placeholder={t`Ex.: massa, dimensional, pressão`}
              />
            </Field>
          </FormRow>
          <Field
            label={t`Padrão de referência utilizado (opcional)`}
            description={t`Vincule o padrão usado na participação para rastrear o histórico dele.`}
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
                      {t`Nenhum padrão vinculado`}
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t`Nenhum padrão vinculado`}</SelectItem>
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
          title={t`Cronograma`}
          description={t`Datas de inscrição e participação, se já definidas.`}
          disabled={pending}
        >
          <FormRow>
            <Field label={t`Data de inscrição (opcional)`}>
              <DatePicker
                value={registrationDate}
                onChange={setRegistrationDate}
                placeholder={t`Selecione a data`}
              />
            </Field>
            <Field
              label={t`Data de participação (opcional)`}
              description={t`Pode ser preenchida depois, quando a rodada acontecer.`}
            >
              <DatePicker
                value={participationDate}
                onChange={setParticipationDate}
                placeholder={t`Selecione a data`}
              />
            </Field>
          </FormRow>
        </FormSection>

        <FormSection
          title={t`Observações`}
          description={t`Itens ensaiados, condições de participação e notas do plano.`}
          disabled={pending}
        >
          <Field label={t`Observações (opcional)`}>
            <Textarea
              {...register('notes')}
              placeholder={t`Itens ensaiados, condições de participação, observações do plano…`}
              rows={4}
            />
          </Field>
        </FormSection>

        <FormActions
          onCancel={() => void navigate({ to: '/dashboard/proficiency-tests' })}
          submitLabel={t`Registrar ensaio`}
          pending={pending}
        />
      </form>
    </PageContainer>
  )
}
