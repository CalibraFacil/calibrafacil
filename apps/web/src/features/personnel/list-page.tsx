import { Link, useNavigate } from '@tanstack/react-router'
import { parseAsInteger, parseAsStringLiteral, useQueryState } from 'nuqs'
import { UserGroupIcon } from '@hugeicons/core-free-icons'

import {
  COMPETENCE_STATUS,
  type CompetenceStatus,
} from '@calibra-facil/schemas/machines'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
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
      <CloudOnlyOfflineState title="Competências do pessoal indisponíveis offline" />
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

  const meta: PageMetaItem[] | undefined = attention
    ? [
        attention.pendingEvaluation > 0
          ? {
              label: `${attention.pendingEvaluation} ${attention.pendingEvaluation === 1 ? 'aguarda avaliação' : 'aguardam avaliação'}`,
              tone: 'warning',
            }
          : { label: 'Nenhuma avaliação pendente' },
        attention.expiring > 0
          ? {
              label: `${attention.expiring} ${attention.expiring === 1 ? 'expira' : 'expiram'} em 30 dias`,
              tone: 'warning',
            }
          : { label: 'Nenhuma expira em 30 dias' },
        ...(totalCount !== undefined
          ? [{ label: `${totalCount} no total` }]
          : []),
      ]
    : undefined

  const header = (
    <PageHeader
      title="Competências do pessoal"
      media={<IconTile icon={UserGroupIcon} />}
      description={
        meta
          ? undefined
          : 'Qualificação dos técnicos por escopo (ISO/IEC 17025, 6.2): treinamento, avaliação e validade.'
      }
      meta={meta}
      primaryAction={
        <Button render={<Link to="/dashboard/personnel/new" />}>
          Nova solicitação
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
            { value: 'list', label: 'Lista' },
            { value: 'matrix', label: 'Matriz' },
          ]}
        />
      }
    />
  )

  if (listView && error) {
    return (
      <PageContainer>
        {header}
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar as competências</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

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
      <ListFrame stickyHeader>
        <ListToolbar>
          <ListFilterTabs
            value={statusFilter}
            onValueChange={(value) => {
              void setStatusFilter(value)
              void setPage(1)
            }}
            items={TAB_STATUSES.map((status) => ({
              value: status,
              label: status ? COMPETENCE_STATUS.label(status) : 'Todas',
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
                aria-label="Outros status"
                className="w-48"
              >
                <SelectValue>
                  {otherSelected
                    ? COMPETENCE_STATUS.label(otherSelected)
                    : 'Outros status'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Outros status</SelectItem>
                {OTHER_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {COMPETENCE_STATUS.label(status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ListToolbarEnd>
        </ListToolbar>

        {!isLoading && clamped.isEmpty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={UserGroupIcon}
                title="Nenhum resultado"
                description="Nenhuma competência está neste status."
                actions={
                  <Button
                    variant="outline"
                    onClick={() => {
                      void setStatusFilter('')
                      void setPage(1)
                    }}
                  >
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={UserGroupIcon}
                title="Nenhuma competência ainda"
                description="Peça a qualificação de um técnico para um escopo de calibração: o treinamento e a avaliação ficam registrados aqui."
                actions={
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/personnel/new" />}
                  >
                    Nova solicitação
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={competenceColumns}
                data={rows}
                isLoading={isLoading}
                pagination={data?.pagination}
                onPageChange={setPage}
                onRowClick={openCompetence}
                itemName="competências"
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton label="Carregando competências" />
              ) : (
                <StackedRows label="Competências">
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
                      icon={UserGroupIcon}
                      title={competence.userName}
                      subtitle={competence.assetTypeName || 'Escopo geral'}
                      badge={
                        <CompetenceStatusBadge status={competence.status} />
                      }
                      facts={[
                        competence.expiresAt ? (
                          <span key="validity">
                            Validade{' '}
                            <CompetenceValidity
                              status={competence.status}
                              expiresAt={competence.expiresAt}
                            />
                          </span>
                        ) : null,
                        competence.qualifiedAt
                          ? `Qualificada em ${formatCalendarDate(competence.qualifiedAt, 'date')}`
                          : null,
                      ]}
                    />
                  ))}
                </StackedRows>
              )}
              {data ? (
                <ListFooter>
                  <ListPagination
                    page={page}
                    pageSize={COMPETENCES_LIST_LIMIT}
                    total={data.pagination.total}
                    onPageChange={setPage}
                    itemLabel="competências"
                    label="Paginação de competências"
                  />
                </ListFooter>
              ) : null}
            </div>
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
      <div
        role="status"
        aria-busy="true"
        aria-label="Carregando a matriz de competências"
        className="flex flex-col gap-2 rounded-xl border bg-card p-4"
      >
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    )
  }

  if (!data || data.technicians.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState
          size="sm"
          icon={UserGroupIcon}
          title="Nenhum técnico encontrado"
          description="Adicione membros com papel de técnico para ver a matriz de competências."
        />
      </div>
    )
  }

  if (data.assetTypes.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState
          size="sm"
          icon={UserGroupIcon}
          title="Nenhum tipo de instrumento cadastrado"
          description="Cadastre tipos de instrumento para ver a matriz de competências."
        />
      </div>
    )
  }

  const cells = new Map(
    data.competences.map((c) => [`${c.userId}:${c.assetTypeId}`, c]),
  )
  const getCell = (userId: string, assetTypeId: number) =>
    cells.get(`${userId}:${assetTypeId}`)

  return (
    <Table variant="card" scrollLabel="Matriz de competências">
      <TableHeader>
        <TableRow>
          <TableHead className="sticky left-0 z-10 bg-card">Técnico</TableHead>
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
            <TableCell className="sticky left-0 z-10 bg-card font-medium">
              {technician.userName}
            </TableCell>
            {data.assetTypes.map((assetType) => {
              const competence = getCell(technician.userId, assetType.id)
              return (
                <TableCell key={assetType.id} className="text-center">
                  {competence ? (
                    <Link
                      to="/dashboard/personnel/$id"
                      params={{ id: String(competence.id) }}
                      // The name starts with what the badge shows (label in
                      // name), then says which cell it is.
                      aria-label={`${statusName(competence.status)}: ${technician.userName}, ${assetType.name}`}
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
                        {technician.userName}, {assetType.name}: sem competência
                        registrada
                      </span>
                    </>
                  )}
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
