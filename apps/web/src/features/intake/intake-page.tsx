import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronLeftIcon, PlusIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { operation } from '@calibra-facil/client-runtime'
import { CALIBRATION_REQUEST_STATUS } from '@calibra-facil/schemas/machines'
import { SERVICE_ORDER_STATUS } from '@calibra-facil/shared'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFilterTabs,
  ListSearch,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { CalibrationRequestIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SplitView, useListNavigation } from '@calibra-facil/ui/split-view'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { cn } from '@calibra-facil/ui/utils'

import { navViewHref } from '@/app/router/route-meta'
import { NavAnchor } from '@/app/shell/nav-anchor'
import { useSingleKeyShortcuts } from '@/app/shell/shell-preferences'
import { ListHeader, type ListFact } from '@/components/list/list-header'
import { usePeekCan } from '@/components/list/peek-access'
import { ListErrorState } from '@/components/list/list-states'
import {
  SavedViewTabs,
  type SavedView,
} from '@/components/list/saved-view-tabs'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { RecordIconTile } from '@/shared/related-records'
import { useAvailability } from '@/runtime/use-operation-availability'

import { IntakeRequestDetail } from './components/request-detail'
import { IntakeServiceOrderDetail } from './components/service-order-detail'
import {
  DEFAULT_INTAKE_LANE,
  INTAKE_LANES,
  intakeLane,
  isIntakeLaneId,
  type IntakeLane,
  type IntakeLaneId,
  type IntakeSourceAvailability,
  type IntakeTypeFilter,
} from './lanes'
import { rowAgeText, rowStatusInLane, type IntakeRow } from './model'
import {
  useIntakeLaneCounts,
  useIntakeLaneRows,
  type IntakeLaneOverflow,
} from './queries'
import { parseIntakeItemKey, type IntakeSearch } from './search-params'

const REQUEST_SOURCE = [operation('calibrationRequests', 'list')] as const
const SERVICE_ORDER_SOURCE = [operation('serviceOrders', 'list')] as const

type TypeFilterValue = IntakeTypeFilter | 'all'

export type IntakePageProps = {
  search: IntakeSearch
  /** Writes the URL state; `replace` for selection, search and filters. */
  onSearchChange: (next: IntakeSearch, options: { replace: boolean }) => void
}

/**
 * Entrada (spec §3.1): requests and service orders that arrived and have not
 * reached the bench, as one triage pipeline. Lanes are tabs with counts; the
 * list (oldest first) and the selected record's pane sit side by side; the
 * pane runs the commands legal now for this user. Each row keeps its own
 * machine: this is a presentation merge of two sources, not a new object.
 */
