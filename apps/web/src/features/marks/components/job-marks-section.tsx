import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowRightIcon,
  InfoIcon,
  PlusIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { t } from '@lingui/core/macro'
import {
  MARK_TYPE_REGISTRY,
  type MarkTypeId,
} from '@calibra-facil/shared/country/marks'
import {
  MARK_FOUND_CONDITIONS,
  MARK_NUMBER_MISSING_REASONS,
  type MarkJobNotApplicableReason,
} from '@calibra-facil/shared/marks'
import { MARK_STATUS } from '@calibra-facil/shared/mark-labels'
import type { JobMarksDto, MarkEntryDto } from '@calibra-facil/contracts'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Card } from '@calibra-facil/ui/card'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { Input } from '@calibra-facil/ui/input'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'

import { RecordSection } from '@/components/record/record-section'
import { calibraApi } from '@/utils/api'

import {
  foundConditionLabel,
  marksPageName,
  markTypeLabel,
  missingReasonLabel,
  refusalLabel,
} from '../display'
import {
  buildJobEntriesPayload,
  lowestHeld,
  numberFeedback,
  type JobSectionValues,
  type SealingRow,
} from '../forms'
import { markKeys } from '../keys'
import { useJobMarks, type JobMarksRef } from '../queries'

function statusRestatesEntry(entry: MarkEntryDto): boolean {
  if (entry.action === 'applied') return entry.markStatus === 'applied'
  return entry.markStatus === 'removed' || entry.markStatus === 'found_broken'
}

function notApplicableText(
  reason: Exclude<MarkJobNotApplicableReason, 'not_legal'>,
): string {
  switch (reason) {
    case 'no_authorization':
      return t`O instrumento é de metrologia legal, mas o laboratório não tem autorização cadastrada para reparar ou selar. Cadastre-a para registrar as marcas desta OS.`
    case 'category_not_covered':
      return t`A autorização do laboratório não cobre este tipo de instrumento, então esta OS não leva marcas. Confira os instrumentos marcados na autorização.`
  }
}

function typesWith(data: JobMarksDto, test: (id: MarkTypeId) => boolean) {
  return data.markTypes.filter(test)
}

function primaryType(data: JobMarksDto, ref: JobMarksRef): MarkTypeId | '' {
  const role = ref.kind === 'service_order' ? 'repair' : 'verification'
  return (
    data.markTypes.find(
      (id) =>
        MARK_TYPE_REGISTRY[id].role === role && MARK_TYPE_REGISTRY[id].stocked,
    ) ?? ''
  )
}

function stockedSeal(data: JobMarksDto): MarkTypeId | '' {
  return (
    data.markTypes.find(
      (id) =>
        MARK_TYPE_REGISTRY[id].role === 'sealing' &&
        MARK_TYPE_REGISTRY[id].stocked,
    ) ?? ''
  )
}

function newRow(
  key: string,
  label: string,
  pointId: number | null,
  data: JobMarksDto,
): SealingRow {
  return {
    key,
    sealingPointId: pointId,
    sealingPointText: label,
    removedType: stockedSeal(data),
    removedNumber: '',
    removedMissingReason: '',
    foundCondition: 'intact',
    irregularitySuspected: false,
    appliedType: stockedSeal(data),
    appliedNumber: '',
    pendingSupply: false,
  }
}

function initialValues(data: JobMarksDto, ref: JobMarksRef): JobSectionValues {
  const points =
    data.sealingPoints.length > 0
      ? data.sealingPoints.map((point) => ({
          id: point.id,
          label: point.label,
        }))
      : data.catalogPoints.map((point) => ({ id: null, label: point.label }))
  const primary = data.allowedActions.includes('applied')
    ? primaryType(data, ref)
    : ''
  const hasPrimary = data.entries.some(
    (entry) =>
      entry.action === 'applied' &&
      entry.markType === primary &&
      !entry.revertedAt,
  )
  return {
    repairType: primary,
    repairNumber:
      hasPrimary || !primary
        ? ''
        : (lowestHeld(data.heldMarks, primary)?.displayNumber ?? ''),
    serviceNotPerformed: !data.servicePerformed,
    noSealRemoved: data.noSealRemovedDeclared,
    rows: points.map((point, index) =>
      newRow(`p${index}`, point.label, point.id, data),
    ),
  }
}

