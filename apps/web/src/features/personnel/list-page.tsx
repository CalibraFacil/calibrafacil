import { Link, useNavigate } from '@tanstack/react-router'
import { parseAsInteger, parseAsStringLiteral, useQueryState } from 'nuqs'
import { UsersIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import {
  COMPETENCE_STATUS,
  type CompetenceStatus,
} from '@calibra-facil/schemas/machines'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFilterTabs,
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ListErrorState } from '@/components/list/list-states'
import {
  PageHeader,
  PageTabs,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableState,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDashboardContextState } from '@/contexts/dashboard-context'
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
import {
  COMPETENCES_LIST_LIMIT,
  useCompetenceStatusCounts,
  useCompetencesListData,
  useCompetencesMatrixData,
} from '@/features/personnel/queries'
import {
  competenceColumns,
  CompetenceValidity,
} from '@/features/personnel/components/columns'
import { CompetenceStatusBadge } from '@/features/personnel/components/status-badges'
import { useCompetencesAttention } from '@/features/personnel/use-competences-attention'
import type {
  CompetenceRow,
  CompetencesMatrixData,
} from '@/features/personnel/types'

const VIEWS = ['list', 'matrix'] as const

// The statuses a lab acts on get a tab; the rest sit behind "Outros status".
const TAB_STATUSES: ReadonlyArray<CompetenceStatus | ''> = [
  '',
  'ACTIVE',
  'PENDING_EVALUATION',
  'EXPIRED',
  'SUSPENDED',
]
const OTHER_STATUSES: ReadonlyArray<CompetenceStatus> = [
  'REQUESTED',
  'TRAINING_ASSIGNED',
  'IN_TRAINING',
  'CANCELLED',
]

function competenceFacts(competence: CompetenceRow) {
  const qualifiedOn = competence.qualifiedAt
    ? formatCalendarDate(competence.qualifiedAt, 'date')
    : null
  return [
    competence.expiresAt ? (
      <span key="validity">
        <Trans>
          Validade{' '}
          <CompetenceValidity
            status={competence.status}
            expiresAt={competence.expiresAt}
          />
        </Trans>
      </span>
    ) : null,
    qualifiedOn ? t`Qualificada em ${qualifiedOn}` : null,
  ]
}

