import type {
  PortalRequestsResponse,
  PortalServiceOrdersResponse,
} from "@calibra-facil/contracts/portal-client";

/**
 * Pedidos merges the customer's calibration requests and service orders into
 * one list (a UI merge: the API keeps two endpoints and no link between a
 * request and an order). Each endpoint sorts newest first, so the newest N of
 * the union are among the newest N of each: page p of the merged list needs
 * the first p × size rows of both, and the API's page ceiling (100) caps how
 * deep the merged view can go. Past it, the type filter (one endpoint, real
 * server pagination) reaches every row.
 */

export type PedidoKind = "solicitacao" | "os";

export type PedidoRequest = PortalRequestsResponse["data"][number];
export type PedidoServiceOrder = PortalServiceOrdersResponse["data"][number];

export type PedidoRow =
  | { kind: "solicitacao"; key: string; date: string; request: PedidoRequest }
  | { kind: "os"; key: string; date: string; order: PedidoServiceOrder };

/** The API's largest page: the merged view never asks for more per endpoint. */
export const MERGED_ROW_CAP = 100;

/** How many rows of each endpoint page `page` of the merged list needs. */
export function mergedFetchLimit(page: number, pageSize: number): number {
  return Math.min(page * pageSize, MERGED_ROW_CAP);
}

/** The deepest page the merged view can show. */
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

/**
 * Page `page` of the union, newest first. Ties keep the request before the
 * order (a stable, arbitrary but fixed order across renders).
 */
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