export function IntakePage({ search, onSearchChange }: IntakePageProps) {
  const navigate = useNavigate()
  const can = usePeekCan()
  const singleKeyShortcuts = useSingleKeyShortcuts()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const available: IntakeSourceAvailability = {
    requests: useAvailability(REQUEST_SOURCE),
    serviceOrders: useAvailability(SERVICE_ORDER_SOURCE),
  }
  const lane = search.lane ?? DEFAULT_INTAKE_LANE
  const type = search.type
  const query = search.query ?? ''
  const enabled = Boolean(activeOrganizationId) && !isContextSwitching

  const update = (patch: Partial<IntakeSearch>, replace = true) => {
    const next: IntakeSearch = { ...search, ...patch }
    onSearchChange(
      Object.fromEntries(
        Object.entries(next).filter(
          ([, value]) => value !== undefined && value !== '',
        ),
      ),
      { replace },
    )
  }
  const searchBox = useDebouncedSearch({
    committed: query,
    onCommit: (value) => update({ query: value || undefined, item: undefined }),
  })

  const filters = {
    activeOrganizationId,
    enabled,
    search: query,
    type,
    available,
  }
  const counts = useIntakeLaneCounts(filters)
  const laneRows = useIntakeLaneRows({ ...filters, lane })
  const rows = laneRows.rows

  const selectedKey = search.item ?? rows[0]?.key ?? null
  const selectedRef = parseIntakeItemKey(selectedKey)
  const openRecord = (key: string) => {
    const ref = parseIntakeItemKey(key)
    if (!ref) return
    if (ref.kind === 'request')
      void navigate({
        to: '/dashboard/requests/$id',
        params: { id: ref.id },
      })
    else
      void navigate({
        to: '/dashboard/service-orders/$publicId',
        params: { publicId: ref.publicId },
      })
  }
  const navigation = useListNavigation({
    ids: rows.map((row) => row.key),
    selectedId: selectedKey,
    onSelect: (key) => update({ item: key }),
    onActivate: openRecord,
    // Space: the record is already beside the list; on a phone it opens it.
    onPeek: (key) => update({ item: key }),
    label: entradaLabel(intakeLane(lane).label),
    global: singleKeyShortcuts,
  })

  const changeLane = (next: string) => {
    if (!isIntakeLaneId(next)) return
    update({ lane: next, item: undefined }, false)
  }
  const views: SavedView<IntakeLaneId>[] = INTAKE_LANES.map((candidate) => ({
    value: candidate.id,
    label: candidate.label,
    count: counts[candidate.id],
  }))
  const typeItems: Array<{ value: TypeFilterValue; label: string }> = [
    { value: 'all', label: t`Todos` },
    { value: 'request', label: t`Solicitações` },
    {
      value: 'serviceOrder',
      label: t({ message: 'OS', context: 'service order abbreviation' }),
    },
  ]

  const inEntrada = INTAKE_LANES.reduce<number | undefined>(
    (sum, candidate) => {
      const value = counts[candidate.id]
      return sum === undefined || value === undefined ? undefined : sum + value
    },
    0,
  )
  const late = rows.filter((row) => row.lateBy !== null).length
  const facts: ListFact[] =
    inEntrada === undefined
      ? []
      : [
          {
            id: 'total',
            label:
              inEntrada === 0 ? t`Nada na entrada` : t`${inEntrada} na entrada`,
          },
          ...(late > 0
            ? [
                {
                  id: 'late',
                  label: t`${late} com prazo pedido vencido nesta etapa`,
                  tone: 'critical' as const,
                },
              ]
            : []),
        ]

  const filtered = Boolean(query || type)
  const shownLane = intakeLane(lane)
  const back = (
    <Button
      variant="ghost"
      size="icon-sm"
      className="md:hidden"
      aria-label={t`Voltar para a lista`}
      onClick={() => update({ item: undefined })}
    >
      <ChevronLeftIcon />
    </Button>
  )
  const detailEnabled = enabled
  const detail =
    selectedRef === null ? (
      // An empty lane already says so in the list; the pane stays quiet.
      <div aria-hidden className="hidden md:block" />
    ) : selectedRef.kind === 'request' ? (
      available.requests ? (
        <IntakeRequestDetail
          key={selectedKey}
          organizationId={activeOrganizationId}
          id={selectedRef.id}
          enabled={detailEnabled}
          currentLane={lane}
          onShowLane={changeLane}
          back={back}
        />
      ) : (
        <RequestsOfflineNote />
      )
    ) : (
      <IntakeServiceOrderDetail
        key={selectedKey}
        publicId={selectedRef.publicId}
        enabled={detailEnabled}
        currentLane={lane}
        onShowLane={changeLane}
        back={back}
      />
    )

  const list = laneRows.error ? (
    <div className="p-3">
      <ListErrorState
        title={t`Não foi possível carregar a entrada`}
        error={laneRows.error}
        onRetry={laneRows.refetch}
      />
    </div>
  ) : laneRows.isLoading && rows.length === 0 ? (
    <ListSkeleton />
  ) : rows.length === 0 ? (
    <div className="p-4">
      <EmptyState
        size="sm"
        icon={CalibrationRequestIcon}
        title={filtered ? t`Nenhum resultado` : t`Nada nesta etapa`}
        description={
          filtered
            ? t`Nenhum registro desta etapa combina com a busca e o filtro.`
            : shownLane.description
        }
        actions={
          filtered ? (
            <Button
              variant="outline"
              onClick={() => {
                searchBox.reset()
                update({ query: undefined, type: undefined, item: undefined })
              }}
            >
              <Trans>Limpar filtros</Trans>
            </Button>
          ) : undefined
        }
      />
    </div>
  ) : (
    <>
      <LaneOverflowNote overflow={laneRows.overflow} search={query} />
      <ul {...navigation.listProps} className="flex flex-col p-1.5">
        {rows.map((row) => (
          <IntakeListRow
            key={row.key}
            row={row}
            lane={shownLane}
            itemProps={navigation.getItemProps(row.key)}
            // The first row shows as selected before any choice: a tap on it
            // must still write `?item=` (on a phone it opens the record).
            onOpen={() => update({ item: row.key })}
            className={navigation.itemClassName(row.key === selectedKey)}
          />
        ))}
      </ul>
    </>
  )

  return (
    <PageContainer width="full">
      <ListHeader
        title={t`Entrada`}
        media={<RecordIconTile kind="request" />}
        facts={facts}
        updatedAt={laneRows.updatedAt}
        description={t`Solicitações e ordens de serviço que chegaram e ainda não foram para a bancada.`}
        primaryAction={
          can({ service_order: ['create'] }) ? (
            <Button render={<Link to="/dashboard/service-orders/new" />}>
              <PlusIcon />
              <Trans>Nova OS</Trans>
            </Button>
          ) : undefined
        }
      />
      {!available.requests ? (
        <Alert variant="info">
          <AlertTitle>
            <Trans>Solicitações disponíveis só online</Trans>
          </AlertTitle>
          <AlertDescription>
            <Trans>
              Sem conexão com a nuvem, a Entrada mostra só as ordens de serviço
              deste dispositivo. As contagens não incluem as solicitações.
            </Trans>
          </AlertDescription>
        </Alert>
      ) : null}
      {/* One surface: the toolbar sits on the page and the split view is the
          only card (not a card inside the list tray). */}
      <div className="flex min-w-0 flex-col gap-3">
        <ListToolbar className="p-0 sm:px-0">
          <SavedViewTabs
            value={lane}
            onValueChange={changeLane}
            views={views}
            label={t`Etapas da entrada`}
          />
          <ListToolbarEnd className="max-sm:ms-0 max-sm:w-full max-sm:flex-wrap">
            <ListFilterTabs<TypeFilterValue>
              value={type ?? 'all'}
              onValueChange={(value) =>
                update({
                  type: value === 'all' ? undefined : value,
                  item: undefined,
                })
              }
              items={typeItems}
              aria-label={t`Filtrar por tipo`}
            />
            <ListSearch
              value={searchBox.value}
              onValueChange={searchBox.onChange}
              placeholder={t`Buscar por cliente ou número…`}
            />
          </ListToolbarEnd>
        </ListToolbar>
        <div className="overflow-hidden rounded-xl border bg-card shadow-xs/5 not-dark:bg-clip-padding md:h-[calc(100svh-15rem)] md:min-h-[30rem]">
          <SplitView
            list={list}
            detail={detail}
            listLabel={entradaListLabel(shownLane.label)}
            detailLabel={t`Registro selecionado`}
            listWidth="360px"
            mobilePane={search.item ? 'detail' : 'list'}
          />
        </div>
      </div>
    </PageContainer>
  )
}

