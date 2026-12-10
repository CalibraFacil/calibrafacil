import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { CalibrationRequestIcon } from "@calibra-facil/ui/metrology-icons";
import { Button } from "@calibra-facil/ui/button";
import { DataTable } from "@calibra-facil/ui/data-table";
import { EmptyState } from "@calibra-facil/ui/empty";
import {
  ListFilterTabs,
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
} from "@calibra-facil/ui/list-frame";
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
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from "@/components/stacked-rows";
import { StatusPill } from "@/components/status-pill";
import { useOverview } from "@/features/dashboard/queries";
import type { PortalRequestsResponse } from "@calibra-facil/contracts/portal-client";
import { RequestsRefusedError, useRequests } from "./queries";
import {
  CALIBRATION_REQUEST_STATUS,
  type CalibrationRequestStatus,
} from "@calibra-facil/schemas/machines";
import {
  formatCalendarDate,
  formatInstant,
  formatNumber,
  pluralize,
} from "@calibra-facil/shared/format";

type CalibrationRequest = PortalRequestsResponse["data"][number];

/** The URL state of the list (route search params). */
export type RequestsSearch = {
  status?: CalibrationRequestStatus;
  /** Committed search text. */
  q?: string;
  /** 1-based page; absent = 1. */
  page?: number;
};

const PAGE_SIZE = 20;

const STATUS_FILTERS: ReadonlyArray<CalibrationRequestStatus | "all"> = [
  "all",
  ...CALIBRATION_REQUEST_STATUS.states,
];

// Module-level so the header/cell renderers are stable component types
// instead of being re-created on every render of the page.
const columns: Array<ColumnDef<CalibrationRequest>> = [
  {
    accessorKey: "id",
    header: "Solicitação",
    // A real link (open in a new tab, copy address); the row click stays.
    cell: ({ row }) => (
      <Link
        to="/requests/$id"
        params={{ id: String(row.original.id) }}
        className="font-mono font-medium whitespace-nowrap hover:underline"
      >
        #{row.original.id}
      </Link>
    ),
  },
  {
    accessorKey: "itemCount",
    header: () => <span className="block text-end">Instrumentos</span>,
    cell: ({ row }) => (
      <span className="block text-end tabular-nums">
        {formatNumber(row.original.itemCount)}
      </span>
    ),
  },
  {
    accessorKey: "submittedAt",
    header: "Enviada em",
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground tabular-nums">
        {formatInstant(row.original.submittedAt, "date")}
      </span>
    ),
  },
  {
    accessorKey: "requestedDueDate",
    header: "Prazo desejado",
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground tabular-nums">
        {formatCalendarDate(row.original.requestedDueDate, "date")}
      </span>
    ),
  },
  {
    accessorKey: "status",
    header: "Situação",
    cell: ({ row }) => (
      <StatusPill tone={CALIBRATION_REQUEST_STATUS.tone(row.original.status)}>
        {CALIBRATION_REQUEST_STATUS.label(row.original.status)}
      </StatusPill>
    ),
  },
];

