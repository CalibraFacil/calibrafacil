import { useQueries, useQuery } from "@tanstack/react-query";
import type { PortalServiceOrderDetail } from "@calibra-facil/contracts/portal-client";

import { retryUnlessClientError } from "@/lib/api-fetch";
import { usePortalKeys } from "@/lib/portal-keys";
import { portalRequestsApi } from "@/lib/portal-clients/requests";
import { portalServiceOrdersApi } from "@/lib/portal-clients/service-orders";
import { useOotEvents } from "@/features/reliability/queries";
import { useOotNotifications } from "@/features/out-of-tolerance/queries";
import {
  serviceOrderMatchesAsset,
  type Asset,
  type InstrumentTimelineSources,
} from "./instrument-timeline";

export const TIMELINE_REQUEST_LIMIT = 20;
const SERVICE_ORDER_LIMIT = 50;

export function useInstrumentTimelineSources(asset: Asset) {
  const keys = usePortalKeys();

  const requestFilters = {
    page: 1,
    limit: TIMELINE_REQUEST_LIMIT,
    search: "",
    statusFilter: "",
  };
  const requestsQuery = useQuery({
    queryKey: keys.requestsPage(requestFilters),
    queryFn: () =>
      portalRequestsApi.list({
        query: { page: 1, limit: TIMELINE_REQUEST_LIMIT },
      }),
    retry: retryUnlessClientError,
  });
  const requestIds = (requestsQuery.data?.data ?? []).map((request) =>
    String(request.id),
  );
  const requestDetails = useQueries({
    queries: requestIds.map((id) => ({
      queryKey: keys.requestDetail(id),
      queryFn: () => portalRequestsApi.get({ params: { id } }),
      retry: retryUnlessClientError,
    })),
  });

  const search = asset.serialNumber.trim() || asset.name.trim();
  const orderFilters = {
    page: 1,
    limit: SERVICE_ORDER_LIMIT,
    search,
    statusFilter: "",
  };
  const ordersQuery = useQuery({
    queryKey: keys.serviceOrdersPage(orderFilters),
    queryFn: () =>
      portalServiceOrdersApi.list({
        query: { page: 1, limit: SERVICE_ORDER_LIMIT, query: search },
      }),
    retry: retryUnlessClientError,
  });
  const matchedOrders = (ordersQuery.data?.data ?? []).filter((order) =>
    serviceOrderMatchesAsset(order, asset),
  );
  const orderDetails = useQueries({
    queries: matchedOrders.map((order) => ({
      queryKey: keys.serviceOrder(order.publicId),
      queryFn: async () => {
        const result = await portalServiceOrdersApi.get({
          params: { id: order.publicId },
        });
        return result.data;
      },
      retry: retryUnlessClientError,
    })),
  });

  const ootEventsQuery = useOotEvents();
  const ootNoticesQuery = useOotNotifications();

  const serviceOrderDetails = new Map<string, PortalServiceOrderDetail>();
  matchedOrders.forEach((order, index) => {
    const detail = orderDetails[index]?.data;
    if (detail) serviceOrderDetails.set(order.publicId, detail);
  });

  const sources: InstrumentTimelineSources = {
    asset,
    requests: requestDetails.flatMap((query) =>
      query.data ? [query.data] : [],
    ),
    serviceOrders: ordersQuery.data?.data ?? [],
    serviceOrderDetails,
    ootEvents: ootEventsQuery.data ?? [],
    ootNotices: ootNoticesQuery.data?.data ?? [],
  };

  const queries = [
    requestsQuery,
    ordersQuery,
    ootEventsQuery,
    ootNoticesQuery,
    ...requestDetails,
    ...orderDetails,
  ];

  return {
    sources,
    isLoading: queries.some((query) => query.isPending && query.isFetching),
    isError: queries.some((query) => query.isError),
    retry: () => {
      for (const query of queries) {
        if (query.isError) void query.refetch();
      }
    },
    requestsTruncated:
      (requestsQuery.data?.pagination.total ?? 0) > TIMELINE_REQUEST_LIMIT,
    actionReady: [ordersQuery, ootEventsQuery, ootNoticesQuery].every(
      (query) => !query.isPending,
    ),
  };
}
