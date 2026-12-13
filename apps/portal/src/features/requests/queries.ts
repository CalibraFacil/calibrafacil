import { t } from "@lingui/core/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  PortalRequestBatchResponse,
  PortalRequestsResponse,
} from "@calibra-facil/contracts/portal-client";
import { keepPreviousDataInScope } from "@calibra-facil/shared/query-scope";
import {
  CALIBRATION_REQUEST_STATUS,
  type CalibrationRequestStatus,
} from "@calibra-facil/schemas/machines";
import { SERVICE_ORDER_STATUS } from "@calibra-facil/shared/service-orders";

import { PortalApiError } from "@/lib/api-fetch";
import { usePortalKeys } from "@/lib/portal-keys";
import { retryUnlessClientError } from "@/lib/api-fetch";
import { portalApi } from "@/lib/portal-api";
import { useServiceOrders } from "@/features/service-orders/queries";
import {
  MERGED_ROW_CAP,
  mergedFetchLimit,
  mergePedidos,
  requestRow,
  serviceOrderRow,
  type PedidoKind,
  type PedidoRow,
} from "./pedidos";

export type RequestsFilters = {
  page: number;
  limit: number;
  search: string;
  statusFilter: CalibrationRequestStatus | "";
};

/** The API's own message (`error`, else the joined validation `errors`) of an error body. */
function apiErrorMessage(payload: unknown) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const errorBody = Object.fromEntries(Object.entries(payload));
  if (typeof errorBody.error === "string") return errorBody.error;
  if (!Array.isArray(errorBody.errors)) return null;

  return errorBody.errors
    .flatMap((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const message = Object.fromEntries(Object.entries(item)).message;
      return typeof message === "string" ? [message] : [];
    })
    .join(", ");
}

/** The API refused the list request and said why, in words fit for the customer. */
export class RequestsRefusedError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "RequestsRefusedError";
  }
}

/** One page of the customer's calibration requests; the previous page stays while the next loads. */
function useRequests(
  filters: RequestsFilters,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.requestsPage(filters),
    enabled,
    queryFn: async (): Promise<PortalRequestsResponse> => {
      try {
        return await portalApi.requests.list({
          query: {
            page: filters.page,
            limit: filters.limit,
            query: filters.search || undefined,
            status: filters.statusFilter || undefined,
          },
        });
      } catch (failure) {
        // Only a refusal the customer can act on (a 4xx that explains itself,
        // e.g. a bad filter) carries the API's words. A server failure or a
        // dropped connection keeps its own error, so the page shows its
        // friendly default instead of "boom (500)".
        if (
          failure instanceof PortalApiError &&
          failure.status >= 400 &&
          failure.status < 500
        ) {
          const apiMessage = apiErrorMessage(failure.body);
          if (apiMessage) {
            throw new RequestsRefusedError(apiMessage, { cause: failure });
          }
        }
        throw failure;
      }
    },
    placeholderData: keepPreviousDataInScope(keys.requests),
    // A refusal wraps the 4xx it came from: judge the original error.
    retry: (failureCount, error) =>
      retryUnlessClientError(
        failureCount,
        error instanceof RequestsRefusedError ? error.cause : error,
      ),
  });
}

export function useRequestDetail(id: string) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.requestDetail(id),
    queryFn: () => portalApi.requests.get({ params: { id } }),
    retry: retryUnlessClientError,
  });
}

/**
 * One page of the instruments the customer can pick for a new request, the
 * most urgent first: next calibration date ascending (overdue on top; the API
 * puts instruments without a date last). The previous page stays on screen
 * while the next loads, so paging and searching do not flash a skeleton.
 */
export function useRequestableAssets(
  page: number,
  limit: number,
  search: string,
) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.requestAssets(page, limit, search),
    queryFn: () =>
      portalApi.assets.list({
        query: {
          page,
          limit,
          query: search || undefined,
          sortBy: "nextCalibrationDate",
          sortDir: "asc",
        },
      }),
    placeholderData: keepPreviousDataInScope(keys.requestAssetsScope),
    retry: retryUnlessClientError,
  });
}

/** The API's page-size ceiling: the overdue list holds at most this many. */
const OVERDUE_PICK_LIMIT = 100;

const OVERDUE_QUERY = {
  page: 1,
  limit: OVERDUE_PICK_LIMIT,
  dueStatus: "overdue",
  sortBy: "nextCalibrationDate",
  sortDir: "asc",
} as const;

/**
 * The overdue instruments (up to {@link OVERDUE_PICK_LIMIT}, the oldest
 * first), each with its `inLab` flag. One list, one cache entry: Início's
 * "Solicitar os N vencidos" count, the preselection it opens and "Marcar os
 * N vencidos" all split it with `splitOverdue`, so the three agree.
 */
export function useOverdueAssets(enabled = true) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.fleetAssetsPage(OVERDUE_QUERY),
    enabled,
    staleTime: 60_000,
    queryFn: () => portalApi.assets.list({ query: OVERDUE_QUERY }),
    retry: retryUnlessClientError,
  });
}

