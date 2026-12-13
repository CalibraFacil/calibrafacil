import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural, t } from "@lingui/core/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { PlusIcon, XIcon } from "lucide-react";
import { CalibrationRequestIcon } from "@calibra-facil/ui/metrology-icons";
import { Badge } from "@calibra-facil/ui/badge";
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
import { PageHeader } from "@calibra-facil/ui/page-header";
import { StageTracker, type Stage } from "@calibra-facil/ui/stage-tracker";
import { StatusBadge } from "@calibra-facil/ui/status-badge";
import { TableState } from "@calibra-facil/ui/table";
import { TwoLineCell, TruncatedText } from "@calibra-facil/ui/table-cells";
import { useClampedPage } from "@calibra-facil/ui/use-clamped-page";
import { useIsMobile } from "@calibra-facil/ui/use-mobile";
import {
  CALIBRATION_REQUEST_STATUS,
  type CalibrationRequestStatus,
} from "@calibra-facil/schemas/machines";
import type { ServiceOrderStatus } from "@calibra-facil/shared/service-orders";
import { formatInstant } from "@calibra-facil/shared/format";
import { ListLoadError } from "@/components/list-load-error";
import { ListSearchBox } from "@/components/list-search-box";
import { PortalPage } from "@/components/portal-page";
import { RefetchErrorAlert } from "@/components/query-error-alert";
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from "@/components/stacked-rows";
import { useOverview } from "@/features/dashboard/queries";
import { getServiceOrderStatus } from "@/lib/status-labels";
import {
  currentStage,
  requestStages,
  requestSummary,
  serviceOrderStages,
  serviceOrderSummary,
  type OrderStatusSummary,
} from "./order-stages";
import { MERGED_ROW_CAP, type PedidoKind, type PedidoRow } from "./pedidos";
import { RequestsRefusedError, usePedidos } from "./queries";

/** The URL state of the list (route search params). */
export type RequestsSearch = {
  /** Absent = both kinds. */
  tipo?: PedidoKind;
  /** A status of the chosen kind (set by links: "Ver todos os orçamentos"). */
  status?: CalibrationRequestStatus | ServiceOrderStatus;
  /** Committed search text. */
  q?: string;
  /** 1-based page; absent = 1. */
  page?: number;
};

const PAGE_SIZE = 20;

type KindFilter = PedidoKind | "todos";

const KIND_LABEL: Record<PedidoKind, MessageDescriptor> = {
  solicitacao: msg`Solicitação`,
  os: msg`OS`,
};

/** The row as the customer reads it: code, subject, stages and who acts. */
type PedidoView = {
  code: ReactNode;
  subject: string;
  dateLabel: string;
  stages: Array<Stage>;
  summary: OrderStatusSummary;
};

function view(row: PedidoRow): PedidoView {
  if (row.kind === "solicitacao") {
    const { request } = row;
    return {
      code: <span className="font-mono">#{request.id}</span>,
      subject:
        request.observations?.trim() ||
        plural(
          { itemCount: request.itemCount },
          {
            0: "0 instrumentos",
            one: "# instrumento",
            other: "# instrumentos",
          },
        ),
      dateLabel: t`Enviada em ${{ date: formatInstant(request.submittedAt, "date") }}`,
      stages: requestStages(request.status),
      summary: requestSummary(request.status),
    };
  }
  const { order } = row;
  return {
    code: <span className="font-mono">{order.serviceOrderNumber}</span>,
    subject: order.assetName,
    dateLabel: t`Entrada em ${{ date: formatInstant(order.openedAt, "date") }}`,
    stages: serviceOrderStages(order.status),
    summary: serviceOrderSummary(order.status),
  };
}

/** The list's compact track names the current stage by the customer's words for it. */
function rowStages(item: PedidoView): Array<Stage> {
  return item.stages.map((stage) =>
    stage.state === "current" || stage.state === "blocked"
      ? { ...stage, label: item.summary.title }
      : stage,
  );
}

function PedidoLink({
  row,
  ...props
}: {
  row: PedidoRow;
  className?: string;
  children?: ReactNode;
}) {
  return row.kind === "solicitacao" ? (
    <Link
      to="/requests/$id"
      params={{ id: String(row.request.id) }}
      {...props}
    />
  ) : (
    <Link
      to="/service-orders/$id"
      params={{ id: row.order.publicId }}
      {...props}
    />
  );
}

function KindChip({ kind }: { kind: PedidoKind }) {
  return (
    <Badge variant="outline" className="shrink-0 font-normal">
      {i18n._(KIND_LABEL[kind])}
    </Badge>
  );
}

