import type { ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useQueries, useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { useSession } from '@calibra-facil/auth/client'

import type {
  CapaListItem,
  NonConformanceListItem,
} from '@calibra-facil/contracts'
import { formatLocale } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@calibra-facil/ui/card'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  NonconformityIcon,
  QualityAssuranceIcon,
} from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { SignalTile } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'

import {
  navAudienceFor,
  navViewHref,
  resolveNavViews,
  type NavAccess,
} from '@/app/router/route-meta'
import {
  listCountQueryOptions,
  listCountRequest,
} from '@/app/shell/list-counts'
import { NavAnchor } from '@/app/shell/nav-anchor'
import { ListErrorState } from '@/components/list/list-states'
import { usePeekCan } from '@/components/list/peek-access'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { isLabManagerRole, useCurrentRole } from '@/hooks/use-current-role'
import { dashboardStatsQueryOptions } from '@/features/dashboard/queries'
import { CapaStatusBadge } from '@/features/quality/components/capa-status-badge'
import { NcStatusBadge } from '@/features/quality/components/nc-columns'
import { qualityOverviewKeys } from '@/features/quality/keys'
import {
  formatAgeDays,
  labelOf,
  NC_DISPOSITION_LABELS,
  NC_TYPE_LABELS,
} from '@/features/quality/labels'
import {
  chainOriginLabel,
  figureTone,
  openChainRows,
  qualityOverviewFigures,
  SPC_SIGNAL_FIGURES,
  spcSignalHref,
} from '@/features/quality/overview-model'
import { nonConformanceListQueryOptions } from '@/features/quality/queries'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { IconTile } from '@/shared/icon-tile'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { calibraApi } from '@/utils/api'

/** CAPAs read to name the CAPA of each open chain (the API's page maximum). */
const CAPA_MAP_LIMIT = 100

type ChainRow = NonConformanceListItem & { capa: CapaListItem | null }

/**
 * Qualidade (`/dashboard/quality`): the module home. The queues of the views
 * panel with their counts (the same reads and numbers as the panel), a line
 * with the SPC signals, then "Cadeias abertas": every NC not resolved yet as one row of
 * its chain (origem → NC → disposição → CAPA → eficácia). Read-only: every
 * command runs on the record.
 */
