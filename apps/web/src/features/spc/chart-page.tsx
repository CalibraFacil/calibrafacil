import { plural, t } from '@lingui/core/macro'
import { useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import {
  CalendarDaysIcon,
  PlusIcon,
  RefreshCwIcon,
  SettingsIcon,
  Trash2Icon,
} from 'lucide-react'

import { SPC_STATUS } from '@calibra-facil/schemas/machines'
import { isPartialNumberInput } from '@calibra-facil/shared/number-input'
import { formatInstant, formatNumber } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { ControlChartIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableState,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { FLEX_FILL } from '@/components/list/column-fit'
import { numberExamplePlaceholder } from '@/lib/number-input'
import { cn } from '@calibra-facil/ui/utils'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import {
  ControlChart,
  signalSeverityByIndex,
} from '@/features/spc/components/control-chart'
import { SpcStatusBadge } from '@/features/spc/components/spc-status-badge'
import { StandardRecallCallout } from '@/features/spc/components/standard-recall-callout'
import {
  parseChartConfigForm,
  parseReadingForm,
  type ChartConfigFormData,
  type ChartConfigFormField,
  type SpcReadingFormData,
  type SpcReadingFormField,
} from '@/features/spc/forms'
import {
  useCreateSpcReading,
  useEscalateSpcChart,
  useRecalculateSpcChart,
  useRemoveSpcReading,
  useSpcChartDetailData,
  useUpdateSpcChart,
} from '@/features/spc/queries'
import {
  spcChartTypeLabel,
  spcRuleLabel,
  type SpcChartDetail,
  type SpcChartType,
} from '@/features/spc/types'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { IconTile } from '@/shared/icon-tile'
import { RecordActionDialog } from '@/shared/record-action-dialog'
import { RecordSection } from '@/shared/record-section'

const CHART_TYPES: ReadonlyArray<SpcChartType> = [
  'i_mr',
  'xbar_r',
  'cusum',
  'ewma',
]

function parseSpcChartType(value: unknown): SpcChartType | null {
  return CHART_TYPES.find((type) => type === value) ?? null
}

const READING_FIELDS: ReadonlyArray<SpcReadingFormField> = [
  'value',
  'uncertainty',
  'measuredAt',
]

function readingInputId(field: SpcReadingFormField) {
  return `spc-reading-${field}`
}

/** The readings table opens on the newest ones; the rest sit behind a toggle. */
const VISIBLE_READINGS = 10

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function localDatetimeInputValue(date: Date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

export function SpcChartPage({ id }: { id: string }) {
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const [dialog, setDialog] = useState<'escalate' | 'config' | null>(null)

  const {
    data: chart,
    isLoading,
    error,
    refetch,
  } = useSpcChartDetailData({ id, enabled: !cloudOnlyUnavailable })

  const recalculateMutation = useRecalculateSpcChart(id)
  const escalateMutation = useEscalateSpcChart(id)

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState
        title={t`Carta de controle indisponível offline`}
      />
    )
  }

  if (isLoading) return <DetailSkeleton />

  if (error || !chart) {
    return (
      <PageContainer>
        <PageHeader
          title={t`Carta de controle`}
          back={{
            label: t`Cartas de controle (CEP)`,
            render: <Link to="/dashboard/spc" />,
          }}
        />
        <Alert variant="error">
          <AlertTitle>{t`Não foi possível carregar a carta`}</AlertTitle>
          <AlertDescription>
            {error?.message ??
              t`Ela pode ter sido removida ou você não tem acesso a ela.`}
          </AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t`Tentar novamente`}
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const evaluation = chart.lastEvaluation
  const limits = evaluation?.limits ?? null
  const hasSignal =
    chart.status === 'trending' || chart.status === 'out_of_control'
  const canEscalate = hasSignal && !chart.capaId
  const signalCount = evaluation?.ruleHits.length ?? 0

  const handleRecalculate = () => {
    recalculateMutation.mutate(undefined, {
      onSuccess: (updated) =>
        toast.success(recalculatedMessage(updated.status)),
      onError: (mutationError) => toast.error(mutationError.message),
    })
  }

  const handleEscalate = () => {
    escalateMutation.mutate(
      {},
      {
        onSuccess: (result) => {
          const capaNumber = result.data.capa.capaNumber
          toast.success(t`${capaNumber} aberta para tratar o sinal`)
          setDialog(null)
        },
        // A failure shows inside the dialog (`error`), not as a toast.
      },
    )
  }

  const readingCount = chart.readings.length
  const meta: PageMetaItem[] = [
    { label: spcChartTypeLabel(chart.chartType) },
    {
      label: (
        <Link
          to="/dashboard/standards/$id"
          params={{ id: String(chart.standardId) }}
          className="hover:text-foreground hover:underline"
        >
          {chart.standardName ?? standardFallbackName(chart.standardId)}
        </Link>
      ),
    },
    {
      label: plural(readingCount, {
        0: '# leituras',
        one: '# leitura',
        other: '# leituras',
      }),
    },
    ...(chart.lastEvaluatedAt
      ? [
          {
            label: evaluatedOnLabel(chart.lastEvaluatedAt),
            icon: CalendarDaysIcon,
          },
        ]
      : []),
  ]

  return (
    <PageContainer width="wide">
      <PageHeader
        back={{
          label: t`Cartas de controle (CEP)`,
          render: <Link to="/dashboard/spc" />,
        }}
        media={<IconTile icon={ControlChartIcon} />}
        title={chart.parameter}
        titleAdornment={<SpcStatusBadge status={chart.status} />}
        meta={meta}
        primaryAction={
          canEscalate ? (
            <Button onClick={() => setDialog('escalate')}>
              {t`Escalar para CAPA`}
            </Button>
          ) : undefined
        }
        actions={[
          {
            label: t`Recalcular`,
            icon: RefreshCwIcon,
            onClick: handleRecalculate,
            disabled: recalculateMutation.isPending,
          },
          ...(chart.capaId
            ? [
                {
                  label: `CAPA #${chart.capaId}`,
                  render: (
                    <Link
                      to="/dashboard/capa/$id"
                      params={{ id: String(chart.capaId) }}
                    />
                  ),
                },
              ]
            : []),
        ]}
        menuActions={[
          {
            label: t`Configurar carta`,
            icon: SettingsIcon,
            onClick: () => setDialog('config'),
          },
        ]}
      />

      {chart.status === 'out_of_control' ? (
        <StandardRecallCallout
          standardId={chart.standardId}
          standardName={chart.standardName}
          message={t`Carta fora de controle: considere revisar os certificados emitidos com este padrão (recall de padrão).`}
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <StatStrip columns={3} aria-label={t`Resumo da carta`}>
            <SignalTile
              label={t`Leituras avaliadas`}
              value={evaluation?.sampleSize ?? 0}
            />
            <SignalTile
              label={t`Sinais ativos`}
              value={signalCount}
              tone={
                chart.status === 'out_of_control'
                  ? 'critical'
                  : signalCount > 0
                    ? 'warning'
                    : 'ok'
              }
              hint={signalCount === 0 ? t`nenhuma regra violada` : undefined}
            />
            <SignalTile
              label={t`Última avaliação`}
              value={
                chart.lastEvaluatedAt
                  ? formatInstant(chart.lastEvaluatedAt, 'date')
                  : '—'
              }
            />
          </StatStrip>

          <RecordSection
            title={t`Carta de controle`}
            description={
              limits
                ? t`Leituras em ordem cronológica contra a linha central e os limites de controle.`
                : t`Os limites de controle serão calculados quando houver leituras suficientes.`
            }
          >
            <ControlChart chart={chart} />
          </RecordSection>

          {evaluation ? (
            <RecordSection
              title={t`Regras de controle`}
              description={t`Sinais detectados pelo motor de avaliação sobre a série de leituras.`}
            >
              {evaluation.ruleHits.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {t`Nenhuma regra violada na última avaliação.`}
                </p>
              ) : (
                <ul className="-mx-4 flex flex-col divide-y border-t sm:-mx-5">
                  {evaluation.ruleHits.map((hit) => (
                    <li
                      key={`${hit.rule}-${hit.pointIndices.join('-')}`}
                      className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm">{hit.description}</p>
                        <p className="mt-0.5 text-muted-foreground text-xs tabular-nums">
                          {ruleHitLine(hit)}
                        </p>
                      </div>
                      <StatusBadge tone={SPC_STATUS.tone(hit.severity)}>
                        {SPC_STATUS.label(hit.severity)}
                      </StatusBadge>
                    </li>
                  ))}
                </ul>
              )}
              <p className="break-all font-mono text-muted-foreground text-xs">
                {engineLine(evaluation)}
              </p>
            </RecordSection>
          ) : null}

          <ReadingsSection chart={chart} chartId={id} />
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title={t`Detalhes`}>
            <DetailsList>
              <DetailsItem label={t`Padrão`}>
                <Link
                  to="/dashboard/standards/$id"
                  params={{ id: String(chart.standardId) }}
                  className="hover:underline"
                >
                  {chart.standardName ?? standardFallbackName(chart.standardId)}
                </Link>
              </DetailsItem>
              <DetailsItem label={t`Parâmetro`}>{chart.parameter}</DetailsItem>
              <DetailsItem label={t`Tipo de carta`}>
                {spcChartTypeLabel(chart.chartType)}
              </DetailsItem>
              <DetailsItem label={t`Janela base`}>
                {chart.params?.baselineWindow != null ? (
                  <span className="tabular-nums">
                    {readingCountLabel(chart.params.baselineWindow)}
                  </span>
                ) : null}
              </DetailsItem>
              {chart.chartType === 'xbar_r' ? (
                <DetailsItem label={t`Subgrupo`}>
                  {chart.params?.subgroupSize != null ? (
                    <span className="tabular-nums">
                      {readingCountLabel(chart.params.subgroupSize)}
                    </span>
                  ) : null}
                </DetailsItem>
              ) : null}
              <DetailsItem label={t`Status`}>
                <SpcStatusBadge status={chart.status} />
              </DetailsItem>
              {chart.capaId ? (
                <DetailsItem label={t`CAPA`}>
                  <Link
                    to="/dashboard/capa/$id"
                    params={{ id: String(chart.capaId) }}
                    className="hover:underline"
                  >
                    CAPA #{chart.capaId}
                  </Link>
                </DetailsItem>
              ) : null}
              {chart.ncId ? (
                <DetailsItem label={t`NC`}>
                  <Link
                    to="/dashboard/nc/$id"
                    params={{ id: String(chart.ncId) }}
                    className="hover:underline"
                  >
                    NC #{chart.ncId}
                  </Link>
                </DetailsItem>
              ) : null}
            </DetailsList>
          </DetailsSection>

          <DetailsSection title={t`Limites de controle`}>
            <DetailsList>
              {limits ? (
                <>
                  <DetailsItem label={t`LSC (limite superior)`} mono>
                    {formatNumber(limits.ucl, { maxDecimals: 6 })}
                  </DetailsItem>
                  <DetailsItem label={t`LC (linha central)`} mono>
                    {formatNumber(limits.centerline, { maxDecimals: 6 })}
                  </DetailsItem>
                  <DetailsItem label={t`LIC (limite inferior)`} mono>
                    {formatNumber(limits.lcl, { maxDecimals: 6 })}
                  </DetailsItem>
                  <DetailsItem label={t`σ (desvio-padrão)`} mono>
                    {formatNumber(limits.sigma, { maxDecimals: 6 })}
                  </DetailsItem>
                </>
              ) : (
                <DetailsItem label={t`Limites`}>{null}</DetailsItem>
              )}
            </DetailsList>
          </DetailsSection>
        </aside>
      </div>

      <ConfirmActionDialog
        open={dialog === 'escalate'}
        onOpenChange={(open) => {
          if (!open) escalateMutation.reset()
          setDialog(open ? 'escalate' : null)
        }}
        title={t`Escalar a carta para CAPA?`}
        description={t`Abre uma ação corretiva vinculada a esta carta para tratar o sinal detectado. O vínculo é permanente: a carta passa a apontar para a CAPA.`}
        confirmLabel={t`Abrir CAPA`}
        pending={escalateMutation.isPending}
        error={escalateMutation.error?.message}
        onConfirm={handleEscalate}
      />

      <ConfigDialog
        open={dialog === 'config'}
        onOpenChange={(open) => setDialog(open ? 'config' : null)}
        chart={chart}
        chartId={id}
      />
    </PageContainer>
  )
}

function standardFallbackName(standardId: number): string {
  return t`Padrão #${standardId}`
}

function evaluatedOnLabel(evaluatedAt: string): string {
  const date = formatInstant(evaluatedAt, 'date')
  return t`Avaliada em ${date}`
}

function readingCountLabel(count: number): string {
  return plural(count, {
    0: '# leituras',
    one: '# leitura',
    other: '# leituras',
  })
}

function calibrationLabel(jobId: number): string {
  return t`Calibração #${jobId}`
}

function showAllLabel(count: number): string {
  return t`Mostrar todas as ${count} leituras`
}

function recalculatedMessage(status: SpcChartDetail['status']): string {
  const statusLabel = SPC_STATUS.label(status).toLowerCase()
  return t`Carta recalculada: ${statusLabel}`
}

function ruleHitLine(hit: { rule: string; pointIndices: number[] }): string {
  const rule = spcRuleLabel(hit.rule)
  const points = hit.pointIndices.map((i) => i + 1).join(', ')
  return t`${rule} · leituras ${points}`
}

function engineLine(evaluation: {
  engineVersion: string
  fingerprint: string
  evaluatedAt?: string | null
}): string {
  const version = evaluation.engineVersion
  const fingerprint = evaluation.fingerprint
  if (!evaluation.evaluatedAt) {
    return t`Motor ${version} · fingerprint ${fingerprint}`
  }
  const evaluatedAt = formatInstant(evaluation.evaluatedAt, 'date-time')
  return t`Motor ${version} · fingerprint ${fingerprint} · avaliado em ${evaluatedAt}`
}

function removeReadingAriaLabel(measuredAt: string): string {
  const when = formatInstant(measuredAt, 'date-time')
  return t`Remover a leitura de ${when}`
}

function removeReadingTitle(measuredAt: string): string {
  const when = formatInstant(measuredAt, 'date-time')
  return t`Remover a leitura de ${when}?`
}

function DetailSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    </PageContainer>
  )
}

/** The newest reading first, each with its position in the evaluated series. */
function newestFirst(chart: SpcChartDetail) {
  return chart.readings
    .map((reading, index) => ({ reading, index }))
    .sort((a, b) => b.index - a.index)
}

function ReadingsSection({
  chart,
  chartId,
}: {
  chart: SpcChartDetail
  chartId: string
}) {
  const [form, setForm] = useState<SpcReadingFormData>(() => ({
    value: '',
    uncertainty: '',
    measuredAt: localDatetimeInputValue(new Date()),
  }))
  const [removing, setRemoving] = useState<
    SpcChartDetail['readings'][number] | null
  >(null)
  const [showAll, setShowAll] = useState(false)
  // What the last submit refused, per input (a toast would be gone unread).
  const [errors, setErrors] = useState<
    Partial<Record<SpcReadingFormField, string>>
  >({})

  const setField = (patch: Partial<SpcReadingFormData>) => {
    setErrors({})
    setForm((current) => ({ ...current, ...patch }))
  }

  const createMutation = useCreateSpcReading(chartId)
  const removeMutation = useRemoveSpcReading(chartId)
  const signals = signalSeverityByIndex(chart)
  const allRows = newestFirst(chart)
  const rows = showAll ? allRows : allRows.slice(0, VISIBLE_READINGS)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = parseReadingForm(chart.standardId, chart.parameter, form)
    if (!parsed.success) {
      const next: Partial<Record<SpcReadingFormField, string>> = {}
      for (const { field, message } of parsed.fieldErrors) {
        next[field] ??= message
      }
      // Whatever the schema refused without naming an input still has to show.
      if (Object.keys(next).length === 0) next.value = parsed.message
      setErrors(next)
      const first = READING_FIELDS.find((field) => next[field])
      if (first) document.getElementById(readingInputId(first))?.focus()
      return
    }
    createMutation.mutate(parsed.data, {
      onSuccess: () => {
        toast.success(t`Leitura registrada`)
        setErrors({})
        setForm({
          value: '',
          uncertainty: '',
          measuredAt: localDatetimeInputValue(new Date()),
        })
      },
      onError: (mutationError) => toast.error(mutationError.message),
    })
  }

  const handleRemove = () => {
    if (!removing) return
    removeMutation.mutate(removing.id, {
      onSuccess: () => {
        toast.success(t`Leitura removida`)
        setRemoving(null)
      },
      // A failure shows inside the dialog (`error`), not as a toast.
    })
  }

  return (
    <RecordSection
      title={t`Leituras do padrão de verificação`}
      description={t`Cada leitura registrada reavalia os limites e as regras da carta.`}
    >
      {/* A container: beside the rail at 1024px the section is ~330px wide. */}
      <div className="@container">
        <form
          onSubmit={handleSubmit}
          className="grid items-end gap-3 @md:grid-cols-2 @3xl:grid-cols-[1fr_1fr_1.3fr_auto]"
          noValidate
        >
          <Field label={t`Valor medido`} error={errors.value}>
            <Input
              id={readingInputId('value')}
              inputMode="decimal"
              className="font-mono tabular-nums"
              value={form.value}
              onChange={(event) => {
                if (
                  isPartialNumberInput(event.target.value, { grouping: true })
                )
                  setField({ value: event.target.value })
              }}
              placeholder={numberExamplePlaceholder(100.003, 3)}
            />
          </Field>
          <Field label={t`Incerteza (opcional)`} error={errors.uncertainty}>
            <Input
              id={readingInputId('uncertainty')}
              inputMode="decimal"
              className="font-mono tabular-nums"
              value={form.uncertainty}
              onChange={(event) => {
                if (
                  isPartialNumberInput(event.target.value, { grouping: true })
                )
                  setField({ uncertainty: event.target.value })
              }}
              placeholder={numberExamplePlaceholder(0.002, 3)}
            />
          </Field>
          <Field label={t`Medido em`} error={errors.measuredAt}>
            <Input
              id={readingInputId('measuredAt')}
              type="datetime-local"
              value={form.measuredAt}
              onChange={(event) => setField({ measuredAt: event.target.value })}
            />
          </Field>
          <Button
            type="submit"
            loading={createMutation.isPending}
            className="max-sm:col-span-full"
          >
            <PlusIcon />
            {t`Registrar leitura`}
          </Button>
        </form>
      </div>

      {allRows.length === 0 ? (
        <TableState className="p-4 text-muted-foreground text-sm">
          {t`Nenhuma leitura registrada para este parâmetro.`}
        </TableState>
      ) : (
        <div>
          <div className="hidden md:block">
            <TableFrame
              label={t`Leituras do padrão de verificação`}
              density="default"
            >
              <TableHeader>
                <TableRow>
                  <TableHead>{t`Medido em`}</TableHead>
                  <TableHead numeric>
                    {t({ message: 'Valor', context: 'measured value' })}
                  </TableHead>
                  <TableHead numeric>{t`Incerteza`}</TableHead>
                  {/* The flexible column: the source truncates first. */}
                  <TableHead className="w-full">{t`Origem`}</TableHead>
                  <TableHead>{t`Avaliação`}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t`Ações`}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ reading, index }) => {
                  const signal = signals.get(index)
                  return (
                    <TableRow key={reading.id}>
                      <TableCell>
                        {formatInstant(reading.measuredAt, 'date-time')}
                      </TableCell>
                      <TableCell numeric className="font-mono">
                        {formatNumber(reading.value, { maxDecimals: 6 })}
                      </TableCell>
                      <TableCell numeric className="font-mono">
                        {formatNumber(reading.uncertainty, { maxDecimals: 6 })}
                      </TableCell>
                      <TableCell className="w-full">
                        <span className={cn(FLEX_FILL, 'truncate')}>
                          {reading.sourceJobId ? (
                            <Link
                              to="/dashboard/jobs/$id"
                              params={{ id: String(reading.sourceJobId) }}
                              className="hover:underline"
                            >
                              {calibrationLabel(reading.sourceJobId)}
                            </Link>
                          ) : (
                            t`Manual`
                          )}
                        </span>
                      </TableCell>
                      <TableCell>
                        {signal ? (
                          <StatusBadge tone={SPC_STATUS.tone(signal)}>
                            {SPC_STATUS.label(signal)}
                          </StatusBadge>
                        ) : (
                          <EmptyValue />
                        )}
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          // Inside the 40 px row (the density token).
                          className="-my-1 align-top"
                          onClick={() => setRemoving(reading)}
                          aria-label={removeReadingAriaLabel(
                            reading.measuredAt,
                          )}
                        >
                          <Trash2Icon />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </TableFrame>
          </div>
          {/* A phone cannot scroll the evaluation and the delete button into
              view beside five columns: one card per reading, the verdict in
              its first line. */}
          <ul
            aria-label={t`Leituras do padrão de verificação`}
            className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5 md:hidden"
          >
            {rows.map(({ reading, index }) => {
              const signal = signals.get(index)
              return (
                <li
                  key={reading.id}
                  className="flex items-start gap-3 px-3.5 py-3"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-sm tabular-nums">
                        {formatInstant(reading.measuredAt, 'date-time')}
                      </span>
                      {signal ? (
                        <StatusBadge tone={SPC_STATUS.tone(signal)}>
                          {SPC_STATUS.label(signal)}
                        </StatusBadge>
                      ) : null}
                    </div>
                    <span className="font-mono text-sm tabular-nums">
                      {formatNumber(reading.value, { maxDecimals: 6 })}
                      {reading.uncertainty == null
                        ? ''
                        : ` ± ${formatNumber(reading.uncertainty, { maxDecimals: 6 })}`}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {reading.sourceJobId ? (
                        <Link
                          to="/dashboard/jobs/$id"
                          params={{ id: String(reading.sourceJobId) }}
                          className="underline-offset-2 hover:underline"
                        >
                          {calibrationLabel(reading.sourceJobId)}
                        </Link>
                      ) : (
                        t`Manual`
                      )}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setRemoving(reading)}
                    aria-label={removeReadingAriaLabel(reading.measuredAt)}
                  >
                    <Trash2Icon />
                  </Button>
                </li>
              )
            })}
          </ul>
          {allRows.length > VISIBLE_READINGS ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-1 w-full text-muted-foreground"
              onClick={() => setShowAll((current) => !current)}
            >
              {showAll
                ? t`Mostrar só as mais recentes`
                : showAllLabel(allRows.length)}
            </Button>
          ) : null}
        </div>
      )}

      <ConfirmActionDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) {
            removeMutation.reset()
            setRemoving(null)
          }
        }}
        title={
          removing
            ? removeReadingTitle(removing.measuredAt)
            : t`Remover leitura?`
        }
        description={t`A carta é reavaliada sem esta leitura: limites, regras e o status podem mudar. A leitura removida não pode ser recuperada.`}
        confirmLabel={t`Remover leitura`}
        destructive
        pending={removeMutation.isPending}
        error={removeMutation.error?.message}
        onConfirm={handleRemove}
      />
    </RecordSection>
  )
}

