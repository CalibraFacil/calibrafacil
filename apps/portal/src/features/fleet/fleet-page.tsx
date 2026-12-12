import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { type OnChangeFn, type SortingState } from "@tanstack/react-table";
import { PlusIcon } from "lucide-react";
import { MeasuringInstrumentIcon } from "@calibra-facil/ui/metrology-icons";

import { Button } from "@calibra-facil/ui/button";
import { DataTable } from "@calibra-facil/ui/data-table";
import { EmptyState } from "@calibra-facil/ui/empty";
import {
  ListFilterTabs,
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
  ListToolbarEnd,
} from "@calibra-facil/ui/list-frame";
import {
  NativeSelect,
  NativeSelectOption,
} from "@calibra-facil/ui/native-select";
import {
  PageHeader,
  PageTabs,
  type PageMetaItem,
} from "@calibra-facil/ui/page-header";
import { TableState } from "@calibra-facil/ui/table";
import { useClampedPage } from "@calibra-facil/ui/use-clamped-page";
import { useIsMobile } from "@calibra-facil/ui/use-mobile";
import { ListLoadError } from "@/components/list-load-error";
import { ListSearchBox } from "@/components/list-search-box";
import { PortalPage } from "@/components/portal-page";
import { RefetchErrorAlert } from "@/components/query-error-alert";
import { StatusPill } from "@/components/status-pill";
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from "@/components/stacked-rows";
import type { PortalOverviewResponse } from "@calibra-facil/contracts/portal-client";
import { useOverview } from "@/features/dashboard/queries";
import { CalendarView } from "@/features/calendar/calendar-page";
import { ReliabilityView } from "@/features/reliability/reliability-page";
import {
  getInstrumentStatus,
  type CalibrationFilter,
} from "@/lib/calibration-status";
import { assetFamilyIcon } from "@/lib/asset-family-icon";
import { useIsWideScreen } from "@/hooks/use-large-screen";
import { fleetColumns, fleetColumnsNarrow } from "./columns";
import { useFleetAssets, usePortalUnits } from "./queries";
import { isFleetSortBy, type InstrumentView } from "./types";
import {
  formatCalendarDate,
  formatNumber,
  pluralize,
} from "@calibra-facil/shared/format";

/** The URL state of Instrumentos (route search params). */
export type FleetSearch = {
  /** The view; absent = the list. */
  view?: InstrumentView;
  /** Calendário: the visible month, "YYYY-MM"; absent = this month. */
  month?: string;
  dueStatus?: CalibrationFilter;
  /** Committed search text. */
  q?: string;
  /** 1-based page; absent = 1. */
  page?: number;
};

type FilterValue = CalibrationFilter | "all";

const FILTERS: ReadonlyArray<{ value: FilterValue; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "overdue", label: "Vencidos" },
  { value: "due_soon", label: "Vencem em 30 dias" },
  { value: "scheduled", label: "Em dia" },
  { value: "in_lab", label: "No laboratório" },
  { value: "unscheduled", label: "Sem data" },
];

const PAGE_SIZE = 20;
const DEFAULT_SORT: SortingState = [{ id: "tag", desc: false }];

/**
 * Instrumentos: one header over three views of the same fleet (spec §2.7):
 * the list, the due-date calendar (was /calendar) and the as-found
 * reliability analytics (was /reliability). The view is a URL (`view`), so
 * the old routes redirect here.
 */