function OwnerCell({ summary }: { summary: OrderStatusSummary }) {
  if (summary.owner === "you")
    return <StatusBadge tone={summary.tone}>{t`Você`}</StatusBadge>;
  if (summary.owner === "lab")
    return <span className="text-muted-foreground">{t`Laboratório`}</span>;
  return <span className="text-muted-foreground">—</span>;
}

// Module-level so the renderers are stable component types. A `rich` table:
// the code over the subject, then the date, the stages and who acts.
const columns: Array<ColumnDef<PedidoRow>> = [
  {
    id: "pedido",
    header: () => t`Pedido`,
    meta: { cellClassName: "w-full min-w-48 max-w-0" },
    cell: ({ row }) => {
      const item = view(row.original);
      return (
        <TwoLineCell
          primary={
            <span className="flex min-w-0 items-center gap-2">
              <KindChip kind={row.original.kind} />
              <PedidoLink
                row={row.original}
                className="font-medium hover:underline"
              >
                {item.code}
              </PedidoLink>
            </span>
          }
          secondary={
            <TruncatedText size="lg" text={item.subject}>
              {item.subject}
            </TruncatedText>
          }
        />
      );
    },
  },
  {
    id: "date",
    header: () => t`Data`,
    meta: { cellClassName: "text-muted-foreground whitespace-nowrap" },
    cell: ({ row }) =>
      formatInstant(
        row.original.kind === "solicitacao"
          ? row.original.request.submittedAt
          : row.original.order.openedAt,
        "date",
      ),
  },
  {
    id: "stage",
    header: () => t`Andamento`,
    meta: { cellClassName: "min-w-56" },
    cell: ({ row }) => {
      const item = view(row.original);
      return (
        <StageTracker
          variant="compact"
          label={t`Etapas do pedido`}
          stages={rowStages(item)}
          className="w-56"
        />
      );
    },
  },
  {
    id: "owner",
    header: () => t`Com quem`,
    cell: ({ row }) => <OwnerCell summary={view(row.original).summary} />,
  },
];

function statusChipLabel(
  tipo: PedidoKind | undefined,
  status: RequestsSearch["status"],
): string | null {
  if (!status || !tipo) return null;
  if (tipo === "solicitacao") {
    const known = CALIBRATION_REQUEST_STATUS.parse(status);
    return known ? CALIBRATION_REQUEST_STATUS.label(known) : null;
  }
  return getServiceOrderStatus(status).label;
}

