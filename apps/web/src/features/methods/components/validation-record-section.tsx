import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { DownloadIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import {
  PRIVACY_DOCUMENT_LANGUAGES,
  type PrivacyDocumentLanguage,
} from '@calibra-facil/contracts'
import { LOCALE_NAMES } from '@calibra-facil/i18n/locales'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Button } from '@calibra-facil/ui/button'
import { Field, FieldError } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Textarea } from '@calibra-facil/ui/textarea'

import { calibraApi } from '@/utils/api'
import { saveTextFile } from '@/shared/privacy/download'
import {
  emptyComparison,
  emptyLaboratoryValidation,
  laboratoryValidationBody,
  type ComparisonForm,
  type LaboratoryValidationForm,
  type ValidationOption,
} from '@/features/methods/validation-record-form'

function recordLanguage(locale: string): PrivacyDocumentLanguage {
  return (
    PRIVACY_DOCUMENT_LANGUAGES.find((language) => language === locale) ??
    'pt-BR'
  )
}

function OptionSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: readonly ValidationOption[]
  onChange: (value: string) => void
}) {
  return (
    <Field label={label}>
      <Select
        value={value}
        onValueChange={(next) => onChange(typeof next === 'string' ? next : '')}
      >
        <SelectTrigger>
          <span>
            {options.find((option) => option.key === value)?.label ?? '—'}
          </span>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.key} value={option.key}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

function ComparisonRow({
  comparison,
  scenarios,
  results,
  onChange,
  onRemove,
}: {
  comparison: ComparisonForm
  scenarios: readonly ValidationOption[]
  results: readonly ValidationOption[]
  onChange: (next: ComparisonForm) => void
  onRemove: (() => void) | null
}) {
  return (
    <div className="grid gap-3 rounded-md border p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem_minmax(0,8rem)_minmax(0,8rem)_auto] md:items-end">
      <OptionSelect
        label={t`Cenário`}
        value={comparison.scenarioKey}
        options={scenarios}
        onChange={(scenarioKey) => onChange({ ...comparison, scenarioKey })}
      />
      <OptionSelect
        label={t`Resultado`}
        value={comparison.resultKey}
        options={results}
        onChange={(resultKey) => onChange({ ...comparison, resultKey })}
      />
      <Field label={t`Ponto`}>
        <Input
          inputMode="numeric"
          value={comparison.point}
          onChange={(event) =>
            onChange({ ...comparison, point: event.target.value })
          }
        />
      </Field>
      <Field label={t`Valor de referência`}>
        <Input
          inputMode="decimal"
          value={comparison.referenceValue}
          onChange={(event) =>
            onChange({ ...comparison, referenceValue: event.target.value })
          }
        />
      </Field>
      <Field label={t`U da referência`}>
        <Input
          inputMode="decimal"
          value={comparison.referenceExpandedUncertainty}
          onChange={(event) =>
            onChange({
              ...comparison,
              referenceExpandedUncertainty: event.target.value,
            })
          }
        />
      </Field>
      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t`Remover comparação`}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden />
        </Button>
      ) : null}
    </div>
  )
}