function FeedbackLine({
  markType,
  value,
}: {
  markType: MarkTypeId | ''
  value: string
}) {
  if (!markType) return null
  const feedback = numberFeedback(markType, value)
  if (feedback.state === 'refused') {
    return (
      <span className="text-destructive-foreground text-xs">
        {refusalLabel(feedback.reason)}
      </span>
    )
  }
  if (feedback.state === 'ok') {
    return (
      <span className="text-success-foreground text-xs">{t`Dígito conferido`}</span>
    )
  }
  return null
}

function RecordedEntries({
  entries,
  canRevert,
  onRevert,
}: {
  entries: MarkEntryDto[]
  canRevert: boolean
  onRevert: (entry: MarkEntryDto) => void
}) {
  const live = entries.filter((entry) => !entry.revertedAt)
  if (live.length === 0) return null
  return (
    <ul className="flex flex-col divide-y rounded-lg border">
      {live.map((entry) => (
        <li
          key={entry.clientEntryId}
          className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
        >
          <Badge variant="outline">
            {entry.action === 'applied' ? t`Aposta` : t`Retirada`}
          </Badge>
          <span>{markTypeLabel(entry.markType)}</span>
          <span className="font-mono">
            {entry.displayNumber ??
              (entry.numberMissingReason
                ? missingReasonLabel(entry.numberMissingReason)
                : entry.pendingSupply
                  ? t`a apor`
                  : '—')}
          </span>
          {entry.sealingPointText ? (
            <span className="text-muted-foreground">
              · {entry.sealingPointText}
            </span>
          ) : null}
          {entry.foundCondition && entry.foundCondition !== 'intact' ? (
            <StatusBadge tone="warning">
              {foundConditionLabel(entry.foundCondition)}
            </StatusBadge>
          ) : null}
          {entry.markStatus && !statusRestatesEntry(entry) ? (
            <StatusBadge tone={MARK_STATUS.tone(entry.markStatus)}>
              {MARK_STATUS.label(entry.markStatus)}
            </StatusBadge>
          ) : null}
          {entry.source === 'desktop' && entry.id < 0 ? (
            <span className="text-muted-foreground text-xs">{t`a sincronizar`}</span>
          ) : null}
          {canRevert && entry.action === 'applied' && entry.id > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              className="ms-auto"
              onClick={() => onRevert(entry)}
            >
              {t`Desfazer`}
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

function SealingRowEditor({
  row,
  data,
  hideRemoved,
  canApply,
  onChange,
}: {
  row: SealingRow
  data: JobMarksDto
  hideRemoved: boolean
  canApply: boolean
  onChange: (row: SealingRow) => void
}) {
  const sealTypes = typesWith(
    data,
    (id) => MARK_TYPE_REGISTRY[id].role === 'sealing',
  )
  const stockedTypes = sealTypes.filter((id) => MARK_TYPE_REGISTRY[id].stocked)
  const suggestion = row.appliedType
    ? lowestHeld(data.heldMarks, row.appliedType)
    : null
  const suggestionNumber = suggestion?.displayNumber ?? ''
  return (
    <div
      className={
        canApply
          ? 'grid gap-3 border-t p-3 first:border-t-0 md:grid-cols-[10rem_minmax(0,1fr)_1.5rem_minmax(0,1fr)]'
          : 'grid gap-3 border-t p-3 first:border-t-0 md:grid-cols-[10rem_minmax(0,1fr)]'
      }
    >
      <div className="min-w-0">
        {row.key.startsWith('n') ? (
          <Input
            aria-label={t`Ponto de selagem`}
            placeholder={t`Ponto de selagem`}
            list="mark-point-suggestions"
            value={row.sealingPointText}
            onChange={(event) =>
              onChange({ ...row, sealingPointText: event.target.value })
            }
          />
        ) : (
          <span className="font-medium text-sm">{row.sealingPointText}</span>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        {hideRemoved ? (
          <span className="text-muted-foreground text-sm">{t`Nenhuma retirada`}</span>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              <NativeSelect
                aria-label={t`Marca retirada`}
                className="w-36 shrink-0"
                value={row.removedType}
                onChange={(event) => {
                  const next = sealTypes.find((id) => id === event.target.value)
                  onChange({ ...row, removedType: next ?? '' })
                }}
              >
                {sealTypes.map((id) => (
                  <NativeSelectOption key={id} value={id}>
                    {markTypeLabel(id)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <Input
                aria-label={t`Número da marca retirada`}
                className="min-w-36 flex-1 font-mono"
                value={row.removedNumber}
                onChange={(event) =>
                  onChange({ ...row, removedNumber: event.target.value })
                }
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <NativeSelect
                aria-label={t`Como foi encontrada`}
                size="sm"
                value={row.foundCondition}
                onChange={(event) => {
                  const next = MARK_FOUND_CONDITIONS.find(
                    (item) => item === event.target.value,
                  )
                  onChange({ ...row, foundCondition: next ?? '' })
                }}
              >
                {MARK_FOUND_CONDITIONS.map((condition) => (
                  <NativeSelectOption key={condition} value={condition}>
                    {foundConditionLabel(condition)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {row.removedNumber.trim() === '' ? (
                <NativeSelect
                  aria-label={t`Por que não há número`}
                  size="sm"
                  value={row.removedMissingReason}
                  onChange={(event) => {
                    const next = MARK_NUMBER_MISSING_REASONS.find(
                      (item) => item === event.target.value,
                    )
                    onChange({ ...row, removedMissingReason: next ?? '' })
                  }}
                >
                  <NativeSelectOption value="">{t`Sem retirada neste ponto`}</NativeSelectOption>
                  {MARK_NUMBER_MISSING_REASONS.map((reason) => (
                    <NativeSelectOption key={reason} value={reason}>
                      {missingReasonLabel(reason)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : null}
              <label className="flex items-center gap-1.5 text-xs">
                <Checkbox
                  checked={row.irregularitySuspected}
                  onCheckedChange={(checked) =>
                    onChange({
                      ...row,
                      irregularitySuspected: Boolean(checked),
                    })
                  }
                />
                {t`Indício de irregularidade`}
              </label>
            </div>
            <FeedbackLine
              markType={row.removedType}
              value={row.removedNumber}
            />
          </>
        )}
      </div>
      {canApply ? (
        <>
          <ArrowRightIcon
            aria-hidden
            className="hidden size-4 self-center text-muted-foreground md:block"
          />
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap gap-1.5">
              <NativeSelect
                aria-label={t`Marca aposta`}
                className="w-36 shrink-0"
                value={row.appliedType}
                onChange={(event) => {
                  const next = stockedTypes.find(
                    (id) => id === event.target.value,
                  )
                  onChange({ ...row, appliedType: next ?? '' })
                }}
              >
                {stockedTypes.map((id) => (
                  <NativeSelectOption key={id} value={id}>
                    {markTypeLabel(id)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <Input
                aria-label={t`Número da marca aposta`}
                className="min-w-36 flex-1 font-mono"
                disabled={row.pendingSupply}
                placeholder={suggestionNumber}
                value={row.appliedNumber}
                onChange={(event) =>
                  onChange({ ...row, appliedNumber: event.target.value })
                }
              />
            </div>
            {suggestion && row.appliedNumber === '' && !row.pendingSupply ? (
              <button
                type="button"
                className="w-fit text-start text-muted-foreground text-xs"
                onClick={() =>
                  onChange({ ...row, appliedNumber: suggestionNumber })
                }
              >
                {t`A próxima das que estão com você:`}{' '}
                <span className="font-mono">{suggestionNumber}</span>
              </button>
            ) : null}
            <FeedbackLine
              markType={row.appliedType}
              value={row.appliedNumber}
            />
            <label className="flex items-center gap-1.5 text-xs">
              <Checkbox
                checked={row.pendingSupply}
                onCheckedChange={(checked) =>
                  onChange({ ...row, pendingSupply: Boolean(checked) })
                }
              />
              {t`Sem marca disponível: apor depois`}
            </label>
          </div>
        </>
      ) : null}
    </div>
  )
}

function SectionEditor({
  data,
  refKey,
}: {
  data: JobMarksDto
  refKey: JobMarksRef
}) {
  const queryClient = useQueryClient()
  const [values, setValues] = useState(() => initialValues(data, refKey))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const reportOpen =
    data.accountability === null || data.accountability.status === 'pending'
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: markKeys.all })
  const save = useMutation({
    mutationFn: async () => {
      const parsed = buildJobEntriesPayload(
        {
          serviceOrderId: refKey.kind === 'service_order' ? refKey.id : null,
          calibrationJobId:
            refKey.kind === 'calibration_job' ? refKey.id : null,
        },
        values,
        {
          noSealRemovedDeclared: data.noSealRemovedDeclared,
          servicePerformed: data.servicePerformed,
          allowedActions: data.allowedActions,
        },
      )
      if (!parsed.ok) {
        setErrors(parsed.errors)
        throw new Error(t`Confira os números destacados.`)
      }
      return calibraApi.marks.recordEntries({ body: parsed.payload })
    },
    onSuccess: async () => {
      toast.success(t`Marcas salvas`)
      setErrors({})
      await invalidate()
    },
    onError: (error) => toast.error(error.message),
  })
  const revert = useMutation({
    mutationFn: (entry: MarkEntryDto) =>
      calibraApi.marks.revertEntry({
        params: { id: entry.id },
        body: { reason: t`Corrigido no serviço` },
      }),
    onSuccess: () => invalidate(),
    onError: (error) => toast.error(error.message),
  })
  const confirmPoints = useMutation({
    mutationFn: () =>
      calibraApi.marks.saveSealingPoints({
        params: { assetId: data.assetId ?? 0 },
        body: {
          points: values.rows
            .filter((row) => row.sealingPointText.trim())
            .map((row) => ({ code: null, label: row.sealingPointText.trim() })),
        },
      }),
    onSuccess: async () => {
      toast.success(t`Pontos de selagem confirmados para este modelo`)
      await invalidate()
    },
    onError: (error) => toast.error(error.message),
  })
  const primary = values.repairType
  const primaryLabel = primary ? markTypeLabel(primary) : ''
  const hasRepairEntry = data.entries.some(
    (entry) =>
      entry.action === 'applied' &&
      entry.markType === primary &&
      !entry.revertedAt,
  )
  const openNotices = data.notices.filter(
    (notice) => notice.status === 'pending',
  )
  const model = data.modelLabel ?? ''
  const plan = data.catalogPlan
  const canApply = data.allowedActions.includes('applied')
  if (data.allowedActions.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground text-sm">
          {t`As marcas são registradas quando o técnico abre o instrumento, na avaliação ou no reparo.`}
        </p>
        <RecordedEntries
          entries={data.entries}
          canRevert={false}
          onRevert={() => undefined}
        />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-5">
      {canApply ? null : (
        <Alert variant="info">
          <InfoIcon />
          <AlertDescription>
            {t`Registre agora as marcas retiradas. As novas marcas são apostas depois do serviço.`}
          </AlertDescription>
        </Alert>
      )}
      {primary && !hasRepairEntry ? (
        <Card className="flex flex-col gap-3 p-4">
          <h3 className="font-medium text-sm">{primaryLabel}</h3>
          <Input
            aria-label={t`Número da ${primaryLabel}`}
            className="font-mono"
            value={values.repairNumber}
            onChange={(event) =>
              setValues({ ...values, repairNumber: event.target.value })
            }
          />
          <FeedbackLine markType={primary} value={values.repairNumber} />
          {errors.repairNumber ? (
            <span className="text-destructive-foreground text-xs">
              {refusalLabel(errors.repairNumber)}
            </span>
          ) : null}
          {MARK_TYPE_REGISTRY[primary].hasControlStub ? (
            <label className="flex items-start gap-2 text-sm">
              <Checkbox
                checked={values.serviceNotPerformed}
                onCheckedChange={(checked) =>
                  setValues({
                    ...values,
                    serviceNotPerformed: Boolean(checked),
                  })
                }
              />
              {t`O serviço não pôde ser realizado: a numeração de controle vai no instrumento e a marca na via da oficina`}
            </label>
          ) : null}
        </Card>
      ) : null}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-medium text-sm">{t`Marcas de selagem`}</h3>
          <span className="text-muted-foreground text-xs">
            {data.sealingPoints.length > 0
              ? t`Pontos de selagem de ${model}`
              : data.catalogPoints.length > 0
                ? t`Pontos do plano de selagem do modelo, a confirmar`
                : t`Sem plano de selagem cadastrado para este modelo`}
          </span>
          {plan?.pdfUrl ? (
            <a
              className="ms-auto text-link text-sm underline-offset-2 hover:underline"
              href={plan.pdfUrl}
              target="_blank"
              rel="noreferrer"
            >
              {t`Ver plano de selagem`}
            </a>
          ) : null}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={values.noSealRemoved}
            onCheckedChange={(checked) =>
              setValues({ ...values, noSealRemoved: Boolean(checked) })
            }
          />
          {t`Nenhuma marca de selagem foi retirada`}
        </label>
        <Card className="p-0">
          {values.rows.map((row, index) => (
            <SealingRowEditor
              key={row.key}
              row={row}
              data={data}
              hideRemoved={values.noSealRemoved}
              canApply={canApply}
              onChange={(next) =>
                setValues({
                  ...values,
                  rows: values.rows.map((item, at) =>
                    at === index ? next : item,
                  ),
                })
              }
            />
          ))}
          {values.rows.length === 0 ? (
            <p className="p-3 text-muted-foreground text-sm">{t`Adicione os pontos onde há marca de selagem.`}</p>
          ) : null}
        </Card>
        <datalist id="mark-point-suggestions">
          {data.pointSuggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setValues({
                ...values,
                rows: [
                  ...values.rows,
                  newRow(`n${values.rows.length}`, '', null, data),
                ],
              })
            }
          >
            <PlusIcon />
            {t`Outro ponto`}
          </Button>
          {data.sealingPoints.length === 0 &&
          data.modelKey &&
          values.rows.some((row) => row.sealingPointText.trim()) ? (
            <Button
              size="sm"
              variant="outline"
              loading={confirmPoints.isPending}
              onClick={() => confirmPoints.mutate()}
            >
              {t`Confirmar estes pontos para o modelo`}
            </Button>
          ) : null}
        </div>
      </div>
      <RecordedEntries
        entries={data.entries}
        canRevert={reportOpen}
        onRevert={(entry) => revert.mutate(entry)}
      />
      {openNotices.length > 0 ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertDescription>
            {t`Uma marca não estava íntegra antes do serviço. A comunicação ao órgão está preparada com o número; o gestor registra quando enviar.`}
          </AlertDescription>
        </Alert>
      ) : null}
      <div>
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          {t`Salvar marcas`}
        </Button>
      </div>
    </div>
  )
}

function NotApplicable({ data }: { data: JobMarksDto }) {
  const reason = data.notApplicableReason
  if (reason === null || reason === 'not_legal') return null
  return (
    <RecordSection title={marksPageName(null)}>
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertDescription>
          <span className="block">{notApplicableText(reason)}</span>
          <Link
            to="/dashboard/settings/legal-metrology"
            className="text-link hover:underline"
          >
            {t`Ver as autorizações de metrologia legal`}
          </Link>
        </AlertDescription>
      </Alert>
    </RecordSection>
  )
}

export function JobMarksSection({ jobRef }: { jobRef: JobMarksRef }) {
  const marks = useJobMarks(jobRef)
  const data = marks.data?.data
  if (!data) return null
  if (!data.applicable) return <NotApplicable data={data} />
  const kind = data.authorization?.kind ?? null
  const signature = `${data.entries.length}:${data.noSealRemovedDeclared}:${data.sealingPoints.length}:${data.heldMarks.length}`
  return (
    <RecordSection title={marksPageName(kind)}>
      <SectionEditor key={signature} data={data} refKey={jobRef} />
    </RecordSection>
  )
}
