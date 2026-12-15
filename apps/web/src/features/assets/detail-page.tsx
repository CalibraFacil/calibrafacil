import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useState } from 'react'
import { JOB_STATUS } from '@calibra-facil/schemas'
import { isWeighingScaleAssetType } from '@calibra-facil/shared/mass-units'
import { formatInstant } from '@calibra-facil/shared/format'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PencilIcon, TriangleAlertIcon } from 'lucide-react'
import type { AssetStatus } from '@calibra-facil/schemas/machines'
import { Button } from '@calibra-facil/ui/button'
import { toast } from '@calibra-facil/ui/toast-facade'

import {
  useAssetAuditLogData,
  useAssetCustomerOotEventsData,
  useAssetDetailData,
  useAssetJobsData,
  useAssetServiceOrdersData,
  useInstrumentCatalogModel,
} from '@/features/assets/queries'
import { assetKeys } from '@/features/assets/keys'
import { APPROVAL_SPEC_KEY } from '@/features/assets/catalog-form'
import {
  CatalogModelProperty,
  ModelApprovalProperty,
} from '@/features/assets/components/model-approval-property'
import { RecordHistory } from '@/components/record/record-history'
import {
  LegalVerificationProperty,
  ModelApprovalsProperty,
} from '@/features/assets/components/legal-metrology-properties'
import { useLabCountry } from '@/hooks/use-lab-country'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { calibraApi } from '@/utils/api'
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
  AssetPropertyRows,
  AssetSpecificationRows,
  AssetTitle,
  AssetTopBar,
  assetRecordActions,
  type AssetStatusEdit,
} from '@/features/assets/components/asset-record-header'
import {
  AssetOotEvents,
  type OotEventsState,
} from '@/features/assets/components/asset-oot-events'
import { AssetCalibrationHistory } from '@/features/assets/components/asset-calibration-history'
import { RecordServiceOrdersTable } from '@/features/assets/components/record-service-orders-table'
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
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  ECCENTRICITY_INDICATOR_SPEC_KEY,
  EccentricityIndicator,
  isEccentricityIndicatorPosition,
} from '@/components/eccentricity-indicator'

