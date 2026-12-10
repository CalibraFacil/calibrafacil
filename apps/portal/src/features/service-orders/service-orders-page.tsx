import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { ServiceOrderIcon } from "@calibra-facil/ui/metrology-icons";
import { Button } from "@calibra-facil/ui/button";
import { DataTable } from "@calibra-facil/ui/data-table";
import { EmptyState } from "@calibra-facil/ui/empty";
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
} from "@calibra-facil/ui/list-frame";
import {
  NativeSelect,
  NativeSelectOption,
} from "@calibra-facil/ui/native-select";
import { PageHeader, type PageMetaItem } from "@calibra-facil/ui/page-header";
import { useClampedPage } from "@calibra-facil/ui/use-clamped-page";
import { useIsMobile } from "@calibra-facil/ui/use-mobile";
import type { PortalServiceOrdersResponse } from "@calibra-facil/contracts/portal-client";
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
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
import {
  getServiceOrderStatus,
  serviceOrderStatusOptions,
} from "@/lib/status-labels";
import { useServiceOrders } from "./queries";
import { formatInstant, formatNumber } from "@calibra-facil/shared/format";

type PortalServiceOrder = PortalServiceOrdersResponse["data"][number];

/** The URL state of the list (route search params). */
export type ServiceOrdersSearch = {
  status?: ServiceOrderStatus;
  /** Committed search text. */
  q?: string;
  /** 1-based page; absent = 1. */
  page?: number;
};

const PAGE_SIZE = 20;
const STATUS_OPTIONS = serviceOrderStatusOptions();

// Module-level so the header/cell renderers are stable component types
// instead of being re-created on every render of the page.
const columns: Array<ColumnDef<PortalServiceOrder>> = [
  {
    accessorKey: "serviceOrderNumber",
    header: "Ordem de serviço",
    // A real link (open in a new tab, copy address); the row click stays.
    cell: ({ row }) => (
      <Link
        to="/service-orders/$id"
        params={{ id: row.original.publicId }}
        className="font-mono font-medium whitespace-nowrap hover:underline"
      >
        {row.original.serviceOrderNumber}
      </Link>
    ),
  },
  {
    id: "asset",
    header: "Instrumento",
    cell: ({ row }) => (
      <div className="min-w-0">
        <p className="truncate font-medium">{row.original.assetName}</p>
        <p className="truncate text-xs text-muted-foreground">
          {row.original.assetSerialNumber ? (
            <>
              Série{" "}
              <span className="font-mono">
                {row.original.assetSerialNumber}
              </span>
            </>
          ) : (
            "Série não informada"
          )}
        </p>
      </div>
    ),
  },
  {
    accessorKey: "openedAt",
    header: "Entrada",
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground tabular-nums">
        {formatInstant(row.original.openedAt, "date")}
      </span>
    ),
  },
  {
    accessorKey: "status",
    header: "Situação",
    cell: ({ row }) => {
      const status = getServiceOrderStatus(row.original.status);
      return <StatusPill tone={status.tone}>{status.label}</StatusPill>;
    },
  },
];

const readyAtColumn: ColumnDef<PortalServiceOrder> = {
  accessorKey: "readyAt",
  header: "Pronta em",
  cell: ({ row }) =>
    row.original.readyAt ? (
      <span className="whitespace-nowrap text-muted-foreground tabular-nums">
        {formatInstant(row.original.readyAt, "date")}
      </span>
    ) : null,
};

/** "Pronta em" only when a row of the page has the date: never a column of dashes. */
const columnsWithReadyAt: Array<ColumnDef<PortalServiceOrder>> = [
  ...columns.slice(0, 3),
  readyAtColumn,
  ...columns.slice(3),
];

/**
 * The option label with its count, when the count is known without another
 * request: the overview's (the same numbers as the sidebar badge and the
 * dashboard), or the list's own total for the status it is showing.
 */
function optionLabel(label: string, count: number | undefined): string {
  return count === undefined ? label : `${label} (${formatNumber(count)})`;
}

