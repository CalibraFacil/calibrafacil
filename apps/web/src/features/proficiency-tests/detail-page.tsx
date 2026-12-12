import { Link } from '@tanstack/react-router'
import {
  CalendarDaysIcon,
  CircleCheckIcon,
  EyeIcon,
  PlusIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react'

import { PT_OVERALL_STATUS } from '@calibra-facil/schemas/machines'
import { formatInstant, formatNumber } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import {
  CorrectiveActionIcon,
  ProficiencyTestIcon,
} from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import {
  EventTimeline,
  type EventTimelineItem,
} from '@/components/event-timeline'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { StandardRecallCallout } from '@/features/spc/components/standard-recall-callout'
import { PtResultBadge } from '@/features/proficiency-tests/components/pt-columns'
import { RecordResultsSection } from '@/features/proficiency-tests/components/record-results-section'
import {
  usePtAuditLogData,
  usePtDetailData,
} from '@/features/proficiency-tests/queries'
import {
  PT_ACTIVITY_TYPE_LABELS,
  SCORE_TYPE_LABELS,
  type PtResultPoint,
} from '@/features/proficiency-tests/types'
import {
  formatLabResult,
  formatReferenceResult,
} from '@/features/proficiency-tests/result-format'
import { IconTile } from '@/shared/icon-tile'
import { RecordSection, RecordText } from '@/shared/record-section'

const AUDIT_ACTIONS: Record<
  string,
  { label: string; icon: EventTimelineItem['icon'] }
> = {
  create: { label: 'Ensaio registrado', icon: PlusIcon },
  update: { label: 'Registro atualizado', icon: EyeIcon },
  record_results: {
    label: 'Resultados registrados',
    icon: CircleCheckIcon,
  },
  escalate: { label: 'Escalada para CAPA', icon: CorrectiveActionIcon },
  delete: { label: 'Registro removido', icon: Trash2Icon },
}

export function ProficiencyTestDetailPage({ id }: { id: string }) {
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const {
    data: pt,
    isLoading,
    error,
    refetch,
  } = usePtDetailData({ id, enabled: !cloudOnlyUnavailable })
  const { data: auditLog } = usePtAuditLogData({
    id,
    enabled: !cloudOnlyUnavailable,
  })

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState title="Ensaio de proficiência indisponível offline" />
    )
  }

  if (isLoading) return <DetailSkeleton />

  if (error || !pt) {
    return (
      <PageContainer>
        <PageHeader
          title="Ensaio de proficiência"
          back={{
            label: 'Ensaios de proficiência',
            render: <Link to="/dashboard/proficiency-tests" />,
          }}
        />
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar o ensaio</AlertTitle>
          <AlertDescription>
            {error?.message ??
              'Ele pode ter sido removido ou você não tem acesso a ele.'}
          </AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const results = pt.results ?? []
  // A point's content is its key; a point repeated verbatim gets its n-th
  // occurrence appended, so two identical rows never collide.
  const seen = new Map<string, number>()
  const resultKeys = new Map(
    results.map((point): [PtResultPoint, string] => {
      const base = `${point.label}|${point.scoreType}|${point.labValue}|${point.refValue}`
      const occurrence = (seen.get(base) ?? 0) + 1
      seen.set(base, occurrence)
      return [point, `${base}|${occurrence}`]
    }),
  )
  const isUnsatisfactory = pt.overallStatus === 'unsatisfactory'

  const meta: PageMetaItem[] = [
    {
      label: `${pt.provider}${pt.providerAccreditation ? ` · ${pt.providerAccreditation}` : ''}`,
    },
    {
      label: `Participação em ${formatInstant(pt.participationDate, 'date')}`,
      icon: CalendarDaysIcon,
    },
    pt.resultReportedAt
      ? { label: `Relatório em ${formatInstant(pt.resultReportedAt, 'date')}` }
      : { label: 'Aguardando relatório final', tone: 'info' },
  ]

  const timeline: EventTimelineItem[] = (auditLog?.data ?? []).map((log) => {
    const known = AUDIT_ACTIONS[log.action]
    return {
      id: String(log.id),
      title: known?.label ?? log.action,
      timestamp: log.performedAt,
      description: log.reason,
      actor: log.performedByName ?? log.performedBy,
      icon: known?.icon ?? TriangleAlertIcon,
    }
  })

  return (
    <PageContainer width="wide">
      <PageHeader
        back={{
          label: 'Ensaios de proficiência',
          render: <Link to="/dashboard/proficiency-tests" />,
        }}
        media={<IconTile icon={ProficiencyTestIcon} />}
        title={<span className="font-mono">{pt.ptRound}</span>}
        titleAdornment={
          <>
            <PtResultBadge status={pt.overallStatus} />
            <Badge variant="outline">
              {PT_ACTIVITY_TYPE_LABELS[pt.activityType]}
            </Badge>
          </>
        }
        meta={meta}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {isUnsatisfactory && pt.capaId ? (
            <Alert variant="error">
              <AlertTitle>
                Resultado insatisfatório: ação corretiva aberta
              </AlertTitle>
              <AlertDescription>
                Uma CAPA foi aberta automaticamente para tratar o resultado.{' '}
                <Link
                  to="/dashboard/capa/$id"
                  params={{ id: String(pt.capaId) }}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  Abrir CAPA #{pt.capaId}
                </Link>
              </AlertDescription>
            </Alert>
          ) : null}

          {isUnsatisfactory && pt.standardId ? (
            <StandardRecallCallout
              standardId={pt.standardId}
              standardName={pt.standardName}
              message="Resultado insatisfatório: considere revisar os certificados emitidos com este padrão (recall de padrão)."
            />
          ) : null}

          <StatStrip columns={3} aria-label="Resumo do ensaio">
            <SignalTile
              label="Participação"
              value={formatInstant(pt.participationDate, 'date')}
            />
            <SignalTile
              label="Relatório do provedor"
              value={
                pt.resultReportedAt
                  ? formatInstant(pt.resultReportedAt, 'date')
                  : '—'
              }
              hint={pt.resultReportedAt ? undefined : 'ainda não recebido'}
            />
            <SignalTile
              label="Pontos avaliados"
              value={results.length}
              hint={
                results.length === 0 ? 'nenhum resultado lançado' : undefined
              }
            />
          </StatStrip>

          {results.length > 0 ? (
            <section
              aria-labelledby="pt-results"
              className="flex flex-col gap-3"
            >
              <div className="px-0.5">
                <h2 id="pt-results" className="font-medium text-sm">
                  Resultados avaliados
                </h2>
                <p className="mt-0.5 text-muted-foreground text-xs">
                  Escores calculados conforme a ISO 13528 a partir do relatório
                  do provedor.
                </p>
              </div>
              <div className="hidden md:block">
                <TableFrame label="Resultados avaliados" headerTint>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ponto</TableHead>
                      <TableHead numeric>Laboratório</TableHead>
                      <TableHead numeric>Referência</TableHead>
                      <TableHead>Unidade</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead numeric>Escore</TableHead>
                      <TableHead>Veredito</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {results.map((point) => (
                      <TableRow key={resultKeys.get(point)}>
                        <TableCell className="font-medium">
                          {point.label}
                        </TableCell>
                        <TableCell numeric className="font-mono">
                          {formatLabResult(point, false)}
                        </TableCell>
                        <TableCell numeric className="font-mono">
                          {formatReferenceResult(point, false)}
                        </TableCell>
                        <TableCell>{point.unit ?? <EmptyValue />}</TableCell>
                        <TableCell className="font-mono">
                          {SCORE_TYPE_LABELS[point.scoreType]}
                        </TableCell>
                        <TableCell numeric className="font-mono">
                          {formatNumber(point.score, { decimals: 2 })}
                        </TableCell>
                        <TableCell>
                          {point.verdict ? (
                            <StatusBadge
                              tone={PT_OVERALL_STATUS.tone(point.verdict)}
                            >
                              {PT_OVERALL_STATUS.label(point.verdict)}
                            </StatusBadge>
                          ) : (
                            <EmptyValue />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </TableFrame>
              </div>
              {/* On a phone the score and the verdict come with the point, not
                  columns away: one card per point. */}
              <ul
                aria-label="Resultados avaliados"
                className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5 md:hidden"
              >
                {results.map((point) => (
                  <li
                    key={resultKeys.get(point)}
                    className="flex flex-col gap-2 px-3.5 py-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-sm">{point.label}</span>
                      {point.verdict ? (
                        <StatusBadge
                          tone={PT_OVERALL_STATUS.tone(point.verdict)}
                        >
                          {PT_OVERALL_STATUS.label(point.verdict)}
                        </StatusBadge>
                      ) : null}
                    </div>
                    <p className="font-mono text-sm tabular-nums">
                      <span className="text-muted-foreground">
                        {SCORE_TYPE_LABELS[point.scoreType]}
                      </span>{' '}
                      {formatNumber(point.score, { decimals: 2 })}
                    </p>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Laboratório</dt>
                        <dd className="font-mono tabular-nums">
                          {formatLabResult(point)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Referência</dt>
                        <dd className="font-mono tabular-nums">
                          {formatReferenceResult(point)}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {!pt.resultReportedAt ? (
            <RecordResultsSection id={id} existingCapaId={pt.capaId} />
          ) : null}

          {pt.notes ? (
            <RecordSection title="Observações">
              <RecordText label="Registradas com o ensaio">
                {pt.notes}
              </RecordText>
            </RecordSection>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Detalhes">
            <DetailsList>
              <DetailsItem label="Provedor">{pt.provider}</DetailsItem>
              <DetailsItem label="Acreditação">
                {pt.providerAccreditation}
              </DetailsItem>
              <DetailsItem label="Parte do escopo">{pt.scopePart}</DetailsItem>
              <DetailsItem label="Grandeza">{pt.metrologyKind}</DetailsItem>
              <DetailsItem label="Padrão vinculado">
                {pt.standardId ? (
                  <Link
                    to="/dashboard/standards/$id"
                    params={{ id: String(pt.standardId) }}
                    className="hover:underline"
                  >
                    {pt.standardName ?? `Padrão #${pt.standardId}`}
                  </Link>
                ) : null}
              </DetailsItem>
              {pt.capaId ? (
                <DetailsItem label="CAPA">
                  <Link
                    to="/dashboard/capa/$id"
                    params={{ id: String(pt.capaId) }}
                    className="hover:underline"
                  >
                    CAPA #{pt.capaId}
                  </Link>
                </DetailsItem>
              ) : null}
              <DetailsItem label="Inscrição">
                <span className="tabular-nums">
                  {formatInstant(pt.registrationDate, 'date')}
                </span>
              </DetailsItem>
              <DetailsItem label="Registrado por">
                {pt.createdByName ?? pt.createdBy}
              </DetailsItem>
              <DetailsItem label="Criado em">
                <span className="tabular-nums">
                  {formatInstant(pt.createdAt, 'date')}
                </span>
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection title="Histórico">
            <div className="rounded-xl border bg-card p-4 shadow-xs/5">
              <EventTimeline
                items={timeline}
                compact
                emptyMessage="Nenhum evento registrado"
              />
            </div>
          </DetailsSection>
        </aside>
      </div>
    </PageContainer>
  )
}

function DetailSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-56 w-full rounded-xl" />
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    </PageContainer>
  )
}
