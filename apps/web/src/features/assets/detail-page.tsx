import { isWeighingScaleAssetType } from '@calibra-facil/shared/mass-units'
import { clientRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert02Icon,
  Calendar03Icon,
  Edit02Icon,
  UserIcon,
} from '@hugeicons/core-free-icons'

import {
  useAssetAuditLogData,
  useAssetDetailData,
} from '@/features/assets/queries'
import {
  buildAssetCalibrationStatus,
  formatDate,
} from '@/features/assets/detail-model'
import { ASSET_STATUS } from '@calibra-facil/schemas/machines'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  AuditTimeline,
  buildAuditTimelineEvents,
} from '@/components/audit-timeline'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { InfoHint } from '@calibra-facil/ui/instrument-panel'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { SpecificationsDisplay } from '@/components/specifications-display'
import {
  ECCENTRICITY_INDICATOR_SPEC_KEY,
  EccentricityIndicator,
  isEccentricityIndicatorPosition,
} from '@/components/eccentricity-indicator'
import { assetFamilyIcon } from '@/shared/asset-family-icon'

function pluralDays(count: number): string {
  return count === 1 ? 'dia' : 'dias'
}

export function AssetDetailPage({ id }: { id: string }) {
  const { data: asset, isLoading, error } = useAssetDetailData(id)
  // Audit log for ISO 17025 compliance (Clause 8.4)
  const { data: auditLogData } = useAssetAuditLogData(id)

  if (isLoading) {
    return <AssetDetailSkeleton />
  }

  if (error || !asset) {
    return (
      <PageContainer>
        <PageHeader
          back={{ label: 'Ativos', render: <Link to="/dashboard/assets" /> }}
          title="Ativo"
        />
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar o ativo.</AlertTitle>
          <AlertDescription>
            {error?.message ?? 'Ativo não encontrado.'}
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  const specifications = asset.specifications ?? null
  const definition = asset.assetTypeDefinition ?? null
  const visibleDefinition =
    definition?.filter(
      (field) => field.key !== ECCENTRICITY_INDICATOR_SPEC_KEY,
    ) ?? null
  const hasSpecs = Boolean(visibleDefinition && visibleDefinition.length > 0)
  const selectedIndicatorPosition = isEccentricityIndicatorPosition(
    specifications?.[ECCENTRICITY_INDICATOR_SPEC_KEY],
  )
    ? specifications?.[ECCENTRICITY_INDICATOR_SPEC_KEY]
    : null
  const showEccentricityIndicator = isWeighingScaleAssetType({
    name: asset.assetTypeName,
    slug: asset.assetTypeSlug,
  })

  const calibration = buildAssetCalibrationStatus(asset)
  const assetStatus = ASSET_STATUS.parse(asset.status) ?? 'ACTIVE'
  const days = calibration.daysUntilNext
  const familyIcon = assetFamilyIcon(asset.assetTypeSlug ?? asset.assetTypeName)

  const nextHint =
    days === null
      ? calibration.level === 'retired'
        ? 'descartado'
        : 'aguardando definição do cliente'
      : days < 0
        ? `há ${Math.abs(days)} ${pluralDays(Math.abs(days))}`
        : days === 0
          ? 'hoje'
          : `em ${days} ${pluralDays(days)}`

  const auditEvents = auditLogData?.data?.length
    ? buildAuditTimelineEvents(auditLogData.data)
    : []

  const customerLink = (
    <Link
      to="/dashboard/clients/$id"
      params={{
        id: clientRouteId({
          name: asset.customerName,
          taxId: asset.customerTaxId,
        }),
      }}
      className="underline-offset-4 hover:text-foreground hover:underline"
    >
      {asset.customerName}
    </Link>
  )
  const editLink = <Link to="/dashboard/assets/$id/edit" params={{ id }} />

  return (
    <PageContainer>
      <PageHeader
        back={{ label: 'Ativos', render: <Link to="/dashboard/assets" /> }}
        media={
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-primary">
            <HugeiconsIcon icon={familyIcon} className="size-6" />
          </span>
        }
        title={asset.name}
        titleAdornment={
          <>
            <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium font-mono text-muted-foreground text-xs tabular-nums">
              {asset.tag}
            </span>
            <StatusBadge tone={ASSET_STATUS.tone(assetStatus)}>
              {ASSET_STATUS.label(assetStatus)}
            </StatusBadge>
          </>
        }
        meta={[
          { icon: UserIcon, label: customerLink },
          { label: asset.assetTypeName },
        ]}
        primaryAction={
          <Button render={editLink}>
            <HugeiconsIcon icon={Edit02Icon} />
            Editar ativo
          </Button>
        }
      />

      <StatStrip columns={2} aria-label="Situação da calibração">
        <SignalTile
          icon={Calendar03Icon}
          label="Próxima calibração"
          value={formatDate(asset.nextCalibrationDate)}
          hint={nextHint}
          tone={calibration.tone}
        />
        <SignalTile
          icon={CalibrationIcon}
          label="Última calibração"
          value={formatDate(asset.lastCalibrationDate)}
          hint="registrada"
        />
      </StatStrip>

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {calibration.level === 'overdue' ||
          calibration.level === 'due_soon' ? (
            <Alert
              variant={calibration.level === 'overdue' ? 'error' : 'warning'}
            >
              <HugeiconsIcon icon={Alert02Icon} />
              <AlertTitle>{calibration.label}</AlertTitle>
              <AlertDescription>{calibration.description}</AlertDescription>
              {asset.status !== 'SCRAPPED' && asset.customerId ? (
                <AlertAction>
                  <Button
                    variant="outline"
                    size="sm"
                    render={
                      <Link
                        to="/dashboard/jobs/new"
                        search={{
                          customerId: asset.customerId,
                          assetId: asset.id,
                        }}
                      />
                    }
                  >
                    <HugeiconsIcon icon={CalibrationIcon} />
                    Nova calibração
                  </Button>
                </AlertAction>
              ) : null}
            </Alert>
          ) : null}

          {hasSpecs || showEccentricityIndicator ? (
            <DetailsSection title="Especificações técnicas">
              <div className="rounded-xl border bg-card p-4 shadow-xs/5">
                {hasSpecs ? (
                  <SpecificationsDisplay
                    definition={visibleDefinition ?? []}
                    specifications={specifications}
                    activeMassUnit={asset.baseMeasurementUnit ?? null}
                  />
                ) : null}
                {showEccentricityIndicator ? (
                  <EccentricityIndicator
                    value={selectedIndicatorPosition}
                    readOnly
                    className={hasSpecs ? 'mt-5' : 'border-t-0 pt-0'}
                  />
                ) : null}
              </div>
            </DetailsSection>
          ) : null}

          {asset.comments ? (
            <DetailsSection title="Observações">
              <p className="whitespace-pre-wrap text-pretty rounded-xl border bg-card p-4 text-muted-foreground text-sm leading-6 shadow-xs/5">
                {asset.comments}
              </p>
            </DetailsSection>
          ) : null}

          {auditEvents.length > 0 ? (
            <DetailsSection title="Histórico de alterações">
              <div className="rounded-xl border bg-card p-4 shadow-xs/5">
                <AuditTimeline events={auditEvents} showCard={false} />
              </div>
            </DetailsSection>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection
            title="Detalhes"
            action={
              <Button variant="ghost" size="xs" render={editLink}>
                Editar
              </Button>
            }
          >
            <DetailsList>
              <DetailsItem label="Cliente" icon={UserIcon}>
                {customerLink}
              </DetailsItem>
              <DetailsItem label="Tipo" icon={familyIcon}>
                {asset.assetTypeName}
              </DetailsItem>
              <DetailsItem label="Nº de série" mono>
                {asset.serialNumber}
              </DetailsItem>
              <DetailsItem label="Fabricante">{asset.manufacturer}</DetailsItem>
              <DetailsItem label="Modelo">{asset.model}</DetailsItem>
              {asset.baseMeasurementUnit ? (
                <DetailsItem label="Unidade base" mono>
                  {asset.baseMeasurementUnit}
                </DetailsItem>
              ) : null}
              <DetailsItem label="Última calibração" mono>
                {formatDate(asset.lastCalibrationDate)}
              </DetailsItem>
              <DetailsItem
                label={
                  <span className="inline-flex items-center gap-1">
                    Próxima
                    <InfoHint label="Sobre a próxima calibração">
                      A periodicidade de calibração é definida pelo cliente no
                      portal. O laboratório não atribui periodicidade; a data é
                      exibida aqui somente para consulta.
                    </InfoHint>
                  </span>
                }
                mono
              >
                {formatDate(asset.nextCalibrationDate)}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>
        </aside>
      </div>
    </PageContainer>
  )
}

function AssetDetailSkeleton() {
  return (
    <PageContainer aria-busy="true">
      <div className="flex items-start gap-3">
        <Skeleton className="size-10 rounded-xl" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
      </div>
      <Skeleton className="h-24 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </PageContainer>
  )
}
