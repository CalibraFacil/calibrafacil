import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useState } from 'react'
import { JOB_STATUS } from '@calibra-facil/schemas'
import { isWeighingScaleAssetType } from '@calibra-facil/shared/mass-units'
import { formatInstant } from '@calibra-facil/shared/format'
import { clientRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
import { TriangleAlertIcon } from 'lucide-react'

import {
  useAssetAuditLogData,
  useAssetCustomerOotEventsData,
  useAssetDetailData,
  useAssetJobsData,
  useAssetServiceOrdersData,
} from '@/features/assets/queries'
import {
  ASSET_TIMELINE_FILTERS,
  assetOpenCalibration,
  assetPrimaryCommand,
  assetSecondaryCommands,
  buildAssetTimeline,
  filterAssetTimeline,
  type AssetTimelineFilter,
} from '@/features/assets/record-model'
import {
  AssetNextActionCard,
  AssetProperties,
  AssetRecordHeader,
} from '@/features/assets/components/asset-record-header'
import {
  AssetOotEvents,
  type OotEventsState,
} from '@/features/assets/components/asset-oot-events'
import { AssetCalibrationHistory } from '@/features/assets/components/asset-calibration-history'
import { RecordServiceOrdersTable } from '@/features/assets/components/record-service-orders-table'
import type { AssetDetail } from '@/features/assets/types'
import { usePeekCan } from '@/components/list/peek-access'
import { registerNcAction } from '@/features/quality/register-nc-action'
import {
  cutTimelineAt,
  timelineCoverageCutoff,
} from '@/components/record/partial-pages'
import { InlineLoadError } from '@/components/record/inline-load-error'
import { RecordLayout } from '@/components/record/record-layout'
import { RecordSection } from '@/components/record/record-section'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Timeline } from '@calibra-facil/ui/record-timeline'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SpecificationsDisplay } from '@/components/specifications-display'
import {
  ECCENTRICITY_INDICATOR_SPEC_KEY,
  EccentricityIndicator,
  isEccentricityIndicatorPosition,
} from '@/components/eccentricity-indicator'

/**
 * The instrument record (direction B, identity object): the header, then the
 * evidence (its calibrations, its out-of-tolerance events, its service
 * orders, its specifications, the activity last) beside the rail (when it
 * falls due and how to start its next calibration, then its properties).
 * One scroll: no tabs, each fact once.
 */
