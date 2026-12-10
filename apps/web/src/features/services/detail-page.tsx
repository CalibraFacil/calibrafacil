import { methodRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert02Icon,
  Clock01Icon,
  DollarCircleIcon,
  Edit02Icon,
} from '@hugeicons/core-free-icons'

import {
  useServiceAuditLogData,
  useServiceDetailData,
} from '@/features/services/queries'
import type { ServiceDetail } from '@/features/services/types'
import { ServiceStatusBadge } from '@/features/services/components/columns'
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
import {
  CalibrationIcon,
  CalibrationMethodIcon,
} from '@calibra-facil/ui/metrology-icons'
import { MethodStatusBadge } from '@/features/methods/components/method-status-badge'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { formatPrice } from '@calibra-facil/shared/format'

function getMethodRouteParam(service: ServiceDetail): string {
  if (service.methodId && service.methodName && service.methodVersion) {
    return methodRouteId({
      name: service.methodName,
      version: service.methodVersion,
    })
  }
  return String(service.methodId)
}

function tatLabel(tat: number | null) {
  if (tat === null) return null
  return `${tat} ${tat === 1 ? 'dia útil' : 'dias úteis'}`
}

export function ServiceDetailPage({ id }: { id: string }) {
  const { data: service, isLoading, error } = useServiceDetailData(id)
  const { data: auditLogData } = useServiceAuditLogData(id)

  if (isLoading) {
    return <ServiceDetailSkeleton />
  }

  if (error || !service) {
    return (
      <PageContainer>
        <PageHeader
          back={{
            label: 'Catálogo de serviços',
            render: <Link to="/dashboard/services" />,
          }}
          title="Serviço"
        />
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>
            {error
              ? 'Não foi possível carregar o serviço.'
              : 'Serviço não encontrado.'}
          </AlertTitle>
          {error ? <AlertDescription>{error.message}</AlertDescription> : null}
        </Alert>
      </PageContainer>
    )
  }

  const auditEvents = auditLogData?.data?.length
    ? buildAuditTimelineEvents(auditLogData.data)
    : []

  const editLink = <Link to="/dashboard/services/$id/edit" params={{ id }} />

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: 'Catálogo de serviços',
          render: <Link to="/dashboard/services" />,
        }}
        media={
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-primary">
            <HugeiconsIcon icon={CalibrationIcon} className="size-5" />
          </span>
        }
        title={service.name}
        titleAdornment={<ServiceStatusBadge isActive={service.isActive} />}
        description={service.description}
        primaryAction={
          <Button render={editLink}>
            <HugeiconsIcon icon={Edit02Icon} />
            Editar
          </Button>
        }
      />

      <StatStrip columns={3} aria-label="Condições do serviço">
        <SignalTile
          icon={DollarCircleIcon}
          label="Preço"
          value={
            service.price === null
              ? 'Sob consulta'
              : formatPrice(service.price, service.currency)
          }
          hint="valor de referência"
        />
        <SignalTile
          icon={Clock01Icon}
          label="Prazo"
          value={service.tat === null ? '—' : String(service.tat)}
          hint={
            service.tat === null
              ? 'não definido'
              : service.tat === 1
                ? 'dia útil'
                : 'dias úteis'
          }
        />
        <SignalTile
          icon={CalibrationMethodIcon}
          label="Método"
          value={service.methodVersion ? `v${service.methodVersion}` : '—'}
          hint={service.methodId ? 'vinculado' : 'sem vínculo'}
          tone={service.methodId ? 'neutral' : 'warning'}
        />
      </StatStrip>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          {service.methodId ? (
            <DetailsSection title="Método de calibração">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 shadow-xs/5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                  <HugeiconsIcon icon={CalibrationMethodIcon} />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    to="/dashboard/methods/$id"
                    params={{ id: getMethodRouteParam(service) }}
                    className="font-medium text-sm underline-offset-4 hover:underline"
                  >
                    {service.methodName}
                  </Link>
                  <p className="text-muted-foreground text-xs tabular-nums">
                    {service.methodVersion
                      ? `Versão ${service.methodVersion}`
                      : 'Sem versão'}
                  </p>
                </div>
                <MethodStatusBadge status={service.methodStatus} />
              </div>
            </DetailsSection>
          ) : (
            <Alert variant="warning">
              <HugeiconsIcon icon={Alert02Icon} />
              <AlertTitle>Serviço sem método vinculado</AlertTitle>
              <AlertDescription>
                Vincular um método permite cálculo automatizado de incerteza e
                geração de certificados padronizados.
              </AlertDescription>
              <AlertAction>
                <Button variant="outline" size="sm" render={editLink}>
                  Vincular método
                </Button>
              </AlertAction>
            </Alert>
          )}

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
              <DetailsItem label="Disponibilidade">
                {service.isActive ? 'No catálogo' : 'Fora do catálogo'}
              </DetailsItem>
              <DetailsItem label="Tipo de instrumento">
                {service.assetTypeName ?? 'Qualquer instrumento'}
              </DetailsItem>
              <DetailsItem label="Preço" mono>
                {service.price === null
                  ? null
                  : formatPrice(service.price, service.currency)}
              </DetailsItem>
              <DetailsItem label="Prazo" mono>
                {tatLabel(service.tat)}
              </DetailsItem>
              <DetailsItem label="Moeda" mono>
                {service.currency || 'BRL'}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>
        </aside>
      </div>
    </PageContainer>
  )
}

function ServiceDetailSkeleton() {
  return (
    <PageContainer aria-busy="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-24 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-44 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </PageContainer>
  )
}
