import { methodRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link } from '@tanstack/react-router'
import {
  CircleDollarSignIcon,
  ClockIcon,
  PencilIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { plural, t } from '@lingui/core/macro'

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
import { DEFAULT_LAB_CURRENCY } from '@calibra-facil/shared/currency'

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
  return plural(tat, {
    0: '0 dias úteis',
    one: '# dia útil',
    other: '# dias úteis',
  })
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
            label: t`Catálogo de serviços`,
            render: <Link to="/dashboard/services" />,
          }}
          title={t`Serviço`}
        />
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>
            {error
              ? t`Não foi possível carregar o serviço.`
              : t`Serviço não encontrado.`}
          </AlertTitle>
          {error ? <AlertDescription>{error.message}</AlertDescription> : null}
        </Alert>
      </PageContainer>
    )
  }

  const auditEvents = auditLogData?.data?.length
    ? buildAuditTimelineEvents(auditLogData.data)
    : []

  const methodVersion = service.methodVersion
  const editLink = <Link to="/dashboard/services/$id/edit" params={{ id }} />

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Catálogo de serviços`,
          render: <Link to="/dashboard/services" />,
        }}
        media={
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-primary">
            <CalibrationIcon className="size-5" />
          </span>
        }
        title={service.name}
        titleAdornment={<ServiceStatusBadge isActive={service.isActive} />}
        description={service.description}
        primaryAction={
          <Button render={editLink}>
            <PencilIcon />
            {t`Editar`}
          </Button>
        }
      />

      <StatStrip columns={3} aria-label={t`Condições do serviço`}>
        <SignalTile
          icon={CircleDollarSignIcon}
          label={t`Preço`}
          value={
            service.price === null
              ? t`Sob consulta`
              : formatPrice(service.price, service.currency)
          }
          hint={t`valor de referência`}
        />
        <SignalTile
          icon={ClockIcon}
          label={t({ message: 'Prazo', context: 'service turnaround' })}
          value={service.tat === null ? '—' : String(service.tat)}
          hint={
            service.tat === null
              ? t`não definido`
              : service.tat === 1
                ? t`dia útil`
                : t`dias úteis`
          }
        />
        <SignalTile
          icon={CalibrationMethodIcon}
          label={t`Método`}
          value={service.methodVersion ? `v${service.methodVersion}` : '—'}
          hint={service.methodId ? t`vinculado` : t`sem vínculo`}
          tone={service.methodId ? 'neutral' : 'warning'}
        />
      </StatStrip>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          {service.methodId ? (
            <DetailsSection title={t`Método de calibração`}>
              <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 shadow-xs/5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                  <CalibrationMethodIcon />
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
                    {methodVersion ? t`Versão ${methodVersion}` : t`Sem versão`}
                  </p>
                </div>
                <MethodStatusBadge status={service.methodStatus} />
              </div>
            </DetailsSection>
          ) : (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>{t`Serviço sem método vinculado`}</AlertTitle>
              <AlertDescription>
                {t`Vincular um método permite cálculo automatizado de incerteza e geração de certificados padronizados.`}
              </AlertDescription>
              <AlertAction>
                <Button variant="outline" size="sm" render={editLink}>
                  {t`Vincular método`}
                </Button>
              </AlertAction>
            </Alert>
          )}

          {auditEvents.length > 0 ? (
            <DetailsSection title={t`Histórico de alterações`}>
              <div className="rounded-xl border bg-card p-4 shadow-xs/5">
                <AuditTimeline events={auditEvents} showCard={false} />
              </div>
            </DetailsSection>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection
            title={t`Detalhes`}
            action={
              <Button variant="ghost" size="xs" render={editLink}>
                {t`Editar`}
              </Button>
            }
          >
            <DetailsList>
              <DetailsItem label={t`Disponibilidade`}>
                {service.isActive ? t`No catálogo` : t`Fora do catálogo`}
              </DetailsItem>
              <DetailsItem label={t`Tipo de instrumento`}>
                {service.assetTypeName ?? t`Qualquer instrumento`}
              </DetailsItem>
              <DetailsItem label={t`Preço`} mono>
                {service.price === null
                  ? null
                  : formatPrice(service.price, service.currency)}
              </DetailsItem>
              <DetailsItem
                label={t({ message: 'Prazo', context: 'service turnaround' })}
                mono
              >
                {tatLabel(service.tat)}
              </DetailsItem>
              <DetailsItem label={t`Moeda`} mono>
                {service.currency || DEFAULT_LAB_CURRENCY}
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
