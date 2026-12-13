import { useState, type ReactNode } from 'react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'

import type { OotImpactAssessmentData } from '@/features/quality/types'
import type { SaveOotImpactAssessmentInput } from '@calibra-facil/schemas/quality'

import { calibraApi } from '@/utils/api'
import {
  dateToDayString,
  dayStringToDate,
  parseImpactAssessmentForm,
  type ImpactAssessmentFormData,
  type ImpactAssessmentFormField,
} from '@/features/quality/forms'
import { ShowForManager } from '@/components/permission-gate'
import {
  isPartialNumberInput,
  readNumberInput,
} from '@calibra-facil/shared/number-input'
import { numberExamplePlaceholder } from '@/lib/number-input'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DatePicker } from '@calibra-facil/ui/date-picker'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Textarea } from '@calibra-facil/ui/textarea'
import {
  formatCalendarDate,
  formatInstant,
  formatNumber,
} from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { nonConformanceKeys } from '@/features/quality/keys'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { RecordSection, RecordText } from '@/shared/record-section'

const ITEM_DISPOSITION_LABELS: Record<string, MessageDescriptor> = {
  no_impact: msg`Sem impacto`,
  recheck: msg`Reavaliar medição`,
  notify_downstream: msg`Notificar cadeia a jusante`,
  other: msg`Outro`,
}

const ITEM_DISPOSITION_TONES: Record<string, SignalTone> = {
  no_impact: 'ok',
  recheck: 'warning',
  notify_downstream: 'info',
  other: 'neutral',
}

const CONCLUSION_LABELS: Record<string, MessageDescriptor> = {
  no_significant_impact: msg`Sem impacto significativo`,
  impact_confirmed: msg`Impacto confirmado`,
  inconclusive: msg`Inconclusivo`,
}

function itemDispositionLabel(disposition: string): string {
  const label = ITEM_DISPOSITION_LABELS[disposition]
  return label ? i18n._(label) : disposition
}

function conclusionLabel(conclusion: string): string {
  const label = CONCLUSION_LABELS[conclusion]
  return label ? i18n._(label) : conclusion
}

const CONCLUSION_TONES: Record<string, SignalTone> = {
  no_significant_impact: 'ok',
  impact_confirmed: 'critical',
  inconclusive: 'neutral',
}

function toDateInputValue(dateString: string | null | undefined): string {
  if (!dateString) return ''
  return dateString.slice(0, 10)
}

/** A stored number as the lab types it: pt-BR comma, no grouping. */
function toNumberInputValue(value: number | null | undefined): string {
  if (value == null) return ''
  return formatNumber(value, { grouping: false, maxDecimals: 12, empty: '' })
}

const NBSP = ' '

export function ImpactAssessmentCard({
  ncId,
  assessment,
  isLoading,
}: {
  ncId: string
  assessment: OotImpactAssessmentData | null
  isLoading: boolean
}) {
  const isSigned = Boolean(assessment?.signedAt)

  return (
    <RecordSection
      title={t`Avaliação de impacto`}
      description={t`Avaliação guiada do impacto do resultado fora de tolerância nas medições do cliente (7.10).`}
    >
      {isLoading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={t`Carregando a avaliação de impacto`}
          className="flex flex-col gap-2"
        >
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : isSigned && assessment ? (
        <SignedAssessmentView assessment={assessment} />
      ) : (
        <div className="flex flex-col gap-5">
          <ImpactAssessmentForm
            key={assessment ? assessment.updatedAt : 'new'}
            ncId={ncId}
            assessment={assessment}
          />
          {assessment && (
            <ShowForManager>
              <SignAssessmentSection ncId={ncId} assessment={assessment} />
            </ShowForManager>
          )}
        </div>
      )}
    </RecordSection>
  )
}

// ============================================================================
// Editable form (unsigned / absent assessment)
// ============================================================================

// Editable rows carry a locally generated stable key so React keeps DOM and
// input focus stable across row insertions/removals (no index keys).
type ImpactAssessmentFormState = Omit<ImpactAssessmentFormData, 'items'> & {
  items: Array<ImpactAssessmentFormData['items'][number] & { key: string }>
}

