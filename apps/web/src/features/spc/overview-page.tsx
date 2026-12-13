import { plural, t } from '@lingui/core/macro'
import { useId, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { XIcon } from 'lucide-react'

import { SPC_STATUS, type SpcStatus } from '@calibra-facil/schemas/machines'
import { formatInstant } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  ListFilterTabs,
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { ControlChartIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ListErrorState } from '@/components/list/list-states'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { IconTile } from '@/shared/icon-tile'
import {
  RecordActionDialog,
  useResetWhenClosed,
} from '@/shared/record-action-dialog'
import { RadioOptionList, type RadioOption } from '@/shared/radio-option-list'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { spcChartColumns } from '@/features/spc/components/spc-chart-columns'
import { SpcStatusBadge } from '@/features/spc/components/spc-status-badge'
import { useSpcSignalCount } from '@/features/spc/use-spc-attention'
import {
  parseControlChartForm,
  type ControlChartFormData,
  type ControlChartFormField,
} from '@/features/spc/forms'
import {
  SPC_LIST_LIMIT,
  useCreateSpcChart,
  useSpcChartListData,
  useSpcChartStatusSummaryData,
  useSpcStandardOptionsData,
} from '@/features/spc/queries'
import {
  spcChartTypeLabel,
  type SpcChart,
  type SpcChartType,
} from '@/features/spc/types'

function chartTypeOptions(): ReadonlyArray<RadioOption<SpcChartType>> {
  return [
    {
      value: 'i_mr',
      label: spcChartTypeLabel('i_mr'),
      hint: t`Uma leitura por verificação. A escolha padrão para monitorar um ponto.`,
    },
    {
      value: 'xbar_r',
      label: spcChartTypeLabel('xbar_r'),
      hint: t`Médias de subgrupos de 2 a 10 leituras feitas na mesma sessão.`,
    },
    {
      value: 'cusum',
      label: spcChartTypeLabel('cusum'),
      hint: t`Soma acumulada. Detecta desvios pequenos e persistentes da média.`,
    },
    {
      value: 'ewma',
      label: spcChartTypeLabel('ewma'),
      hint: t`Média móvel ponderada. Sensível a mudanças graduais no processo.`,
    },
  ]
}

// Signals first: what needs a decision leads the tabs.
const TAB_STATUSES: ReadonlyArray<SpcStatus | ''> = [
  '',
  'out_of_control',
  'trending',
  'in_control',
  'insufficient_data',
]

function inControlLabel(count: number): string {
  return t`${count} em controle`
}

function standardFallbackName(standardId: number): string {
  return t`Padrão #${standardId}`
}

function readingsLabel(count: number): string {
  return plural(count, {
    0: '# leituras',
    one: '# leitura',
    other: '# leituras',
  })
}

function evaluatedOnLabel(evaluatedAt: string): string {
  const date = formatInstant(evaluatedAt, 'date')
  return t`Avaliada em ${date}`
}

function numericStandardId(value: string): number | undefined {
  if (!value) return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

export function SpcOverviewPage() {
  const navigate = useNavigate()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [urlPage, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1),
  )
  const [statusFilter, setStatusFilter] = useQueryState(
    'status',
    parseAsStringLiteral([...SPC_STATUS.states, '']).withDefault(''),
  )
  const [standardIdParam, setStandardIdParam] = useQueryState(
    'standardId',
    parseAsString.withDefault(''),
  )
  const [createOpen, setCreateOpen] = useState(Boolean(standardIdParam))

  const standardId = numericStandardId(standardIdParam)

  const organizationId = activeOrganizationId ?? 'no-org'
  const canLoad =
    !cloudOnlyUnavailable &&
    Boolean(activeOrganizationId) &&
    !isContextSwitching

  const { data, isPlaceholderData, error, refetch } = useSpcChartListData({
    organizationId,
    page: urlPage,
    standardId,
    statusFilter,
    enabled: canLoad,
  })
  const { data: summary } = useSpcChartStatusSummaryData({
    organizationId,
    enabled: canLoad,
  })
  // Charts signalling, from the dashboard aggregate (every chart, like the
  // sidebar badge): the summary's first page of 100 may not hold them all.
  const aggregateSignals = useSpcSignalCount({ enabled: canLoad })

  const rows = data?.data ?? []
  const clamped = useClampedPage({
    page: urlPage,
    pageSize: SPC_LIST_LIMIT,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const { page, urlSync } = clamped
  const isLoading = !canLoad || clamped.isLoading

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState
        title={t`Cartas de controle indisponíveis offline`}
      />
    )
  }

  // The API has no status summary: the first page of every chart (100) stands
  // in. Per-status counts are shown only while that page holds them all.
  const population = summary?.data ?? []
  const populationComplete =
    summary !== undefined && summary.pagination.total <= population.length
  const countOf = (status: SpcStatus) =>
    population.filter((chart) => chart.status === status).length
  const signalCount =
    aggregateSignals ?? countOf('trending') + countOf('out_of_control')
  const totalCount = summary?.pagination.total ?? 0

  const tabCount = (status: SpcStatus | ''): number | undefined => {
    if (!summary || standardId !== undefined) return undefined
    if (status === '') return totalCount
    return populationComplete ? countOf(status) : undefined
  }

  const filtered = Boolean(statusFilter) || standardId !== undefined
  const clearFilters = () => {
    void setStatusFilter('')
    void setStandardIdParam('')
    void setPage(1)
  }

  // The signal count is the whole laboratory's; the per-status split below it
  // needs the full population, so it only shows while the first page holds it.
  const signalMeta: PageMetaItem | undefined =
    summary && (populationComplete || aggregateSignals !== undefined)
      ? signalCount > 0
        ? {
            label: plural(signalCount, {
              0: '0 cartas com sinal',
              one: '# carta com sinal',
              other: '# cartas com sinal',
            }),
            tone:
              populationComplete && countOf('out_of_control') > 0
                ? 'critical'
                : 'warning',
          }
        : { label: t`Nenhuma carta com sinal`, tone: undefined }
      : undefined
  const meta: PageMetaItem[] | undefined = summary
    ? [
        ...(signalMeta ? [signalMeta] : []),
        ...(populationComplete
          ? [{ label: inControlLabel(countOf('in_control')) }]
          : []),
        { label: t`${totalCount} no total` },
      ]
    : undefined

  const header = (
    <PageHeader
      title={t`Cartas de controle (CEP)`}
      media={<IconTile icon={ControlChartIcon} />}
      description={
        meta
          ? undefined
          : t`Acompanhe as leituras de verificação dos padrões de referência e receba sinais quando algo sair do esperado (ISO/IEC 17025, 7.7.1).`
      }
      meta={meta}
      primaryAction={
        <Button onClick={() => setCreateOpen(true)}>{t`Nova carta`}</Button>
      }
    />
  )

  const openChart = (chart: SpcChart) =>
    navigate({ to: '/dashboard/spc/$id', params: { id: String(chart.id) } })

  return (
    <PageContainer>
      {header}
      <ListFrame>
        <ListToolbar>
          <ListFilterTabs
            value={statusFilter}
            onValueChange={(value) => {
              void setStatusFilter(value)
              void setPage(1)
            }}
            items={TAB_STATUSES.map((status) => ({
              value: status,
              label: status ? SPC_STATUS.label(status) : t`Todas`,
              count: tabCount(status),
            }))}
          />
          {standardId !== undefined ? (
            <ListToolbarEnd>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void setStandardIdParam('')
                  void setPage(1)
                }}
              >
                {t`Padrão #${standardId}`}
                <XIcon />
                <span className="sr-only">{t`Limpar filtro de padrão`}</span>
              </Button>
            </ListToolbarEnd>
          ) : null}
        </ListToolbar>

        {error ? (
          <ListErrorState
            title={t`Não foi possível carregar as cartas de controle`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : !isLoading && clamped.isEmpty ? (
          <TableState>
            {filtered ? (
              <EmptyState
                size="sm"
                icon={ControlChartIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhuma carta combina com os filtros aplicados.`}
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    {t`Limpar filtros`}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={ControlChartIcon}
                title={t`Nenhuma carta de controle ainda`}
                description={t`Crie a primeira carta para monitorar as leituras de verificação de um padrão de referência.`}
                actions={
                  <Button variant="outline" onClick={() => setCreateOpen(true)}>
                    {t`Nova carta`}
                  </Button>
                }
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={spcChartColumns}
                density="rich"
                data={rows}
                isLoading={isLoading}
                onRowClick={openChart}
                itemName={t`cartas`}
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton label={t`Carregando cartas`} />
              ) : (
                <StackedRows label={t`Cartas de controle`}>
                  {rows.map((chart) => (
                    <StackedRow
                      key={chart.id}
                      link={(props) => (
                        <Link
                          to="/dashboard/spc/$id"
                          params={{ id: String(chart.id) }}
                          {...props}
                        />
                      )}
                      icon={ControlChartIcon}
                      title={chart.parameter}
                      subtitle={
                        chart.standardName ??
                        standardFallbackName(chart.standardId)
                      }
                      badge={<SpcStatusBadge status={chart.status} />}
                      facts={[
                        spcChartTypeLabel(chart.chartType),
                        readingsLabel(chart.lastEvaluation?.sampleSize ?? 0),
                        chart.lastEvaluatedAt
                          ? evaluatedOnLabel(chart.lastEvaluatedAt)
                          : null,
                        chart.capaId ? `CAPA #${chart.capaId}` : null,
                      ]}
                    />
                  ))}
                </StackedRows>
              )}
            </div>
            {data ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={SPC_LIST_LIMIT}
                  total={data.pagination.total}
                  onPageChange={setPage}
                  itemLabel={t`cartas`}
                  label={t`Paginação de cartas`}
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
      {urlSync}

      <NewChartDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        initialStandardId={standardIdParam}
        canLoad={canLoad}
      />
    </PageContainer>
  )
}