export function QualityOverviewPage() {
  const navigate = useNavigate()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { data: session } = useSession()
  const role = useCurrentRole()
  const can = usePeekCan()
  const enabled =
    !cloudOnlyUnavailable &&
    Boolean(activeOrganizationId) &&
    !isContextSwitching
  const organizationId = activeOrganizationId ?? 'no-org'

  const access: NavAccess = {
    audience: navAudienceFor(role, isLabManagerRole(role)),
    // The overview reads no finance view.
    canAccessFinance: false,
  }
  const figures = qualityOverviewFigures([
    ...resolveNavViews('quality', access),
    ...resolveNavViews('laboratory', access),
  ])

  const { data: stats, isError: statsFailed } = useQuery({
    ...dashboardStatsQueryOptions(organizationId),
    enabled,
  })
  const listFigures = figures.flatMap((figure) => {
    if (figure.count?.from !== 'list') return []
    const request = listCountRequest(figure)
    const options = request
      ? listCountQueryOptions(request, organizationId, session?.user.id)
      : null
    return options ? [{ id: figure.id, options }] : []
  })
  const listTotals = useQueries({
    queries: listFigures.map(({ options }) => ({ ...options, enabled })),
  })
  const countOf = (figure: (typeof figures)[number]): number | undefined => {
    const source = figure.count
    if (!source) return undefined
    if (source.from === 'list') {
      const index = listFigures.findIndex((entry) => entry.id === figure.id)
      const total = index >= 0 ? listTotals[index]?.data : undefined
      return typeof total === 'number' ? total : undefined
    }
    if (source.from === 'stats') return stats?.[source.field]
    return undefined
  }

  const canReadSpc = can({ spc: ['read'] })
  const spcTotals = useQueries({
    queries: SPC_SIGNAL_FIGURES.map((figure) => ({
      queryKey: qualityOverviewKeys.spcSignalCount(
        organizationId,
        figure.status,
      ),
      queryFn: () =>
        calibraApi.spc.listCharts({
          query: { status: figure.status, page: 1, limit: 1 },
        }),
      select: (data: { pagination: { total: number } }) =>
        data.pagination.total,
      enabled: enabled && canReadSpc,
    })),
  })

  const openNcs = useQuery({
    ...nonConformanceListQueryOptions({
      organizationId,
      page: 1,
      search: '',
      statusFilter: 'open',
      typeFilter: '',
    }),
    enabled,
  })
  const reviewNcs = useQuery({
    ...nonConformanceListQueryOptions({
      organizationId,
      page: 1,
      search: '',
      statusFilter: 'under_review',
      typeFilter: '',
    }),
    enabled,
  })
  const capaMap = useQuery({
    queryKey: qualityOverviewKeys.capaMap(organizationId),
    queryFn: () =>
      calibraApi.capas.list({ query: { page: 1, limit: CAPA_MAP_LIMIT } }),
    enabled,
  })
  const capaById = new Map(
    (capaMap.data?.data ?? []).map((capa) => [capa.id, capa]),
  )
  const chains: ChainRow[] = openChainRows(
    openNcs.data?.data,
    reviewNcs.data?.data,
  ).map((nc) => ({
    ...nc,
    capa: nc.capaId ? (capaById.get(nc.capaId) ?? null) : null,
  }))
  const openTotal =
    (openNcs.data?.pagination.total ?? 0) +
    (reviewNcs.data?.pagination.total ?? 0)
  const chainsLoading = openNcs.isLoading || reviewNcs.isLoading
  const chainsError = openNcs.error ?? reviewNcs.error
  const shown = chains.length

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title={t`Qualidade indisponível offline`} />
  }

  const queueTiles = figures.map((figure) => {
    const value = countOf(figure)
    const tone = figureTone(figure.urgency, value)
    return (
      // Spec §7.1 #9: no coloured tiles. The tile stays neutral; only the
      // number takes the tone when the queue calls for attention.
      <SignalTile
        key={figure.id}
        label={figure.figureLabel}
        value={
          value === undefined ? (
            <span className="text-muted-foreground">
              {statsFailed && figure.count?.from === 'stats' ? '—' : '…'}
            </span>
          ) : (
            <span
              className={
                tone === 'neutral' ? undefined : STATUS_TONE[tone].text
              }
            >
              {value}
            </span>
          )
        }
        render={<NavAnchor href={navViewHref(figure)} />}
      />
    )
  })
  // The SPC signals are not queues of the views panel: one quiet line under
  // the queues, each count linking to the charts list under that status (the
  // list's own total, so the number is the rows it opens).
  const spcSignals = canReadSpc ? (
    <p className="text-muted-foreground text-sm">
      {t`Cartas de controle:`}{' '}
      {SPC_SIGNAL_FIGURES.map((figure, index) => {
        const value = spcTotals[index]?.data
        const tone = figureTone(
          figure.status === 'out_of_control' ? 'critical' : 'warning',
          value,
        )
        return (
          <span key={figure.status}>
            {index > 0 ? ' · ' : null}
            <NavAnchor
              href={spcSignalHref(figure.status)}
              className="rounded-sm text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={cn(
                  'tabular-nums',
                  tone !== 'neutral' &&
                    cn('font-medium', STATUS_TONE[tone].text),
                )}
              >
                {value ?? '…'}
              </span>{' '}
              {i18n._(figure.label)}
            </NavAnchor>
          </span>
        )
      })}
    </p>
  ) : null

  return (
    <PageContainer width="wide">
      <PageHeader
        media={<IconTile icon={QualityAssuranceIcon} />}
        title={t`Qualidade`}
        description={t`O que espera decisão na qualidade e as cadeias abertas, da origem à eficácia da ação.`}
        primaryAction={
          can({ non_conformance: ['create'] }) ? (
            <Button render={<Link to="/dashboard/nc/new" />}>
              {t`Registrar NC`}
            </Button>
          ) : undefined
        }
      />

      {/* Separate coss tiles with a gap (never one bordered strip with inner
          dividers). The tiles wrap, each growing to fill its row, so no row
          ends in an empty cell: one row on a wide screen, two per row on a
          phone. */}
      <div className="flex flex-col gap-3">
        <QualityTiles label={t`Filas da qualidade`}>{queueTiles}</QualityTiles>
        {spcSignals}
      </div>

      <Card>
        <CardHeader>
          <CardTitle render={<h2 />}>{t`Cadeias abertas`}</CardTitle>
          <CardDescription>
            {t`Cada NC ainda não resolvida, da origem à eficácia da CAPA. Abra a NC para ver a cadeia completa e agir.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {chainsError ? (
            <ListErrorState
              title={t`Não foi possível carregar as cadeias abertas`}
              error={chainsError}
              onRetry={() => {
                void openNcs.refetch()
                void reviewNcs.refetch()
              }}
            />
          ) : !chainsLoading && chains.length === 0 ? (
            <EmptyState
              size="sm"
              icon={NonconformityIcon}
              title={t`Nenhuma cadeia aberta`}
              description={t`Todas as não conformidades estão resolvidas.`}
            />
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={chainColumns}
                  data={chains}
                  isLoading={chainsLoading}
                  label={t`Cadeias abertas`}
                  itemName={t`cadeias`}
                  onRowClick={(row) =>
                    void navigate({
                      to: '/dashboard/nc/$id',
                      params: { id: String(row.id) },
                    })
                  }
                />
              </div>
              <div className="md:hidden">
                {chainsLoading ? (
                  <StackedRowsSkeleton label={t`Carregando cadeias abertas`} />
                ) : (
                  <StackedRows label={t`Cadeias abertas`}>
                    {chains.map((row) => (
                      <StackedRow
                        key={row.id}
                        link={(props) => (
                          <Link
                            to="/dashboard/nc/$id"
                            params={{ id: String(row.id) }}
                            {...props}
                          />
                        )}
                        icon={NonconformityIcon}
                        title={
                          <span className="font-mono">{row.ncNumber}</span>
                        }
                        subtitle={row.description}
                        badge={<NcStatusBadge nc={row} />}
                        facts={chainFacts(row)}
                      />
                    ))}
                  </StackedRows>
                )}
              </div>
              {openTotal > chains.length ? (
                <p className="text-muted-foreground text-sm">
                  <Trans>
                    Mostrando {shown} de {openTotal}.{' '}
                    <Link
                      to="/dashboard/nc"
                      className="text-link hover:underline"
                    >
                      Ver todas as NC
                    </Link>
                  </Trans>
                </p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  )
}

/** A group of tiles that wrap, each growing to fill its row. */
function QualityTiles({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex min-w-0 flex-wrap gap-3 *:min-w-0 *:grow *:basis-32"
    >
      {children}
    </div>
  )
}

function chainFacts(row: ChainRow) {
  const origin = chainOriginLabel(row).toLocaleLowerCase(formatLocale())
  const capaNumber = row.capa?.capaNumber
  return [
    t`Origem: ${origin}`,
    capaNumber ? t`CAPA ${capaNumber}` : t`Sem CAPA`,
    formatAgeDays(row.ageDays),
  ]
}

const chainColumns: ColumnDef<ChainRow>[] = [
  {
    id: 'source',
    header: () => t`Origem`,
    cell: ({ row }) =>
      row.original.jobId ? (
        <Link
          to="/dashboard/jobs/$id"
          params={{ id: String(row.original.jobId) }}
          tabIndex={-1}
          onClick={(event) => event.stopPropagation()}
          className="text-link hover:underline"
        >
          {chainOriginLabel(row.original)}
        </Link>
      ) : (
        <span className="text-muted-foreground">
          {labelOf(NC_TYPE_LABELS, row.original.type)}
        </span>
      ),
  },
  {
    accessorKey: 'ncNumber',
    header: () => t`NC`,
    cell: ({ row }) => (
      <span className="flex items-center gap-2">
        <Link
          to="/dashboard/nc/$id"
          params={{ id: String(row.original.id) }}
          tabIndex={-1}
          className="font-medium font-mono hover:underline"
        >
          {row.original.ncNumber}
        </Link>
        <NcStatusBadge nc={row.original} />
      </span>
    ),
  },
  {
    accessorKey: 'disposition',
    header: () => t`Disposição`,
    cell: ({ row }) =>
      row.original.disposition ? (
        labelOf(NC_DISPOSITION_LABELS, row.original.disposition)
      ) : (
        <span className="text-muted-foreground">{t`Aguardando`}</span>
      ),
  },
  {
    id: 'capa',
    header: () => t`CAPA`,
    cell: ({ row }) => {
      const capa = row.original.capa
      if (!capa) {
        return row.original.capaId ? (
          <Link
            to="/dashboard/capa/$id"
            params={{ id: String(row.original.capaId) }}
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
            className="text-link hover:underline"
          >
            {t`CAPA vinculada`}
          </Link>
        ) : (
          <EmptyValue />
        )
      }
      return (
        <span className="flex items-center gap-2">
          <Link
            to="/dashboard/capa/$id"
            params={{ id: String(capa.id) }}
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
            className="font-mono text-link hover:underline"
          >
            {capa.capaNumber}
          </Link>
          <CapaStatusBadge status={capa.status} />
        </span>
      )
    },
  },
  {
    id: 'effectiveness',
    header: () => t`Eficácia`,
    cell: ({ row }) => {
      const capa = row.original.capa
      if (!capa) return <EmptyValue />
      if (capa.verifiedAt && capa.effectivenessConfirmed) {
        return <StatusBadge tone="ok">{t`Eficaz`}</StatusBadge>
      }
      if (capa.effectivenessConfirmed === false) {
        return <StatusBadge tone="critical">{t`Não eficaz`}</StatusBadge>
      }
      return <span className="text-muted-foreground">{t`Aguardando`}</span>
    },
  },
  {
    accessorKey: 'ageDays',
    header: () => t`Idade`,
    meta: { numeric: true },
    cell: ({ row }) => formatAgeDays(row.original.ageDays),
  },
]