function IntakeListRow({
  row,
  lane,
  itemProps,
  onOpen,
  className,
}: {
  row: IntakeRow
  lane: IntakeLane
  itemProps: ReturnType<ReturnType<typeof useListNavigation>['getItemProps']>
  onOpen: () => void
  className: string
}) {
  const age = rowAgeText(row)
  const status = rowStatusInLane(row, lane)
  return (
    <li
      {...itemProps}
      onClick={onOpen}
      className={cn('flex flex-col gap-1 rounded-lg px-3 py-2.5', className)}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Badge variant="outline" size="sm" className="font-mono">
          {row.kind === 'request'
            ? t({ message: 'SOL', context: 'request abbreviation' })
            : t({ message: 'OS', context: 'service order abbreviation' })}
        </Badge>
        <span className="min-w-0 truncate font-medium font-mono text-sm tabular-nums">
          {row.code}
        </span>
        <span className="ms-auto shrink-0 text-muted-foreground text-xs">
          {age}
        </span>
      </div>
      <p className="truncate text-sm">{row.customer}</p>
      <p className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
        <span className="min-w-0 truncate">{row.instruments}</span>
        {status ? (
          <>
            <span aria-hidden>·</span>
            <span className="shrink-0">{status}</span>
          </>
        ) : null}
        {row.owner ? (
          <>
            <span aria-hidden>·</span>
            <span className="min-w-0 truncate">{row.owner}</span>
          </>
        ) : null}
      </p>
      {row.lateBy ? (
        <p className={cn('font-medium text-xs', STATUS_TONE.critical.text)}>
          {lateByText(formatCalendarDate(row.lateBy, 'date'))}
        </p>
      ) : null}
    </li>
  )
}