export function FleetPage({
  search,
  onSearchChange,
}: {
  search: FleetSearch;
  onSearchChange: (next: Partial<FleetSearch>) => void;
}) {
  const view = search.view;
  // The counts describe the whole fleet; the sidebar and the home read the
  // same numbers.
  const overviewQuery = useOverview();
  const equipment = overviewQuery.data?.equipment;

  const meta: Array<PageMetaItem> | undefined = equipment
    ? [
        {
          id: "total",
          label: pluralize(equipment.total, "instrumento", "instrumentos"),
        },
        ...(equipment.overdue > 0
          ? [
              {
                id: "overdue",
                tone: "critical" as const,
                label: pluralize(equipment.overdue, "vencido", "vencidos"),
              },
            ]
          : []),
        ...(equipment.dueSoon > 0
          ? [
              {
                id: "due-soon",
                tone: "warning" as const,
                label: `${formatNumber(equipment.dueSoon)} ${equipment.dueSoon === 1 ? "vence" : "vencem"} em 30 dias`,
              },
            ]
          : []),
      ]
    : undefined;

  return (
    <PortalPage>
      <PageHeader
        title="Instrumentos"
        meta={meta}
        description={
          meta
            ? undefined
            : "A situação de calibração de cada instrumento da sua empresa."
        }
        primaryAction={
          <Button render={<Link to="/requests/new" />}>
            <PlusIcon />
            Solicitar calibração
          </Button>
        }
        tabs={
          <PageTabs
            value={view ?? "list"}
            aria-label="Visões dos instrumentos"
            items={[
              {
                value: "list",
                label: "Lista",
                render: <Link to="/assets" search={{}} />,
              },
              {
                value: "calendar",
                label: "Calendário",
                render: <Link to="/assets" search={{ view: "calendar" }} />,
              },
              {
                value: "reliability",
                label: "Confiabilidade",
                render: <Link to="/assets" search={{ view: "reliability" }} />,
              },
            ]}
          />
        }
      />
      {view === "calendar" ? (
        <CalendarView
          month={search.month}
          onMonthChange={(month) => onSearchChange({ month })}
        />
      ) : view === "reliability" ? (
        <ReliabilityView />
      ) : (
        <FleetListView
          search={search}
          onSearchChange={onSearchChange}
          counts={equipment}
        />
      )}
    </PortalPage>
  );
}