export function ServiceOrdersPage({
  search,
  onSearchChange,
}: {
  search: ServiceOrdersSearch;
  onSearchChange: (next: Partial<ServiceOrdersSearch>) => void;
}) {
  const navigate = useNavigate();
  const statusFilter = search.status ?? "";
  const committedSearch = search.q?.trim() ?? "";
  const urlPage = search.page ?? 1;

  // Bumped by "Limpar filtros" to drop a draft the box has not committed.
  const [searchBoxKey, setSearchBoxKey] = useState(0);
  // One layout at a time: the table and the phone rows never both render.
  const isMobile = useIsMobile();

  // Header facts are the overview's (the sidebar badge reads the same).
  const overview = useOverview();
  const stats = overview.data?.serviceOrders;

  const { data, isPlaceholderData, error, refetch, isFetching } =
    useServiceOrders({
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

  // Counts describe all of the customer's orders, so they show only while
  // no search narrows the list.
  const statusCounts: Partial<Record<ServiceOrderStatus | "", number>> =
    !committedSearch && stats
      ? {
          "": stats.total,
          awaiting_quote_approval: stats.awaitingQuoteApproval,
          ready_for_pickup: stats.readyForPickup,
        }
      : {};
  if (!committedSearch && statusFilter && data && !isPlaceholderData) {
    statusCounts[statusFilter] = data.pagination.total;
  }
  const tableColumns = rows.some((order) => order.readyAt)
    ? columnsWithReadyAt
    : columns;

  const meta: Array<PageMetaItem> | undefined = stats
    ? [
        {
          id: "progress",
          label: `${formatNumber(stats.inProgress)} em andamento`,
        },
        ...(stats.awaitingQuoteApproval > 0
          ? [
              {
                id: "quotes",
                tone: "warning" as const,
                label:
                  stats.awaitingQuoteApproval === 1
                    ? "1 orçamento aguarda sua aprovação"
                    : `${formatNumber(stats.awaitingQuoteApproval)} orçamentos aguardam sua aprovação`,
              },
            ]
          : []),
        ...(stats.readyForPickup > 0
          ? [
              {
                id: "pickup",
                tone: "ok" as const,
                label:
                  stats.readyForPickup === 1
                    ? "1 pronta para retirada"
                    : `${formatNumber(stats.readyForPickup)} prontas para retirada`,
              },
            ]
          : []),
      ]
    : undefined;

  const header = (
    <PageHeader
      title="Ordens de serviço"
      media={<RecordIconTile icon={ServiceOrderIcon} />}
      meta={meta}
      description={
        meta
          ? undefined
          : "Instrumentos recebidos pelo laboratório para avaliação e reparo."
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
            placeholder="Buscar por OS, instrumento ou série…"
          />
          <NativeSelect
            aria-label="Filtrar por situação"
            value={statusFilter}
            onChange={(event) =>
              onSearchChange({
                status:
                  SERVICE_ORDER_STATUS.parse(event.target.value) ?? undefined,
                page: undefined,
              })
            }
            className="w-full sm:w-60"
          >
            <NativeSelectOption value="">
              {optionLabel("Todas as situações", statusCounts[""])}
            </NativeSelectOption>
            {STATUS_OPTIONS.map(({ value, label }) => (
              <NativeSelectOption key={value} value={value}>
                {optionLabel(label, statusCounts[value])}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </ListToolbar>

        {failed ? (
          <QueryErrorAlert
            title="Não foi possível carregar as ordens de serviço"
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : isEmpty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={ServiceOrderIcon}
                title="Nenhum resultado"
                description="Nenhuma ordem de serviço combina com a busca e o filtro aplicados."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={ServiceOrderIcon}
                title="Nenhuma ordem de serviço ainda"
                description="Quando o laboratório receber um instrumento seu para avaliação ou reparo, a ordem aparece aqui."
                actions={
                  <Button
                    variant="outline"
                    render={<Link to="/requests/new" />}
                  >
                    Solicitar calibração
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            {!isMobile ? (
              <DataTable
                columns={tableColumns}
                data={rows}
                isLoading={isLoading}
                onRowClick={(order) =>
                  void navigate({
                    to: "/service-orders/$id",
                    params: { id: order.publicId },
                  })
                }
                itemName="ordens de serviço"
              />
            ) : isLoading ? (
              <StackedRowsSkeleton label="Carregando ordens de serviço" />
            ) : (
              <StackedRows label="Ordens de serviço">
                {rows.map((order) => {
                  const status = getServiceOrderStatus(order.status);
                  return (
                    <StackedRow
                      key={order.id}
                      link={(props) => (
                        <Link
                          to="/service-orders/$id"
                          params={{ id: order.publicId }}
                          {...props}
                        />
                      )}
                      icon={ServiceOrderIcon}
                      title={
                        <span className="font-mono whitespace-nowrap">
                          {order.serviceOrderNumber}
                        </span>
                      }
                      subtitle={order.assetName}
                      badge={
                        <StatusPill tone={status.tone}>
                          {status.label}
                        </StatusPill>
                      }
                      facts={[
                        `Entrada em ${formatInstant(order.openedAt, "date")}`,
                        order.readyAt
                          ? `Pronta em ${formatInstant(order.readyAt, "date")}`
                          : null,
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
                  itemLabel="ordens de serviço"
                  label="Paginação de ordens de serviço"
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