export function RequestsPage({
  search,
  onSearchChange,
}: {
  search: RequestsSearch;
  onSearchChange: (next: Partial<RequestsSearch>) => void;
}) {
  const navigate = useNavigate();
  const kind: KindFilter = search.tipo ?? "todos";
  const committedSearch = search.q?.trim() ?? "";
  const urlPage = search.page ?? 1;

  // Bumped by "Limpar filtros" to drop a draft the box has not committed.
  const [searchBoxKey, setSearchBoxKey] = useState(0);
  // One layout at a time: the table and the phone rows never both render.
  const isMobile = useIsMobile();

  // The tab counts are the overview's (the dashboard and the sidebar read the
  // same numbers): every request and order, so only while nothing narrows.
  const overview = useOverview().data;

  const pedidos = usePedidos({
    kind: search.tipo,
    status: search.status,
    page: urlPage,
    pageSize: PAGE_SIZE,
    search: committedSearch,
  });
  const { rows, total, error, refetch, isFetching } = pedidos;
  const { page, urlSync, isLoading, isEmpty } = useClampedPage({
    page: urlPage,
    pageSize: PAGE_SIZE,
    total: pedidos.pageableTotal,
    query: { data: pedidos.data, isPlaceholderData: pedidos.isPlaceholderData },
    rowCount: rows.length,
    onPageChange: (next) =>
      onSearchChange({ page: next > 1 ? next : undefined }),
  });

  const statusChip = statusChipLabel(search.tipo, search.status);
  const filtered = Boolean(committedSearch || statusChip);

  function clearFilters() {
    setSearchBoxKey((key) => key + 1);
    onSearchChange({ q: undefined, status: undefined, page: undefined });
  }

  const counts =
    overview && !committedSearch && !statusChip
      ? {
          todos: overview.requests.total + overview.serviceOrders.total,
          solicitacao: overview.requests.total,
          os: overview.serviceOrders.total,
        }
      : undefined;

  const header = (
    <PageHeader
      title={t`Pedidos`}
      description={t`Suas solicitações de calibração e as ordens de serviço do laboratório, com a etapa de cada uma.`}
      primaryAction={
        <Button render={<Link to="/requests/new" />}>
          <PlusIcon />
          {t`Nova solicitação`}
        </Button>
      }
    />
  );

  const failed = Boolean(error) && !pedidos.data;
  const errorState = failed ? (
    <ListLoadError
      title={t`Não foi possível carregar os pedidos`}
      message={
        error instanceof RequestsRefusedError ? error.message : undefined
      }
      onRetry={() => void refetch()}
      retrying={isFetching}
    />
  ) : undefined;
  const emptyState = filtered ? (
    <EmptyState
      size="sm"
      icon={CalibrationRequestIcon}
      title={t`Nenhum resultado`}
      description={t`Nenhum pedido combina com a busca e o filtro aplicados.`}
      actions={
        <Button
          variant="outline"
          onClick={clearFilters}
        >{t`Limpar filtros`}</Button>
      }
    />
  ) : (
    <EmptyState
      size="sm"
      icon={CalibrationRequestIcon}
      title={
        kind === "os"
          ? t`Nenhuma ordem de serviço ainda`
          : t`Nenhum pedido ainda`
      }
      description={
        kind === "os"
          ? t`Quando o laboratório receber um instrumento seu para avaliação ou reparo, a ordem aparece aqui.`
          : t`Escolha os instrumentos, diga como vai enviá-los e o laboratório recebe o pedido.`
      }
      actions={
        <Button render={<Link to="/requests/new" />}>
          <PlusIcon />
          {t`Nova solicitação`}
        </Button>
      }
    />
  );
  const showFooter = !failed && !isEmpty && pedidos.data !== undefined;
  const capped = kind === "todos" && total > MERGED_ROW_CAP;

  return (
    <PortalPage>
      {header}
      {error && pedidos.data ? (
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
            placeholder={t`Buscar por número ou instrumento…`}
          />
          <ListFilterTabs
            value={kind}
            onValueChange={(value) =>
              onSearchChange({
                tipo: value === "todos" ? undefined : value,
                status: undefined,
                page: undefined,
              })
            }
            aria-label={t`Filtrar por tipo`}
            items={[
              { value: "todos", label: t`Todos`, count: counts?.todos },
              {
                value: "solicitacao",
                label: t`Solicitações`,
                count: counts?.solicitacao,
              },
              { value: "os", label: t`Ordens de serviço`, count: counts?.os },
            ]}
          />
          {statusChip ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onSearchChange({ status: undefined, page: undefined })
              }
              aria-label={t`Remover o filtro ${statusChip}`}
            >
              {statusChip}
              <XIcon />
            </Button>
          ) : null}
        </ListToolbar>

        {!isMobile ? (
          <DataTable
            columns={columns}
            data={rows}
            isLoading={isLoading && !failed}
            onRowClick={(row) =>
              void (row.kind === "solicitacao"
                ? navigate({
                    to: "/requests/$id",
                    params: { id: String(row.request.id) },
                  })
                : navigate({
                    to: "/service-orders/$id",
                    params: { id: row.order.publicId },
                  }))
            }
            // One tab stop per row: the pedido's link; the row click is for the mouse.
            getRowProps={() => ({ tabIndex: -1 })}
            itemName={t`pedidos`}
            empty={emptyState}
            error={errorState}
          />
        ) : errorState ? (
          <TableState>{errorState}</TableState>
        ) : isEmpty ? (
          <TableState>{emptyState}</TableState>
        ) : isLoading ? (
          <StackedRowsSkeleton label={t`Carregando pedidos`} />
        ) : (
          <StackedRows label={t`Pedidos`}>
            {rows.map((row) => {
              const item = view(row);
              const stage = currentStage(item.stages);
              const position = stage ? item.stages.indexOf(stage) + 1 : null;
              return (
                <StackedRow
                  key={row.key}
                  link={(props) => <PedidoLink row={row} {...props} />}
                  title={
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <KindChip kind={row.kind} />
                      {item.code}
                    </span>
                  }
                  subtitle={item.subject}
                  badge={
                    <StatusBadge tone={item.summary.tone}>
                      {item.summary.title}
                    </StatusBadge>
                  }
                  facts={[
                    item.dateLabel,
                    position
                      ? t`Etapa ${position} de ${{ count: item.stages.length }}`
                      : t`Concluído`,
                  ]}
                />
              );
            })}
          </StackedRows>
        )}
        {showFooter ? (
          <ListFooter>
            <ListPagination
              page={page}
              pageSize={PAGE_SIZE}
              total={pedidos.pageableTotal}
              onPageChange={(next) =>
                onSearchChange({ page: next > 1 ? next : undefined })
              }
              itemLabel={t`pedidos`}
              label={t`Paginação de pedidos`}
            />
          </ListFooter>
        ) : null}
      </ListFrame>
      {capped ? (
        <p className="px-1 text-xs text-muted-foreground text-pretty">{t`Em “Todos” aparecem os ${MERGED_ROW_CAP} pedidos mais recentes. Filtre por solicitações ou por ordens de serviço para ver os anteriores.`}</p>
      ) : null}
      {urlSync}
    </PortalPage>
  );
}
