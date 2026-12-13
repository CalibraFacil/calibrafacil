import { useState, type FormEvent } from 'react'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import type { RecordPtResultsInput } from '@calibra-facil/schemas'
import { isPartialNumberInput } from '@calibra-facil/shared/number-input'

import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DatePicker } from '@calibra-facil/ui/date-picker'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  emptyPtResultPointForm,
  parsePtResultsForm,
  ptResultFieldApplies,
  type PtResultNumberKey,
  type PtResultPointFormData,
} from '@/features/proficiency-tests/forms'
import { useRecordPtResults } from '@/features/proficiency-tests/queries'
import {
  SCORE_TYPE_LABELS,
  type PtScoreType,
} from '@/features/proficiency-tests/types'
import { numberExamplePlaceholder } from '@/lib/number-input'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { RecordSection } from '@/shared/record-section'

function scoreTypes(): ReadonlyArray<{ value: PtScoreType; label: string }> {
  return [
    { value: 'en', label: t`En (erro normalizado)` },
    { value: 'z', label: 'z' },
    { value: 'z_prime', label: 'z′' },
    { value: 'zeta', label: t`ζ (zeta)` },
  ]
}

function parseScoreType(value: unknown): PtScoreType | null {
  return scoreTypes().find((type) => type.value === value)?.value ?? null
}

/** The number inputs of a point; which of them show is `ptResultFieldApplies`. */
function numberFields(): ReadonlyArray<{
  key: PtResultNumberKey
  label: string
  placeholder: string
}> {
  return [
    {
      key: 'labValue',
      label: t`Valor do laboratório`,
      placeholder: numberExamplePlaceholder(1000.02, 2),
    },
    {
      key: 'labUncertainty',
      label: t`Incerteza do lab. (U)`,
      placeholder: numberExamplePlaceholder(0.05, 2),
    },
    {
      key: 'refValue',
      label: t`Valor de referência`,
      placeholder: numberExamplePlaceholder(1000, 2),
    },
    {
      key: 'refUncertainty',
      label: t`Incerteza da ref. (U)`,
      placeholder: numberExamplePlaceholder(0.02, 2),
    },
    {
      key: 'sigmaPt',
      label: t`σ_pt (desvio-padrão)`,
      placeholder: numberExamplePlaceholder(0.1, 2),
    },
  ]
}

/** The input a refusal points at, found by id to move focus to it. */
function inputId(rowKey: string, field: string) {
  return `${rowKey}-${field}`
}

/** What the last submit refused: the whole sentence, and the input to mark. */
type SubmitError = {
  message: string
  /** The id of the input to mark, with the line for its own error. */
  target?: { id: string; message: string }
}

type FormRow = PtResultPointFormData & { key: string }

let nextRowKey = 0
const REPORT_DATE_ID = 'pt-result-reported-at'
const ADD_POINT_ID = 'pt-result-add-point'

function newRow(): FormRow {
  nextRowKey += 1
  return { ...emptyPtResultPointForm(), key: `ponto-${nextRowKey}` }
}

/**
 * The provider's final report, point by point. The scores (En, z, z′, ζ) and
 * the verdict are computed from what is typed; recording is confirmed first,
 * because it stamps the report date, replaces the round's result and, for an
 * unsatisfactory verdict, opens a CAPA.
 */