export function RequestsPage({
  search,
  onSearchChange,
}: {
  search: RequestsSearch;
  onSearchChange: (next: Partial<RequestsSearch>) => void;
}) {
  const navigate = useNavigate();
  const statusFilter = search.status ?? "";
  const committedSearch = search.q?.trim() ?? "";
  const urlPage = search.page ?? 1;

  // Bumped by "Limpar filtros" to drop a draft the box has not committed.
  const [searchBoxKey, setSearchBoxKey] = useState(0);
  // One layout at a time: the table and the phone rows never both render.
  const isMobile = useIsMobile();

  // Header facts are about all the customer's requests (the dashboard reads
  // the same numbers), not about the search.
  const overview = useOverview();
  const requestStats = overview.data?.requests;

  const { data, isPlaceholderData, error, refetch, isFetching } = useRequests({
    page: urlPage,
    limit: PAGE_SIZE,
    search: committedSearch,
    statusFilter,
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

  const filtered = Boolean(committedSearch || statusFilter);

  function clearFilters() {
    setSearchBoxKey((key) => key + 1);
    onSearchChange({ q: undefined, status: undefined, page: undefined });
  }

  const meta: Array<PageMetaItem> | undefined = requestStats
    ? [
        {
          id: "open",
          label:
            requestStats.open > 0
              ? `${pluralize(requestStats.open, "aberta", "abertas")} no laboratório`
              : "Nenhuma aberta",
        },
        ...(requestStats.rejected > 0
          ? [
              {
                id: "rejected",
                tone: "critical" as const,
                label: pluralize(
                  requestStats.rejected,
                  "recusada",
                  "recusadas",
                ),
              },
            ]
          : []),
        { id: "total", label: `${formatNumber(requestStats.total)} no total` },
      ]
    : undefined;

  const header = (
    <PageHeader
      title="Solicitações"
      media={<RecordIconTile icon={CalibrationRequestIcon} />}
      meta={meta}
      description={
        meta
          ? undefined
          : "Os pedidos de calibração que você enviou ao laboratório."
      }
      primaryAction={
        <Button render={<Link to="/requests/new" />}>
          <HugeiconsIcon icon={Add01Icon} />
          Nova solicitação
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
            placeholder="Buscar por número ou observação…"
          />
          <ListFilterTabs
            value={statusFilter || "all"}
            onValueChange={(value) =>
              onSearchChange({
                status: value === "all" ? undefined : value,
                page: undefined,
              })
            }
            aria-label="Filtrar por situação"
            items={STATUS_FILTERS.map((value) => ({
              value,
              label:
                value === "all"
                  ? "Todas"
                  : CALIBRATION_REQUEST_STATUS.label(value),
            }))}
          />
        </ListToolbar>

        {failed ? (
          <QueryErrorAlert
            title="Não foi possível carregar as solicitações"
            message={
              error instanceof RequestsRefusedError ? error.message : undefined
            }
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : isEmpty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={CalibrationRequestIcon}
                title="Nenhum resultado"
                description="Nenhuma solicitação combina com a busca e o filtro aplicados."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={CalibrationRequestIcon}
                title="Nenhuma solicitação ainda"
                description="Escolha os instrumentos, diga como vai enviá-los e o laboratório recebe o pedido."
                actions={
                  <Button render={<Link to="/requests/new" />}>
                    <HugeiconsIcon icon={Add01Icon} />
                    Nova solicitação
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            {!isMobile ? (
              <DataTable
                columns={columns}
                data={rows}
                isLoading={isLoading}
                onRowClick={(request) =>
                  void navigate({
                    to: "/requests/$id",
                    params: { id: String(request.id) },
                  })
                }
                itemName="solicitações"
              />
            ) : isLoading ? (
              <StackedRowsSkeleton label="Carregando solicitações" />
            ) : (
              <StackedRows label="Solicitações">
                {rows.map((request) => (
                  <StackedRow
                    key={request.id}
                    link={(props) => (
                      <Link
                        to="/requests/$id"
                        params={{ id: String(request.id) }}
                        {...props}
                      />
                    )}
                    icon={CalibrationRequestIcon}
                    title={
                      <span className="font-mono whitespace-nowrap">
                        #{request.id}
                      </span>
                    }
                    subtitle={pluralize(
                      request.itemCount,
                      "instrumento",
                      "instrumentos",
                    )}
                    badge={
                      <StatusPill
                        tone={CALIBRATION_REQUEST_STATUS.tone(request.status)}
                      >
                        {CALIBRATION_REQUEST_STATUS.label(request.status)}
                      </StatusPill>
                    }
                    facts={[
                      `Enviada em ${formatInstant(request.submittedAt, "date")}`,
                      request.requestedDueDate
                        ? `Prazo ${formatCalendarDate(request.requestedDueDate, "date")}`
                        : null,
                    ]}
                  />
                ))}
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
                  itemLabel="solicitações"
                  label="Paginação de solicitações"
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