const EMPTY_FORM: ControlChartFormData = {
  standardId: '',
  parameter: '',
  chartType: 'i_mr',
  baselineWindow: '',
  subgroupSize: '',
}

function NewChartDialog({
  open,
  onOpenChange,
  initialStandardId,
  canLoad,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialStandardId: string
  canLoad: boolean
}) {
  const navigate = useNavigate()
  const fieldId = useId()
  const [form, setForm] = useState<ControlChartFormData>({
    ...EMPTY_FORM,
    standardId: initialStandardId,
  })
  // What the last submit refused, per input: shown on the field, never a toast.
  const [errors, setErrors] = useState<
    Partial<Record<ControlChartFormField, string>>
  >({})
  useResetWhenClosed(open, () => {
    setForm({ ...EMPTY_FORM, standardId: initialStandardId })
    setErrors({})
  })
  const inputId = (field: ControlChartFormField) => `${fieldId}-${field}`
  // Editing a field clears its own refusal.
  const update = <K extends ControlChartFormField>(
    field: K,
    value: ControlChartFormData[K],
  ) => {
    setErrors((current) => ({ ...current, [field]: undefined }))
    setForm((current) => ({ ...current, [field]: value }))
  }

  const { data: standardsData } = useSpcStandardOptionsData({
    enabled: canLoad && open,
  })
  const createMutation = useCreateSpcChart()
  const selectedStandard = standardsData?.data.find(
    (standard) => String(standard.id) === form.standardId,
  )

  const submit = () => {
    const parsed = parseControlChartForm(form)
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.fieldErrors.map((error) => [error.field, error.message]),
        ),
      )
      // The first refused input is already on screen: focus it at once.
      const first = parsed.fieldErrors[0]
      if (first) document.getElementById(inputId(first.field))?.focus()
      return
    }
    createMutation.mutate(parsed.data, {
      onSuccess: (chart) => {
        toast.success(t`Carta de controle criada`)
        onOpenChange(false)
        void navigate({
          to: '/dashboard/spc/$id',
          params: { id: String(chart.id) },
        })
      },
      // A failure shows inside the dialog (`error`), not as a second toast.
    })
  }

  return (
    <RecordActionDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) createMutation.reset()
        onOpenChange(next)
      }}
      title={t`Nova carta de controle`}
      description={t`Escolha o padrão e o ponto monitorado. Os limites de controle são calculados automaticamente a partir das primeiras leituras.`}
      submitLabel={t`Criar carta`}
      pending={createMutation.isPending}
      error={createMutation.error?.message}
      onSubmit={submit}
    >
      <Field label={t`Padrão de referência`} error={errors.standardId}>
        <Select
          id={inputId('standardId')}
          value={form.standardId}
          onValueChange={(value) => update('standardId', value ?? '')}
        >
          <SelectTrigger aria-invalid={errors.standardId ? true : undefined}>
            <SelectValue>
              {selectedStandard ? (
                selectedStandard.name
              ) : (
                <span className="text-muted-foreground">
                  {t`Selecione o padrão`}
                </span>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {standardsData?.data.map((standard) => (
              <SelectItem key={standard.id} value={String(standard.id)}>
                {standard.name} ({standard.serialNumber})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field
        label={t`Parâmetro ou ponto de medição`}
        description={t`O ponto verificado. Cada ponto do padrão tem a própria carta.`}
        error={errors.parameter}
      >
        <Input
          id={inputId('parameter')}
          value={form.parameter}
          onChange={(event) => update('parameter', event.target.value)}
          placeholder={t`Ex.: Ponto 100 g`}
        />
      </Field>
      <Field label={t`Tipo de carta`}>
        <RadioOptionList
          aria-label={t`Tipo de carta`}
          value={form.chartType}
          onValueChange={(chartType) => update('chartType', chartType)}
          options={chartTypeOptions()}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t`Janela base (opcional)`}
          description={t`Quantas leituras iniciais definem os limites (4 a 200).`}
          error={errors.baselineWindow}
        >
          <Input
            id={inputId('baselineWindow')}
            inputMode="numeric"
            className="tabular-nums"
            value={form.baselineWindow}
            onChange={(event) => update('baselineWindow', event.target.value)}
            placeholder={t`Ex.: 20`}
          />
        </Field>
        {form.chartType === 'xbar_r' ? (
          <Field
            label={t`Tamanho do subgrupo`}
            description={t`Leituras por sessão de verificação (2 a 10).`}
            error={errors.subgroupSize}
          >
            <Input
              id={inputId('subgroupSize')}
              inputMode="numeric"
              className="tabular-nums"
              value={form.subgroupSize}
              onChange={(event) => update('subgroupSize', event.target.value)}
              placeholder={t`Ex.: 4`}
            />
          </Field>
        ) : null}
      </div>
    </RecordActionDialog>
  )
}
