import { useId, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { SPC_STATUS, type SpcStatus } from '@calibra-facil/schemas/machines'
import { formatInstant } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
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
  SPC_CHART_TYPE_LABELS,
  type SpcChart,
  type SpcChartType,
} from '@/features/spc/types'

const CHART_TYPE_OPTIONS: ReadonlyArray<RadioOption<SpcChartType>> = [
  {
    value: 'i_mr',
    label: SPC_CHART_TYPE_LABELS.i_mr,
    hint: 'Uma leitura por verificação. A escolha padrão para monitorar um ponto.',
  },
  {
    value: 'xbar_r',
    label: SPC_CHART_TYPE_LABELS.xbar_r,
    hint: 'Médias de subgrupos de 2 a 10 leituras feitas na mesma sessão.',
  },
  {
    value: 'cusum',
    label: SPC_CHART_TYPE_LABELS.cusum,
    hint: 'Soma acumulada. Detecta desvios pequenos e persistentes da média.',
  },
  {
    value: 'ewma',
    label: SPC_CHART_TYPE_LABELS.ewma,
    hint: 'Média móvel ponderada. Sensível a mudanças graduais no processo.',
  },
]

// Signals first: what needs a decision leads the tabs.
const TAB_STATUSES: ReadonlyArray<SpcStatus | ''> = [
  '',
  'out_of_control',
  'trending',
  'in_control',
  'insufficient_data',
]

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
      <CloudOnlyOfflineState title="Cartas de controle indisponíveis offline" />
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
            label: `${signalCount} ${signalCount === 1 ? 'carta com sinal' : 'cartas com sinal'}`,
            tone:
              populationComplete && countOf('out_of_control') > 0
                ? 'critical'
                : 'warning',
          }
        : { label: 'Nenhuma carta com sinal', tone: undefined }
      : undefined
  const meta: PageMetaItem[] | undefined = summary
    ? [
        ...(signalMeta ? [signalMeta] : []),
        ...(populationComplete
          ? [{ label: `${countOf('in_control')} em controle` }]
          : []),
        { label: `${totalCount} no total` },
      ]
    : undefined

  const header = (
    <PageHeader
      title="Cartas de controle (CEP)"
      media={<IconTile icon={ControlChartIcon} />}
      description={
        meta
          ? undefined
          : 'Acompanhe as leituras de verificação dos padrões de referência e receba sinais quando algo sair do esperado (ISO/IEC 17025, 7.7.1).'
      }
      meta={meta}
      primaryAction={
        <Button onClick={() => setCreateOpen(true)}>Nova carta</Button>
      }
    />
  )

  if (error) {
    return (
      <PageContainer>
        {header}
        <Alert variant="error">
          <AlertTitle>
            Não foi possível carregar as cartas de controle
          </AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const openChart = (chart: SpcChart) =>
    navigate({ to: '/dashboard/spc/$id', params: { id: String(chart.id) } })

  return (
    <PageContainer>
      {header}
      <ListFrame stickyHeader>
        <ListToolbar>
          <ListFilterTabs
            value={statusFilter}
            onValueChange={(value) => {
              void setStatusFilter(value)
              void setPage(1)
            }}
            items={TAB_STATUSES.map((status) => ({
              value: status,
              label: status ? SPC_STATUS.label(status) : 'Todas',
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
                Padrão #{standardId}
                <HugeiconsIcon icon={Cancel01Icon} />
                <span className="sr-only">Limpar filtro de padrão</span>
              </Button>
            </ListToolbarEnd>
          ) : null}
        </ListToolbar>

        {!isLoading && clamped.isEmpty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={ControlChartIcon}
                title="Nenhum resultado"
                description="Nenhuma carta combina com os filtros aplicados."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={ControlChartIcon}
                title="Nenhuma carta de controle ainda"
                description="Crie a primeira carta para monitorar as leituras de verificação de um padrão de referência."
                actions={
                  <Button variant="outline" onClick={() => setCreateOpen(true)}>
                    Nova carta
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={spcChartColumns}
                data={rows}
                isLoading={isLoading}
                pagination={data?.pagination}
                onPageChange={setPage}
                onRowClick={openChart}
                itemName="cartas"
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton label="Carregando cartas" />
              ) : (
                <StackedRows label="Cartas de controle">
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
                        chart.standardName ?? `Padrão #${chart.standardId}`
                      }
                      badge={<SpcStatusBadge status={chart.status} />}
                      facts={[
                        SPC_CHART_TYPE_LABELS[chart.chartType],
                        `${chart.lastEvaluation?.sampleSize ?? 0} leituras`,
                        chart.lastEvaluatedAt
                          ? `Avaliada em ${formatInstant(chart.lastEvaluatedAt, 'date')}`
                          : null,
                        chart.capaId ? `CAPA #${chart.capaId}` : null,
                      ]}
                    />
                  ))}
                </StackedRows>
              )}
              {data ? (
                <ListFooter>
                  <ListPagination
                    page={page}
                    pageSize={SPC_LIST_LIMIT}
                    total={data.pagination.total}
                    onPageChange={setPage}
                    itemLabel="cartas"
                    label="Paginação de cartas"
                  />
                </ListFooter>
              ) : null}
            </div>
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
        toast.success('Carta de controle criada')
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
      title="Nova carta de controle"
      description="Escolha o padrão e o ponto monitorado. Os limites de controle são calculados automaticamente a partir das primeiras leituras."
      submitLabel="Criar carta"
      pending={createMutation.isPending}
      error={createMutation.error?.message}
      onSubmit={submit}
    >
      <Field label="Padrão de referência" error={errors.standardId}>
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
                  Selecione o padrão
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
        label="Parâmetro ou ponto de medição"
        description="O ponto verificado. Cada ponto do padrão tem a própria carta."
        error={errors.parameter}
      >
        <Input
          id={inputId('parameter')}
          value={form.parameter}
          onChange={(event) => update('parameter', event.target.value)}
          placeholder="Ex.: Ponto 100 g"
        />
      </Field>
      <Field label="Tipo de carta">
        <RadioOptionList
          aria-label="Tipo de carta"
          value={form.chartType}
          onValueChange={(chartType) => update('chartType', chartType)}
          options={CHART_TYPE_OPTIONS}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Janela base (opcional)"
          description="Quantas leituras iniciais definem os limites (4 a 200)."
          error={errors.baselineWindow}
        >
          <Input
            id={inputId('baselineWindow')}
            inputMode="numeric"
            className="tabular-nums"
            value={form.baselineWindow}
            onChange={(event) => update('baselineWindow', event.target.value)}
            placeholder="Ex.: 20"
          />
        </Field>
        {form.chartType === 'xbar_r' ? (
          <Field
            label="Tamanho do subgrupo"
            description="Leituras por sessão de verificação (2 a 10)."
            error={errors.subgroupSize}
          >
            <Input
              id={inputId('subgroupSize')}
              inputMode="numeric"
              className="tabular-nums"
              value={form.subgroupSize}
              onChange={(event) => update('subgroupSize', event.target.value)}
              placeholder="Ex.: 4"
            />
          </Field>
        ) : null}
      </div>
    </RecordActionDialog>
  )
}