export function AssetDetailPage({ id }: { id: string }) {
  const navigate = useNavigate()
  const can = usePeekCan()
  const { data: asset, isLoading, error } = useAssetDetailData(id)
  const { data: auditLogData } = useAssetAuditLogData(id)
  const [historyPage, setHistoryPage] = useState(1)
  const [filter, setFilter] = useState<AssetTimelineFilter>('all')

  const assetId = asset?.id
  const jobsQuery = useAssetJobsData({ assetId, page: historyPage })
  // The first page feeds the activity, whatever page the history shows.
  const firstJobsQuery = useAssetJobsData({ assetId, page: 1 })
  const ordersQuery = useAssetServiceOrdersData(assetId)
  const ootQuery = useAssetCustomerOotEventsData(asset?.customerId)

  if (isLoading) {
    return <AssetDetailSkeleton />
  }

  if (error || !asset) {
    return (
      <PageContainer>
        <PageHeader
          back={{
            label: t`Instrumentos`,
            render: <Link to="/dashboard/assets" />,
          }}
          title={t`Instrumento`}
        />
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar o instrumento.`}</AlertTitle>
          <AlertDescription>
            {error?.message ?? t`Instrumento não encontrado.`}
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  const primary = assetPrimaryCommand(can, asset)
  const secondary = assetSecondaryCommands(can, asset, primary)
  const customerRouteId = clientRouteId({
    name: asset.customerName,
    taxId: asset.customerTaxId,
  })

  const firstPage = firstJobsQuery.data
  const recentJobs = firstPage?.data ?? []
  const orders = ordersQuery.data?.data ?? []
  const ordersTotal = ordersQuery.data?.pagination.total
  const shownOrders = orders.length
  const assetOot = (ootQuery.data?.data ?? []).filter(
    (event) => event.assetId === asset.id,
  )
  const timeline = buildAssetTimeline({
    auditLog: auditLogData?.data ?? [],
    jobs: recentJobs,
    serviceOrders: orders,
    ootEvents: assetOot,
    assetId: asset.id,
  })
  // Calibrations and service orders arrive as their latest page; past the
  // oldest date both still cover, the activity would show a false gap.
  const timelineCutoff = timelineCoverageCutoff([
    {
      dates: recentJobs.map((job) => job.createdAt),
      complete: recentJobs.length >= (firstPage?.pagination.total ?? 0),
    },
    {
      dates: orders.map((order) => order.openedAt),
      complete: orders.length >= (ordersTotal ?? 0),
    },
  ])
  const cut = cutTimelineAt(timeline, (entry) => entry.event.at, timelineCutoff)
  const events = filterAssetTimeline(cut.kept, filter)
  const oot: OotEventsState =
    ootQuery.isError && !ootQuery.data
      ? { state: 'error', retry: () => void ootQuery.refetch() }
      : ootQuery.data
        ? { state: 'ready', events: assetOot }
        : { state: 'loading' }
  const jobsTotal = jobsQuery.data?.pagination.total
  const openJob = assetOpenCalibration(recentJobs)
  const noOrders = Boolean(ordersQuery.data) && ordersTotal === 0
  const noOot = oot.state === 'ready' && oot.events.length === 0
  const quietLine = emptyAssetSectionsLine({ noOot, noOrders })

  return (
    <RecordLayout
      header={
        <AssetRecordHeader
          asset={asset}
          routeId={id}
          primary={primary}
          secondary={secondary}
          extraActions={[
            registerNcAction(
              { kind: 'asset', id: asset.id, code: asset.tag },
              { navigate, can },
            ),
          ]}
        />
      }
      rail={
        <>
          <AssetNextActionCard
            asset={asset}
            primary={primary}
            secondary={secondary}
            openCalibration={
              openJob
                ? {
                    jobId: openJob.jobId,
                    statusLabel: JOB_STATUS.label(openJob.status),
                  }
                : null
            }
          />
          <AssetProperties asset={asset} />
        </>
      }
      phoneBar
    >
      <RecordSection title={t`Calibrações`}>
        {jobsQuery.data && jobsTotal === 0 ? (
          // The rail's card starts the first one: no second command here.
          <p className="text-muted-foreground text-sm">
            {t`Nenhuma calibração registrada para este instrumento.`}
          </p>
        ) : (
          <AssetCalibrationHistory
            jobs={jobsQuery.data?.data ?? []}
            total={jobsTotal ?? 0}
            page={historyPage}
            onPageChange={setHistoryPage}
            isLoading={jobsQuery.isLoading}
            error={jobsQuery.error}
          />
        )}
      </RecordSection>

      <AssetOotEvents oot={oot} customerRouteId={customerRouteId} />

      {noOrders ? null : (
        <RecordSection
          title={t`Ordens de serviço`}
          description={
            ordersTotal !== undefined && orders.length < ordersTotal
              ? t`As ${shownOrders} mais recentes de ${ordersTotal}.`
              : undefined
          }
        >
          <RecordServiceOrdersTable
            orders={orders}
            isLoading={ordersQuery.isLoading}
            error={ordersQuery.error}
            label={t`Ordens de serviço do instrumento`}
          />
        </RecordSection>
      )}

      {quietLine ? (
        // An empty section is not a section: one quiet line says what is not there.
        <p
          className="-mt-3 text-muted-foreground text-sm"
          data-slot="record-empty-note"
        >
          {quietLine}
        </p>
      ) : null}

      <AssetSpecifications asset={asset} />

      {asset.comments ? (
        <RecordSection title={t`Observações`}>
          <p className="max-w-3xl whitespace-pre-wrap text-pretty text-sm leading-6">
            {asset.comments}
          </p>
        </RecordSection>
      ) : null}

      <RecordSection title={t`Atividade`}>
        {/* Under the title, not beside it: four options do not fit a phone's header row. */}
        <div className="min-w-0 max-w-full overflow-x-auto">
          <SegmentedControl
            name="asset-timeline-filter"
            size="sm"
            value={filter}
            onValueChange={setFilter}
            options={ASSET_TIMELINE_FILTERS}
            aria-labelledby="asset-timeline-filter-label"
          />
          <span id="asset-timeline-filter-label" className="sr-only">
            {t`Filtrar eventos`}
          </span>
        </div>
        <Timeline
          label={t`Atividade do instrumento`}
          events={events}
          density="rows"
          empty={
            <p className="py-3 text-muted-foreground text-sm">
              {filter === 'all'
                ? timelineCutoff === null
                  ? t`Nenhum evento registrado.`
                  : t`Nenhum evento no período mostrado.`
                : timelineCutoff === null
                  ? t`Nenhum evento deste tipo registrado.`
                  : t`Nenhum evento deste tipo no período mostrado.`}
            </p>
          }
        />
        <ActivityFootnotes
          cutoff={timelineCutoff}
          ootFailed={oot.state === 'error'}
          onRetryOot={() => void ootQuery.refetch()}
        />
      </RecordSection>
    </RecordLayout>
  )
}

/**
 * The one line for the sections that have nothing in them (no out-of-tolerance
 * event, no open service order), or null when both have content.
 */
function emptyAssetSectionsLine({
  noOot,
  noOrders,
}: {
  noOot: boolean
  noOrders: boolean
}): string | null {
  if (noOot && noOrders) {
    return t`Sem eventos fora de tolerância · sem ordens de serviço abertas.`
  }
  if (noOot) return t`Sem eventos fora de tolerância.`
  if (noOrders) return t`Sem ordens de serviço abertas.`
  return null
}

/**
 * What the activity does not show: events older than the oldest date every
 * paged source still covers (they are in the lists above), and
 * out-of-tolerance events that failed to load.
 */
function ActivityFootnotes({
  cutoff,
  ootFailed,
  onRetryOot,
}: {
  cutoff: number | null
  ootFailed: boolean
  onRetryOot: () => void
}) {
  if (cutoff === null && !ootFailed) return null
  const cutoffDate =
    cutoff === null ? '' : formatInstant(new Date(cutoff).toISOString(), 'date')
  return (
    <div className="flex flex-col gap-1 text-muted-foreground text-xs">
      {cutoff === null ? null : (
        <p>
          <Trans>
            Mostrando desde <span className="tabular-nums">{cutoffDate}</span>.
            Eventos anteriores estão nas listas de calibrações e de ordens de
            serviço acima.
          </Trans>
        </p>
      )}
      {ootFailed ? (
        <p>
          <Trans>
            Eventos de fora de tolerância não incluídos:{' '}
            <InlineLoadError onRetry={onRetryOot} />
          </Trans>
        </p>
      ) : null}
    </div>
  )
}

/** The instrument's technical specifications (and the eccentricity indicator of a scale). */
function AssetSpecifications({ asset }: { asset: AssetDetail }) {
  const specifications = asset.specifications ?? null
  const visibleDefinition =
    asset.assetTypeDefinition?.filter(
      (field) => field.key !== ECCENTRICITY_INDICATOR_SPEC_KEY,
    ) ?? []
  const hasSpecs = visibleDefinition.length > 0
  const indicator = specifications?.[ECCENTRICITY_INDICATOR_SPEC_KEY]
  // A scale's indicator position, only when one was recorded: an empty
  // drawing says nothing.
  const position = isEccentricityIndicatorPosition(indicator) ? indicator : null
  const showEccentricityIndicator =
    position !== null &&
    isWeighingScaleAssetType({
      name: asset.assetTypeName,
      slug: asset.assetTypeSlug,
    })
  if (!hasSpecs && !showEccentricityIndicator) return null

  return (
    <RecordSection title={t`Especificações técnicas`}>
      {hasSpecs ? (
        <SpecificationsDisplay
          definition={visibleDefinition}
          specifications={specifications}
          activeMassUnit={asset.baseMeasurementUnit ?? null}
        />
      ) : null}
      {showEccentricityIndicator ? (
        <EccentricityIndicator
          value={position}
          readOnly
          className={hasSpecs ? 'mt-2' : 'border-t-0 pt-0'}
        />
      ) : null}
    </RecordSection>
  )
}

function AssetDetailSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <Skeleton className="h-5 w-28" />
      <Skeleton className="h-14 w-2/3" />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    </PageContainer>
  )
}
