import { useState } from 'react'
import type { RevenueLeakageEnvelope } from '@calibra-facil/contracts'
import { Link } from '@tanstack/react-router'
import type { ColumnDef, ColumnFiltersState } from '@tanstack/react-table'
import { CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import { formatNumber } from '@calibra-facil/shared/format'
import type { RevenueLeakageClass } from '@calibra-facil/shared'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { formatFinanceMoney } from '@/lib/finance-formatters'
import { Money } from '@/features/finance/finance-display'
import {
  AnalyticsError,
  AnalyticsPageShell,
  AnalyticsSkeleton,
} from '@/features/finance/components/analytics-shell'
import {
  FinanceDataTable,
  SortHeader,
} from '@/features/finance/components/finance-data-table'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { cn } from '@calibra-facil/ui/utils'
import { useFinanceRevenueLeakageData } from '@/features/finance/queries'

type LeakageClass = RevenueLeakageClass
type AlertItem = RevenueLeakageEnvelope['alerts'][number]

const CLASS_ORDER: ReadonlyArray<LeakageClass> = [
  'LONG_OVERDUE',
  'STUCK_INVOICED',
  'STUCK_SENT_TO_FINANCE',
  'STUCK_READY_TO_BILL',
  'BLOCKED_TOO_LONG',
]

const CLASS_LABEL: Record<LeakageClass, string> = {
  STUCK_READY_TO_BILL: 'Pronto para faturar há muito tempo',
  STUCK_SENT_TO_FINANCE: 'Enviado ao financeiro sem fatura emitida',
  STUCK_INVOICED: 'Faturado sem recebimento',
  LONG_OVERDUE: 'Vencido há mais de 14 dias',
  BLOCKED_TOO_LONG: 'Bloqueado há mais de 7 dias',
}

const CLASS_TONE: Record<LeakageClass, SignalTone> = {
  STUCK_READY_TO_BILL: 'info',
  STUCK_SENT_TO_FINANCE: 'warning',
  STUCK_INVOICED: 'warning',
  LONG_OVERDUE: 'critical',
  BLOCKED_TOO_LONG: 'warning',
}

function isLeakageClass(value: string | undefined): value is LeakageClass {
  return CLASS_ORDER.some((entry) => entry === value)
}

const CLASS_OPTIONS = CLASS_ORDER.map((value) => ({
  value,
  label: CLASS_LABEL[value],
}))

const alertColumns: ColumnDef<AlertItem, unknown>[] = [
  {
    id: 'order',
    accessorFn: (row) => `${row.serviceOrderNumber} ${row.customer.name}`,
    header: ({ column }) => <SortHeader column={column} title="OS / Cliente" />,
    enableHiding: false,
    cell: ({ row }) => (
      <Link
        to="/dashboard/service-orders/$publicId"
        params={{ publicId: row.original.serviceOrderPublicId }}
        className="font-medium hover:underline"
      >
        {row.original.serviceOrderNumber} · {row.original.customer.name}
      </Link>
    ),
  },
  {
    id: 'classes',
    accessorFn: (row) => row.classes,
    header: 'Alertas',
    filterFn: 'arrIncludesSome',
    enableSorting: false,
    meta: { label: 'Alertas' },
    cell: ({ row }) => (
      <div className="flex flex-wrap gap-1.5">
        {row.original.classes.map((cls) => (
          <StatusBadge key={cls} tone={CLASS_TONE[cls]}>
            {CLASS_LABEL[cls]}
          </StatusBadge>
        ))}
      </div>
    ),
  },
  {
    id: 'age',
    accessorFn: (row) => row.ageInDays ?? -1,
    header: ({ column }) => (
      <SortHeader column={column} title="Parada há" numeric />
    ),
    meta: { label: 'Tempo na etapa', numeric: true },
    cell: ({ row }) =>
      row.original.ageInDays !== null ? (
        <span className="whitespace-nowrap text-muted-foreground">
          Há {row.original.ageInDays} dias
        </span>
      ) : (
        <span className="text-muted-foreground/72">—</span>
      ),
  },
  {
    id: 'amount',
    accessorFn: (row) => row.amountCents,
    header: ({ column }) => (
      <SortHeader column={column} title="Valor" numeric />
    ),
    meta: { label: 'Valor', numeric: true },
    cell: ({ row }) => (
      <Money
        cents={row.original.amountCents}
        currency={row.original.currency}
      />
    ),
  },
]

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
  const { data, isPending, error, refetch, isFetching } =
    useFinanceRevenueLeakageData()
  const [localClass, setLocalClass] = useState<string | undefined>(classFilter)
  const [query, setQuery] = useState('')

  if (error) {
    return (
      <AnalyticsError
        title="Não foi possível carregar os alertas."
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

  return (
    <div className="flex flex-col gap-6">
      <StatStrip columns={5} aria-label="Alertas por tipo">
        {CLASS_ORDER.map((cls) => {
          const bucket = data.summary.classes[cls]
          const pressed = active === cls
          return (
            <SignalTile
              key={cls}
              tone={bucket.count > 0 ? CLASS_TONE[cls] : 'neutral'}
              label={CLASS_LABEL[cls]}
              value={formatNumber(bucket.count)}
              hint={
                bucket.count > 0
                  ? formatFinanceMoney(bucket.totalCents)
                  : 'nenhuma ordem'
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

      <FinanceDataTable
        columns={alertColumns}
        data={alerts}
        getRowId={(row) => String(row.serviceOrderId)}
        searchPlaceholder="Buscar por OS ou cliente…"
        search={query}
        onSearchChange={setQuery}
        primaryFilter={{
          columnId: 'classes',
          options: CLASS_OPTIONS,
          ariaLabel: 'Filtrar por tipo de alerta',
          value: active ?? 'all',
          onValueChange: (value) =>
            select(isLeakageClass(value) ? value : undefined),
          showTabs: false,
        }}
        initialColumnFilters={initialFilters}
        initialSorting={[{ id: 'age', desc: true }]}
        itemNoun={['alerta', 'alertas']}
        mobileLabel="Alertas"
        emptyIcon={CheckmarkCircle02Icon}
        emptyState="Nenhum alerta de vazamento no momento."
        emptyDescription="Nenhuma ordem está parada numa etapa por mais tempo do que o esperado."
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
                    {CLASS_LABEL[cls]}
                  </StatusBadge>
                ))}
              </span>
              {item.ageInDays !== null ? (
                <span className="text-muted-foreground text-xs">
                  Há {item.ageInDays} dias na etapa atual
                </span>
              ) : null}
            </Link>
          </li>
        )}
      />
    </div>
  )
}

export function RevenueLeakagePage({
  classFilter,
  onClassFilterChange,
}: {
  classFilter?: string
  onClassFilterChange?: (value: string | undefined) => void
} = {}) {
  return (
    <AnalyticsPageShell
      title="Alertas de receita"
      description="Ordens paradas numa etapa por mais tempo do que o esperado: receita que pode não chegar."
    >
      <RevenueLeakageContent
        classFilter={classFilter}
        onClassFilterChange={onClassFilterChange}
      />
    </AnalyticsPageShell>
  )
}