export function RecordResultsSection({
  id,
  existingCapaId,
}: {
  id: string
  /** The CAPA the round already has, so a toast announces only a new one. */
  existingCapaId: number | null
}) {
  const [resultReportedAt, setResultReportedAt] = useState<Date | undefined>(
    undefined,
  )
  const [rows, setRows] = useState<FormRow[]>(() => [newRow()])
  // The payload that passed validation, waiting for the confirmation.
  const [pending, setPending] = useState<RecordPtResultsInput | null>(null)
  // The refusal stays on the form (a toast would be gone before it is read).
  const [error, setError] = useState<SubmitError | null>(null)
  const recordMutation = useRecordPtResults(id)

  const updateRow = (key: string, patch: Partial<PtResultPointFormData>) => {
    setError(null)
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = parsePtResultsForm({ results: rows }, resultReportedAt)
    if (!parsed.success) {
      const row = parsed.point ? rows[parsed.point.index] : undefined
      const target =
        parsed.point && row
          ? {
              id: inputId(row.key, parsed.point.field),
              message: parsed.point.message,
            }
          : !resultReportedAt
            ? { id: REPORT_DATE_ID, message: t`Informe a data do relatório` }
            : undefined
      setError({ message: parsed.message, target })
      // The input is already on screen: no need to wait for the re-render.
      if (target) document.getElementById(target.id)?.focus()
      return
    }
    setError(null)
    setPending(parsed.data)
  }

  const errorFor = (fieldId: string) =>
    error?.target?.id === fieldId ? error.target.message : undefined

  const confirm = () => {
    if (!pending) return
    recordMutation.mutate(pending, {
      onSuccess: (result) => {
        setPending(null)
        if (result.overallStatus === 'unsatisfactory') {
          const capaId = result.capaId
          toast.warning(
            capaId && capaId !== existingCapaId
              ? t`Resultado insatisfatório: CAPA #${capaId} aberta automaticamente`
              : t`Resultado insatisfatório registrado`,
          )
        } else {
          toast.success(t`Resultados registrados`)
        }
      },
      // A failure shows inside the dialog (`error`), not as a toast.
    })
  }

  return (
    <RecordSection
      title={t`Registrar resultados`}
      description={t`Lance os pontos do relatório final do provedor. Os escores e o veredito são calculados automaticamente.`}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        <Field
          label={t`Data do relatório do provedor`}
          className="max-w-xs"
          error={errorFor(REPORT_DATE_ID)}
        >
          <DatePicker
            id={REPORT_DATE_ID}
            value={resultReportedAt}
            onChange={(date) => {
              setError(null)
              setResultReportedAt(date)
            }}
            placeholder={t`Selecione a data`}
          />
        </Field>

        <ol className="flex flex-col gap-4">
          {rows.map((row, index) => {
            const position = index + 1
            return (
              <li
                key={row.key}
                // A container: next to the rail at 1024px the card is ~330px wide,
                // so the grids below step by its width, not the viewport's.
                className="@container flex flex-col gap-4 rounded-xl border p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-medium text-sm">{t`Ponto ${position}`}</h3>
                  {rows.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t`Remover ponto ${position}`}
                      onClick={() => {
                        setError(null)
                        // The button goes with its point: focus moves to the next
                        // point's first field, or to "Adicionar ponto" after the
                        // last one (never to <body>).
                        const next = rows[index + 1]
                        const target = next
                          ? document.getElementById(inputId(next.key, 'label'))
                          : document.getElementById(ADD_POINT_ID)
                        target?.focus()
                        setRows((current) =>
                          current.filter((item) => item.key !== row.key),
                        )
                      }}
                    >
                      <Trash2Icon />
                    </Button>
                  ) : null}
                </div>

                <div className="grid gap-4 @xl:grid-cols-3">
                  <Field
                    label={t`Ponto de medição`}
                    error={errorFor(inputId(row.key, 'label'))}
                  >
                    <Input
                      id={inputId(row.key, 'label')}
                      value={row.label}
                      onChange={(e) =>
                        updateRow(row.key, { label: e.target.value })
                      }
                      placeholder={t`Ex.: 1 kg nominal`}
                    />
                  </Field>
                  <Field label={t`Unidade (opcional)`}>
                    <Input
                      value={row.unit}
                      onChange={(e) =>
                        updateRow(row.key, { unit: e.target.value })
                      }
                      placeholder={t`Ex.: mg`}
                    />
                  </Field>
                  <Field label={t`Tipo de escore`}>
                    <Select
                      value={row.scoreType}
                      onValueChange={(value) => {
                        const next = parseScoreType(value)
                        if (next) updateRow(row.key, { scoreType: next })
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue>
                          {SCORE_TYPE_LABELS[row.scoreType]}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {scoreTypes().map((type) => (
                          <SelectItem key={type.value} value={type.value}>
                            {type.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>

                <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-4">
                  {numberFields()
                    .filter((field) =>
                      ptResultFieldApplies(row.scoreType, field.key),
                    )
                    .map((field) => (
                      <Field
                        key={field.key}
                        label={field.label}
                        error={errorFor(inputId(row.key, field.key))}
                      >
                        <Input
                          id={inputId(row.key, field.key)}
                          inputMode="decimal"
                          className="font-mono tabular-nums"
                          value={row[field.key]}
                          onChange={(e) => {
                            if (
                              isPartialNumberInput(e.target.value, {
                                grouping: true,
                              })
                            )
                              updateRow(row.key, {
                                [field.key]: e.target.value,
                              })
                          }}
                          placeholder={field.placeholder}
                        />
                      </Field>
                    ))}
                </div>
              </li>
            )
          })}
        </ol>

        {error ? (
          <Alert variant="error">
            <AlertDescription className="text-destructive-foreground">
              {error.message}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <Button
            id={ADD_POINT_ID}
            type="button"
            variant="outline"
            onClick={() => {
              setError(null)
              setRows((current) => [...current, newRow()])
            }}
          >
            <PlusIcon />
            {t`Adicionar ponto`}
          </Button>
          <Button type="submit">{t`Registrar resultados`}</Button>
        </div>
      </form>

      <ConfirmActionDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPending(null)
            recordMutation.reset()
          }
        }}
        error={recordMutation.error?.message}
        title={t`Registrar os resultados do ensaio?`}
        description={t`Os escores e o veredito de cada ponto são calculados e o relatório do provedor fica registrado nesta rodada. Um resultado satisfatório atualiza o item do plano de participação desta parte do escopo: a última participação e o próximo vencimento mudam. Um resultado insatisfatório abre uma CAPA automaticamente.`}
        confirmLabel={t`Registrar resultados`}
        pending={recordMutation.isPending}
        onConfirm={confirm}
      />
    </RecordSection>
  )
}