/** The identity of a deep-linked recall: its ids sorted and comma-joined; `null` for none. */
export function preselectKeyOf(assetIds: Array<number> | undefined) {
  return assetIds && assetIds.length > 0
    ? [...assetIds].sort((a, b) => a - b).join(",")
    : null;
}

/** The instruments of a deep-linked recall, to seed the selection once. */
export function usePreselectedAssets(assetIds: Array<number> | undefined) {
  const keys = usePortalKeys();
  const preselectKey = preselectKeyOf(assetIds);
  return useQuery({
    queryKey: keys.requestPreselect(preselectKey),
    enabled: preselectKey !== null,
    staleTime: Infinity,
    queryFn: () =>
      portalApi.assets.list({
        query: {
          ids: [...(assetIds ?? [])].sort((a, b) => a - b),
          limit: 50,
        },
      }),
  });
}

type CreateRequestBody = Parameters<
  typeof portalApi.requests.createBatch
>[0]["body"];

// The batch endpoint splits a (possibly cross-unit) selection into one request
// per unit and returns `{ created: [{ id, ... }] }`.
function createdRequestIds(result: PortalRequestBatchResponse): Array<number> {
  if (result.created.length === 0) {
    throw new Error(t`Resposta inválida ao criar solicitação`);
  }
  return result.created.map((item) => item.id);
}

/** Sends the request(s); the result is the ids created (one per unit). */
export function useCreateRequests(callbacks: {
  onSuccess: (ids: Array<number>) => void;
  onError: (error: Error) => void;
}) {
  const queryClient = useQueryClient();
  const keys = usePortalKeys();
  return useMutation({
    mutationFn: async (body: CreateRequestBody) =>
      createdRequestIds(
        await portalApi.requests.createBatch(
          { body },
          { serverErrorMessage: true },
        ),
      ),
    onSuccess: async (ids) => {
      await queryClient.invalidateQueries({ queryKey: keys.requests });
      await queryClient.invalidateQueries({ queryKey: keys.overview });
      callbacks.onSuccess(ids);
    },
    onError: callbacks.onError,
  });
}

// ---------------------------------------------------------------------------
// Pedidos: requests and service orders in one list
// ---------------------------------------------------------------------------

export type PedidosFilters = {
  /** Absent = both kinds, merged newest first. */
  kind: PedidoKind | undefined;
  /** A status of `kind` (ignored without one). */
  status: string | undefined;
  page: number;
  pageSize: number;
  search: string;
};

/**
 * One page of Pedidos. A single kind pages on the server; both kinds fetch
 * the first `page × size` rows of each list and merge them (`pedidos.ts`).
 * `pageableTotal` is what the pager can reach: the merged view stops at the
 * API's page ceiling.
 */
export function usePedidos(filters: PedidosFilters) {
  const merged = filters.kind === undefined;
  const limit = merged
    ? mergedFetchLimit(filters.page, filters.pageSize)
    : filters.pageSize;
  const page = merged ? 1 : filters.page;
  const requestStatus =
    filters.kind === "solicitacao"
      ? (CALIBRATION_REQUEST_STATUS.parse(filters.status) ?? "")
      : "";
  const orderStatus =
    filters.kind === "os"
      ? (SERVICE_ORDER_STATUS.parse(filters.status) ?? "")
      : "";

  const requests = useRequests(
    { page, limit, search: filters.search, statusFilter: requestStatus },
    { enabled: filters.kind !== "os" },
  );
  const orders = useServiceOrders(
    { page, limit, search: filters.search, statusFilter: orderStatus },
    { enabled: filters.kind !== "solicitacao" },
  );

  const parts =
    filters.kind === "solicitacao"
      ? [requests]
      : filters.kind === "os"
        ? [orders]
        : [requests, orders];
  const ready = parts.every((part) => part.data !== undefined);
  const requestRows = requests.data?.data ?? [];
  const orderRows = orders.data?.data ?? [];

  const rows: Array<PedidoRow> = !ready
    ? []
    : filters.kind === "solicitacao"
      ? requestRows.map(requestRow)
      : filters.kind === "os"
        ? orderRows.map(serviceOrderRow)
        : mergePedidos(requestRows, orderRows, filters.page, filters.pageSize);

  const total = parts.reduce(
    (sum, part) => sum + (part.data?.pagination.total ?? 0),
    0,
  );

  return {
    rows,
    total,
    pageableTotal: merged ? Math.min(total, MERGED_ROW_CAP) : total,
    /** Defined once every list the view needs has answered. */
    data: ready ? { rows } : undefined,
    isPlaceholderData: parts.some((part) => part.isPlaceholderData),
    error: parts.find((part) => part.error)?.error ?? null,
    isFetching: parts.some((part) => part.isFetching),
    refetch: () => Promise.all(parts.map((part) => part.refetch())),
  };
}
