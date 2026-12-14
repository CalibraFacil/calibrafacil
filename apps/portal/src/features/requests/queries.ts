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
} from "@calibra-facil/schemas/machines/calibration-request";
import { SERVICE_ORDER_STATUS } from "@calibra-facil/shared/service-orders";

import { PortalApiError } from "@/lib/api-fetch";
import { usePortalKeys } from "@/lib/portal-keys";
import { retryUnlessClientError } from "@/lib/api-fetch";
import { portalAssetsApi } from "@/lib/portal-clients/assets";
import { portalRequestsApi } from "@/lib/portal-clients/requests";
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

export class RequestsRefusedError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "RequestsRefusedError";
  }
}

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
        return await portalRequestsApi.list({
          query: {
            page: filters.page,
            limit: filters.limit,
            query: filters.search || undefined,
            status: filters.statusFilter || undefined,
          },
        });
      } catch (failure) {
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
    queryFn: () => portalRequestsApi.get({ params: { id } }),
    retry: retryUnlessClientError,
  });
}

export function useRequestableAssets(
  page: number,
  limit: number,
  search: string,
) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.requestAssets(page, limit, search),
    queryFn: () =>
      portalAssetsApi.list({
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

const OVERDUE_PICK_LIMIT = 100;

const OVERDUE_QUERY = {
  page: 1,
  limit: OVERDUE_PICK_LIMIT,
  dueStatus: "overdue",
  sortBy: "nextCalibrationDate",
  sortDir: "asc",
} as const;

export function useOverdueAssets(enabled = true) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.fleetAssetsPage(OVERDUE_QUERY),
    enabled,
    staleTime: 60_000,
    queryFn: () => portalAssetsApi.list({ query: OVERDUE_QUERY }),
    retry: retryUnlessClientError,
  });
}

export function preselectKeyOf(assetIds: Array<number> | undefined) {
  return assetIds && assetIds.length > 0
    ? [...assetIds].sort((a, b) => a - b).join(",")
    : null;
}

export function usePreselectedAssets(assetIds: Array<number> | undefined) {
  const keys = usePortalKeys();
  const preselectKey = preselectKeyOf(assetIds);
  return useQuery({
    queryKey: keys.requestPreselect(preselectKey),
    enabled: preselectKey !== null,
    staleTime: Infinity,
    queryFn: () =>
      portalAssetsApi.list({
        query: {
          ids: [...(assetIds ?? [])].sort((a, b) => a - b),
          limit: 50,
        },
      }),
  });
}

type CreateRequestBody = Parameters<
  typeof portalRequestsApi.createBatch
>[0]["body"];

function createdRequestIds(result: PortalRequestBatchResponse): Array<string> {
  if (result.created.length === 0) {
    throw new Error(t`Resposta inválida ao criar solicitação`);
  }
  return result.created.map((item) => item.publicId);
}

export function useCreateRequests(callbacks: {
  onSuccess: (ids: Array<string>) => void;
  onError: (error: Error) => void;
}) {
  const queryClient = useQueryClient();
  const keys = usePortalKeys();
  return useMutation({
    mutationFn: async (body: CreateRequestBody) =>
      createdRequestIds(
        await portalRequestsApi.createBatch(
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

export type PedidosFilters = {
  kind: PedidoKind | undefined;
  status: string | undefined;
  page: number;
  pageSize: number;
  search: string;
};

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
    data: ready ? { rows } : undefined,
    isPlaceholderData: parts.some((part) => part.isPlaceholderData),
    error: parts.find((part) => part.error)?.error ?? null,
    isFetching: parts.some((part) => part.isFetching),
    refetch: () => Promise.all(parts.map((part) => part.refetch())),
  };
}
