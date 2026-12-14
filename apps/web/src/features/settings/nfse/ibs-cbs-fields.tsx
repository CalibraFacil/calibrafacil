import { t } from '@lingui/core/macro'
import {
  NFSE_IBSCBS_SIMPLES_REGIMES,
  NFSE_IBSCBS_SIMPLES_REGIME_HINTS,
  NFSE_IBSCBS_SIMPLES_REGIME_LABELS,
  NFSE_SIMPLES_ACTIVITIES,
  NFSE_SIMPLES_ACTIVITY_LABELS,
  type NfseIbsCbsSimplesRegime,
} from '@calibra-facil/schemas'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

import type { FormErrors, ServiceCodeForm } from './forms'
import { LegalReferenceHint } from './legal-reference-hint'

export function IbsCbsRegimeField({
  value,
  error,
  readOnly,
  onChange,
}: {
  value: NfseIbsCbsSimplesRegime | ''
  error: string | undefined
  readOnly: boolean
  onChange: (value: NfseIbsCbsSimplesRegime) => void
}) {
  return (
    <Field
      label={t`IBS e CBS no Simples Nacional`}
      description={
        <>
          {value === ''
            ? t`Como a empresa paga o IBS e a CBS a partir de 2027. É uma escolha feita com o contador; sem ela, as notas de 2027 não podem ser emitidas aqui.`
            : NFSE_IBSCBS_SIMPLES_REGIME_HINTS[value]}{' '}
          <LegalReferenceHint id="ibs-cbs-simples-regime" />
        </>
      }
      error={error}
    >
      <Select
        value={value === '' ? null : value}
        readOnly={readOnly}
        onValueChange={(next) => {
          const regime = NFSE_IBSCBS_SIMPLES_REGIMES.find(
            (option) => option === next,
          )
          if (regime) onChange(regime)
        }}
      >
        <SelectTrigger aria-label={t`IBS e CBS no Simples Nacional`}>
          {value === ''
            ? t`Escolha…`
            : NFSE_IBSCBS_SIMPLES_REGIME_LABELS[value]}
        </SelectTrigger>
        <SelectContent>
          {NFSE_IBSCBS_SIMPLES_REGIMES.map((regime) => (
            <SelectItem key={regime} value={regime}>
              {NFSE_IBSCBS_SIMPLES_REGIME_LABELS[regime]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

type CodeFieldKey =
  | 'ibsCbsOperationAtLab'
  | 'ibsCbsOperationOnSite'
  | 'ibsCbsCst'
  | 'ibsCbsClassCode'

export function ServiceIbsCbsFields({
  form,
  errors,
  readOnly,
  set,
}: {
  form: ServiceCodeForm
  errors: FormErrors<ServiceCodeForm>
  readOnly: boolean
  set: <K extends keyof ServiceCodeForm>(
    key: K,
    value: ServiceCodeForm[K],
  ) => void
}) {
  const codeFields: Array<{
    key: CodeFieldKey
    label: string
    description: string
  }> = [
    {
      key: 'ibsCbsOperationAtLab',
      label: t`Indicador da operação, serviço no laboratório`,
      description: t`6 dígitos. Diz onde o IBS e a CBS são devidos quando o serviço é feito no laboratório (ex.: 050101).`,
    },
    {
      key: 'ibsCbsOperationOnSite',
      label: t`Indicador da operação, serviço no cliente`,
      description: t`6 dígitos, para o serviço feito nas instalações do cliente (ex.: 050102). A nota usa um ou outro conforme o local informado ao emitir.`,
    },
    {
      key: 'ibsCbsCst',
      label: t`Situação tributária do IBS e da CBS`,
      description: t`3 dígitos (ex.: 000, tributação integral).`,
    },
    {
      key: 'ibsCbsClassCode',
      label: t`Classificação tributária do IBS e da CBS`,
      description: t`6 dígitos, começando pelos 3 da situação (ex.: 000001).`,
    },
  ]

  const field = (entry: (typeof codeFields)[number]) => (
    <Field
      key={entry.key}
      label={entry.label}
      description={entry.description}
      error={errors[entry.key]}
    >
      <Input
        className="font-mono tabular-nums"
        inputMode="numeric"
        value={form[entry.key]}
        readOnly={readOnly}
        onChange={(event) => set(entry.key, event.target.value)}
      />
    </Field>
  )

  return (
    <section
      aria-labelledby="service-ibs-cbs-title"
      data-slot="service-ibs-cbs"
      className="flex flex-col gap-4 border-t pt-4"
    >
      <div className="flex flex-col gap-0.5">
        <h3 id="service-ibs-cbs-title" className="font-medium text-sm">
          {t`IBS e CBS (notas a partir de 2027)`}
        </h3>
        <p className="text-muted-foreground text-sm">
          {t`A nota declara só a classificação; os valores são calculados pelo sistema nacional.`}
        </p>
      </div>
      <Field
        label={t`Atividade do Simples Nacional`}
        description={t`Só para ME/EPP. O anexo do Simples em que a receita deste serviço é tributada.`}
        error={errors.simplesActivityCode}
      >
        <Select
          value={
            form.simplesActivityCode === '' ? null : form.simplesActivityCode
          }
          readOnly={readOnly}
          onValueChange={(next) => {
            const activity = NFSE_SIMPLES_ACTIVITIES.find(
              (option) => option === next,
            )
            if (activity) set('simplesActivityCode', activity)
          }}
        >
          <SelectTrigger aria-label={t`Atividade do Simples Nacional`}>
            {form.simplesActivityCode === ''
              ? t`Escolha…`
              : `${form.simplesActivityCode} · ${NFSE_SIMPLES_ACTIVITY_LABELS[form.simplesActivityCode]}`}
          </SelectTrigger>
          <SelectContent>
            {NFSE_SIMPLES_ACTIVITIES.map((activity) => (
              <SelectItem key={activity} value={activity}>
                {`${activity} · ${NFSE_SIMPLES_ACTIVITY_LABELS[activity]}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        {codeFields.slice(0, 2).map(field)}
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        {codeFields.slice(2).map(field)}
      </div>
    </section>
  )
}