export function ValidationRecordSection({
  methodId,
  scenarios,
  results,
  canRecord,
  disabledReason,
  onRecorded,
}: {
  methodId: number | string
  scenarios: readonly ValidationOption[]
  results: readonly ValidationOption[]
  canRecord: boolean
  disabledReason: string | undefined
  onRecorded: () => void
}) {
  const [language, setLanguage] = useState<PrivacyDocumentLanguage>(
    recordLanguage(i18n.locale),
  )
  const [form, setForm] = useState<LaboratoryValidationForm | null>(null)
  const [errors, setErrors] = useState<string[]>([])

  const download = useMutation({
    mutationFn: async () => {
      const result = await calibraApi.methods.validationRecord({
        params: { id: String(methodId) },
        query: { language },
      })
      saveTextFile(result.fileName, result.html, 'text/html')
    },
    onError: (failure) => toast.error(failure.message),
  })

  const record = useMutation({
    mutationFn: async (current: LaboratoryValidationForm) => {
      const parsed = laboratoryValidationBody(current)
      if (!parsed.ok) {
        setErrors(parsed.errors)
        return false
      }
      setErrors([])
      await calibraApi.methods.recordLaboratoryValidation({
        params: { id: String(methodId) },
        body: parsed.body,
      })
      return true
    },
    onSuccess: (recorded) => {
      if (!recorded) return
      setForm(null)
      toast.success(t`Validação do laboratório registrada`)
      onRecorded()
    },
    onError: (failure) => toast.error(failure.message),
  })

  function update(patch: Partial<LaboratoryValidationForm>) {
    setForm((current) => (current ? { ...current, ...patch } : current))
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {t`O registro de validação reúne o que o método mede, os cenários avaliados com o orçamento de incerteza, a validação por Monte Carlo, o que mudou desde a versão anterior, as pessoas e datas e a validação do próprio laboratório. É gerado da evidência guardada desta versão.`}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t`Idioma do registro`} className="min-w-48">
          <Select
            value={language}
            onValueChange={(next) => setLanguage(recordLanguage(String(next)))}
          >
            <SelectTrigger>
              <span>{LOCALE_NAMES[language]}</span>
            </SelectTrigger>
            <SelectContent>
              {PRIVACY_DOCUMENT_LANGUAGES.map((candidate) => (
                <SelectItem key={candidate} value={candidate}>
                  {LOCALE_NAMES[candidate]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Button
          type="button"
          variant="outline"
          disabled={download.isPending || disabledReason !== undefined}
          title={disabledReason}
          onClick={() => download.mutate()}
        >
          <DownloadIcon aria-hidden />
          {t`Baixar o registro de validação`}
        </Button>
        {canRecord && form === null ? (
          <Button
            type="button"
            variant="outline"
            disabled={disabledReason !== undefined}
            title={disabledReason}
            onClick={() =>
              setForm(emptyLaboratoryValidation(scenarios, results))
            }
          >
            {t`Registrar a validação do laboratório`}
          </Button>
        ) : null}
      </div>
      {form ? (
        <form
          className="flex flex-col gap-3 rounded-md border p-4"
          onSubmit={(event) => {
            event.preventDefault()
            record.mutate(form)
          }}
        >
          <p className="text-sm text-muted-foreground">
            {t`O modelo e o motor não validam o método para o seu uso: registre o uso pretendido, os requisitos, a comparação com um resultado de referência que o laboratório escolheu e a declaração de adequação. O registro fica ligado a esta versão, com o seu nome e a data.`}
          </p>
          <Field label={t`Uso pretendido`}>
            <Textarea
              value={form.intendedUse}
              onChange={(event) => update({ intendedUse: event.target.value })}
            />
          </Field>
          <Field label={t`Requisitos`}>
            <Textarea
              value={form.requirements}
              onChange={(event) => update({ requirements: event.target.value })}
            />
          </Field>
          <Field label={t`Resultado de referência e sua origem`}>
            <Textarea
              value={form.reference}
              onChange={(event) => update({ reference: event.target.value })}
            />
          </Field>
          {form.comparisons.map((comparison, index) => (
            <ComparisonRow
              key={index}
              comparison={comparison}
              scenarios={scenarios}
              results={results}
              onChange={(next) =>
                update({
                  comparisons: form.comparisons.map((entry, position) =>
                    position === index ? next : entry,
                  ),
                })
              }
              onRemove={
                form.comparisons.length > 1
                  ? () =>
                      update({
                        comparisons: form.comparisons.filter(
                          (_, position) => position !== index,
                        ),
                      })
                  : null
              }
            />
          ))}
          <div>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                update({
                  comparisons: [
                    ...form.comparisons,
                    emptyComparison(scenarios, results),
                  ],
                })
              }
            >
              <PlusIcon aria-hidden />
              {t`Adicionar comparação`}
            </Button>
          </div>
          <Field label={t`Declaração de adequação`}>
            <Textarea
              value={form.statement}
              onChange={(event) => update({ statement: event.target.value })}
            />
          </Field>
          {errors.length > 0 ? (
            <FieldError errors={errors.map((message) => ({ message }))} />
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={record.isPending}>
              {t`Registrar a validação`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setForm(null)
                setErrors([])
              }}
            >
              {t`Cancelar`}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