function FleetListView({
  search,
  onSearchChange,
  counts: equipment,
}: {
  search: FleetSearch;
  onSearchChange: (next: Partial<FleetSearch>) => void;
  /** The overview's fleet counts (the filter tabs), once loaded. */
  counts: PortalOverviewResponse["equipment"] | undefined;
}) {
  const navigate = useNavigate();
  const { dueStatus } = search;
  const committedSearch = search.q?.trim() ?? "";
  const urlPage = search.page ?? 1;
  const [sorting, setSorting] = useState<SortingState>(DEFAULT_SORT);
  const [unitId, setUnitId] = useState<number | null>(null);

  // Bumped by "Limpar filtros" to drop a draft the box has not committed.
  const [searchBoxKey, setSearchBoxKey] = useState(0);
  // One layout at a time: the table and the phone rows never both render.
  const isMobile = useIsMobile();
  const isWide = useIsWideScreen();

  const unitsQuery = usePortalUnits();
  const units = unitsQuery.data?.units ?? [];
  // The unit filter only makes sense for a consolidated (group) view.
  const showUnitFilter = units.length > 1;

  // The tab counts are the overview's (the sidebar badge and the dashboard
  // tiles read the same numbers). They describe the whole fleet, so they show
  // only while the list is not narrowed by a search or a unit.
  const countsApply = !committedSearch && unitId === null;
  const counts: Record<FilterValue, number | undefined> = {
    all: equipment?.total,
    overdue: equipment?.overdue,
    due_soon: equipment?.dueSoon,
    scheduled: equipment?.scheduled,
    in_lab: equipment?.inLab,
    unscheduled: equipment?.unscheduled,
  };

  const primarySort = sorting[0] ?? DEFAULT_SORT[0];
  const sortBy = isFleetSortBy(primarySort.id) ? primarySort.id : "tag";
  const sortDir = primarySort.desc ? "desc" : "asc";

  const { data, isPlaceholderData, error, refetch, isFetching } =
    useFleetAssets({
      page: urlPage,
      limit: PAGE_SIZE,
      query: committedSearch || undefined,
      dueStatus,
      sortBy,
      sortDir,
      unitId: unitId ?? undefined,
    });
  const rows = data?.data ?? [];
  const { page, urlSync, isLoading, isEmpty } = useClampedPage({
    page: urlPage,
    pageSize: PAGE_SIZE,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: (next) =>
      onSearchChange({ page: next > 1 ? next : undefined }),
  });

  const filtered = Boolean(committedSearch || dueStatus || unitId !== null);

  const handleSortingChange: OnChangeFn<SortingState> = (updater) => {
    onSearchChange({ page: undefined });
    setSorting(updater);
  };

  function clearFilters() {
    setSearchBoxKey((key) => key + 1);
    setUnitId(null);
    onSearchChange({ q: undefined, dueStatus: undefined, page: undefined });
  }

  // A failed request with nothing to show replaces the rows (the toolbar stays,
  // so the user can loosen the filter that failed). A failed background
  // refetch keeps the rows and says so above the list.
  const failed = Boolean(error) && !data;
  const errorState = failed ? (
    <ListLoadError
      title="Não foi possível carregar os instrumentos"
      onRetry={() => void refetch()}
      retrying={isFetching}
    />
  ) : undefined;
  const emptyState = filtered ? (
    <EmptyState
      size="sm"
      icon={MeasuringInstrumentIcon}
      title="Nenhum resultado"
      description="Nenhum instrumento combina com a busca e os filtros aplicados."
      actions={
        <Button variant="outline" onClick={clearFilters}>
          Limpar filtros
        </Button>
      }
    />
  ) : (
    <EmptyState
      size="sm"
      icon={MeasuringInstrumentIcon}
      title="Nenhum instrumento ainda"
      description="Os instrumentos que o laboratório cadastrar para a sua empresa aparecem aqui."
    />
  );
  // The pager shows with a list that answered, on one page too (the summary).
  const showFooter =
    !failed && !isEmpty && data !== undefined && data.pagination.total > 0;

  return (
    <>
      {error && data ? (
        <RefetchErrorAlert
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : null}
      <ListFrame density="rich">
        <ListToolbar>
          <ListSearchBox
            key={searchBoxKey}
            committed={committedSearch}
            onCommit={(value) =>
              onSearchChange({ q: value || undefined, page: undefined })
            }
            placeholder="Buscar por nome, tag ou nº de série…"
          />
          <ListFilterTabs
            value={dueStatus ?? "all"}
            onValueChange={(value) =>
              onSearchChange({
                dueStatus: value === "all" ? undefined : value,
                page: undefined,
              })
            }
            aria-label="Filtrar por situação"
            items={FILTERS.map((filter) => ({
              ...filter,
              count: countsApply ? counts[filter.value] : undefined,
            }))}
          />
          {showUnitFilter ? (
            <ListToolbarEnd>
              <NativeSelect
                aria-label="Filtrar por unidade"
                value={unitId === null ? "" : String(unitId)}
                onChange={(event) => {
                  setUnitId(
                    event.target.value ? Number(event.target.value) : null,
                  );
                  onSearchChange({ page: undefined });
                }}
                className="w-48"
              >
                <NativeSelectOption value="">
                  Todas as unidades
                </NativeSelectOption>
                {units.map((unit) => (
                  <NativeSelectOption key={unit.id} value={String(unit.id)}>
                    {unit.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </ListToolbarEnd>
          ) : null}
        </ListToolbar>

        {!isMobile ? (
          <DataTable
            columns={isWide ? fleetColumns : fleetColumnsNarrow}
            data={rows}
            isLoading={isLoading && !failed}
            sorting={sorting}
            onSortingChange={handleSortingChange}
            onRowClick={(asset) => {
              void navigate({
                to: "/assets/$id",
                params: { id: asset.publicId },
              });
            }}
            // One tab stop per row: the name's link (Enter opens it); the row
            // click is for the mouse.
            getRowProps={() => ({ tabIndex: -1 })}
            itemName="instrumentos"
            empty={emptyState}
            error={errorState}
          />
        ) : errorState ? (
          <TableState>{errorState}</TableState>
        ) : isEmpty ? (
          <TableState>{emptyState}</TableState>
        ) : isLoading ? (
          <StackedRowsSkeleton label="Carregando instrumentos" />
        ) : (
          <StackedRows label="Instrumentos">
            {rows.map((asset) => {
              const status = getInstrumentStatus(asset);
              return (
                <StackedRow
                  key={asset.id}
                  link={(props) => (
                    <Link
                      to="/assets/$id"
                      params={{ id: asset.publicId }}
                      {...props}
                    />
                  )}
                  icon={assetFamilyIcon(asset.assetTypeSlug)}
                  title={asset.name}
                  subtitle={<span className="font-mono">{asset.tag}</span>}
                  badge={
                    <StatusPill tone={status.tone}>{status.label}</StatusPill>
                  }
                  facts={[
                    asset.nextCalibrationDate
                      ? `Próxima ${formatCalendarDate(asset.nextCalibrationDate, "date")}`
                      : null,
                    status.daysDelta !== null ? status.description : null,
                  ]}
                />
              );
            })}
          </StackedRows>
        )}
        {showFooter && data ? (
          <ListFooter>
            <ListPagination
              page={page}
              pageSize={PAGE_SIZE}
              total={data.pagination.total}
              onPageChange={(next) =>
                onSearchChange({ page: next > 1 ? next : undefined })
              }
              itemLabel="instrumentos"
              label="Paginação de instrumentos"
            />
          </ListFooter>
        ) : null}
      </ListFrame>
      {urlSync}
    </>
  );
}
