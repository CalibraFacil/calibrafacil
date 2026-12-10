import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { type OnChangeFn, type SortingState } from "@tanstack/react-table";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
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
import { PageHeader, type PageMetaItem } from "@calibra-facil/ui/page-header";
import { useClampedPage } from "@calibra-facil/ui/use-clamped-page";
import { useIsMobile } from "@calibra-facil/ui/use-mobile";
import { ListSearchBox } from "@/components/list-search-box";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { RecordIconTile } from "@/components/record-icon-tile";
import { StatusPill } from "@/components/status-pill";
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from "@/components/stacked-rows";
import { useOverview } from "@/features/dashboard/queries";
import {
  getInstrumentStatus,
  type CalibrationFilter,
} from "@/lib/calibration-status";
import { assetFamilyIcon } from "@/lib/asset-family-icon";
import { fleetColumns } from "./columns";
import { useFleetAssets, usePortalUnits } from "./queries";
import { isFleetSortBy } from "./types";
import {
  formatCalendarDate,
  formatInstant,
  formatNumber,
  pluralize,
} from "@calibra-facil/shared/format";

/** The URL state of the list (route search params). */
export type FleetSearch = {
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

export function FleetPage({
  search,
  onSearchChange,
}: {
  search: FleetSearch;
  onSearchChange: (next: Partial<FleetSearch>) => void;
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

  const unitsQuery = usePortalUnits();
  const units = unitsQuery.data?.units ?? [];
  // The unit filter only makes sense for a consolidated (group) view.
  const showUnitFilter = units.length > 1;

  // The tab counts are the overview's (the sidebar badge and the dashboard
  // tiles read the same numbers). They describe the whole fleet, so they show
  // only while the list is not narrowed by a search or a unit.
  const overviewQuery = useOverview();
  const equipment = overviewQuery.data?.equipment;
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

  const { data, isPlaceholderData, error, refetch, isFetching, dataUpdatedAt } =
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
        ...(data
          ? [
              {
                id: "updated",
                label: `Atualizado às ${formatInstant(new Date(dataUpdatedAt), "time")}`,
              },
            ]
          : []),
      ]
    : undefined;

  const header = (
    <PageHeader
      title="Equipamentos"
      media={<RecordIconTile icon={MeasuringInstrumentIcon} />}
      meta={meta}
      description={
        meta
          ? undefined
          : "A situação de calibração de cada instrumento da sua empresa."
      }
      primaryAction={
        <Button render={<Link to="/requests/new" />}>
          <HugeiconsIcon icon={Add01Icon} />
          Solicitar calibração
        </Button>
      }
    />
  );

  // A failed request with nothing to show replaces the rows (the toolbar stays,
  // so the user can loosen the filter that failed). A failed background
  // refetch keeps the rows and says so above the list.
  const failed = Boolean(error) && !data;

  return (
    <PortalPage>
      {header}
      {error && data ? (
        <RefetchErrorAlert
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : null}
      <ListFrame stickyHeader>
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

        {failed ? (
          <QueryErrorAlert
            title="Não foi possível carregar os equipamentos"
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : isEmpty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={MeasuringInstrumentIcon}
                title="Nenhum resultado"
                description="Nenhum equipamento combina com a busca e os filtros aplicados."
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
                title="Nenhum equipamento ainda"
                description="Os instrumentos que o laboratório cadastrar para a sua empresa aparecem aqui."
              />
            )}
          </div>
        ) : (
          <>
            {!isMobile ? (
              <DataTable
                columns={fleetColumns}
                data={rows}
                isLoading={isLoading}
                sorting={sorting}
                onSortingChange={handleSortingChange}
                onRowClick={(asset) => {
                  void navigate({
                    to: "/assets/$id",
                    params: { id: asset.publicId },
                  });
                }}
                itemName="equipamentos"
              />
            ) : isLoading ? (
              <StackedRowsSkeleton label="Carregando equipamentos" />
            ) : (
              <StackedRows label="Equipamentos">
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
                        <StatusPill tone={status.tone}>
                          {status.label}
                        </StatusPill>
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
            {data && data.pagination.total > 0 ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={data.pagination.total}
                  onPageChange={(next) =>
                    onSearchChange({ page: next > 1 ? next : undefined })
                  }
                  itemLabel="equipamentos"
                  label="Paginação de equipamentos"
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
      {urlSync}
    </PortalPage>
  );
}