/**
 * A state of this lane holds more rows than the lane read: the lists answer
 * newest first, so the oldest (the longest waits) may be the ones missing.
 * Said at the top of the lane, in the critical tone, with a link to each
 * state's own list. Reading oldest first needs a list `order` parameter [API].
 */
function LaneOverflowNote({
  overflow,
  search,
}: {
  overflow: readonly IntakeLaneOverflow[]
  search: string
}) {
  if (overflow.length === 0) return null
  return (
    <div className="flex flex-col gap-1 border-b px-4 py-2.5 text-xs">
      <p className={cn('font-medium', STATUS_TONE.critical.text)}>
        <Trans>As mais antigas podem estar ocultas</Trans>
      </p>
      <ul className="flex flex-col gap-1 text-muted-foreground">
        {overflow.map((entry) => {
          const isRequest = entry.read.source === 'request'
          const statusLabel =
            entry.read.source === 'request'
              ? CALIBRATION_REQUEST_STATUS.label(entry.read.status)
              : SERVICE_ORDER_STATUS.label(entry.read.status)
          return (
            <li key={`${entry.read.source}-${entry.read.status}`}>
              {overflowText(isRequest, entry.shown, entry.total, statusLabel)}{' '}
              <NavAnchor
                href={navViewHref({
                  to: isRequest
                    ? '/dashboard/requests'
                    : '/dashboard/service-orders',
                  search: {
                    status: entry.read.status,
                    ...(search ? { query: search } : {}),
                  },
                })}
                className="text-link underline-offset-2 hover:underline"
              >
                {isRequest
                  ? t`Ver todas em Solicitações`
                  : t`Ver todas em Ordens de serviço`}
              </NavAnchor>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function RequestsOfflineNote() {
  return (
    <div className="p-4 sm:p-6">
      <Alert variant="info">
        <AlertTitle>
          <Trans>Solicitação disponível só online</Trans>
        </AlertTitle>
        <AlertDescription>
          <Trans>
            As solicitações ficam na nuvem. Conecte-se para ver esta solicitação
            e agir sobre ela.
          </Trans>
        </AlertDescription>
      </Alert>
    </div>
  )
}

function entradaLabel(lane: string) {
  return t`Entrada · ${lane}`
}

function entradaListLabel(lane: string) {
  return t`Entrada: ${lane}`
}

function lateByText(date: string) {
  return t`Prazo pedido vencido em ${date}`
}

/** "Mostrando as 50 mais recentes de 72 solicitações em “Pendente”." */
function overflowText(
  isRequest: boolean,
  shown: number,
  total: number,
  status: string,
) {
  return isRequest
    ? plural(shown, {
        0: `Mostrando as 0 mais recentes de ${total} solicitações em “${status}”.`,
        one: `Mostrando a mais recente de ${total} solicitações em “${status}”.`,
        other: `Mostrando as # mais recentes de ${total} solicitações em “${status}”.`,
      })
    : plural(shown, {
        0: `Mostrando as 0 mais recentes de ${total} OS em “${status}”.`,
        one: `Mostrando a mais recente de ${total} OS em “${status}”.`,
        other: `Mostrando as # mais recentes de ${total} OS em “${status}”.`,
      })
}

function ListSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-1 p-1.5">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex flex-col gap-2 rounded-lg px-3 py-2.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-56" />
          <Skeleton className="h-3 w-32" />
        </div>
      ))}
    </div>
  )
}
