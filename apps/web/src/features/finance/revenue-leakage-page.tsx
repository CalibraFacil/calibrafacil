import { useMemo, useState } from 'react'
import type { RevenueLeakageEnvelope } from '@calibra-facil/contracts'
import { Link } from '@tanstack/react-router'
import type { ColumnDef, ColumnFiltersState } from '@tanstack/react-table'
import { CircleCheckIcon } from 'lucide-react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { formatNumber } from '@calibra-facil/shared/format'
import type { RevenueLeakageClass } from '@calibra-facil/shared'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { formatFinanceMoney } from '@/lib/finance-formatters'
import { Money } from '@/features/finance/finance-display'
import {
  AnalyticsError,
  AnalyticsSkeleton,
} from '@/features/finance/components/analytics-shell'
import {
  FinanceDataTable,
  SortHeader,
} from '@/features/finance/components/finance-data-table'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { EmptyValue, TruncatedText } from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { useFinanceRevenueLeakageData } from '@/features/finance/queries'
import { useLabCurrency } from '@/hooks/use-lab-currency'

type LeakageClass = RevenueLeakageClass
type AlertItem = RevenueLeakageEnvelope['alerts'][number]

const CLASS_ORDER: ReadonlyArray<LeakageClass> = [
  'LONG_OVERDUE',
  'STUCK_INVOICED',
  'STUCK_SENT_TO_FINANCE',
  'STUCK_READY_TO_BILL',
  'BLOCKED_TOO_LONG',
]

const CLASS_LABELS: Record<LeakageClass, MessageDescriptor> = {
  STUCK_READY_TO_BILL: msg`Pronto para faturar há muito tempo`,
  STUCK_SENT_TO_FINANCE: msg`Enviado ao financeiro sem fatura emitida`,
  STUCK_INVOICED: msg`Faturado sem recebimento`,
  LONG_OVERDUE: msg`Vencido há mais de 14 dias`,
  BLOCKED_TOO_LONG: msg`Bloqueado há mais de 7 dias`,
}

function classLabel(cls: LeakageClass): string {
  return i18n._(CLASS_LABELS[cls])
}

const CLASS_TONE: Record<LeakageClass, SignalTone> = {
  STUCK_READY_TO_BILL: 'info',
  STUCK_SENT_TO_FINANCE: 'warning',
  STUCK_INVOICED: 'warning',
  LONG_OVERDUE: 'critical',
  BLOCKED_TOO_LONG: 'warning',
}

function ageLabel(days: number) {
  return plural(days, { 0: 'Há 0 dias', one: 'Há # dia', other: 'Há # dias' })
}

function ageInStageLabel(days: number) {
  return plural(days, {
    0: 'Há 0 dias na etapa atual',
    one: 'Há # dia na etapa atual',
    other: 'Há # dias na etapa atual',
  })
}

function isLeakageClass(value: string | undefined): value is LeakageClass {
  return CLASS_ORDER.some((entry) => entry === value)
}

function classOptions() {
  return CLASS_ORDER.map((value) => ({ value, label: classLabel(value) }))
}

function makeAlertColumns(): ColumnDef<AlertItem, unknown>[] {
  return [
    {
      id: 'order',
      accessorFn: (row) => `${row.serviceOrderNumber} ${row.customer.name}`,
      header: ({ column }) => (
        <SortHeader column={column} title={t`OS / Cliente`} />
      ),
      enableHiding: false,
      cell: ({ row }) => (
        <TruncatedText
          size="lg"
          text={`${row.original.serviceOrderNumber} · ${row.original.customer.name}`}
        >
          <Link
            to="/dashboard/service-orders/$publicId"
            params={{ publicId: row.original.serviceOrderPublicId }}
            className="font-medium hover:underline"
          >
            <span className="font-mono">{row.original.serviceOrderNumber}</span>{' '}
            · {row.original.customer.name}
          </Link>
        </TruncatedText>
      ),
    },
    {
      id: 'classes',
      accessorFn: (row) => row.classes,
      header: t`Alertas`,
      filterFn: 'arrIncludesSome',
      enableSorting: false,
      meta: { label: t`Alertas` },
      cell: ({ row }) => (
        <span className="flex items-center gap-1.5">
          {row.original.classes.map((cls) => (
            <StatusBadge key={cls} tone={CLASS_TONE[cls]}>
              {classLabel(cls)}
            </StatusBadge>
          ))}
        </span>
      ),
    },
    {
      id: 'age',
      accessorFn: (row) => row.ageInDays ?? -1,
      header: ({ column }) => (
        <SortHeader column={column} title={t`Parada há`} />
      ),
      meta: { label: t`Tempo na etapa`, numeric: true },
      cell: ({ row }) =>
        row.original.ageInDays !== null ? (
          <span className="text-muted-foreground">
            {ageLabel(row.original.ageInDays)}
          </span>
        ) : (
          <EmptyValue />
        ),
    },
    {
      id: 'amount',
      accessorFn: (row) => row.amountCents,
      header: ({ column }) => <SortHeader column={column} title={t`Valor`} />,
      meta: { label: t`Valor`, numeric: true },
      cell: ({ row }) => (
        <Money
          cents={row.original.amountCents}
          currency={row.original.currency}
        />
      ),
    },
  ]
}