export function AssetDetailPage({ id }: { id: string }) {
  const navigate = useNavigate()
  const can = usePeekCan()
  const { data: asset, isLoading, error } = useAssetDetailData(id)
  const { data: auditLogData } = useAssetAuditLogData(id)
  const [historyPage, setHistoryPage] = useState(1)
  const [filter, setFilter] = useState<AssetTimelineFilter>('all')

  const assetId = asset?.id
  const jobsQuery = useAssetJobsData({ assetId, page: historyPage })
  const firstJobsQuery = useAssetJobsData({ assetId, page: 1 })
  const ordersQuery = useAssetServiceOrdersData(assetId)
  const ootQuery = useAssetCustomerOotEventsData(asset?.customerId)
  const queryClient = useQueryClient()
  const canEdit = can({ equipment: ['update'] })
  const updateAvailability = useOperationAvailability('assets', 'update')
  const labCountry = useLabCountry()
  const inmetroEnabled = labCountry.isModuleEnabled('inmetro')
  const catalogAvailability = useOperationAvailability(
    'instrumentCatalog',
    'model',
  )
  const catalogModel = useInstrumentCatalogModel(
    asset?.modelId ?? null,
    catalogAvailability.available,
  )
  const updateStatus = useMutation({
    mutationFn: (status: AssetStatus) =>
      calibraApi.assets.update({ params: { id }, body: { status } }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: assetKeys.detail(id) }),
        queryClient.invalidateQueries({ queryKey: assetKeys.auditLog(id) }),
        queryClient.invalidateQueries({ queryKey: assetKeys.all }),
      ])
      toast.success(t`Situação atualizada`)
    },
    onError: (error) => {
      toast.error(error.message || t`Não foi possível mudar a situação.`)
    },
  })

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
  const customerRouteId = asset.customerPublicId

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
  const indicator = asset.specifications?.[ECCENTRICITY_INDICATOR_SPEC_KEY]
  const indicatorPosition = isEccentricityIndicatorPosition(indicator)
    ? indicator
    : null
  const showEccentricityIndicator = isWeighingScaleAssetType({
    name: asset.assetTypeName,
    slug: asset.assetTypeSlug,
  })

  const statusEdit: AssetStatusEdit | null = canEdit
    ? {
        ...(updateAvailability.available
          ? {}
          : { disabledReason: updateAvailability.message }),
        onChange: (status) => updateStatus.mutate(status),
      }
    : null
  const specDefinition = (asset.assetTypeDefinition ?? []).filter(
    (field) =>
      field.key !== ECCENTRICITY_INDICATOR_SPEC_KEY &&
      field.key !== APPROVAL_SPEC_KEY,
  )
  const takesApproval =
    (asset.assetTypeDefinition ?? []).some(
      (field) => field.key === APPROVAL_SPEC_KEY,
    ) || asset.metrologyRegime === 'LEGAL'
  const approval = asset.specifications?.[APPROVAL_SPEC_KEY]
  const allEvents = cut.kept.map((entry) => entry.event)

  return (
    <RecordLayout
      topBar={
        <AssetTopBar
          asset={asset}
          primaryId={primary?.id}
          actions={assetRecordActions({
            asset,
            routeId: id,
            primary,
            secondary,
            navigate,
            extraActions: [
              registerNcAction(
                { kind: 'asset', id: asset.id, code: asset.tag },
                { navigate, can },
              ),
            ],
          })}
        />
      }
      header={<AssetTitle asset={asset} />}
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
                    publicId: openJob.publicId,
                    statusLabel: JOB_STATUS.label(openJob.status),
                  }
                : null
            }
          />
          <AssetPropertyRows
            asset={asset}
            routeId={id}
            canEdit={canEdit}
            statusEdit={statusEdit}
          >
            <CatalogModelProperty option={catalogModel.data ?? null} />
            {takesApproval && inmetroEnabled ? (
              <ModelApprovalProperty
                approval={typeof approval === 'string' ? approval : null}
                legal={asset.metrologyRegime === 'LEGAL'}
                assetPublicId={id}
                canEdit={canEdit}
                catalogApproval={catalogModel.data?.approval ?? null}
              />
            ) : null}
            {takesApproval && !inmetroEnabled ? (
              <ModelApprovalsProperty
                asset={asset}
                country={labCountry.country}
                canEdit={canEdit}
              />
            ) : null}
            {inmetroEnabled ? null : (
              <LegalVerificationProperty asset={asset} />
            )}
          </AssetPropertyRows>
          {specDefinition.length > 0 ? (
            <AssetSpecificationRows
              definition={specDefinition}
              specifications={asset.specifications ?? null}
              activeMassUnit={asset.baseMeasurementUnit ?? null}
              edit={
                canEdit ? (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t`Editar especificações`}
                    render={
                      <Link to="/dashboard/assets/$id/edit" params={{ id }} />
                    }
                  >
                    <PencilIcon />
                  </Button>
                ) : null
              }
            />
          ) : null}
        </>
      }
      phoneBar
    >
      <RecordSection
        title={
          jobsTotal ? (
            <>
              {t`Calibrações`}
              <span className="ms-2 font-normal text-muted-foreground text-sm tabular-nums">
                {jobsTotal}
              </span>
            </>
          ) : (
            t`Calibrações`
          )
        }
      >
        {jobsQuery.data && jobsTotal === 0 ? (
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
        <p
          className="-mt-3 text-muted-foreground text-sm"
          data-slot="record-empty-note"
        >
          {quietLine}
        </p>
      ) : null}

      {showEccentricityIndicator && indicatorPosition ? (
        <RecordSection title={t`Indicador de excentricidade`}>
          <EccentricityIndicator
            value={indicatorPosition}
            readOnly
            className="border-t-0 pt-0"
          />
        </RecordSection>
      ) : null}

      {asset.comments ? (
        <RecordSection title={t`Observações`}>
          <p className="max-w-3xl whitespace-pre-wrap text-pretty text-sm leading-6">
            {asset.comments}
          </p>
        </RecordSection>
      ) : null}

      <RecordHistory
        recordType="asset"
        recordId={asset.id}
        code={asset.tag}
        label={t`Atividade do instrumento`}
        events={events}
        allEvents={allEvents}
        showComments={filter === 'all'}
        toolbar={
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
        }
        empty={
          filter === 'all'
            ? timelineCutoff === null
              ? t`Nenhum evento registrado.`
              : t`Nenhum evento no período mostrado.`
            : timelineCutoff === null
              ? t`Nenhum evento deste tipo registrado.`
              : t`Nenhum evento deste tipo no período mostrado.`
        }
        footnote={
          <ActivityFootnotes
            cutoff={timelineCutoff}
            ootFailed={oot.state === 'error'}
            onRetryOot={() => void ootQuery.refetch()}
          />
        }
      />
    </RecordLayout>
  )
}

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