export function PersonnelPage() {
  const navigate = useNavigate()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [view, setView] = useQueryState(
    'view',
    parseAsStringLiteral(VIEWS).withDefault('list'),
  )
  const [urlPage, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1),
  )
  const [statusFilter, setStatusFilter] = useQueryState(
    'status',
    parseAsStringLiteral([...COMPETENCE_STATUS.states, '']).withDefault(''),
  )

  const canLoad =
    !cloudOnlyUnavailable &&
    Boolean(activeOrganizationId) &&
    !isContextSwitching
  const listView = view === 'list'

  const { data, isPlaceholderData, error, refetch } = useCompetencesListData({
    activeOrganizationId,
    enabled: canLoad && listView,
    page: urlPage,
    limit: COMPETENCES_LIST_LIMIT,
    statusFilter,
  })
  const counts = useCompetenceStatusCounts({
    activeOrganizationId,
    enabled: canLoad && listView,
    filters: TAB_STATUSES,
    skip: statusFilter,
  })
  const attention = useCompetencesAttention({ enabled: canLoad })
  const { data: matrixData, isLoading: matrixLoading } =
    useCompetencesMatrixData({
      activeOrganizationId,
      enabled: canLoad && !listView,
    })

  const rows = data?.data ?? []
  const clamped = useClampedPage({
    page: urlPage,
    pageSize: COMPETENCES_LIST_LIMIT,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const { page, urlSync } = clamped
  const isLoading = !canLoad || clamped.isLoading

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState
        title={t`Competências do pessoal indisponíveis offline`}
      />
    )
  }

  // The list's own total answers the count of the tab it is filtered by.
  const tabCount = (status: CompetenceStatus | ''): number | undefined =>
    status === statusFilter && data && !isPlaceholderData
      ? data.pagination.total
      : counts[status || 'all']

  // "Todas" is the list's own total (that count is not requested while it is
  // the filter), so the header's total reads from it there.
  const totalCount =
    statusFilter === ''
      ? data && !isPlaceholderData
        ? data.pagination.total
        : counts.all
      : counts.all

  const pendingEvaluation = attention?.pendingEvaluation ?? 0
  const expiring = attention?.expiring ?? 0

  const meta: PageMetaItem[] | undefined = attention
    ? [
        attention.pendingEvaluation > 0
          ? {
              label: plural(pendingEvaluation, {
                0: '0 aguardam avaliação',
                one: '# aguarda avaliação',
                other: '# aguardam avaliação',
              }),
              tone: 'warning',
            }
          : { label: t`Nenhuma avaliação pendente` },
        attention.expiring > 0
          ? {
              label: plural(expiring, {
                0: '0 expiram em 30 dias',
                one: '# expira em 30 dias',
                other: '# expiram em 30 dias',
              }),
              tone: 'warning',
            }
          : { label: t`Nenhuma expira em 30 dias` },
        ...(totalCount !== undefined
          ? [{ label: t`${totalCount} no total` }]
          : []),
      ]
    : undefined

  const header = (
    <PageHeader
      title={t`Competências do pessoal`}
      media={<IconTile icon={UsersIcon} />}
      description={
        meta
          ? undefined
          : t`Qualificação dos técnicos por escopo (ISO/IEC 17025, 6.2): treinamento, avaliação e validade.`
      }
      meta={meta}
      primaryAction={
        <Button render={<Link to="/dashboard/personnel/new" />}>
          {t`Nova solicitação de competência`}
        </Button>
      }
      tabs={
        <PageTabs
          value={view}
          onValueChange={(next) => {
            const match = VIEWS.find((item) => item === next)
            if (match) void setView(match)
          }}
          items={[
            { value: 'list', label: t`Lista` },
            { value: 'matrix', label: t`Matriz` },
          ]}
        />
      }
    />
  )

  if (!listView) {
    return (
      <PageContainer>
        {header}
        <MatrixView data={matrixData} isLoading={matrixLoading} />
      </PageContainer>
    )
  }

  const filtered = statusFilter !== ''
  const openCompetence = (competence: CompetenceRow) =>
    navigate({
      to: '/dashboard/personnel/$id',
      params: { id: String(competence.id) },
    })
  const otherSelected = OTHER_STATUSES.find((s) => s === statusFilter)

  return (
    <PageContainer>
      {header}
      <ListFrame>
        <ListToolbar>
          <ListFilterTabs
            value={statusFilter}
            onValueChange={(value) => {
              void setStatusFilter(value)
              void setPage(1)
            }}
            items={TAB_STATUSES.map((status) => ({
              value: status,
              label: status ? COMPETENCE_STATUS.label(status) : t`Todas`,
              count: tabCount(status),
            }))}
          />
          <ListToolbarEnd>
            <Select
              value={otherSelected ?? ''}
              onValueChange={(value) => {
                const next = OTHER_STATUSES.find((s) => s === value)
                void setStatusFilter(next ?? '')
                void setPage(1)
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label={t`Outros status`}
                className="w-48"
              >
                <SelectValue>
                  {otherSelected
                    ? COMPETENCE_STATUS.label(otherSelected)
                    : t`Outros status`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t`Outros status`}</SelectItem>
                {OTHER_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {COMPETENCE_STATUS.label(status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ListToolbarEnd>
        </ListToolbar>

        {error ? (
          <ListErrorState
            title={t`Não foi possível carregar as competências`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : !isLoading && clamped.isEmpty ? (
          <TableState>
            {filtered ? (
              <EmptyState
                size="sm"
                icon={UsersIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhuma competência está neste status.`}
                actions={
                  <Button
                    variant="outline"
                    onClick={() => {
                      void setStatusFilter('')
                      void setPage(1)
                    }}
                  >
                    {t`Limpar filtros`}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={UsersIcon}
                title={t`Nenhuma competência ainda`}
                description={t`Peça a qualificação de um técnico para um escopo de calibração: o treinamento e a avaliação ficam registrados aqui.`}
                actions={
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/personnel/new" />}
                  >
                    {t`Nova solicitação de competência`}
                  </Button>
                }
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={competenceColumns}
                data={rows}
                isLoading={isLoading}
                onRowClick={openCompetence}
                itemName={t`competências`}
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton label={t`Carregando competências`} />
              ) : (
                <StackedRows label={t`Competências`}>
                  {rows.map((competence) => (
                    <StackedRow
                      key={competence.id}
                      link={(props) => (
                        <Link
                          to="/dashboard/personnel/$id"
                          params={{ id: String(competence.id) }}
                          {...props}
                        />
                      )}
                      icon={UsersIcon}
                      title={competence.userName}
                      subtitle={competence.assetTypeName || t`Escopo geral`}
                      badge={
                        <CompetenceStatusBadge status={competence.status} />
                      }
                      facts={competenceFacts(competence)}
                    />
                  ))}
                </StackedRows>
              )}
            </div>
            {data ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={COMPETENCES_LIST_LIMIT}
                  total={data.pagination.total}
                  onPageChange={setPage}
                  itemLabel={t`competências`}
                  label={t`Paginação de competências`}
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
      {urlSync}
    </PageContainer>
  )
}

function statusName(status: string): string {
  const known = COMPETENCE_STATUS.parse(status)
  return known ? COMPETENCE_STATUS.label(known) : status
}

/** Technicians × instrument types: one status per cell, each a link to the record. */
function MatrixView({
  data,
  isLoading,
}: {
  data: CompetencesMatrixData | undefined
  isLoading: boolean
}) {
  if (isLoading) {
    return (
      <div role="status" aria-label={t`Carregando a matriz de competências`}>
        <TableFrame label={t`Matriz de competências`} aria-busy="true">
          <TableHeader>
            <TableRow>
              <TableHead>{t`Técnico`}</TableHead>
              {Array.from({ length: 4 }).map((_, index) => (
                <TableHead key={index} className="min-w-36">
                  <Skeleton className="mx-auto h-3.5 w-20" />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: 4 }).map((_, row) => (
              <TableRow key={row}>
                <TableCell>
                  <Skeleton className="h-3.5 w-32" />
                </TableCell>
                {Array.from({ length: 4 }).map((_, index) => (
                  <TableCell key={index}>
                    <Skeleton className="mx-auto h-5 w-16" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </TableFrame>
      </div>
    )
  }

  if (!data || data.technicians.length === 0) {
    return (
      <TableState>
        <EmptyState
          size="sm"
          icon={UsersIcon}
          title={t`Nenhum técnico encontrado`}
          description={t`Adicione membros com papel de técnico para ver a matriz de competências.`}
        />
      </TableState>
    )
  }

  if (data.assetTypes.length === 0) {
    return (
      <TableState>
        <EmptyState
          size="sm"
          icon={UsersIcon}
          title={t`Nenhum tipo de instrumento cadastrado`}
          description={t`Cadastre tipos de instrumento para ver a matriz de competências.`}
        />
      </TableState>
    )
  }

  const cells = new Map(
    data.competences.map((c) => [`${c.userId}:${c.assetTypeId}`, c]),
  )
  const getCell = (userId: string, assetTypeId: number) =>
    cells.get(`${userId}:${assetTypeId}`)

  return (
    <TableFrame label={t`Matriz de competências`} pinFirstColumn>
      <TableHeader>
        <TableRow>
          <TableHead>{t`Técnico`}</TableHead>
          {data.assetTypes.map((assetType) => (
            <TableHead key={assetType.id} className="min-w-36 text-center">
              {assetType.name}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.technicians.map((technician) => (
          <TableRow key={technician.userId}>
            <TableHead scope="row" className="font-medium text-foreground">
              {technician.userName}
            </TableHead>
            {data.assetTypes.map((assetType) => {
              const competence = getCell(technician.userId, assetType.id)
              const technicianName = technician.userName
              const assetTypeName = assetType.name
              const statusLabel = competence
                ? statusName(competence.status)
                : ''
              return (
                <TableCell key={assetType.id} className="text-center">
                  {competence ? (
                    <Link
                      to="/dashboard/personnel/$id"
                      params={{ id: String(competence.id) }}
                      // The name starts with what the badge shows (label in
                      // name), then says which cell it is.
                      aria-label={t`${statusLabel}: ${technicianName}, ${assetTypeName}`}
                      className="inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <CompetenceStatusBadge status={competence.status} />
                    </Link>
                  ) : (
                    <>
                      <span aria-hidden className="text-muted-foreground">
                        —
                      </span>
                      <span className="sr-only">
                        {t`${technicianName}, ${assetTypeName}: sem competência registrada`}
                      </span>
                    </>
                  )}
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </TableFrame>
  )
}