/**
 * The leakage analysis. The class filter is controlled by the caller (URL
 * state: the standalone route and the Análises hub each keep their own) and
 * local when the caller does not pass `onClassFilterChange`.
 */
export function RevenueLeakageContent({
  classFilter,
  onClassFilterChange,
}: {
  classFilter?: string
  onClassFilterChange?: (value: string | undefined) => void
}) {
  const labCurrency = useLabCurrency()
  const { data, isPending, error, refetch, isFetching } =
    useFinanceRevenueLeakageData()
  const [localClass, setLocalClass] = useState<string | undefined>(classFilter)
  const [query, setQuery] = useState('')
  const alertColumns = useMemo(() => makeAlertColumns(), [])

  if (error) {
    return (
      <AnalyticsError
        title={t`Não foi possível carregar os alertas.`}
        message={error.message}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    )
  }
  if (isPending) return <AnalyticsSkeleton tiles={5} />

  const selected = onClassFilterChange ? classFilter : localClass
  const active = isLeakageClass(selected) ? selected : undefined
  function select(next: LeakageClass | undefined) {
    if (onClassFilterChange) onClassFilterChange(next)
    else setLocalClass(next)
  }

  const alerts = data.alerts
  const initialFilters: ColumnFiltersState = []
  // Nothing flagged: the table's empty state says it once, no row of zeros.
  const hasAlerts =
    alerts.length > 0 ||
    CLASS_ORDER.some((cls) => data.summary.classes[cls].count > 0)

  return (
    <div className="flex flex-col gap-6">
      {hasAlerts ? (
        <StatStrip columns={5} aria-label={t`Alertas por tipo`}>
          {CLASS_ORDER.map((cls) => {
            const bucket = data.summary.classes[cls]
            const pressed = active === cls
            return (
              <SignalTile
                key={cls}
                tone={bucket.count > 0 ? CLASS_TONE[cls] : 'neutral'}
                label={classLabel(cls)}
                value={formatNumber(bucket.count)}
                hint={
                  bucket.count > 0
                    ? formatFinanceMoney(bucket.totalCents, labCurrency)
                    : t`nenhuma ordem`
                }
                aria-pressed={pressed}
                className={cn(pressed && 'bg-accent/60')}
                render={
                  <button
                    type="button"
                    className="text-start"
                    onClick={() => select(pressed ? undefined : cls)}
                  />
                }
              />
            )
          })}
        </StatStrip>
      ) : null}

      <FinanceDataTable
        columns={alertColumns}
        data={alerts}
        getRowId={(row) => String(row.serviceOrderId)}
        searchPlaceholder={t`Buscar por OS ou cliente…`}
        search={query}
        onSearchChange={setQuery}
        primaryFilter={{
          columnId: 'classes',
          options: classOptions(),
          ariaLabel: t`Filtrar por tipo de alerta`,
          value: active ?? 'all',
          onValueChange: (value) =>
            select(isLeakageClass(value) ? value : undefined),
          showTabs: false,
        }}
        initialColumnFilters={initialFilters}
        initialSorting={[{ id: 'age', desc: true }]}
        itemNoun={[t`alerta`, t`alertas`]}
        mobileLabel={t`Alertas`}
        emptyIcon={CircleCheckIcon}
        emptyState={t`Nenhum alerta de vazamento no momento.`}
        emptyDescription={t`Nenhuma ordem está parada numa etapa por mais tempo do que o esperado.`}
        renderMobileRow={(item) => (
          <li>
            <Link
              to="/dashboard/service-orders/$publicId"
              params={{ publicId: item.serviceOrderPublicId }}
              className="flex flex-col gap-1.5 px-3.5 py-3 outline-none hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0 font-medium text-sm">
                  {item.serviceOrderNumber} · {item.customer.name}
                </span>
                <Money cents={item.amountCents} currency={item.currency} />
              </span>
              <span className="flex flex-wrap gap-1.5">
                {item.classes.map((cls) => (
                  <StatusBadge key={cls} tone={CLASS_TONE[cls]}>
                    {classLabel(cls)}
                  </StatusBadge>
                ))}
              </span>
              {item.ageInDays !== null ? (
                <span className="text-muted-foreground text-xs">
                  {ageInStageLabel(item.ageInDays)}
                </span>
              ) : null}
            </Link>
          </li>
        )}
      />
    </div>
  )
}