function ConfigDialog({
  open,
  onOpenChange,
  chart,
  chartId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  chart: SpcChartDetail
  chartId: string
}) {
  const initial: ChartConfigFormData = {
    chartType: chart.chartType,
    baselineWindow:
      chart.params?.baselineWindow != null
        ? String(chart.params.baselineWindow)
        : '',
    subgroupSize:
      chart.params?.subgroupSize != null
        ? String(chart.params.subgroupSize)
        : '',
  }
  const [form, setForm] = useState<ChartConfigFormData>(initial)
  const [refused, setRefused] = useState<
    Partial<Record<ChartConfigFormField, string>>
  >({})
  // The form starts from the chart as it is when the dialog OPENS (not keyed on
  // the chart: a refetch while the dialog is open must not remount it and drop
  // what is being typed).
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setForm(initial)
      setRefused({})
    }
  }
  const updateMutation = useUpdateSpcChart(chartId)

  const edit = (patch: Partial<ChartConfigFormData>) => {
    setRefused({})
    setForm((current) => ({ ...current, ...patch }))
  }

  const submit = () => {
    const parsed = parseChartConfigForm(form)
    if (!parsed.success) {
      // On the field, inside the dialog, where the user is looking.
      const next: Partial<Record<ChartConfigFormField, string>> = {}
      for (const { field, message } of parsed.fieldErrors) {
        next[field] ??= message
      }
      setRefused(next)
      const first = (['baselineWindow', 'subgroupSize'] as const).find(
        (field) => next[field],
      )
      if (first) document.getElementById(`spc-config-${first}`)?.focus()
      return
    }
    updateMutation.mutate(parsed.data, {
      onSuccess: () => {
        toast.success(t`Configuração da carta atualizada`)
        onOpenChange(false)
      },
      // A failure shows inside the dialog (`error`), not as a second toast.
    })
  }

  return (
    <RecordActionDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) updateMutation.reset()
        onOpenChange(next)
      }}
      title={t`Configurar carta`}
      description={t`Alterar o tipo ou a janela base recalcula os limites de controle e pode mudar o status da carta.`}
      submitLabel={t`Salvar configuração`}
      pending={updateMutation.isPending}
      error={updateMutation.error?.message}
      onSubmit={submit}
    >
      <Field label={t`Tipo de carta`}>
        <Select
          value={form.chartType}
          onValueChange={(value) => {
            const chartType = parseSpcChartType(value)
            if (chartType) edit({ chartType })
          }}
        >
          <SelectTrigger>
            <SelectValue>{spcChartTypeLabel(form.chartType)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {CHART_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {spcChartTypeLabel(type)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field
        label={t`Janela base`}
        description={t`Quantas leituras iniciais definem os limites (4 a 200).`}
        error={refused.baselineWindow}
      >
        <Input
          id="spc-config-baselineWindow"
          inputMode="numeric"
          className="tabular-nums"
          value={form.baselineWindow}
          onChange={(event) => edit({ baselineWindow: event.target.value })}
          placeholder={t`Ex.: 20`}
        />
      </Field>
      {form.chartType === 'xbar_r' ? (
        <Field
          label={t`Tamanho do subgrupo`}
          description={t`Leituras por sessão (2 a 10).`}
          error={refused.subgroupSize}
        >
          <Input
            id="spc-config-subgroupSize"
            inputMode="numeric"
            className="tabular-nums"
            value={form.subgroupSize}
            onChange={(event) => edit({ subgroupSize: event.target.value })}
            placeholder={t`Ex.: 4`}
          />
        </Field>
      ) : null}
    </RecordActionDialog>
  )
}