type FormErrors = {
  fields: Partial<Record<ImpactAssessmentFormField, string>>
  /** By the row's stable key. */
  items: Record<string, string>
}

const NO_ERRORS: FormErrors = { fields: {}, items: {} }

let nextItemKey = 0
function newItemKey(): string {
  nextItemKey += 1
  return `item-${nextItemKey}`
}

const fieldInputId = (field: ImpactAssessmentFormField) => `impact-${field}`
const itemInputId = (key: string) => `impact-${key}-description`

/** The fields the form shows, top to bottom, for moving focus to the first refusal. */
const FOCUS_ORDER: ReadonlyArray<ImpactAssessmentFormField> = [
  'deviationSummary',
  'deviationMagnitude',
  'customerTolerance',
  'toleranceUnit',
  'affectedFrom',
  'affectedTo',
]

function ImpactAssessmentForm({
  ncId,
  assessment,
}: {
  ncId: string
  assessment: OotImpactAssessmentData | null
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<ImpactAssessmentFormState>(() => ({
    deviationSummary: assessment?.deviationSummary ?? '',
    deviationMagnitude: toNumberInputValue(assessment?.deviationMagnitude),
    customerTolerance: toNumberInputValue(assessment?.customerTolerance),
    toleranceUnit: assessment?.toleranceUnit ?? '',
    affectedFrom: toDateInputValue(assessment?.affectedFrom),
    affectedTo: toDateInputValue(assessment?.affectedTo),
    items: (assessment?.items ?? []).map((item) => ({
      key: newItemKey(),
      description: item.description,
      disposition: item.disposition,
      note: item.note ?? '',
    })),
    conclusion: assessment?.conclusion ?? '',
    correctiveActionNote: assessment?.correctiveActionNote ?? '',
  }))
  // What the last save refused, on the field itself (a toast is gone unread).
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS)

  const setField = <
    TField extends Exclude<keyof ImpactAssessmentFormData, 'items'>,
  >(
    field: TField,
    value: ImpactAssessmentFormData[TField],
  ) => {
    saveMutation.reset()
    setErrors(NO_ERRORS)
    setForm((current) => ({ ...current, [field]: value }))
  }

  const updateItem = (
    key: string,
    patch: Partial<ImpactAssessmentFormData['items'][number]>,
  ) => {
    saveMutation.reset()
    setErrors(NO_ERRORS)
    setForm((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.key === key ? { ...item, ...patch } : item,
      ),
    }))
  }

  const addItem = () => {
    setErrors(NO_ERRORS)
    setForm((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          key: newItemKey(),
          description: '',
          disposition: 'no_impact',
          note: '',
        },
      ],
    }))
  }

  const removeItem = (key: string) => {
    setErrors(NO_ERRORS)
    setForm((current) => ({
      ...current,
      items: current.items.filter((item) => item.key !== key),
    }))
  }

  const saveMutation = useMutation({
    mutationFn: (input: SaveOotImpactAssessmentInput) =>
      calibraApi.nonConformances.saveImpactAssessment({
        params: { id: ncId },
        body: input,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: nonConformanceKeys.impactAssessment(ncId),
      })
      queryClient.invalidateQueries({
        queryKey: nonConformanceKeys.audit(ncId),
      })
      toast.success(t`Avaliação de impacto salva`)
    },
    // A failure shows under the button (`saveMutation.error`), not as a toast.
  })

  const handleSave = () => {
    const result = parseImpactAssessmentForm(form)
    if (!result.success) {
      const fields: FormErrors['fields'] = {}
      for (const { field, message } of result.fieldErrors) {
        fields[field] ??= message
      }
      const items: FormErrors['items'] = {}
      for (const { index, message } of result.itemErrors) {
        const row = form.items[index]
        if (row) items[row.key] ??= message
      }
      setErrors({ fields, items })
      const firstField = FOCUS_ORDER.find((field) => fields[field])
      const firstItem = form.items.find((item) => items[item.key])
      const target = firstField
        ? fieldInputId(firstField)
        : firstItem
          ? itemInputId(firstItem.key)
          : undefined
      if (target) document.getElementById(target)?.focus()
      return
    }
    setErrors(NO_ERRORS)
    saveMutation.mutate(result.data)
  }

  // The ~10%-of-tolerance triage hint, read with the same rule as the save.
  const magnitude = readNumberInput(form.deviationMagnitude, { grouping: true })
  const tolerance = readNumberInput(form.customerTolerance, { grouping: true })
  const showTriageHint =
    magnitude.ok &&
    tolerance.ok &&
    magnitude.value > 0 &&
    tolerance.value > 0 &&
    magnitude.value / tolerance.value <= 0.1

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        handleSave()
      }}
      className="flex flex-col gap-5"
    >
      <Field
        label={t`Natureza e magnitude do desvio`}
        error={errors.fields.deviationSummary}
      >
        <Textarea
          id={fieldInputId('deviationSummary')}
          value={form.deviationSummary}
          onChange={(e) => setField('deviationSummary', e.target.value)}
          placeholder={t`Descreva a natureza do desvio observado e sua magnitude…`}
          rows={3}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label={t`Desvio (valor absoluto)`}
          error={errors.fields.deviationMagnitude}
        >
          <Input
            id={fieldInputId('deviationMagnitude')}
            inputMode="decimal"
            className="font-mono tabular-nums"
            value={form.deviationMagnitude}
            onChange={(e) => {
              if (isPartialNumberInput(e.target.value, { grouping: true }))
                setField('deviationMagnitude', e.target.value)
            }}
            placeholder={numberExamplePlaceholder(0.02, 2, 'ex.:')}
          />
        </Field>
        <Field
          label={t`Tolerância do cliente`}
          error={errors.fields.customerTolerance}
        >
          <Input
            id={fieldInputId('customerTolerance')}
            inputMode="decimal"
            className="font-mono tabular-nums"
            value={form.customerTolerance}
            onChange={(e) => {
              if (isPartialNumberInput(e.target.value, { grouping: true }))
                setField('customerTolerance', e.target.value)
            }}
            placeholder={numberExamplePlaceholder(0.5, 1, 'ex.:')}
          />
        </Field>
        <Field label={t`Unidade`} error={errors.fields.toleranceUnit}>
          <Input
            id={fieldInputId('toleranceUnit')}
            value={form.toleranceUnit}
            onChange={(e) => setField('toleranceUnit', e.target.value)}
            placeholder={t`ex.: mm`}
          />
        </Field>
      </div>

      {showTriageHint && (
        <Alert>
          <AlertDescription>
            {t`Desvio ≤ 10% da banda de tolerância do cliente — desvios dessa ordem raramente alteram decisões de aprovação/reprovação. A avaliação continua obrigatória.`}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t`Período afetado (de)`}
          error={errors.fields.affectedFrom}
        >
          <DatePicker
            id={fieldInputId('affectedFrom')}
            value={dayStringToDate(form.affectedFrom)}
            onChange={(date) => setField('affectedFrom', dateToDayString(date))}
            placeholder={t`Selecione a data`}
          />
        </Field>
        <Field
          label={t`Período afetado (até)`}
          error={errors.fields.affectedTo}
        >
          <DatePicker
            id={fieldInputId('affectedTo')}
            value={dayStringToDate(form.affectedTo)}
            onChange={(date) => setField('affectedTo', dateToDayString(date))}
            placeholder={t`Selecione a data`}
          />
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-medium text-sm">{t`Itens/medições avaliados`}</h3>
          <Button type="button" variant="outline" size="sm" onClick={addItem}>
            {t`Adicionar item`}
          </Button>
        </div>
        {form.items.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {t`Nenhum item avaliado. Adicione os itens/medições potencialmente afetados.`}
          </p>
        ) : (
          <ol className="flex flex-col gap-3">
            {form.items.map((item, index) => {
              const position = index + 1
              return (
                <li
                  key={item.key}
                  className="grid gap-3 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto]"
                >
                  <div className="flex min-w-0 flex-col gap-3">
                    <Field
                      label={t`Item ${position}`}
                      error={errors.items[item.key]}
                    >
                      <Input
                        id={itemInputId(item.key)}
                        value={item.description}
                        onChange={(e) =>
                          updateItem(item.key, { description: e.target.value })
                        }
                        placeholder={t`Descrição do item/medição`}
                      />
                    </Field>
                    <Input
                      aria-label={t`Nota do item ${position} (opcional)`}
                      value={item.note}
                      onChange={(e) =>
                        updateItem(item.key, { note: e.target.value })
                      }
                      placeholder={t`Nota (opcional)`}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <FieldLabel
                      htmlFor={`impact-${item.key}-disposition`}
                      className="max-sm:mt-0 sm:min-h-5"
                    >
                      {t`Destinação`}
                    </FieldLabel>
                    <Select
                      value={item.disposition}
                      onValueChange={(value) =>
                        updateItem(item.key, {
                          disposition: value ?? 'no_impact',
                        })
                      }
                    >
                      <SelectTrigger id={`impact-${item.key}-disposition`}>
                        <SelectValue>
                          {itemDispositionLabel(item.disposition)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="no_impact">{t`Sem impacto`}</SelectItem>
                        <SelectItem value="recheck">{t`Reavaliar medição`}</SelectItem>
                        <SelectItem value="notify_downstream">
                          {t`Notificar cadeia a jusante`}
                        </SelectItem>
                        <SelectItem value="other">{t`Outro`}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:self-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={t`Remover item ${position}`}
                      onClick={() => removeItem(item.key)}
                    >
                      {t`Remover`}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>

      <Field label={t`Conclusão`} error={errors.fields.conclusion}>
        <Select
          value={form.conclusion}
          onValueChange={(value) => setField('conclusion', value ?? '')}
        >
          <SelectTrigger>
            <SelectValue>
              {form.conclusion ? (
                conclusionLabel(form.conclusion)
              ) : (
                <span className="text-muted-foreground">
                  {t`Selecione a conclusão`}
                </span>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="no_significant_impact">
              {t`Sem impacto significativo`}
            </SelectItem>
            <SelectItem value="impact_confirmed">
              {t`Impacto confirmado`}
            </SelectItem>
            <SelectItem value="inconclusive">{t`Inconclusivo`}</SelectItem>
          </SelectContent>
        </Select>
      </Field>

      <Field
        label={t`Ação corretiva relacionada (opcional)`}
        error={errors.fields.correctiveActionNote}
      >
        <Textarea
          value={form.correctiveActionNote}
          onChange={(e) => setField('correctiveActionNote', e.target.value)}
          placeholder={t`Descreva a ação corretiva relacionada, se houver…`}
          rows={3}
        />
      </Field>

      {saveMutation.error ? (
        <Alert variant="error">
          <AlertDescription className="text-destructive-foreground">
            {saveMutation.error.message}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex justify-end border-t pt-4">
        <Button type="submit" loading={saveMutation.isPending}>
          {t`Salvar avaliação`}
        </Button>
      </div>
    </form>
  )
}

// ============================================================================
// Sign action (admin/owner)
// ============================================================================

function SignAssessmentSection({
  ncId,
  assessment,
}: {
  ncId: string
  assessment: OotImpactAssessmentData
}) {
  const queryClient = useQueryClient()
  const [signDialogOpen, setSignDialogOpen] = useState(false)

  const signMutation = useMutation({
    mutationFn: () =>
      calibraApi.nonConformances.signImpactAssessment({ params: { id: ncId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: nonConformanceKeys.impactAssessment(ncId),
      })
      queryClient.invalidateQueries({
        queryKey: nonConformanceKeys.audit(ncId),
      })
      toast.success(t`Avaliação de impacto assinada`)
      setSignDialogOpen(false)
    },
    // A failure shows inside the dialog (`error`), not as a second toast.
  })

  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 text-pretty text-muted-foreground text-sm">
          {assessment.conclusion
            ? t`A assinatura congela a avaliação: depois dela o registro não pode ser editado nem desfeito.`
            : t`Salve uma conclusão antes de assinar a avaliação.`}
        </p>
        <Button
          variant="outline"
          disabled={!assessment.conclusion}
          onClick={() => setSignDialogOpen(true)}
        >
          {t`Assinar avaliação`}
        </Button>
      </div>
      <ConfirmActionDialog
        open={signDialogOpen}
        onOpenChange={(open) => {
          if (!open) signMutation.reset()
          setSignDialogOpen(open)
        }}
        title={t`Assinar avaliação de impacto?`}
        description={t`A assinatura congela o registro: a avaliação não poderá ser editada nem a assinatura desfeita. Ela passa a constar no histórico da NC.`}
        confirmLabel={t`Assinar avaliação`}
        pending={signMutation.isPending}
        error={signMutation.error?.message}
        onConfirm={() => signMutation.mutate()}
      />
    </div>
  )
}

// ============================================================================
// Signed read-only view
// ============================================================================

function Fact({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="mt-1 font-medium text-sm tabular-nums">{children}</dd>
    </div>
  )
}

/** A measurement with its unit on the same line ("0,02 mm" in pt-BR). */
function withUnit(value: number, unit: string): string {
  const number = formatNumber(value, { maxDecimals: 6 })
  return unit ? `${number}${NBSP}${unit}` : number
}

/**
 * A signed record has no item ids: a row's key is its text plus how many rows
 * before it say the same, which never changes while the record is frozen.
 */
function itemKeys(items: ReadonlyArray<{ description: string }>): string[] {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const count = seen.get(item.description) ?? 0
    seen.set(item.description, count + 1)
    return `${item.description}#${count}`
  })
}

function SignedAssessmentView({
  assessment,
}: {
  assessment: OotImpactAssessmentData
}) {
  const unit = assessment.toleranceUnit ?? ''
  const signedAt = formatInstant(assessment.signedAt, 'date-time', {
    empty: '—',
  })
  const periodFrom = formatCalendarDate(assessment.affectedFrom, 'date', {
    empty: '—',
  })
  const periodTo = formatCalendarDate(assessment.affectedTo, 'date', {
    empty: '—',
  })
  const items = assessment.items ?? []
  const keys = itemKeys(items)
  const hasPeriod = Boolean(assessment.affectedFrom || assessment.affectedTo)
  const hasFacts =
    assessment.deviationMagnitude != null ||
    assessment.customerTolerance != null ||
    hasPeriod

  return (
    <div className="flex flex-col gap-5">
      <RecordText label={t`Natureza e magnitude do desvio`}>
        {assessment.deviationSummary}
      </RecordText>

      {hasFacts ? (
        <dl className="grid gap-4 sm:grid-cols-3">
          {assessment.deviationMagnitude != null && (
            <Fact label={t`Desvio (valor absoluto)`}>
              {withUnit(assessment.deviationMagnitude, unit)}
            </Fact>
          )}
          {assessment.customerTolerance != null && (
            <Fact label={t`Tolerância do cliente`}>
              {withUnit(assessment.customerTolerance, unit)}
            </Fact>
          )}
          {hasPeriod && (
            <Fact label={t`Período afetado`}>
              {t`${periodFrom} até ${periodTo}`}
            </Fact>
          )}
        </dl>
      ) : null}

      {items.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-muted-foreground text-xs">
            {t`Itens/medições avaliados`}
          </h3>
          <ul className="divide-y overflow-hidden rounded-xl border">
            {items.map((item, index) => (
              <li
                key={keys[index]}
                className="flex items-start justify-between gap-3 px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm">{item.description}</p>
                  {item.note && (
                    <p className="text-muted-foreground text-sm">{item.note}</p>
                  )}
                </div>
                <StatusBadge
                  tone={ITEM_DISPOSITION_TONES[item.disposition] ?? 'neutral'}
                >
                  {itemDispositionLabel(item.disposition)}
                </StatusBadge>
              </li>
            ))}
          </ul>
        </div>
      )}

      {assessment.conclusion ? (
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground text-xs">{t`Conclusão`}</p>
          <div>
            <StatusBadge
              tone={CONCLUSION_TONES[assessment.conclusion] ?? 'neutral'}
            >
              {conclusionLabel(assessment.conclusion)}
            </StatusBadge>
          </div>
        </div>
      ) : null}

      {assessment.correctiveActionNote && (
        <RecordText label={t`Ação corretiva relacionada`}>
          {assessment.correctiveActionNote}
        </RecordText>
      )}

      <p className="border-t pt-4 text-muted-foreground text-sm">
        <Trans>
          Assinada em <span className="tabular-nums">{signedAt}</span>
        </Trans>
      </p>
    </div>
  )
}
