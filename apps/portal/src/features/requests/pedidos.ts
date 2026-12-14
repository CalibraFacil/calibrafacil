import type {
  PortalRequestsResponse,
  PortalServiceOrdersResponse,
} from "@calibra-facil/contracts/portal-client";

export type PedidoKind = "solicitacao" | "os";

export type PedidoRequest = PortalRequestsResponse["data"][number];
export type PedidoServiceOrder = PortalServiceOrdersResponse["data"][number];

export type PedidoRow =
  | { kind: "solicitacao"; key: string; date: string; request: PedidoRequest }
  | { kind: "os"; key: string; date: string; order: PedidoServiceOrder };

export const MERGED_ROW_CAP = 100;

export function mergedFetchLimit(page: number, pageSize: number): number {
  return Math.min(page * pageSize, MERGED_ROW_CAP);
}

export function mergedPageCount(total: number, pageSize: number): number {
  return Math.ceil(Math.min(total, MERGED_ROW_CAP) / pageSize);
}

function time(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function requestRow(request: PedidoRequest): PedidoRow {
  return {
    kind: "solicitacao",
    key: `solicitacao-${request.id}`,
    date: request.submittedAt,
    request,
  };
}

export function serviceOrderRow(order: PedidoServiceOrder): PedidoRow {
  return { kind: "os", key: `os-${order.id}`, date: order.openedAt, order };
}

export function mergePedidos(
  requests: ReadonlyArray<PedidoRequest>,
  orders: ReadonlyArray<PedidoServiceOrder>,
  page: number,
  pageSize: number,
): Array<PedidoRow> {
  const rows = [...requests.map(requestRow), ...orders.map(serviceOrderRow)];
  rows.sort((a, b) => time(b.date) - time(a.date));
  const start = (page - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}
